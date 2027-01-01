-- Incremental C13.8: persist bounded native dispatch metrics on the existing terminal call.
-- Existing library, queue, grants, guard trigger and Realtime owner remain unchanged.
-- No ACK RTT, wall-clock assertion, payload duplication, or physical-effect inference.
begin;
do $baseline$
begin
 if md5(pg_get_functiondef('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text)'::regprocedure)) is distinct from '28964b4359521b2eea659455bce98756'
  or md5(pg_get_functiondef('centraldark_private.commander_tool_native_context(text,uuid)'::regprocedure)) is distinct from 'a832591cb65e461d8a5f0ca457c17902'
  or md5(pg_get_functiondef('public.centraldark_commander_guard_call()'::regprocedure)) is distinct from 'd232130bbb8904773dba5d58b8fac0b0'
  or (select proacl::text from pg_proc where oid='public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text)'::regprocedure) is distinct from '{postgres=X/postgres,service_role=X/postgres}'
  or not exists(select 1 from pg_trigger where tgrelid='public.mcp_remote_calls'::regclass and tgname='centraldark_commander_guard_call' and tgenabled='O' and tgtype=23 and tgfoid='public.centraldark_commander_guard_call()'::regprocedure)
  or md5(pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure)) is distinct from '86a79d711116195b66bf2ab724c63fe4'
  or to_regprocedure('centraldark_private.commander_native_receipt_valid(jsonb,text)') is not null
  or to_regprocedure('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)') is not null
  or exists(select 1 from public.mcp_remote_calls where metadata ? 'native_receipt') then
   raise exception 'Commander native receipt baseline changed';
 end if;
end $baseline$;

-- One shape validator for writer and historical projection. CASE separates type
-- and lexical checks from the cast; forged/scalar historical metadata returns false.
create function centraldark_private.commander_native_receipt_valid(p_receipt jsonb,p_terminal text)
returns boolean language sql immutable set search_path='' as $shape$
 select case
  when jsonb_typeof(p_receipt) is distinct from 'object' then false
  when p_terminal is null or p_terminal not in ('completed','failed')
   or not (p_receipt ?& array['version','native_dispatch_elapsed_ms','terminal'])
   or p_receipt-array['version','native_dispatch_elapsed_ms','terminal'] is distinct from '{}'::jsonb
   or jsonb_typeof(p_receipt->'version') is distinct from 'string' or p_receipt->>'version' is distinct from 'native_dispatch_v1'
   or jsonb_typeof(p_receipt->'terminal') is distinct from 'string' or p_receipt->>'terminal' is distinct from p_terminal
   or jsonb_typeof(p_receipt->'native_dispatch_elapsed_ms') is distinct from 'number'
   or coalesce(p_receipt->>'native_dispatch_elapsed_ms','') !~ '^[0-9]{1,5}$' then false
  else (p_receipt->>'native_dispatch_elapsed_ms')::integer<=45000
 end
$shape$;
revoke all on function centraldark_private.commander_native_receipt_valid(jsonb,text) from public,anon,authenticated,service_role;

-- Explicit seven-argument overload, no DEFAULT: SQL NULL is reserved for the
-- six-argument legacy wrapper. HTTP ingress must reject an explicit JSON null.
create function public.mcp_commander_tool_finish(p_native_digest text, p_reservation uuid, p_claim uuid, p_status text, p_result jsonb, p_error text, p_native_receipt jsonb)
returns boolean language plpgsql security definer set search_path='' as $receipt$
declare r centraldark_private.commander_tool_reservations; c public.mcp_remote_calls;
begin
 r:=centraldark_private.commander_tool_native_context(p_native_digest,p_reservation);
 if r.decision<>'approved' or r.call_id is null or p_claim is null or p_status is null or p_status not in ('completed','failed')
 or (p_status='completed' and (p_result is null or p_error is not null or octet_length(p_result::text)>524288))
 or (p_status='failed' and (p_result is not null or p_error is distinct from 'LOCAL_EXECUTION_FAILED'))
 then raise exception 'Invalid terminal receipt' using errcode='22023'; end if;
 if p_native_receipt is not null and centraldark_private.commander_native_receipt_valid(p_native_receipt,p_status) is distinct from true
 then raise exception 'Invalid native dispatch metadata' using errcode='22023'; end if;
 -- Existing exact authorized terminal CAS; only the first transition can write
 -- metrics. Terminal trigger remains the sole owner of completed_at.
 update public.mcp_remote_calls set status=p_status,result=p_result,error_message=p_error,
  metadata=case when p_native_receipt is null then metadata else metadata||jsonb_build_object('native_receipt',p_native_receipt) end
 where id=r.call_id and user_id=r.user_id and device_id=r.device_id and claim_id=p_claim and tool_args=r.args
 and metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text
 and metadata->>'args_digest'=r.args_digest and metadata->>'policy_digest'=r.policy_digest
 and not (metadata ? 'native_receipt') and status='executing' and timeout_at>now();
 if found then return true; end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=r.user_id and device_id=r.device_id and claim_id=p_claim
 and metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text;
 if not found then return false; end if;
 -- Identical lost-ACK retry only. Null legacy and measured receipts cannot
 -- overwrite or masquerade as each other. No additional event or execution.
 return c.status=p_status and c.result is not distinct from p_result and c.error_message is not distinct from p_error
 and c.metadata->'native_receipt' is not distinct from p_native_receipt;
end $receipt$;
revoke all on function public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb) to service_role;

-- Existing six-argument endpoint and ACL remain compatible; one implementation
-- owns authorization, terminal mutation and replay for both transports.
create or replace function public.mcp_commander_tool_finish(p_native_digest text, p_reservation uuid, p_claim uuid, p_status text, p_result jsonb, p_error text)
returns boolean language sql security definer set search_path='' as $legacy$
 select public.mcp_commander_tool_finish(p_native_digest,p_reservation,p_claim,p_status,p_result,p_error,null::jsonb)
$legacy$;
-- Reuse, do not replace the recorded library migration. Add only one nullable
-- metric field to each already-correlated last_recorded/last_completed receipt.
-- Missing, legacy, pending or malformed metadata is null, never an inferred time/effect.
do $library_projection$
declare fn text; anchor text; replacement text;
begin
 select pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure) into fn;
 if md5(fn) is distinct from '86a79d711116195b66bf2ab724c63fe4' then raise exception 'Commander library projection baseline changed';end if;
 anchor:=$anchor$'call_id',c.id,'status',c.status,'claimed_at',c.claimed_at,'completed_at',c.completed_at,'cancelled_at',r.cancelled_at) as receipt$anchor$;
 replacement:=$replacement$'call_id',c.id,'status',c.status,'claimed_at',c.claimed_at,'completed_at',c.completed_at,'cancelled_at',r.cancelled_at,
      'native_receipt',case when centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status) then c.metadata->'native_receipt' else null end) as receipt$replacement$;
 if position(anchor in fn)=0 or length(fn)-length(replace(fn,anchor,''))<>length(anchor) then raise exception 'Commander library projection anchor mismatch';end if;
 execute replace(fn,anchor,replacement);
end $library_projection$;
commit;
