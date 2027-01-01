-- Owner revokes one OAuth client on one paired device; no device or other client changes.
create function public.mcp_commander_account_app_revoke(p_user uuid,p_session uuid,p_device uuid,p_client text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity jsonb; n integer;
begin
 if p_user is null or p_session is null or p_device is null or p_client is null or octet_length(p_client) not between 1 and 2048 then
  raise exception 'Explicit application and device required' using errcode='22023';
 end if;
 identity:=public.mcp_validate_session_binding(p_user,p_session);
 if identity->'valid' is distinct from 'true'::jsonb or identity->>'user_id' is distinct from p_user::text
  or identity->>'session_id' is distinct from p_session::text or coalesce(identity->>'role','') not in ('admin','moderator','user') then
  raise exception 'Account session not authorized' using errcode='42501';
 end if;
 -- Consent preparation/confirmation lock the device first; invalidate only
 -- undecided requests created before this transaction, not historical decisions.
 -- Tool execution takes grant then device, so concurrent operations may deadlock;
 -- PostgreSQL aborts one transaction and the caller must retry.
 perform 1 from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501';end if;
 delete from centraldark_private.commander_toolsets where user_id=p_user and device_id=p_device and client_id=p_client and decision='pending';
 update centraldark_private.commander_mcp_grants set revoked_at=now()
  where user_id=p_user and device_id=p_device and client_id=p_client and revoked_at is null;
 get diagnostics n = row_count;
 update centraldark_private.commander_tool_grants t set revoked_at=now()
  where t.user_id=p_user and t.device_id=p_device and t.client_id=p_client and t.revoked_at is null
   and exists(select 1 from centraldark_private.commander_mcp_grants g where g.id=t.oauth_grant_id
     and g.user_id=p_user and g.device_id=p_device and g.client_id=p_client);
 return jsonb_build_object('ok',true,'revoked_count',n);
end $$;
revoke all on function public.mcp_commander_account_app_revoke(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_account_app_revoke(uuid,uuid,uuid,text) to service_role;
