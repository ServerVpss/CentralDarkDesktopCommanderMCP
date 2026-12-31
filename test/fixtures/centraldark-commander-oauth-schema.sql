create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema centraldark_private;
create table auth.users(id uuid primary key);
create table public.mcp_devices(id uuid primary key,user_id uuid not null references auth.users(id),device_name text not null,status text not null default 'offline',last_seen timestamptz,revoked_at timestamptz,bound_session_id uuid,grant_expires_at timestamptz,allowed_tools text[] default '{}',unique(id,user_id));
insert into auth.users values('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'),('cccccccc-cccc-4ccc-cccc-cccccccccccc');
create function public.mcp_validate_session_binding(p_user uuid,p_session uuid) returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object('valid',p_session='dddddddd-dddd-4ddd-dddd-dddddddddddd','role',case when p_user='cccccccc-cccc-4ccc-cccc-cccccccccccc' then 'client' else 'admin' end)
$$;
CREATE OR REPLACE FUNCTION centraldark_private.commander_assert_session(p_user uuid, p_session uuid, p_admin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
  v:=public.mcp_validate_session_binding(p_user,p_session);
  if not coalesce((v->>'valid')::boolean,false)
    or (p_admin and v->>'role' is distinct from 'admin') then
    raise exception 'Commander session not authorized' using errcode='42501';
  end if;
end $function$
;
CREATE OR REPLACE FUNCTION centraldark_private.commander_lock_device(p_user uuid, p_device uuid, p_session uuid, p_ready boolean)
 RETURNS mcp_devices
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d public.mcp_devices;
begin
  perform centraldark_private.commander_assert_session(p_user,p_session,true);
  select * into d from public.mcp_devices
    where id=p_device and user_id=p_user and bound_session_id=p_session
      and revoked_at is null and grant_expires_at>now()
    for update;
  if not found or (p_ready and (d.status<>'online' or d.last_seen is null
       or d.last_seen<=now()-interval '15 minutes')) then
    raise exception 'Commander device not authorized or ready' using errcode='42501';
  end if;
  return d;
end $function$
;
CREATE OR REPLACE FUNCTION public.mcp_commander_bind(p_user uuid, p_session uuid, p_device uuid, p_name text, p_expires timestamp with time zone, p_tools text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v uuid;
begin
  perform centraldark_private.commander_assert_session(p_user,p_session,true);
  if p_device is null or p_expires is null or p_expires<=now()
    or p_tools is null or cardinality(p_tools)=0 or exists (
      select 1 from unnest(p_tools) t(name) where name is null or char_length(name) not between 1 and 255 or name !~ '^[a-zA-Z0-9_.-]+$')
    then raise exception 'Invalid explicit device grant' using errcode='22023'; end if;
  insert into public.mcp_devices(id,user_id,device_name,bound_session_id,grant_expires_at,allowed_tools)
    values(p_device,p_user,p_name,p_session,p_expires,p_tools)
    on conflict(id) do update set bound_session_id=excluded.bound_session_id,
       grant_expires_at=excluded.grant_expires_at,allowed_tools=excluded.allowed_tools,
       device_name=excluded.device_name,status='offline',last_seen=null
    where mcp_devices.user_id=p_user and mcp_devices.revoked_at is null
      and mcp_devices.bound_session_id is null
    returning id into v;
  if v is null then raise exception 'Device already bound, revoked or foreign' using errcode='42501'; end if;
  return v;
end $function$
;
