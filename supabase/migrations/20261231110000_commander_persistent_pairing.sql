-- Explicit durable device pairing and scoped OAuth consent. Existing records remain leases.
-- Persistent means bound to the current real owner session until it is invalid or revoked,
-- not an infinite timestamp, a new account, or an expanded tool grant.
alter table public.mcp_devices add column binding_mode text not null default 'lease';
alter table public.mcp_devices drop constraint if exists mcp_devices_grant_shape;
alter table public.mcp_devices add constraint mcp_devices_grant_shape check (
 (binding_mode='lease' and (
  (bound_session_id is null and grant_expires_at is null and cardinality(allowed_tools)=0)
  or (bound_session_id is not null and grant_expires_at is not null)))
 or (binding_mode='persistent' and bound_session_id is not null and grant_expires_at is null
     and allowed_tools=array['list_processes']::text[])
);
alter table centraldark_private.commander_mcp_grants add column grant_mode text not null default 'lease';
alter table centraldark_private.commander_mcp_grants alter column expires_at drop not null;
alter table centraldark_private.commander_mcp_grants add constraint commander_mcp_grant_mode_shape
 check ((grant_mode='lease' and expires_at is not null) or (grant_mode='session' and expires_at is null));

create or replace function centraldark_private.commander_lock_device(p_user uuid, p_device uuid, p_session uuid, p_ready boolean)
 RETURNS mcp_devices
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d public.mcp_devices;
begin
  perform centraldark_private.commander_assert_session(p_user,p_session,true);
  select * into d from public.mcp_devices
    where id=p_device and user_id=p_user and bound_session_id=p_session
      and revoked_at is null and (binding_mode='persistent' or (binding_mode='lease' and grant_expires_at>now()))
    for update;
  if not found or (p_ready and (d.status<>'online' or d.last_seen is null
       or d.last_seen<=now()-interval '15 minutes')) then
    raise exception 'Commander device not authorized or ready' using errcode='42501';
  end if;
  return d;
end $function$
;

create or replace function public.mcp_commander_enqueue(p_user uuid, p_session uuid, p_device uuid, p_tool text, p_args jsonb, p_metadata jsonb, p_timeout timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d public.mcp_devices; v uuid;
begin
  perform centraldark_private.commander_assert_session(p_user,p_session,true);
  select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
  if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
  perform centraldark_private.commander_lock_device(p_user,p_device,d.bound_session_id,true);
  if p_tool is null or not(p_tool=any(d.allowed_tools)) then raise exception 'Tool not granted' using errcode='42501'; end if;
  if p_args is null or jsonb_typeof(p_args)<>'object' or p_metadata is null
     or jsonb_typeof(p_metadata)<>'object' or p_timeout is null or p_timeout<=now()
     or (d.binding_mode='lease' and p_timeout>d.grant_expires_at) then raise exception 'Invalid call envelope' using errcode='22023'; end if;
  insert into public.mcp_remote_calls(user_id,device_id,tool_name,tool_args,metadata,timeout_at,request_session_id)
    values(p_user,p_device,p_tool,p_args,p_metadata,p_timeout,p_session) returning id into v;
  return v;
end $function$
;

create or replace function public.mcp_commander_sweep()
returns jsonb language plpgsql set search_path='' as $$
declare a integer; b integer;
begin
 if current_setting('role',true) is distinct from 'service_role' or auth.uid() is not null then
   raise exception 'Commander maintenance requires service role' using errcode='42501';
 end if;
 update public.mcp_devices d set status='offline' where status='online' and
   (revoked_at is not null or (binding_mode='lease' and (grant_expires_at is null or grant_expires_at<=now()))
    or last_seen is null or last_seen<=now()-interval '15 minutes'
    or not coalesce((public.mcp_validate_session_binding(d.user_id,d.bound_session_id)->>'valid')::boolean,false));
 get diagnostics a=row_count;
 update public.mcp_remote_calls set status='timed_out' where status in ('pending','executing') and timeout_at<=now();
 get diagnostics b=row_count;
 return jsonb_build_object('offline_devices',a,'expired_calls',b);
end $$;

create or replace function public.mcp_commander_native_pair_approve_persistent(
 p_user uuid,p_session uuid,p_pair uuid,p_secret_digest text,p_code_digest text,
 p_device uuid,p_access_digest text,p_refresh_digest text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_pairings; c centraldark_private.commander_device_credentials; v uuid; access_until timestamptz;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 select * into r from centraldark_private.commander_pairings where id=p_pair and user_id=p_user and session_id=p_session
 and secret_digest=p_secret_digest and code_digest=p_code_digest and expires_at>now() for update;
 if not found then raise exception 'Pairing not authorized' using errcode='42501'; end if;
 if r.approved_at is not null then
   select * into c from centraldark_private.commander_device_credentials where device_id=r.device_id and user_id=p_user and session_id=p_session
   and access_digest=p_access_digest and refresh_digest=p_refresh_digest and access_expires_at>now();
   if not found then raise exception 'Pairing credential no longer valid' using errcode='42501'; end if;
   if (centraldark_private.commander_lock_device(p_user,r.device_id,p_session,false)).binding_mode is distinct from 'persistent' then
     raise exception 'Persistent consent requires a new pairing' using errcode='42501';
   end if;
   return jsonb_build_object('ok',true,'device_id',r.device_id,'token_expires_at',c.access_expires_at,'owner_binding','matched','binding_mode','persistent');
 end if;
 -- New explicit consent only: same tool, no date-based binding expiry.
 if p_device is null then raise exception 'Invalid device' using errcode='22023'; end if;
 insert into public.mcp_devices(id,user_id,device_name,bound_session_id,grant_expires_at,allowed_tools,binding_mode)
 values(p_device,p_user,r.device_name,p_session,null,array['list_processes']::text[],'persistent') returning id into v;
 access_until:=now()+interval '5 minutes';
 insert into centraldark_private.commander_device_credentials(device_id,user_id,session_id,access_digest,refresh_digest,access_expires_at)
 values(v,p_user,p_session,p_access_digest,p_refresh_digest,access_until);
 update centraldark_private.commander_pairings set approved_at=now(),device_id=v where id=p_pair;
 return jsonb_build_object('ok',true,'device_id',v,'token_expires_at',access_until,'owner_binding','matched','binding_mode','persistent');
end $$;

revoke all on function public.mcp_commander_native_pair_approve_persistent(uuid,uuid,uuid,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.mcp_commander_native_pair_approve_persistent(uuid,uuid,uuid,text,text,uuid,text,text) to service_role;

create or replace function public.mcp_commander_native_device_rotate(p_refresh_digest text,p_user uuid,p_device uuid,p_new_access_digest text,p_new_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials; expiry timestamptz; d public.mcp_devices;
begin
 select * into c from centraldark_private.commander_device_credentials where refresh_digest=p_refresh_digest and user_id=p_user and device_id=p_device for update;
 if not found then return null; end if;
 d:=centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,false);
 expiry:=case when d.binding_mode='persistent' then now()+interval '5 minutes' else least(now()+interval '5 minutes',d.grant_expires_at) end;
 if expiry<=now() then return null; end if;
 update centraldark_private.commander_device_credentials set access_digest=p_new_access_digest,refresh_digest=p_new_refresh_digest,access_expires_at=expiry,rotated_at=now()
 where device_id=c.device_id;
 return jsonb_build_object('device_id',c.device_id,'token_expires_at',expiry,'owner_binding','matched','binding_mode',d.binding_mode,'ok',true);
end $$;

create or replace function public.mcp_commander_oauth_devices(p_user uuid,p_session uuid,p_upstream_client uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.device_name,'bindingMode',d.binding_mode,'allowedTools',jsonb_build_array('list_processes')) order by d.id)
 from public.mcp_devices d where d.user_id=p_user and d.revoked_at is null and (d.binding_mode='persistent' or (d.binding_mode='lease' and d.grant_expires_at>now()))
 and d.status='online' and d.last_seen>now()-interval '90 seconds'
 and 'list_processes'=any(d.allowed_tools) and (public.mcp_validate_session_binding(d.user_id,d.bound_session_id)->>'valid')='true' and (public.mcp_validate_session_binding(d.user_id,d.bound_session_id)->>'role')='admin'), '[]'::jsonb);
end $$;

create or replace function public.mcp_commander_oauth_issue(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,p_client text,p_resource text,p_scope text,p_redirect text,p_code_digest text,p_challenge text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v_exp timestamptz;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
 d:=centraldark_private.commander_lock_device(p_user,d.id,d.bound_session_id,true);
 if not('list_processes'=any(d.allowed_tools)) or d.last_seen<=now()-interval '90 seconds' then
   raise exception 'Device not ready or scope denied' using errcode='42501'; end if;
 v_exp:=case when d.binding_mode='persistent' then now()+interval '10 minutes' else least(now()+interval '10 minutes',d.grant_expires_at) end;
 if v_exp<=now()+interval '15 seconds' then raise exception 'Device grant expired' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and grant_mode='lease' and expires_at<=now();
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and (grant_mode='session' or (grant_mode='lease' and expires_at>now())) and revoked_at is null)>=8 then
   raise exception 'OAuth grant limit reached' using errcode='54000'; end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at)
 values(p_id,p_user,p_session,p_upstream_client,d.id,p_client,p_resource,p_scope,p_redirect,p_code_digest,p_challenge,least(now()+interval '60 seconds',v_exp),v_exp);
 return p_id;
end $$;

create or replace function public.mcp_commander_oauth_issue_persistent(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,p_client text,p_resource text,p_scope text,p_redirect text,p_code_digest text,p_challenge text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v_exp timestamptz;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
 d:=centraldark_private.commander_lock_device(p_user,d.id,d.bound_session_id,true);
 if not('list_processes'=any(d.allowed_tools)) or d.last_seen<=now()-interval '90 seconds' then
   raise exception 'Device not ready or scope denied' using errcode='42501'; end if;
 if d.binding_mode is distinct from 'persistent' then raise exception 'Persistent consent requires a persistent device' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and grant_mode='lease' and expires_at<=now();
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and (grant_mode='session' or (grant_mode='lease' and expires_at>now())) and revoked_at is null)>=8 then
   raise exception 'OAuth grant limit reached' using errcode='54000'; end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at,grant_mode)
 values(p_id,p_user,p_session,p_upstream_client,d.id,p_client,p_resource,p_scope,p_redirect,p_code_digest,p_challenge,now()+interval '60 seconds',null,'session');
 return p_id;
end $$;

revoke all on function public.mcp_commander_oauth_issue_persistent(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.mcp_commander_oauth_issue_persistent(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text) to service_role;

create or replace function centraldark_private.commander_mcp_grant_identity(g centraldark_private.commander_mcp_grants)
returns jsonb language plpgsql set search_path='' as $$
declare d public.mcp_devices;
begin
 if g.id is null or g.revoked_at is not null or (g.grant_mode='lease' and g.expires_at<=now()) then return null; end if;
 perform centraldark_private.commander_assert_oauth_session(g.user_id,g.session_id,g.upstream_client_id);
 select * into d from public.mcp_devices where id=g.device_id and user_id=g.user_id for update;
 if not found then return null; end if;
 d:=centraldark_private.commander_lock_device(g.user_id,d.id,d.bound_session_id,false);
 if not('list_processes'=any(d.allowed_tools)) or (g.grant_mode='session' and d.binding_mode is distinct from 'persistent') then return null; end if;
 return jsonb_build_object('ownerId',g.user_id,'sessionId',g.session_id,'deviceId',g.device_id,'clientId',g.client_id,'resource',g.resource,'scopes',jsonb_build_array(g.scope),'grantId',g.id,'expiresAt',floor(extract(epoch from g.access_expires_at)*1000));
end $$;

create or replace function public.mcp_commander_oauth_exchange(p_code_digest text,p_challenge text,p_client text,p_resource text,p_redirect text,p_access_digest text,p_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; v_exp timestamptz;
begin
 select * into g from centraldark_private.commander_mcp_grants where code_digest=p_code_digest and code_challenge=p_challenge
 and client_id=p_client and resource=p_resource and redirect_uri=p_redirect and code_used_at is null and code_expires_at>now() for update;
 if not found or centraldark_private.commander_mcp_grant_identity(g) is null then return null; end if;
 v_exp:=case when g.grant_mode='session' then now()+interval '5 minutes' else least(now()+interval '5 minutes',g.expires_at) end;
 update centraldark_private.commander_mcp_grants set code_used_at=now(),access_digest=p_access_digest,refresh_digest=p_refresh_digest,access_expires_at=v_exp where id=g.id;
 return jsonb_build_object('expires_in',floor(extract(epoch from (v_exp-now()))),'scope',g.scope);
end $$;

create or replace function public.mcp_commander_oauth_refresh(p_refresh_digest text,p_client text,p_resource text,p_scope text,p_access_digest text,p_new_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; v_exp timestamptz;
begin
 select * into g from centraldark_private.commander_mcp_grants where refresh_digest=p_refresh_digest and client_id=p_client and resource=p_resource and scope=p_scope and code_used_at is not null for update;
 if not found or centraldark_private.commander_mcp_grant_identity(g) is null then return null; end if;
 v_exp:=case when g.grant_mode='session' then now()+interval '5 minutes' else least(now()+interval '5 minutes',g.expires_at) end;
 update centraldark_private.commander_mcp_grants set access_digest=p_access_digest,refresh_digest=p_new_refresh_digest,access_expires_at=v_exp where id=g.id;
 return jsonb_build_object('expires_in',floor(extract(epoch from (v_exp-now()))),'scope',g.scope);
end $$;

-- Preserve challenge status replay only while the exact approved credential remains valid.
create or replace function public.mcp_commander_native_pair_status(p_user uuid,p_session uuid,p_pair uuid,p_secret_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_pairings; c centraldark_private.commander_device_credentials; d public.mcp_devices;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 select * into r from centraldark_private.commander_pairings where id=p_pair and user_id=p_user and session_id=p_session
 and secret_digest=p_secret_digest and expires_at>now();
 if not found then return jsonb_build_object('status','denied'); end if;
 if r.approved_at is null then return jsonb_build_object('status','pending'); end if;
 select * into c from centraldark_private.commander_device_credentials where device_id=r.device_id and user_id=p_user
 and session_id=p_session and access_expires_at>now();
 if not found then return jsonb_build_object('status','denied'); end if;
 d:=centraldark_private.commander_lock_device(p_user,r.device_id,p_session,false);
 return jsonb_build_object('status','approved','device_id',r.device_id,'binding_mode',d.binding_mode,'token_expires_at',c.access_expires_at);
end $$;

-- Browser account revoke uses the verified caller owner session, never impersonates the bound native session.
-- Existing atomic revoke owns the device state and cancellations; this wrapper covers explicit all vs one.
create function public.mcp_commander_account_revoke(p_user uuid,p_session uuid,p_device uuid,p_all boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; n integer:=0;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,false);
 if p_all is null or (p_all and p_device is not null) or (not p_all and p_device is null) then
   raise exception 'Explicit revoke target required' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||':commander-account-revoke',0));
 if not p_all and not exists(select 1 from public.mcp_devices where id=p_device and user_id=p_user and bound_session_id is not null) then
   raise exception 'Device not authorized' using errcode='42501';
 end if;
 for d in select * from public.mcp_devices where user_id=p_user and bound_session_id is not null and revoked_at is null
    and (p_all or id=p_device) order by id for update
 loop
   if public.mcp_commander_revoke(p_user,p_session,d.id) then n:=n+1; end if;
 end loop;
 return jsonb_build_object('ok',true,'revoked_count',n);
end $$;
revoke all on function public.mcp_commander_account_revoke(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.mcp_commander_account_revoke(uuid,uuid,uuid,boolean) to service_role;

create or replace function public.mcp_commander_native_pair_approve(
 p_user uuid,p_session uuid,p_pair uuid,p_secret_digest text,p_code_digest text,
 p_device uuid,p_access_digest text,p_refresh_digest text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_pairings; c centraldark_private.commander_device_credentials; v uuid; access_until timestamptz;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 select * into r from centraldark_private.commander_pairings where id=p_pair and user_id=p_user and session_id=p_session
 and secret_digest=p_secret_digest and code_digest=p_code_digest and expires_at>now() for update;
 if not found then raise exception 'Pairing not authorized' using errcode='42501'; end if;
 if r.approved_at is not null then
   select * into c from centraldark_private.commander_device_credentials where device_id=r.device_id and user_id=p_user and session_id=p_session
   and access_digest=p_access_digest and refresh_digest=p_refresh_digest and access_expires_at>now();
   if not found then raise exception 'Pairing credential no longer valid' using errcode='42501'; end if;
   if (centraldark_private.commander_lock_device(p_user,r.device_id,p_session,false)).binding_mode is distinct from 'lease' then
     raise exception 'Lease consent requires a new pairing' using errcode='42501';
   end if;
   return jsonb_build_object('ok',true,'device_id',r.device_id,'token_expires_at',c.access_expires_at,'owner_binding','matched','binding_mode','lease');
 end if;
 -- First grant deliberately narrow: one read-only tool and short lifetime.
 v:=public.mcp_commander_bind(p_user,p_session,p_device,r.device_name,now()+interval '10 minutes',array['list_processes']::text[]);
 access_until:=now()+interval '5 minutes';
 insert into centraldark_private.commander_device_credentials(device_id,user_id,session_id,access_digest,refresh_digest,access_expires_at)
 values(v,p_user,p_session,p_access_digest,p_refresh_digest,access_until);
 update centraldark_private.commander_pairings set approved_at=now(),device_id=v where id=p_pair;
 return jsonb_build_object('ok',true,'device_id',v,'token_expires_at',access_until,'owner_binding','matched','binding_mode','lease');
end $$;
