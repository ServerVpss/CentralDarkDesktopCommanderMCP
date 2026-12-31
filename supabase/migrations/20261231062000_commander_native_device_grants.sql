-- Commercial Commander only: existing mcp_devices and mcp_remote_calls remain canonical.
-- Private durable challenge and opaque credential digests. No raw tokens or codes in tables.
create table centraldark_private.commander_pairings (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  device_name text not null check (char_length(device_name) between 1 and 160),
  secret_digest text not null check (secret_digest ~ '^[a-f0-9]{64}$'),
  code_digest text not null check (code_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  approved_at timestamptz,
  device_id uuid,
  check (expires_at > created_at),
  check ((approved_at is null) = (device_id is null)),
  foreign key (device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade
);
create index commander_pairings_owner_expiry on centraldark_private.commander_pairings(user_id,session_id,expires_at);
alter table centraldark_private.commander_pairings enable row level security;
alter table centraldark_private.commander_pairings force row level security;
revoke all on centraldark_private.commander_pairings from public,anon,authenticated,service_role;

create table centraldark_private.commander_device_credentials (
  device_id uuid primary key,
  user_id uuid not null,
  session_id uuid not null,
  access_digest text not null unique check (access_digest ~ '^[a-f0-9]{64}$'),
  refresh_digest text not null unique check (refresh_digest ~ '^[a-f0-9]{64}$'),
  access_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  foreign key (device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade,
  check (access_digest <> refresh_digest)
);
alter table centraldark_private.commander_device_credentials enable row level security;
alter table centraldark_private.commander_device_credentials force row level security;
revoke all on centraldark_private.commander_device_credentials from public,anon,authenticated,service_role;

create function public.mcp_commander_native_pair_start(
 p_user uuid,p_session uuid,p_pair uuid,p_name text,p_secret_digest text,p_code_digest text,p_expires timestamptz
) returns uuid language plpgsql security definer set search_path='' as $$
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 if p_expires<=now() or p_expires>now()+interval '3 minutes' then raise exception 'Invalid pairing expiry' using errcode='22023'; end if;
 -- Serialize per authenticated owner/session; prune only their expired challenges.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_pairings where user_id=p_user and session_id=p_session and expires_at<=now();
 if (select count(*) from centraldark_private.commander_pairings where user_id=p_user and session_id=p_session and expires_at>now() and approved_at is null)>=3
 then raise exception 'Pairing rate limited' using errcode='54000'; end if;
 insert into centraldark_private.commander_pairings(id,user_id,session_id,device_name,secret_digest,code_digest,expires_at)
 values(p_pair,p_user,p_session,p_name,p_secret_digest,p_code_digest,p_expires);
 return p_pair;
end $$;

create function public.mcp_commander_native_pair_status(p_user uuid,p_session uuid,p_pair uuid,p_secret_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_pairings;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 select * into r from centraldark_private.commander_pairings where id=p_pair and user_id=p_user and session_id=p_session
 and secret_digest=p_secret_digest and expires_at>now();
 if not found then return jsonb_build_object('status','denied'); end if;
 return jsonb_build_object('status',case when r.approved_at is null then 'pending' else 'approved' end,'device_id',r.device_id);
end $$;

create function public.mcp_commander_native_pair_approve(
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
   perform centraldark_private.commander_lock_device(p_user,r.device_id,p_session,false);
   return jsonb_build_object('ok',true,'device_id',r.device_id,'token_expires_at',c.access_expires_at,'owner_binding','matched');
 end if;
 -- First grant deliberately narrow: one read-only tool and short lifetime.
 v:=public.mcp_commander_bind(p_user,p_session,p_device,r.device_name,now()+interval '10 minutes',array['list_processes']::text[]);
 access_until:=now()+interval '5 minutes';
 insert into centraldark_private.commander_device_credentials(device_id,user_id,session_id,access_digest,refresh_digest,access_expires_at)
 values(v,p_user,p_session,p_access_digest,p_refresh_digest,access_until);
 update centraldark_private.commander_pairings set approved_at=now(),device_id=v where id=p_pair;
 return jsonb_build_object('ok',true,'device_id',v,'token_expires_at',access_until,'owner_binding','matched');
end $$;

create function public.mcp_commander_native_device_identity(p_access_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_access_digest and access_expires_at>now();
 if not found then return null; end if;
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,false);
 return jsonb_build_object('device_id',c.device_id,'user_id',c.user_id,'session_id',c.session_id,'owner_binding','matched');
end $$;

create function public.mcp_commander_native_device_rotate(p_refresh_digest text,p_user uuid,p_device uuid,p_new_access_digest text,p_new_refresh_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials; expiry timestamptz; d public.mcp_devices;
begin
 select * into c from centraldark_private.commander_device_credentials where refresh_digest=p_refresh_digest and user_id=p_user and device_id=p_device for update;
 if not found then return null; end if;
 d:=centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,false);
 expiry:=least(now()+interval '5 minutes',d.grant_expires_at);
 if expiry<=now() then return null; end if;
 update centraldark_private.commander_device_credentials set access_digest=p_new_access_digest,refresh_digest=p_new_refresh_digest,access_expires_at=expiry,rotated_at=now()
 where device_id=c.device_id;
 return jsonb_build_object('device_id',c.device_id,'token_expires_at',expiry,'owner_binding','matched','ok',true);
end $$;

revoke all on function public.mcp_commander_native_pair_start(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.mcp_commander_native_pair_status(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.mcp_commander_native_pair_approve(uuid,uuid,uuid,text,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.mcp_commander_native_device_identity(text) from public,anon,authenticated;
revoke all on function public.mcp_commander_native_device_rotate(text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.mcp_commander_native_pair_start(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;
grant execute on function public.mcp_commander_native_pair_status(uuid,uuid,uuid,text) to service_role;
grant execute on function public.mcp_commander_native_pair_approve(uuid,uuid,uuid,text,text,uuid,text,text) to service_role;
grant execute on function public.mcp_commander_native_device_identity(text) to service_role;
grant execute on function public.mcp_commander_native_device_rotate(text,uuid,uuid,text,text) to service_role;
