-- C13.8 consolidated candidate: seven exact native visual capabilities.
-- Existing grants/consent are unchanged. Abort if the live C13.5 baseline differs.
begin;
do $migration$
declare fn text; prior text;
begin
 select pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure) into fn;
 if md5(fn) <> 'ab32f580dfce5ed13020d14ed86c5a62' then
   raise exception 'C13.8 baseline function changed';
 end if;
 prior := pg_get_constraintdef((select oid from pg_constraint where conrelid='centraldark_private.commander_toolsets'::regclass and conname='commander_toolsets_tool_names_check'));
 if prior is distinct from 'CHECK (((cardinality(tool_names) >= 1) AND (cardinality(tool_names) <= 24)))' then
   raise exception 'C13.8 baseline constraint changed';
 end if;
 if position('jsonb_array_length(p_policies) not between 1 and 24' in fn)=0
   or position('roots:=array(select jsonb_array_elements_text(item->''authorized_roots''));' in fn)=0 then
   raise exception 'C13.8 baseline patch anchors absent';
 end if;
 fn:=replace(fn,'jsonb_array_length(p_policies) not between 1 and 24','jsonb_array_length(p_policies) not between 1 and 31');
 fn:=replace(fn,'roots:=array(select jsonb_array_elements_text(item->''authorized_roots''));',
 'roots:=array(select jsonb_array_elements_text(item->''authorized_roots''));
  if pol.tool_name in (''list_monitors'',''list_windows'',''get_window_state'',''capture_window'',''set_halo_state'',''move_agent_cursor'',''interact_with_window'') and
   (cardinality(roots)<>0 or item->''constraints''->>''access_boundary'' is distinct from ''native_local_machine''
    or coalesce(jsonb_typeof(item->''constraints''->''native_policy_digest''),'''')<>''string''
    or coalesce(item->''constraints''->>''native_policy_digest'','''') !~ ''^[a-f0-9]{64}$''
    or exists(select 1 from jsonb_object_keys(item->''constraints'') k where k not in (''access_boundary'',''native_policy_digest'') and not (k=''confirmation_mode'' and pol.tool_name in (''set_halo_state'',''move_agent_cursor'')))
    or (pol.tool_name in (''set_halo_state'',''move_agent_cursor'') and (p_duration is distinct from ''persistent'' or item->''constraints''->>''confirmation_mode'' is distinct from ''persistent_signal_v1'')))
  then raise exception ''Native visual boundary required'' using errcode=''42501''; end if;');
 execute fn;
end $migration$;

-- Keep the existing signed policy, write effect, claim and replay contracts.
-- A new explicit signal-only consent is durable; no synthetic local click.
do $signal$
declare fn text; proof text;
begin
 proof := $proof$ persistent_signal := r.tool_name in ('set_halo_state','move_agent_cursor') and exists(
  select 1 from centraldark_private.commander_tool_grants t
  join centraldark_private.commander_mcp_grants g on g.id=t.oauth_grant_id
  join centraldark_private.commander_toolsets s on s.oauth_grant_id=g.id
  where t.id=r.tool_grant_id and g.id=r.oauth_grant_id and t.user_id=r.user_id and t.device_id=r.device_id
    and t.tool_name=r.tool_name and t.policy_digest=r.policy_digest and t.revoked_at is null
    and t.owner_consent_at is not null and t.native_consent_at is not null
    and t.authorized_roots='{}'::text[] and t.constraints->>'access_boundary'='native_local_machine'
    and t.constraints->>'confirmation_mode'='persistent_signal_v1'
    and g.grant_mode='session' and g.expires_at is null and g.revoked_at is null
    and s.user_id=t.user_id and s.device_id=t.device_id and s.client_id=t.client_id
    and s.duration='persistent' and s.decision='approved' and r.tool_name=any(s.tool_names)
    and exists(select 1 from jsonb_array_elements(s.policies) p where p->>'tool'=r.tool_name and p->>'policy_digest'=r.policy_digest and p->'constraints'=t.constraints));$proof$;
 select pg_get_functiondef('public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)'::regprocedure) into fn;
 if md5(fn)<>'e813ae05dd8c2abe1aa77ed094000ac0' then raise exception 'C13.8 decide baseline changed'; end if;
 fn:=replace(fn,'ns uuid; os uuid;','ns uuid; os uuid; persistent_signal boolean;');
 fn:=replace(fn,'select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;', 'select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;'||proof);
 fn:=replace(fn,'(pol.effect<>''read'' and not p_local_confirmation)','(pol.effect<>''read'' and not p_local_confirmation and not coalesce(persistent_signal,false))');
 fn:=replace(fn,$anchor$'policy_digest',r.policy_digest),least(r.deadline$anchor$,$replacement$'policy_digest',r.policy_digest)||case when persistent_signal and not p_local_confirmation then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end,least(r.deadline$replacement$);
 if position('persistent_signal boolean;' in fn)=0 or position('and not coalesce(persistent_signal,false)' in fn)=0 or position('persistent_signal_grant' in fn)=0 then raise exception 'C13.8 decide anchors absent'; end if;
 execute fn;
 select pg_get_functiondef('public.mcp_commander_tool_claim(text,uuid,text,text)'::regprocedure) into fn;
 if md5(fn)<>'04a0d442fc24b4548d6a708696821e41' then raise exception 'C13.8 claim baseline changed'; end if;
 fn:=replace(fn,'pol centraldark_private.commander_tool_policy;','pol centraldark_private.commander_tool_policy; persistent_signal boolean;');
 fn:=replace(fn,'select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;', 'select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;'||proof);
 fn:=replace(fn,'(pol.effect<>''read'' and r.local_confirmation is distinct from true)','(pol.effect<>''read'' and r.local_confirmation is distinct from true and not coalesce(persistent_signal,false))');
 fn:=replace(fn,$anchor$and metadata->>'args_digest'=r.args_digest and metadata->>'policy_digest'=r.policy_digest and status='pending'$anchor$,$replacement$and metadata->>'args_digest'=r.args_digest and metadata->>'policy_digest'=r.policy_digest and (pol.effect='read' or r.local_confirmation is true or (persistent_signal and metadata->>'authorization_source'='persistent_signal_grant')) and status='pending'$replacement$);
 fn:=replace(fn,$anchor$'timeout_at',c.timeout_at);$anchor$,$replacement$'timeout_at',c.timeout_at)||case when persistent_signal and r.local_confirmation is false then jsonb_build_object('authorization_source','persistent_signal_grant') else '{}'::jsonb end;$replacement$);
 if position('persistent_signal boolean;' in fn)=0 or position('and not coalesce(persistent_signal,false)' in fn)=0 or position('authorization_source' in fn)=0 then raise exception 'C13.8 claim anchors absent'; end if;
 execute fn;
end $signal$;
alter table centraldark_private.commander_toolsets drop constraint commander_toolsets_tool_names_check;
alter table centraldark_private.commander_toolsets add constraint commander_toolsets_tool_names_check check(cardinality(tool_names) between 1 and 31);
insert into centraldark_private.commander_tool_policy(tool_name,effect,guard,requires_roots,input_keys,required_keys,schema_digest)
values
 ('list_monitors','read','device-monitor-read',false,array[]::text[],array[]::text[],'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5'),
 ('list_windows','read','device-window-list',false,array['display_id']::text[],array['display_id']::text[],'34c74e8ecdc1d850222c83678432a2fe281dc9071c3c236d9496db69cd0ae02d'),
 ('get_window_state','read','window-token-state',false,array['window_token']::text[],array['window_token']::text[],'625256baf6258fc32e62a08809a48262342fcceec8f9dfe491d65a39f696d2a3'),
 ('capture_window','read','window-token-capture',false,array['window_token']::text[],array['window_token']::text[],'625256baf6258fc32e62a08809a48262342fcceec8f9dfe491d65a39f696d2a3'),
 ('set_halo_state','write','window-token-halo-lease',false,array['window_token','state']::text[],array['window_token','state']::text[],'b57dfdba4a20ad69202f4f6f29dbbde5944e8e2346c893a7edf2901a3689e558'),
 ('move_agent_cursor','write','window-token-virtual-cursor',false,array['window_token','x','y']::text[],array['window_token','x','y']::text[],'57f156ca0315688fb21efd06fd1923f63fb1611550b18db95144edaa1bfaa203'),
 ('interact_with_window','write','window-token-snapshot-effect',false,array['window_token','element_index','snapshot_id','action','value']::text[],array['window_token','element_index','snapshot_id','action']::text[],'84288d9a24e8848e0d9d65aba54d77de6aae9aed5bdb876c265698a00d1d9484');
commit;
