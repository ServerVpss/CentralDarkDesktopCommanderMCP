-- Windows continuous file capabilities, selected in the existing OAuth flow.
-- New exact owner/native consents only. No UPDATE of legacy grants, no UI change,
-- no new path/command authority. The signed native motor policy and guard
-- remain mandatory for every effect; this changes repeat confirmation only.
begin;

create function centraldark_private.commander_native_file_policy_valid(p_tool text,p_roots text[],p_constraints jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(
  p_tool in ('create_directory','write_file','edit_block','move_file')
  and p_roots='{}'::text[]
  and jsonb_typeof(p_constraints)='object'
  and p_constraints->>'access_boundary'='native_local_machine'
  and p_constraints->>'confirmation_mode'='persistent_native_file_v1'
  and jsonb_typeof(p_constraints->'native_policy_digest')='string'
  and p_constraints->>'native_policy_digest' ~ '^[a-f0-9]{64}$'
  and (p_constraints-array['access_boundary','confirmation_mode','native_policy_digest'])='{}'::jsonb,
 false)
$$;

create function centraldark_private.commander_native_file_capability(p_caps jsonb,p_session uuid,p_tool text,p_roots text[],p_constraints jsonb,p_schema text,p_guard text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(
  centraldark_private.commander_native_file_policy_valid(p_tool,p_roots,p_constraints)
  and p_caps->>'runtime'='tauri-rust'
  and p_caps->'motor_handshake_verified'='true'::jsonb
  and p_caps->'tools_list_verified'='true'::jsonb
  and p_caps->'queue_consumer_ready'='true'::jsonb
  and p_caps#>>'{exact_native,protocol}'='centraldark-native-tools-v1'
  and p_caps#>'{exact_native,channel_verified}'='true'::jsonb
  and p_caps#>>'{exact_native,native_session_id}'=p_session::text
  and p_caps#>>'{exact_native,motor_manifest_sha256}'='8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35'
  and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(p_caps#>'{exact_native,policies}')='array' then p_caps#>'{exact_native,policies}' else '[]'::jsonb end) p
    where p->>'tool'=p_tool and p->>'schema_digest'=p_schema and p->>'guard'=p_guard
      and p->>'persistent_file_mode'='persistent_native_file_v1'
      and p->'authorized_roots'='[]'::jsonb
      and p->'constraints'=(p_constraints-'confirmation_mode')),
 false)
$$;

-- Service-only decide/claim already verify the live device credential, exact
-- reservation, argument digest, deadline and revocation. Recheck this distinct
-- persistent policy at both transitions, with the same current native config.
create function centraldark_private.commander_native_file_authority(r centraldark_private.commander_tool_reservations)
returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from centraldark_private.commander_tool_grants t
  join centraldark_private.commander_mcp_grants g on g.id=t.oauth_grant_id
  join centraldark_private.commander_toolsets s on s.oauth_grant_id=g.id
  join centraldark_private.commander_device_credentials dc on dc.device_id=t.device_id
  join centraldark_private.commander_tool_policy pol on pol.tool_name=t.tool_name
  join public.mcp_devices d on d.id=t.device_id and d.user_id=t.user_id
  where t.id=r.tool_grant_id and g.id=r.oauth_grant_id and t.user_id=r.user_id and t.device_id=r.device_id
   and t.tool_name=r.tool_name and t.policy_digest=r.policy_digest and t.revoked_at is null
   and t.owner_consent_at is not null and t.native_consent_at is not null and pol.effect='write'
   and g.user_id=t.user_id and g.device_id=t.device_id and g.client_id=t.client_id
   and g.scope='mcp.tools' and g.code_used_at is not null and g.access_expires_at>now()
   and g.grant_mode='session' and g.expires_at is null and g.revoked_at is null
   and s.user_id=t.user_id and s.device_id=t.device_id and s.client_id=t.client_id
   and s.request_session_id=g.session_id and s.upstream_client_id=g.upstream_client_id and s.resource=g.resource
   and dc.user_id=t.user_id and dc.session_id=s.native_session_id and dc.commander_executor_kind is distinct from 'linux-headless'
   and d.bound_session_id=s.native_session_id and d.binding_mode='persistent' and d.status='online'
   and d.revoked_at is null and d.last_seen>now()-interval '90 seconds'
   and centraldark_private.commander_native_file_capability(d.capabilities,s.native_session_id,t.tool_name,t.authorized_roots,t.constraints,pol.schema_digest,pol.guard)
   and s.duration='persistent' and s.decision='approved' and r.tool_name=any(s.tool_names)
   and exists(select 1 from jsonb_array_elements(s.policies) p where p->>'tool'=r.tool_name and p->>'policy_digest'=r.policy_digest
    and p->'constraints'=t.constraints and p->'authorized_roots'=to_jsonb(t.authorized_roots)
    and p->>'schema_digest'=pol.schema_digest and p->>'guard'=pol.guard and p->'requires_confirmation'='true'::jsonb)
   and t.policy_digest=centraldark_private.commander_args_digest(jsonb_build_object('tool',t.tool_name,'schema_digest',pol.schema_digest,'guard',pol.guard,'authorized_roots',t.authorized_roots,'constraints',t.constraints)))
$$;

revoke all on function centraldark_private.commander_native_file_policy_valid(text,text[],jsonb),
 centraldark_private.commander_native_file_capability(jsonb,uuid,text,text[],jsonb,text,text),
 centraldark_private.commander_native_file_authority(centraldark_private.commander_tool_reservations)
 from public,anon,authenticated,service_role;

do $patch$
declare fn text; old text; new text; amended text; proc regprocedure;
begin
 select pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure) into fn;
 old:=$old$  roots:=array(select jsonb_array_elements_text(item->'authorized_roots'));$old$;
 new:=$new$  roots:=array(select jsonb_array_elements_text(item->'authorized_roots'));
  if item->'constraints'->>'confirmation_mode'='persistent_native_file_v1'
   and (p_duration is distinct from 'persistent' or pol.effect is distinct from 'write'
    or not centraldark_private.commander_native_file_capability(d.capabilities,d.bound_session_id,pol.tool_name,roots,item->'constraints',pol.schema_digest,pol.guard)
    or not exists(select 1 from centraldark_private.commander_device_credentials dc where dc.device_id=d.id and dc.user_id=p_user
        and dc.session_id=d.bound_session_id and dc.commander_executor_kind is distinct from 'linux-headless'))
  then raise exception 'Exact native persistent file consent required' using errcode='42501';end if;$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'native file prepare anchor';end if;
 execute amended;

 -- Reuse the existing atomic persistent effect claim and its provenance. The
 -- preflight requires_confirmation field remains TRUE for the native child
 -- effect receipt; only the new exact consent allows no per-action UI prompt.
 foreach proc in array array[
 'public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure,
 'public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure] loop
  select pg_get_functiondef(proc) into fn;
  old:=$old$persistent_scoped:=centraldark_private.commander_scoped_effect_authority(r,true);$old$;
  new:=$new$persistent_scoped:=centraldark_private.commander_scoped_effect_authority(r,true) or centraldark_private.commander_native_file_authority(r);$new$;
  amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'native file authority anchor';end if;fn:=amended;
  old:=$old$t.constraints->>'confirmation_mode'='persistent_scoped_effect_v1');$old$;
  new:=$new$t.constraints->>'confirmation_mode' in ('persistent_scoped_effect_v1','persistent_native_file_v1'));$new$;
  amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'native file mode anchor';end if;
  execute amended;
 end loop;
end $patch$;

do $verify_acl$
declare proc regprocedure;
begin
 foreach proc in array array[
 'public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure,
 'public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure,
 'public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure] loop
  if has_function_privilege('anon',proc,'EXECUTE') or has_function_privilege('authenticated',proc,'EXECUTE') or not has_function_privilege('service_role',proc,'EXECUTE') then raise exception 'Native file RPC ACL drift';end if;
 end loop;
 foreach proc in array array[
 'centraldark_private.commander_native_file_policy_valid(text,text[],jsonb)'::regprocedure,
 'centraldark_private.commander_native_file_capability(jsonb,uuid,text,text[],jsonb,text,text)'::regprocedure,
 'centraldark_private.commander_native_file_authority(centraldark_private.commander_tool_reservations)'::regprocedure] loop
  if has_function_privilege('anon',proc,'EXECUTE') or has_function_privilege('authenticated',proc,'EXECUTE') or has_function_privilege('service_role',proc,'EXECUTE') then raise exception 'Native file private helper exposed';end if;
 end loop;
end $verify_acl$;
commit;
