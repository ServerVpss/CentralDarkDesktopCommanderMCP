-- C13.3: Backend-only continuation of an already authenticated reservation after
-- OAuth access-token rotation. No old bearer is accepted, no grant or deadline is
-- extended, and no request/claim/effect is created here. The reservation's existing
-- immutable deadline was capped by the original access expiry when reserved.
create function public.mcp_commander_tool_result_inflight(
 p_reservation uuid,p_user uuid,p_session uuid,p_device uuid,p_grant uuid,p_client text,p_resource text,p_tool text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants;
declare r centraldark_private.commander_tool_reservations;
declare t centraldark_private.commander_tool_grants;
declare d public.mcp_devices;
declare c public.mcp_remote_calls;
declare binding jsonb;
begin
 -- These fields come only from the prior verified request context in the backend,
 -- not a client tool argument. Lock grant before device and reservation as in reserve.
 select * into g from centraldark_private.commander_mcp_grants where id=p_grant and user_id=p_user
  and session_id=p_session and device_id=p_device and client_id=p_client and resource=p_resource
  and scope='mcp.tools' and code_used_at is not null and access_expires_at>now() and revoked_at is null for update;
 if not found then raise exception 'In-flight grant not authorized' using errcode='42501'; end if;
 t:=centraldark_private.commander_tool_authority(g.id,p_tool);
 select * into d from public.mcp_devices where id=p_device and user_id=p_user;
 if not found then raise exception 'In-flight device not authorized' using errcode='42501'; end if;
 perform centraldark_private.commander_lock_device(p_user,p_device,d.bound_session_id,true);
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation
  and oauth_grant_id=g.id and tool_grant_id=t.id and user_id=g.user_id and device_id=g.device_id
  and tool_name=p_tool for update;
 if not found or r.deadline<=now() or r.policy_digest is distinct from t.policy_digest
  or r.args_digest is distinct from centraldark_private.commander_args_digest(r.args)
 then raise exception 'In-flight reservation not authorized or expired' using errcode='42501'; end if;
 binding:=jsonb_build_object('reservation_id',r.id,'owner_id',g.user_id,'session_id',g.session_id,
  'device_id',g.device_id,'grant_id',g.id,'client_id',g.client_id,'resource',g.resource,'tool',r.tool_name,
  'deadline',r.deadline,'policy_digest',r.policy_digest,'args_digest',r.args_digest);
 if r.call_id is null then
  if r.decision not in ('pending','denied') then raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
  return binding||jsonb_build_object('decision',r.decision);
 end if;
 if r.decision is distinct from 'approved' or r.call_id is distinct from r.id then
  raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=g.user_id and device_id=g.device_id
  and request_session_id=g.session_id and tool_name=r.tool_name and tool_args=r.args
  and metadata->>'commander_authorization_version'='remote-tool-v1'
  and metadata->>'reservation_id'=r.id::text and metadata->>'oauth_grant_id'=g.id::text
  and metadata->>'tool_grant_id'=t.id::text and metadata->>'args_digest'=r.args_digest
  and metadata->>'policy_digest'=r.policy_digest and timeout_at<=r.deadline;
 if not found then raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
 -- A completed effect must have finished within its shorter execution deadline.
 -- Reading the already terminal receipt is allowed only before original reserve deadline.
 if c.status in ('completed','failed') and (c.completed_at is null or c.completed_at>c.timeout_at)
 then raise exception 'In-flight terminal receipt outside deadline' using errcode='42501'; end if;
 return binding||jsonb_build_object('call_id',c.id,'status',c.status,'result',c.result,
  'error_message',c.error_message,'timeout_at',c.timeout_at);
end $$;
revoke all on function public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text) to service_role;
