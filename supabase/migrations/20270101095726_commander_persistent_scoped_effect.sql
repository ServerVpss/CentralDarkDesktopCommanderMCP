-- Optional owner-selected persistent scoped effect policy; legacy per-call and signal modes unchanged.
-- No tables, grants, device identities or existing consent rows modified.
begin;
do $guard$
begin
 if coalesce(md5(pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure)),'') not in ('2ba0ed7e8d53851741c12b5b54f828cc','6ad486758a0cf93e1847e81428acca5e')
 or md5(pg_get_functiondef('public.mcp_commander_tool_preflight(text,uuid)'::regprocedure)) is distinct from 'ed964ce157bad2f6ae3b7fc1ef6286fb'
 or md5(pg_get_functiondef('public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure)) is distinct from '5cdb1eb45874c3e77f536c764c8ba6a8'
 or md5(pg_get_functiondef('public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure)) is distinct from '0026215385608eb62c1af07609e72acd'
 or md5(pg_get_functiondef('centraldark_private.commander_tool_native_context(text,uuid)'::regprocedure)) is distinct from 'a832591cb65e461d8a5f0ca457c17902'
 or md5(pg_get_functiondef('centraldark_private.commander_roots_valid(text[])'::regprocedure)) is distinct from '75bc4e50884a81f92c9737837f5c6feb'
 or md5(pg_get_functiondef('centraldark_private.commander_boundary_valid(text[],jsonb,boolean)'::regprocedure)) is distinct from 'dbe237db8a0d7cf8a35b243f8ded0c9f'
 then raise exception 'Scoped effect baseline changed';end if;
end $guard$;

create function centraldark_private.commander_scoped_effect_policy_valid(p_tool text,p_roots text[],p_constraints jsonb)
returns boolean language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p_constraints) is distinct from 'object' then false else coalesce(p_constraints ?& array['access_boundary','native_policy_digest','confirmation_mode','scope_digest']
 and p_constraints-array['access_boundary','native_policy_digest','confirmation_mode','scope_digest']='{}'::jsonb
 and jsonb_typeof(p_constraints->'access_boundary')='string'
 and jsonb_typeof(p_constraints->'native_policy_digest')='string'
 and p_constraints->>'native_policy_digest' ~ '^[a-f0-9]{64}$'
 and jsonb_typeof(p_constraints->'scope_digest')='string'
 and p_constraints->>'scope_digest' ~ '^[a-f0-9]{64}$'
 and p_constraints->>'confirmation_mode'='persistent_scoped_effect_v1'
 and centraldark_private.commander_roots_valid(p_roots)
 and case when p_tool in ('write_file','edit_block') then
    p_constraints->>'access_boundary'='confined_roots'
    and cardinality(p_roots) between 1 and 8
    and (select count(distinct root) from unnest(p_roots) root)=cardinality(p_roots)
    and not exists(select 1 from unnest(p_roots) root where root !~ '^/[^/]+(/[^/]+)*$' or root ~ '(^|/)[.]{1,2}($|/)' or position(chr(92) in root)>0)
  when p_tool='start_process' then
    p_constraints->>'access_boundary'='native_local_machine' and cardinality(p_roots)=0
  else false end,false) end
$$;

-- This is not a filesystem or command executor. It rejects structurally out-of-
-- scope absolute paths and traversal; the authenticated native guard additionally
-- resolves the path, checks symlinks and current UID/config/digest, or validates
-- the exact locally approved literal command rule. Relative paths must be
-- proved by the native guard against the same explicit roots.
create function centraldark_private.commander_scoped_effect_args_valid(p_tool text,p_roots text[],p_args jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare path text; command text; executable text; field text;
begin
 if jsonb_typeof(p_args) is distinct from 'object' then return false;end if;
 if p_tool in ('write_file','edit_block') then
  field:=case when p_tool='write_file' then 'path' else 'file_path' end;
  if jsonb_typeof(p_args->field) is distinct from 'string' then return false;end if;
  path:=p_args->>field;
  if path='' or char_length(path)>4096 or path ~ '[[:cntrl:]]' or path ~ '(^|/)[.][.]($|/)' or position(chr(92) in path)>0 or position('//' in path)>0 then return false;end if;
  if starts_with(path,'/') then
   return exists(select 1 from unnest(p_roots) root where path=root or starts_with(path,root||'/'));
  end if;
  return true;
 elsif p_tool='start_process' then
  if jsonb_typeof(p_args->'command') is distinct from 'string' then return false;end if;
  command:=p_args->>'command';
  executable:=split_part(command,' ',1);
  return char_length(command)<=4096 and command ~ '^/[A-Za-z0-9_./:@%+=,-]+( [A-Za-z0-9_./:@%+=,-]+){0,16}$'
    and executable !~ '(^|/)[.]{1,2}($|/)' and position('//' in executable)=0 and right(executable,1)<>'/'
    and (not(p_args ? 'shell') or p_args->>'shell'='/bin/sh');
 end if;
 return false;
end $$;

-- Reuse the existing exact persistent grants, not a second authority table.
-- The caller is an existing service-only SECURITY DEFINER RPC whose
-- commander_tool_native_context already authenticates owner/device/session,
-- active OAuth grant, reservation, policy/args digest, deadline and revocation.
create function centraldark_private.commander_scoped_effect_authority(r centraldark_private.commander_tool_reservations,p_check_args boolean)
returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from centraldark_private.commander_tool_grants t
  join centraldark_private.commander_mcp_grants g on g.id=t.oauth_grant_id
  join centraldark_private.commander_toolsets s on s.oauth_grant_id=g.id
  join centraldark_private.commander_device_credentials dc on dc.device_id=t.device_id
  join centraldark_private.commander_tool_policy pol on pol.tool_name=t.tool_name
  where t.id=r.tool_grant_id and g.id=r.oauth_grant_id and t.user_id=r.user_id and t.device_id=r.device_id
   and t.tool_name=r.tool_name and t.policy_digest=r.policy_digest and t.revoked_at is null
   and t.owner_consent_at is not null and t.native_consent_at is not null
   and pol.effect<>'read'
   and centraldark_private.commander_scoped_effect_policy_valid(t.tool_name,t.authorized_roots,t.constraints)
   and (not p_check_args or centraldark_private.commander_scoped_effect_args_valid(r.tool_name,t.authorized_roots,r.args))
   and g.user_id=t.user_id and g.device_id=t.device_id and g.client_id=t.client_id
   and g.scope='mcp.tools' and g.code_used_at is not null and g.access_expires_at>now()
   and g.grant_mode='session' and g.expires_at is null and g.revoked_at is null
   and s.user_id=t.user_id and s.device_id=t.device_id and s.client_id=t.client_id
   and s.request_session_id=g.session_id and s.upstream_client_id=g.upstream_client_id and s.resource=g.resource
   and dc.user_id=t.user_id and dc.session_id=s.native_session_id and dc.commander_executor_kind='linux-headless'
   and s.duration='persistent' and s.decision='approved' and r.tool_name=any(s.tool_names)
   and exists(select 1 from jsonb_array_elements(s.policies) p where p->>'tool'=r.tool_name and p->>'policy_digest'=r.policy_digest
    and p->'constraints'=t.constraints and p->'authorized_roots'=to_jsonb(t.authorized_roots)
    and p->>'schema_digest'=pol.schema_digest and p->>'guard'=pol.guard and p->'requires_confirmation'='false'::jsonb)
   and t.policy_digest=centraldark_private.commander_args_digest(jsonb_build_object('tool',t.tool_name,'schema_digest',pol.schema_digest,'guard',pol.guard,'authorized_roots',t.authorized_roots,'constraints',t.constraints)))
$$;
revoke all on function centraldark_private.commander_scoped_effect_policy_valid(text,text[],jsonb),centraldark_private.commander_scoped_effect_args_valid(text,text[],jsonb),centraldark_private.commander_scoped_effect_authority(centraldark_private.commander_tool_reservations,boolean) from public,anon,authenticated,service_role;

do $patch$
declare fn text; old text; new text; amended text;
begin
 select pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure) into fn;
 old:=$old$  roots:=array(select jsonb_array_elements_text(item->'authorized_roots'));$old$;
 new:=$new$  roots:=array(select jsonb_array_elements_text(item->'authorized_roots'));
  if (item->'constraints' ? 'scope_digest' or item->'constraints'->>'confirmation_mode'='persistent_scoped_effect_v1')
   and (p_duration is distinct from 'persistent'
    or not centraldark_private.commander_scoped_effect_policy_valid(pol.tool_name,roots,item->'constraints')
    or not exists(select 1 from centraldark_private.commander_device_credentials dc where dc.device_id=d.id and dc.user_id=p_user
        and dc.session_id=d.bound_session_id and dc.commander_executor_kind='linux-headless'))
  then raise exception 'Explicit owner-scoped persistent effect policy required' using errcode='42501';end if;$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'prepare anchor';end if;fn:=amended;
 old:=$old$'requires_confirmation',pol.effect<>'read'$old$;
 new:=$new$'requires_confirmation',pol.effect<>'read' and not centraldark_private.commander_scoped_effect_policy_valid(pol.tool_name,roots,item->'constraints')$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'prepare confirmation anchor';end if;execute amended;

 select pg_get_functiondef('public.mcp_commander_tool_preflight(text,uuid)'::regprocedure) into fn;
 old:=$old$'requires_confirmation',(p.effect<>'read')$old$;
 new:=$new$'requires_confirmation',(p.effect<>'read' and not centraldark_private.commander_scoped_effect_authority(r,false))$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'preflight anchor';end if;execute amended;

 select pg_get_functiondef('public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure) into fn;
 old:=$old$persistent_signal boolean;$old$;new:=$new$persistent_signal boolean; persistent_scoped boolean; scoped_mode boolean;$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'decide declare anchor';end if;fn:=amended;
 old:=$old$ if p_args_digest is distinct from r.args_digest$old$;
 new:=$new$ persistent_scoped:=centraldark_private.commander_scoped_effect_authority(r,true);
 scoped_mode:=exists(select 1 from centraldark_private.commander_tool_grants t where t.id=r.tool_grant_id and t.constraints->>'confirmation_mode'='persistent_scoped_effect_v1');
 if p_args_digest is distinct from r.args_digest$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'decide scope anchor';end if;fn:=amended;
 old:=$old$if p_approve and (not p_guard_ok or (pol.effect<>'read' and not p_local_confirmation and not coalesce(persistent_signal,false)))$old$;
 new:=$new$if p_approve and (not p_guard_ok or (scoped_mode and (not persistent_scoped or p_local_confirmation)) or (pol.effect<>'read' and not p_local_confirmation and not coalesce(persistent_signal,false) and not persistent_scoped))$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'decide approval anchor';end if;fn:=amended;
 old:=$old$case when persistent_signal and not p_local_confirmation then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end$old$;
 new:=$new$case when persistent_scoped and not p_local_confirmation then jsonb_build_object('authorization_source','persistent_scoped_grant') when persistent_signal and not p_local_confirmation then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'decide provenance anchor';end if;execute amended;

 select pg_get_functiondef('public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure) into fn;
 old:=$old$persistent_signal boolean;$old$;new:=$new$persistent_signal boolean; persistent_scoped boolean; scoped_mode boolean;$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'claim declare anchor';end if;fn:=amended;
 old:=$old$ if r.decision<>'approved'$old$;
 new:=$new$ persistent_scoped:=centraldark_private.commander_scoped_effect_authority(r,true);
 scoped_mode:=exists(select 1 from centraldark_private.commander_tool_grants t where t.id=r.tool_grant_id and t.constraints->>'confirmation_mode'='persistent_scoped_effect_v1');
 if r.decision<>'approved'$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'claim scope anchor';end if;fn:=amended;
 old:=$old$(pol.effect<>'read' and r.local_confirmation is distinct from true and not coalesce(persistent_signal,false))$old$;
 new:=$new$(scoped_mode and (not persistent_scoped or r.local_confirmation is distinct from false)) or (pol.effect<>'read' and r.local_confirmation is distinct from true and not coalesce(persistent_signal,false) and not persistent_scoped)$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'claim authority anchor';end if;fn:=amended;
 old:=$old$(pol.effect='read' or r.local_confirmation is true or (persistent_signal and metadata->>'authorization_source'='persistent_signal_grant'))$old$;
 new:=$new$(pol.effect='read' or (not scoped_mode and r.local_confirmation is true) or (persistent_signal and metadata->>'authorization_source'='persistent_signal_grant') or (persistent_scoped and r.local_confirmation is false and metadata->>'authorization_source'='persistent_scoped_grant'))$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'claim provenance anchor';end if;fn:=amended;
 old:=$old$case when persistent_signal and r.local_confirmation is false then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end$old$;
 new:=$new$case when persistent_scoped and r.local_confirmation is false then jsonb_build_object('authorization_source','persistent_scoped_grant') when persistent_signal and r.local_confirmation is false then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end$new$;
 amended:=replace(fn,old,new);if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'claim response anchor';end if;execute amended;
end $patch$;
do $post$
declare proc regprocedure;
begin
 foreach proc in array array['public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure,'public.mcp_commander_tool_preflight(text,uuid)'::regprocedure,'public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure,'public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure] loop
 if has_function_privilege('anon',proc,'EXECUTE') or has_function_privilege('authenticated',proc,'EXECUTE') or not has_function_privilege('service_role',proc,'EXECUTE') then raise exception 'Scoped RPC ACL drift';end if;end loop;
 foreach proc in array array['centraldark_private.commander_scoped_effect_policy_valid(text,text[],jsonb)'::regprocedure,'centraldark_private.commander_scoped_effect_args_valid(text,text[],jsonb)'::regprocedure,'centraldark_private.commander_scoped_effect_authority(centraldark_private.commander_tool_reservations,boolean)'::regprocedure] loop
 if has_function_privilege('anon',proc,'EXECUTE') or has_function_privilege('authenticated',proc,'EXECUTE') or has_function_privilege('service_role',proc,'EXECUTE') then raise exception 'Scoped private helper exposed';end if;end loop;
 if md5(pg_get_functiondef('centraldark_private.commander_tool_native_context(text,uuid)'::regprocedure)) is distinct from 'a832591cb65e461d8a5f0ca457c17902' then raise exception 'Native context changed';end if;
end $post$;
commit;
