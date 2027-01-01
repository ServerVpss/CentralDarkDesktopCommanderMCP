-- Account-owned catalog receipt projection; no tool execution or new table.
begin;
-- Pure typed historical return validator: no payload leaves DB. Generic text and
-- visual results are intentionally not success (the runtime projector owns them).
create function centraldark_private.commander_catalog_typed_return(p_tool text,p_result jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $typed$
declare item jsonb; body jsonb; k text; v jsonb; txt text;
begin
 if p_tool not in ('get_config','list_processes') or jsonb_typeof(p_result) is distinct from 'object'
    or p_result->'isError'='true'::jsonb or jsonb_typeof(p_result->'content') is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_result->'content')<>1 then return false; end if;
 item:=p_result->'content'->0;
 if jsonb_typeof(item) is distinct from 'object' or item->>'type' is distinct from 'text'
   or jsonb_typeof(item->'text') is distinct from 'string' then return false;end if;
 txt:=item->>'text';
 if octet_length(txt)>524288 then return false;end if;
 if p_tool='get_config' then
  -- Strict subset of existing projector: both expected integer limits, no other keys.
  begin body:=txt::jsonb;exception when invalid_text_representation or numeric_value_out_of_range then return false;end;
  if jsonb_typeof(body) is distinct from 'object' or not(body ?& array['fileReadLineLimit','fileWriteLineLimit'])
   or body-array['fileReadLineLimit','fileWriteLineLimit'] is distinct from '{}'::jsonb then return false;end if;
  for k,v in select key,value from jsonb_each(body) loop
   if jsonb_typeof(v) is distinct from 'number' or v::text !~ '^[1-9][0-9]{0,15}$' then return false;end if;
   if (v::text)::numeric>9007199254740991 then return false;end if;
  end loop;
  return true;
 end if;
 -- Existing projectProcesses grammar, strict subset requiring at least one
 -- actual matching row. Empty results and malformed-only output remain unknown.
 return exists(select 1 from regexp_split_to_table(txt,E'\\r?\\n') line
 where line ~* '^PID: [0-9]{1,10}, Command: .+, CPU: (n/a|[0-9]{1,5}(\.[0-9]{1,3})?%?), Memory: ([0-9]{1,12}([.,][0-9]{1,3})*([[:space:]]?[KMGTP]%?)?|n/a|)$');
end $typed$;
revoke all on function centraldark_private.commander_catalog_typed_return(text,jsonb) from public,anon,authenticated,service_role;

-- Technical policy/grants/receipts are deliberately not directly readable by
-- service_role. One private definer performs an exact account/session check and
-- returns ONLY bounded status/descriptor metadata. No lock or mutation.
create function centraldark_private.commander_account_catalog_private(p_user uuid,p_session uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $catalog$
declare identity jsonb; observed timestamptz:=statement_timestamp(); device_count integer; policy_count integer; receipt_count integer; payload jsonb;
begin
 if current_setting('role',true) is distinct from 'service_role' or auth.uid() is not null or p_user is null or p_session is null then
  raise exception 'commander_catalog_unauthorized' using errcode='42501';end if;
 identity:=public.mcp_validate_session_binding(p_user,p_session);
 if identity->'valid' is distinct from 'true'::jsonb or identity->>'user_id' is distinct from p_user::text
 or identity->>'session_id' is distinct from p_session::text or coalesce(identity->>'role','') not in ('admin','moderator','user') then
  raise exception 'commander_catalog_unauthorized' using errcode='42501';end if;
 select count(*) into device_count from (select 1 from public.mcp_devices where user_id=p_user and revoked_at is null and bound_session_id is not null limit 201) d;
 select count(*) into policy_count from centraldark_private.commander_tool_policy;
 if device_count>200 or policy_count<>31 then raise exception 'commander_catalog_unavailable' using errcode='22023';end if;
 with devices as materialized (
  select d.id,d.device_name,d.bound_session_id,d.status,d.last_seen,d.binding_mode,d.grant_expires_at,
  case when d.status='offline' or (d.binding_mode='lease' and d.grant_expires_at<=observed)
     or (d.last_seen is not null and d.last_seen<=observed-interval '15 minutes') then 'offline'
   when d.status='online' and d.last_seen<=observed and d.last_seen>observed-interval '15 minutes'
     and ((d.binding_mode='persistent' and d.grant_expires_at is null) or (d.binding_mode='lease' and d.grant_expires_at>observed))
     and (public.mcp_validate_session_binding(d.user_id,d.bound_session_id)->'valid')='true'::jsonb then 'online'
   else 'unknown' end as presence
  from public.mcp_devices d where d.user_id=p_user and d.revoked_at is null and d.bound_session_id is not null
 ), owner_grants as materialized (
  select g.id,g.user_id,g.device_id,g.session_id,g.client_id,g.grant_mode,g.revoked_at,g.expires_at,g.upstream_client_id
  from centraldark_private.commander_mcp_grants g join devices d on d.id=g.device_id
  where g.user_id=p_user and g.scope='mcp.tools' and g.client_id='https://chatgpt.com/oauth/client.json'
    and g.resource='https://mcp.centralldark.com/api/mcp' and g.code_used_at is not null
 ), exact_grants as materialized (
  select g.*,t.id tool_grant_id,t.tool_name,t.policy_digest,t.revoked_at tool_revoked_at,
    t.authorized_roots,t.constraints,s.native_session_id,pol.schema_digest,pol.effect,pol.guard,pol.requires_roots
  from owner_grants g
  join centraldark_private.commander_tool_grants t on t.oauth_grant_id=g.id and t.user_id=g.user_id and t.device_id=g.device_id and t.client_id=g.client_id
  join centraldark_private.commander_toolsets s on s.oauth_grant_id=g.id and s.user_id=g.user_id and s.device_id=g.device_id and s.client_id=g.client_id and s.decision='approved' and t.tool_name=any(s.tool_names)
  join centraldark_private.commander_tool_policy pol on pol.tool_name=t.tool_name
  where exists(select 1 from jsonb_array_elements(s.policies) p where p->>'tool'=t.tool_name and p->>'policy_digest'=t.policy_digest and p->>'schema_digest'=pol.schema_digest and p->>'guard'=pol.guard)
 ), attached as materialized (
  -- A current attached, unrevoked consent is not live readiness. Access-token
  -- expiry alone does not revoke a persistent consent. Keep authenticated
  -- execution proof as separate future backend-owned verification.
  select distinct g.device_id,g.tool_name
  from exact_grants g join devices d on d.id=g.device_id
  where g.revoked_at is null and g.tool_revoked_at is null and g.native_session_id=d.bound_session_id
   and ((g.grant_mode='session' and d.binding_mode='persistent') or (g.grant_mode='lease' and g.expires_at>observed))
   and (public.mcp_validate_session_binding(g.user_id,g.session_id)->'valid')='true'::jsonb
   and centraldark_private.commander_boundary_valid(g.authorized_roots,g.constraints,g.requires_roots)
 ), history_ids as materialized (
  select r.id from exact_grants g join centraldark_private.commander_tool_reservations r on r.oauth_grant_id=g.id and r.tool_grant_id=g.tool_grant_id and r.user_id=g.user_id and r.device_id=g.device_id and r.tool_name=g.tool_name and r.policy_digest=g.policy_digest
  limit 20001
 ), evidence as materialized (
  -- Owner->OAuth grant prefix indexes and exact call PK; one pass across
  -- existing history, not a per-device/per-tool full scan.
  select g.device_id,g.tool_name,r.id,
   case when c.id is not null then c.status when r.decision in ('pending','denied','cancelled') then r.decision else null end last_status,
   coalesce(c.completed_at,r.cancelled_at,c.claimed_at,r.decided_at,r.created_at) receipt_at,
   case when c.status='completed' and c.claimed_at is not null and c.completed_at is not null and c.completed_at<=observed and c.result is not null
    then centraldark_private.commander_catalog_typed_return(g.tool_name,c.result) else false end typed_success
  from exact_grants g
  join centraldark_private.commander_tool_reservations r on r.oauth_grant_id=g.id and r.tool_grant_id=g.tool_grant_id and r.user_id=g.user_id and r.device_id=g.device_id and r.tool_name=g.tool_name and r.policy_digest=g.policy_digest
  join history_ids h on h.id=r.id
  left join public.mcp_remote_calls c on r.decision='approved' and c.id=r.call_id and c.user_id=r.user_id and c.device_id=r.device_id
    and c.tool_name=r.tool_name and c.tool_args=r.args and c.request_session_id=g.session_id
    and c.metadata->>'commander_authorization_version'='remote-tool-v1' and c.metadata->>'reservation_id'=r.id::text
    and c.metadata->>'oauth_grant_id'=g.id::text and c.metadata->>'tool_grant_id'=g.tool_grant_id::text
    and c.metadata->>'args_digest'=r.args_digest and c.metadata->>'policy_digest'=r.policy_digest
  where (r.call_id is null and r.decision in ('pending','denied','cancelled')) or c.id is not null
 ), latest as (
  select distinct on (device_id,tool_name) device_id,tool_name,last_status,receipt_at,typed_success
  from evidence where receipt_at<=observed and last_status is not null order by device_id,tool_name,receipt_at desc,id desc
 ), successes as (
  select device_id,tool_name,max(receipt_at) last_success_at from evidence
  where typed_success and receipt_at<=observed group by device_id,tool_name
 ), per_device as (
  select d.id,d.device_name,d.presence,jsonb_agg(jsonb_build_object(
    'name',p.tool_name,'effect',p.effect,'guard',p.guard,'schema_digest',p.schema_digest,
    'availability',case when a.tool_name is null then 'not_granted' when d.presence='offline' then 'not_ready' else 'unknown' end,
    'verification',case when l.last_status is null then 'untested' when l.typed_success then 'confirmed'
      when l.last_status='failed' then 'failed' else 'unknown' end,
    'receipt_at',l.receipt_at,'last_success_at',s.last_success_at,'last_status',l.last_status,
    'failure_class',case when l.last_status='timed_out' then 'timeout' when l.last_status='denied' then 'authorization'
      when l.last_status='cancelled' then 'cancelled' when l.last_status='failed' then 'unknown' else 'none' end
   ) order by p.tool_name) tools
  from devices d cross join centraldark_private.commander_tool_policy p
  left join attached a on a.device_id=d.id and a.tool_name=p.tool_name
  left join latest l on l.device_id=d.id and l.tool_name=p.tool_name
  left join successes s on s.device_id=d.id and s.tool_name=p.tool_name
  group by d.id,d.device_name,d.presence
 )
 select coalesce(jsonb_agg(jsonb_build_object('device_id',id,'device_name',left(device_name,160),'presence',presence,'tools',tools) order by id),'[]'::jsonb),(select count(*) from history_ids) into payload,receipt_count from per_device;
 if receipt_count>20000 then raise exception 'commander_catalog_history_bound' using errcode='22023';end if;
 return jsonb_build_object('ok',true,'user_id',p_user::text,'session_id',p_session::text,'as_of',observed,'devices',payload);
end $catalog$;
revoke all on function centraldark_private.commander_account_catalog_private(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function centraldark_private.commander_account_catalog_private(uuid,uuid) to service_role;
create function public.mcp_commander_account_catalog(p_user uuid,p_session uuid)
returns jsonb language sql stable security invoker set search_path='' as $account$
 select centraldark_private.commander_account_catalog_private(p_user,p_session)
$account$;
revoke all on function public.mcp_commander_account_catalog(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_account_catalog(uuid,uuid) to service_role;
commit;

