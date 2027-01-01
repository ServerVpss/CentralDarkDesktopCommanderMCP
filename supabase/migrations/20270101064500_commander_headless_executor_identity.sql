begin;

-- Platform is assigned in the same transaction as the authenticated pairing.
-- Existing devices keep their established policy and cannot set this marker by heartbeat.
alter table centraldark_private.commander_device_credentials
  add column commander_executor_kind text
  check (commander_executor_kind is null or commander_executor_kind = 'linux-headless');

create function public.mcp_commander_headless_pair_approve(
  p_user uuid, p_session uuid, p_pair uuid, p_secret_digest text, p_code_digest text,
  p_device uuid, p_access_digest text, p_refresh_digest text, p_binding_mode text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; actual_device uuid;
begin
  if p_binding_mode = 'persistent' then
    result := public.mcp_commander_native_pair_approve_persistent(
      p_user,p_session,p_pair,p_secret_digest,p_code_digest,p_device,p_access_digest,p_refresh_digest);
  elsif p_binding_mode = 'lease' then
    result := public.mcp_commander_native_pair_approve(
      p_user,p_session,p_pair,p_secret_digest,p_code_digest,p_device,p_access_digest,p_refresh_digest);
  else
    raise exception 'Invalid pairing mode' using errcode='22023';
  end if;
  actual_device := (result->>'device_id')::uuid;
  if result->>'ok' is distinct from 'true' or result->>'owner_binding' is distinct from 'matched'
     or actual_device is distinct from p_device then
    raise exception 'Invalid headless pairing result' using errcode='42501';
  end if;
  update centraldark_private.commander_device_credentials set commander_executor_kind='linux-headless'
    where device_id=actual_device and user_id=p_user and session_id=p_session and commander_executor_kind is null;
  if not found then
    raise exception 'Headless identity not bound' using errcode='42501';
  end if;
  return result;
end $$;

revoke all on function public.mcp_commander_headless_pair_approve(uuid,uuid,uuid,text,text,uuid,text,text,text)
  from public,anon,authenticated;
grant execute on function public.mcp_commander_headless_pair_approve(uuid,uuid,uuid,text,text,uuid,text,text,text)
  to service_role;

create or replace function public.mcp_commander_native_device_identity(p_access_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials; result jsonb;
begin
  select * into c from centraldark_private.commander_device_credentials
    where access_digest=p_access_digest and access_expires_at>now();
  if not found then return null; end if;
  perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,false);
  result := jsonb_build_object('device_id',c.device_id,'user_id',c.user_id,'session_id',c.session_id,'owner_binding','matched');
  if c.commander_executor_kind is not null then
    result := result || jsonb_build_object('executor_kind',c.commander_executor_kind);
  end if;
  return result;
end $$;

create function public.mcp_commander_device_executor_kind(p_user uuid,p_device uuid)
returns text language sql stable security definer set search_path='' as $$
  select c.commander_executor_kind from centraldark_private.commander_device_credentials c
    where c.user_id=p_user and c.device_id=p_device
$$;
revoke all on function public.mcp_commander_device_executor_kind(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mcp_commander_device_executor_kind(uuid,uuid) to service_role;

commit;
