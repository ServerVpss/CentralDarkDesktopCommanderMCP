-- Optional typed native outcome receipt v2; preserve current exact terminal CAS.
-- No schema tables, grants, roles or execution authorization changes.
begin;
do $guard$
begin
 if md5(pg_get_functiondef('centraldark_private.commander_native_receipt_valid(jsonb,text)'::regprocedure)) is distinct from 'af4f17c23c75afcead62a5ff7b1782fc'
 or md5(pg_get_functiondef('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text)'::regprocedure)) is distinct from 'c27d8f1a0e7d3508e6e754e96d6ad475'
 or md5(pg_get_functiondef('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)'::regprocedure)) is distinct from 'e2bd4d2b81c0cef0c4a1a5349085202d'
 or md5(pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure)) is distinct from '7405d07e053eedde4260ad8c1fe5a848'
 or md5(pg_get_functiondef('public.mcp_commander_tool_result(text,uuid)'::regprocedure)) is distinct from '1ef3e7580d1d4aae9598e11a48e8277d'
 or md5(pg_get_functiondef('public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure)) is distinct from 'f8abdc2086b06a700f70fa8f43229593'
 or md5(pg_get_functiondef('centraldark_private.commander_account_catalog_private(uuid,uuid)'::regprocedure)) is distinct from 'f0eeeb38de16d662fceece37c84c0d05'
 or md5(pg_get_functiondef('centraldark_private.commander_catalog_typed_return(text,jsonb)'::regprocedure)) is distinct from 'cd3a0c2efec6ea953f843aed15d50eab'
 or md5(pg_get_functiondef('public.mcp_commander_account_catalog(uuid,uuid)'::regprocedure)) is distinct from 'f252d913c6ed608d4293784bd5582987'
 then raise exception 'Commander native typed receipt baseline drift';end if;
end $guard$;

create or replace function centraldark_private.commander_native_receipt_valid(p_receipt jsonb,p_terminal text)
returns boolean language sql immutable set search_path='' as $shape$
 select case
  when jsonb_typeof(p_receipt) is distinct from 'object' then false
  when p_terminal is null or p_terminal not in ('completed','failed') or jsonb_typeof(p_receipt->'version') is distinct from 'string'
   or jsonb_typeof(p_receipt->'terminal') is distinct from 'string' or p_receipt->>'terminal' is distinct from p_terminal then false
  when p_receipt->>'version'='native_dispatch_v1' then
    case when not (p_receipt ?& array['version','native_dispatch_elapsed_ms','terminal'])
      or p_receipt-array['version','native_dispatch_elapsed_ms','terminal'] is distinct from '{}'::jsonb
      or jsonb_typeof(p_receipt->'native_dispatch_elapsed_ms') is distinct from 'number'
      or coalesce(p_receipt->>'native_dispatch_elapsed_ms','') !~ '^[0-9]{1,5}$' then false
      else (p_receipt->>'native_dispatch_elapsed_ms')::integer<=45000 end
  when p_receipt->>'version'='native_dispatch_v2' then
    case when not (p_receipt ?& array['version','native_dispatch_elapsed_ms','terminal','outcome'])
      or p_receipt-array['version','native_dispatch_elapsed_ms','terminal','outcome'] is distinct from '{}'::jsonb
      or jsonb_typeof(p_receipt->'outcome') is distinct from 'string'
      or (p_terminal='completed' and p_receipt->>'outcome' not in ('verified_result','unverified_result'))
      or (p_terminal='failed' and p_receipt->>'outcome' not in ('input_rejected','target_unavailable','authorization_rejected','platform_unsupported','device_unavailable','transport_uncertain','tool_internal_failure','unclassified_failure','local_policy_rejected','os_permission_denied')) then false
      when p_receipt->'native_dispatch_elapsed_ms'='null'::jsonb then true
      when jsonb_typeof(p_receipt->'native_dispatch_elapsed_ms') is distinct from 'number' or coalesce(p_receipt->>'native_dispatch_elapsed_ms','') !~ '^[0-9]{1,5}$' then false
      else (p_receipt->>'native_dispatch_elapsed_ms')::integer<=45000 end
  else false
 end
$shape$;

-- Retain EXACT source bodies except the narrow validated receipt deltas.
-- A source drift aborts. No API signature, lock, CAS, identity or retry changes.
do $patch$
declare fn text; amended text; old text; new text;
begin
 select pg_get_functiondef('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)'::regprocedure) into fn;
 old:=$old$ then raise exception 'Invalid native dispatch metadata' using errcode='22023'; end if;$old$;
 new:=$new$ then raise exception 'Invalid native dispatch metadata' using errcode='22023'; end if;
 if p_native_receipt->>'version'='native_dispatch_v2' and p_native_receipt->>'outcome'='verified_result'
  and (jsonb_typeof(p_result) is distinct from 'object' or p_result->'isError'='true'::jsonb) then
   raise exception 'Verified native result contradicts terminal payload' using errcode='22023';end if;$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander finish patch anchor drift';end if;
 execute amended;
 select pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure) into fn;
 old:=$old$'native_receipt',case when centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status) then c.metadata->'native_receipt' else null end$old$;
 -- Wire-compatible timing-only v1 projection; original storage remains v2,
 -- no manufactured zero when timing is unknown and no outcome in legacy API.
 new:=$new$'native_receipt',case when centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status) then
    case when c.metadata->'native_receipt'->>'version'='native_dispatch_v1' then c.metadata->'native_receipt'
      when jsonb_typeof(c.metadata->'native_receipt'->'native_dispatch_elapsed_ms')='number' then
        jsonb_build_object('version','native_dispatch_v1','native_dispatch_elapsed_ms',c.metadata->'native_receipt'->'native_dispatch_elapsed_ms','terminal',c.status)
      else null end else null end$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander library patch anchor drift';end if;
 execute amended;

 select pg_get_functiondef('centraldark_private.commander_account_catalog_private(uuid,uuid)'::regprocedure) into fn;
 old:=$old$   case when c.status='completed' and c.claimed_at is not null and c.completed_at is not null and c.completed_at<=observed and c.result is not null
    then centraldark_private.commander_catalog_typed_return(g.tool_name,c.result) else false end typed_success$old$;
 new:=$new$   case when centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status) and c.metadata->'native_receipt'->>'version'='native_dispatch_v2' then c.metadata->'native_receipt'->>'outcome' else null end last_outcome,
   case when c.status='completed' and c.claimed_at is not null and c.completed_at is not null and c.completed_at<=observed and c.result is not null
    and (not(c.metadata ? 'native_receipt') or (centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status)
      and (c.metadata->'native_receipt'->>'version'='native_dispatch_v1' or c.metadata->'native_receipt'->>'outcome'='verified_result')))
    then centraldark_private.commander_catalog_typed_return(g.tool_name,c.result) else false end typed_success$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander catalog evidence patch anchor drift';end if;
 fn:=amended;
 old:=$old$ ), latest as (
  select distinct on (device_id,tool_name) device_id,tool_name,last_status,receipt_at,typed_success
  from evidence where receipt_at<=observed and last_status is not null order by device_id,tool_name,receipt_at desc,id desc
 ), successes as (
  select device_id,tool_name,max(receipt_at) last_success_at from evidence
  where typed_success and receipt_at<=observed group by device_id,tool_name
 )$old$;
 new:=$new$ ), conflicts as (
  select device_id,tool_name,receipt_at from evidence where receipt_at<=observed and last_status is not null
  group by device_id,tool_name,receipt_at
  having count(distinct jsonb_build_array(last_status,typed_success,last_outcome))>1
 ), latest as (
  select distinct on (e.device_id,e.tool_name) e.device_id,e.tool_name,
    case when f.device_id is not null then null else e.last_status end last_status,
    e.receipt_at,case when f.device_id is not null then false else e.typed_success end typed_success,
    case when f.device_id is not null then null else e.last_outcome end last_outcome
  from evidence e left join conflicts f using(device_id,tool_name,receipt_at)
  where e.receipt_at<=observed and e.last_status is not null order by e.device_id,e.tool_name,e.receipt_at desc,e.id desc
 ), successes as (
  select e.device_id,e.tool_name,max(e.receipt_at) last_success_at from evidence e left join conflicts f using(device_id,tool_name,receipt_at)
  where e.typed_success and e.receipt_at<=observed and f.device_id is null group by e.device_id,e.tool_name
 )$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander catalog conflict patch anchor drift';end if;
 fn:=amended;
 old:=$old$    'verification',case when l.last_status is null then 'untested' when l.typed_success then 'confirmed'
      when l.last_status='failed' then 'failed' else 'unknown' end,
    'receipt_at',l.receipt_at,'last_success_at',s.last_success_at,'last_status',l.last_status,
    'failure_class',case when l.last_status='timed_out' then 'timeout' when l.last_status='denied' then 'authorization'
      when l.last_status='cancelled' then 'cancelled' when l.last_status='failed' then 'unknown' else 'none' end$old$;
 new:=$new$    'verification',case when l.receipt_at is null then 'untested' when l.typed_success then 'confirmed'
      when l.last_status='failed' then 'failed' else 'unknown' end,
    'receipt_at',l.receipt_at,'last_success_at',s.last_success_at,'last_status',l.last_status,'last_outcome',l.last_outcome,
    'failure_class',case when l.last_status='timed_out' then 'timeout' when l.last_status='denied' or l.last_outcome='authorization_rejected' then 'authorization'
      when l.last_status='cancelled' then 'cancelled' when l.last_status='failed' or (l.receipt_at is not null and l.last_status is null) then 'unknown' else 'none' end$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander catalog output patch anchor drift';end if;
 execute amended;
 -- Server-private in-flight receipt projection only on the existing fully
 -- verified call branch. Legacy result/error fields and pending branch remain
 -- unchanged. Outcome may be NULL; never infer an OS failure from a string.
 select pg_get_functiondef('public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure) into fn;
 old:=$old$'error_message',c.error_message,'timeout_at',c.timeout_at);$old$;
 new:=$new$'error_message',c.error_message,'timeout_at',c.timeout_at,
  'native_outcome',case when centraldark_private.commander_native_receipt_valid(c.metadata->'native_receipt',c.status)
   and c.metadata->'native_receipt'->>'version'='native_dispatch_v2' then c.metadata->'native_receipt'->>'outcome' else null end);$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander inflight outcome patch anchor drift';end if;
 execute amended;

end $patch$;
-- Existing ACLs and public signatures remain exact after CREATE OR REPLACE.
do $post$
begin
 if md5(pg_get_functiondef('public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text)'::regprocedure)) is distinct from 'c27d8f1a0e7d3508e6e754e96d6ad475'
 or md5(pg_get_functiondef('public.mcp_commander_tool_result(text,uuid)'::regprocedure)) is distinct from '1ef3e7580d1d4aae9598e11a48e8277d'
 or md5(pg_get_functiondef('public.mcp_commander_account_catalog(uuid,uuid)'::regprocedure)) is distinct from 'f252d913c6ed608d4293784bd5582987'
 or has_function_privilege('anon','public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)','EXECUTE')
 or not has_function_privilege('service_role','public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text,jsonb)','EXECUTE')
 or has_function_privilege('service_role','centraldark_private.commander_native_receipt_valid(jsonb,text)','EXECUTE')
 or has_function_privilege('anon','public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)','EXECUTE')
 or has_function_privilege('authenticated','public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)','EXECUTE')
 or not has_function_privilege('service_role','public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)','EXECUTE')
 then raise exception 'Commander native typed receipt compatibility drift';end if;
end $post$;
commit;

