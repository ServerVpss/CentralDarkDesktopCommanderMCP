-- Commercial Commander: OAuth resource grants, not a second identity system or device queue.
create table centraldark_private.commander_mcp_grants (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 upstream_client_id uuid not null,
 device_id uuid not null,
 client_id text not null check (client_id='https://chatgpt.com/oauth/client.json'),
 resource text not null check (resource='https://mcp.centralldark.com/api/mcp'),
 scope text not null check (scope='mcp.read'),
 redirect_uri text not null check (redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect'),
 code_digest text not null unique check (code_digest ~ '^[a-f0-9]{64}$'),
 code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
 code_expires_at timestamptz not null,
 code_used_at timestamptz,
 access_digest text unique check (access_digest ~ '^[a-f0-9]{64}$'),
 refresh_digest text unique check (refresh_digest ~ '^[a-f0-9]{64}$'),
 access_expires_at timestamptz,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 revoked_at timestamptz,
 foreign key (device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade,
 check (expires_at>created_at and code_expires_at<=expires_at),
 check ((code_used_at is null)=(access_digest is null)),
 check ((access_digest is null)=(refresh_digest is null)),
 check ((access_digest is null)=(access_expires_at is null)),
 check (access_digest is distinct from refresh_digest or access_digest is null)
);
alter table centraldark_private.commander_mcp_grants enable row level security;
alter table centraldark_private.commander_mcp_grants force row level security;
revoke all on centraldark_private.commander_mcp_grants from public,anon,authenticated,service_role;
create index commander_mcp_grants_owner_expiry on centraldark_private.commander_mcp_grants(user_id,session_id,expires_at);

create function centraldark_private.commander_assert_oauth_session(p_user uuid,p_session uuid,p_upstream_client uuid)
returns void language plpgsql set search_path='' as $$
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 if not exists(select 1 from auth.sessions where id=p_session and user_id=p_user and oauth_client_id=p_upstream_client and 'email'=any(pg_catalog.string_to_array(scopes,' '))) then
   raise exception 'OAuth session/client not authorized' using errcode='42501';
 end if;
end $$;
revoke all on function centraldark_private.commander_assert_oauth_session(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function public.mcp_commander_oauth_devices(p_user uuid,p_session uuid,p_upstream_client uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.device_name) order by d.id)
 from public.mcp_devices d where d.user_id=p_user and d.revoked_at is null and d.grant_expires_at>now()
 and d.status='online' and d.last_seen>now()-interval '90 seconds'
 and 'list_processes'=any(d.allowed_tools) and coalesce((public.mcp_validate_session_binding(d.user_id,d.bound_session_id)->>'valid')::boolean,false)), '[]'::jsonb);
end $$;

create function public.mcp_commander_oauth_issue(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,p_client text,p_resource text,p_scope text,p_redirect text,p_code_digest text,p_challenge text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v_exp timestamptz;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
 d:=centraldark_private.commander_lock_device(p_user,d.id,d.bound_session_id,true);
 if not('list_processes'=any(d.allowed_tools)) or d.last_seen<=now()-interval '90 seconds' then
   raise exception 'Device not ready or scope denied' using errcode='42501'; end if;
 v_exp:=least(now()+interval '10 minutes',d.grant_expires_at);
 if v_exp<=now()+interval '15 seconds' then raise exception 'Device grant expired' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and expires_at<=now();
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and expires_at>now() and revoked_at is null)>=8 then
   raise exception 'OAuth grant limit reached' using errcode='54000'; end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at)
 values(p_id,p_user,p_session,p_upstream_client,d.id,p_client,p_resource,p_scope,p_redirect,p_code_digest,p_challenge,least(now()+interval '60 seconds',v_exp),v_exp);
 return p_id;
end $$;

create function centraldark_private.commander_mcp_grant_identity(g centraldark_private.commander_mcp_grants)
returns jsonb language plpgsql set search_path='' as $$
declare d public.mcp_devices;
begin
 if g.id is null or g.revoked_at is not null or g.expires_at<=now() then return null; end if;
 perform centraldark_private.commander_assert_oauth_session(g.user_id,g.session_id,g.upstream_client_id);
 select * into d from public.mcp_devices where id=g.device_id and user_id=g.user_id for update;
 if not found then return null; end if;
 d:=centraldark_private.commander_lock_device(g.user_id,d.id,d.bound_session_id,false);
 if not('list_processes'=any(d.allowed_tools)) then return null; end if;
 return jsonb_build_object('ownerId',g.user_id,'sessionId',g.session_id,'deviceId',g.device_id,'clientId',g.client_id,'resource',g.resource,'scopes',jsonb_build_array(g.scope),'grantId',g.id,'expiresAt',floor(extract(epoch from g.access_expires_at)*1000));
end $$;
revoke all on function centraldark_private.commander_mcp_grant_identity(centraldark_private.commander_mcp_grants) from public,anon,authenticated,service_role;

create function public.mcp_commander_oauth_exchange(p_code_digest text,p_challenge text,p_client text,p_resource text,p_redirect text,p_access_digest text,p_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; v_exp timestamptz;
begin
 select * into g from centraldark_private.commander_mcp_grants where code_digest=p_code_digest and code_challenge=p_challenge
 and client_id=p_client and resource=p_resource and redirect_uri=p_redirect and code_used_at is null and code_expires_at>now() for update;
 if not found or centraldark_private.commander_mcp_grant_identity(g) is null then return null; end if;
 v_exp:=least(now()+interval '5 minutes',g.expires_at);
 update centraldark_private.commander_mcp_grants set code_used_at=now(),access_digest=p_access_digest,refresh_digest=p_refresh_digest,access_expires_at=v_exp where id=g.id;
 return jsonb_build_object('expires_in',floor(extract(epoch from (v_exp-now()))),'scope',g.scope);
end $$;

create function public.mcp_commander_oauth_refresh(p_refresh_digest text,p_client text,p_resource text,p_scope text,p_access_digest text,p_new_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; v_exp timestamptz;
begin
 select * into g from centraldark_private.commander_mcp_grants where refresh_digest=p_refresh_digest and client_id=p_client and resource=p_resource and scope=p_scope and code_used_at is not null for update;
 if not found or centraldark_private.commander_mcp_grant_identity(g) is null then return null; end if;
 v_exp:=least(now()+interval '5 minutes',g.expires_at);
 update centraldark_private.commander_mcp_grants set access_digest=p_access_digest,refresh_digest=p_new_refresh_digest,access_expires_at=v_exp where id=g.id;
 return jsonb_build_object('expires_in',floor(extract(epoch from (v_exp-now()))),'scope',g.scope);
end $$;

create function public.mcp_commander_oauth_identity(p_access_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants;
begin
 select * into g from centraldark_private.commander_mcp_grants where access_digest=p_access_digest and code_used_at is not null and access_expires_at>now() for update;
 if not found then return null; end if;
 return centraldark_private.commander_mcp_grant_identity(g);
end $$;

create function public.mcp_commander_oauth_revoke(p_digest text,p_client text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update centraldark_private.commander_mcp_grants set revoked_at=now() where client_id=p_client and revoked_at is null and (access_digest=p_digest or refresh_digest=p_digest);
 return true;
end $$;

revoke all on function public.mcp_commander_oauth_devices(uuid,uuid,uuid),public.mcp_commander_oauth_issue(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text),public.mcp_commander_oauth_exchange(text,text,text,text,text,text,text),public.mcp_commander_oauth_refresh(text,text,text,text,text,text),public.mcp_commander_oauth_identity(text),public.mcp_commander_oauth_revoke(text,text) from public,anon,authenticated;
grant execute on function public.mcp_commander_oauth_devices(uuid,uuid,uuid),public.mcp_commander_oauth_issue(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text),public.mcp_commander_oauth_exchange(text,text,text,text,text,text,text),public.mcp_commander_oauth_refresh(text,text,text,text,text,text),public.mcp_commander_oauth_identity(text),public.mcp_commander_oauth_revoke(text,text) to service_role;
