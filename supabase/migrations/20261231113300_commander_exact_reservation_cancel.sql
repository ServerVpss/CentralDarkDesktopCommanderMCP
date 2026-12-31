-- C13.4: exact reservation cancellation before native claim only.
-- No device or OAuth grant is revoked. No native decision or approval evidence is forged.
alter table centraldark_private.commander_tool_reservations add column cancelled_at timestamptz;
alter table centraldark_private.commander_tool_reservations
 drop constraint commander_tool_reservations_decision_check,
 drop constraint commander_tool_reservations_check2,
 drop constraint commander_tool_reservations_check3,
 drop constraint commander_tool_reservations_check4,
 drop constraint commander_tool_reservations_check5;
alter table centraldark_private.commander_tool_reservations
 add constraint commander_tool_reservations_decision_check check(decision in ('pending','approved','denied','cancelled')),
 add constraint commander_tool_reservations_decision_evidence check(
  (decision='pending' and decided_at is null and native_session_id is null and local_confirmation is null)
  or (decision in ('approved','denied') and decided_at is not null and native_session_id is not null and local_confirmation is not null)
  or (decision='cancelled' and ((decided_at is null and native_session_id is null and local_confirmation is null)
       or (decided_at is not null and native_session_id is not null and local_confirmation is not null)))
 ),
 add constraint commander_tool_reservations_cancel_time check(
  (decision='cancelled')=(cancelled_at is not null) and
  (cancelled_at is null or (cancelled_at>=created_at and (decided_at is null or cancelled_at>=decided_at)))
 ),
 add constraint commander_tool_reservations_call_shape check(call_id is null or (decision in ('approved','cancelled') and call_id=id));

create function public.mcp_commander_tool_cancel_inflight(
 p_reservation uuid,p_user uuid,p_session uuid,p_device uuid,p_grant uuid,p_client text,p_resource text,p_tool text,
 p_args_digest text,p_policy_digest text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants;
declare r centraldark_private.commander_tool_reservations;
declare t centraldark_private.commander_tool_grants;
declare c public.mcp_remote_calls;
begin
 -- Cancellation is a backend-only safety action, not a new authenticated request or
 -- a receipt read. It may stop an unclaimed reservation after its original deadline,
 -- but cannot create, claim, execute, extend or disclose anything.
 select * into g from centraldark_private.commander_mcp_grants where id=p_grant and user_id=p_user
  and session_id=p_session and device_id=p_device and client_id=p_client and resource=p_resource
  and scope='mcp.tools' and code_used_at is not null and revoked_at is null for update;
 if not found then raise exception 'Cancellation grant not authorized' using errcode='42501'; end if;
 -- Same lock order as native decision and claim: grant -> device -> policy -> reservation -> call.
 t:=centraldark_private.commander_tool_authority(g.id,p_tool);
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation
  and oauth_grant_id=g.id and tool_grant_id=t.id and user_id=g.user_id and device_id=g.device_id
  and tool_name=p_tool for update;
 if not found or r.policy_digest is distinct from t.policy_digest or r.policy_digest is distinct from p_policy_digest
  or r.args_digest is distinct from p_args_digest or r.args_digest is distinct from centraldark_private.commander_args_digest(r.args)
 then raise exception 'Cancellation reservation not authorized' using errcode='42501'; end if;

 if r.decision='cancelled' then
  return jsonb_build_object('reservation_id',r.id,'decision','cancelled','status','cancelled','call_id',r.call_id,'cancelled',true);
 end if;
 if r.decision='denied' then
  return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'status','cannot_cancel','call_id',r.call_id,'cancelled',false);
 end if;
 if r.decision='pending' and r.call_id is null then
  update centraldark_private.commander_tool_reservations set decision='cancelled',cancelled_at=now() where id=r.id;
  return jsonb_build_object('reservation_id',r.id,'decision','cancelled','status','cancelled','call_id',null,'cancelled',true);
 end if;
 if r.decision is distinct from 'approved' or r.call_id is distinct from r.id then
  raise exception 'Cancellation receipt unavailable' using errcode='42501'; end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=g.user_id and device_id=g.device_id
  and request_session_id=g.session_id and tool_name=r.tool_name and tool_args=r.args
  and metadata->>'commander_authorization_version'='remote-tool-v1'
  and metadata->>'reservation_id'=r.id::text and metadata->>'oauth_grant_id'=g.id::text
  and metadata->>'tool_grant_id'=t.id::text and metadata->>'args_digest'=r.args_digest
  and metadata->>'policy_digest'=r.policy_digest and timeout_at<=r.deadline for update;
 if not found then raise exception 'Cancellation receipt unavailable' using errcode='42501'; end if;
 if c.status<>'pending' or c.claim_id is not null or c.claimed_at is not null then
  return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'status','cannot_cancel','call_id',r.call_id,
   'call_status',c.status,'cancelled',false);
 end if;
 update public.mcp_remote_calls set status='cancelled' where id=c.id and status='pending' and claim_id is null and claimed_at is null;
 if not found then raise exception 'Cancellation race' using errcode='40001';end if;
 -- Retain decided_at, native_session_id and local_confirmation exactly as the approval recorded.
 update centraldark_private.commander_tool_reservations set decision='cancelled',cancelled_at=now() where id=r.id;
 return jsonb_build_object('reservation_id',r.id,'decision','cancelled','status','cancelled','call_id',r.call_id,'cancelled',true);
end $$;
revoke all on function public.mcp_commander_tool_cancel_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_tool_cancel_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text) to service_role;

create or replace function centraldark_private.commander_tool_native_context(p_access_digest text,p_reservation uuid)
returns centraldark_private.commander_tool_reservations language plpgsql set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; t centraldark_private.commander_tool_grants; c centraldark_private.commander_device_credentials;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_access_digest and access_expires_at>now();
 if not found then raise exception 'Native device access required' using errcode='42501'; end if;
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation and user_id=c.user_id and device_id=c.device_id;
 if not found then raise exception 'Reservation not authorized' using errcode='42501'; end if;
 t:=centraldark_private.commander_tool_authority(r.oauth_grant_id,r.tool_name);
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,true);
 if not exists(select 1 from centraldark_private.commander_device_credentials where device_id=c.device_id and session_id=c.session_id and access_digest=p_access_digest and access_expires_at>now())
 then raise exception 'Native access changed' using errcode='42501'; end if;
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation for update;
 if not found or r.tool_grant_id<>t.id or r.policy_digest<>t.policy_digest or r.deadline<=now() or r.decision='cancelled'
    or r.args_digest<>centraldark_private.commander_args_digest(r.args)
 then raise exception 'Reservation policy changed or expired' using errcode='42501'; end if;
 return r;
end $$;

create or replace function public.mcp_commander_tool_result_inflight(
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
  if r.decision not in ('pending','denied','cancelled') then raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
  return binding||jsonb_build_object('decision',r.decision);
 end if;
 if r.decision not in ('approved','cancelled') or r.call_id is distinct from r.id then
  raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=g.user_id and device_id=g.device_id
  and request_session_id=g.session_id and tool_name=r.tool_name and tool_args=r.args
  and metadata->>'commander_authorization_version'='remote-tool-v1'
  and metadata->>'reservation_id'=r.id::text and metadata->>'oauth_grant_id'=g.id::text
  and metadata->>'tool_grant_id'=t.id::text and metadata->>'args_digest'=r.args_digest
  and metadata->>'policy_digest'=r.policy_digest and timeout_at<=r.deadline;
 if not found or (r.decision='cancelled' and c.status is distinct from 'cancelled') then raise exception 'In-flight receipt unavailable' using errcode='42501'; end if;
 -- A completed effect must have finished within its shorter execution deadline.
 -- Reading the already terminal receipt is allowed only before original reserve deadline.
 if c.status in ('completed','failed') and (c.completed_at is null or c.completed_at>c.timeout_at)
 then raise exception 'In-flight terminal receipt outside deadline' using errcode='42501'; end if;
 return binding||jsonb_build_object('call_id',c.id,'status',c.status,'result',c.result,
  'error_message',c.error_message,'timeout_at',c.timeout_at);
end $$;
