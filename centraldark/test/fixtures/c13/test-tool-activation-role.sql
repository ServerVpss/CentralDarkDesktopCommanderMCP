-- Fixture mirrors existing trusted role access to preexisting queue/session objects.
-- These GRANTs are synthetic baseline only, not part of activation migration.
grant usage on schema auth,centraldark_private to service_role;
grant select on auth.sessions to service_role;
grant select,insert,update on public.mcp_devices,public.mcp_remote_calls to service_role;

do $$
declare f record; n integer:=0; r text;
begin
 for f in select p.oid,p.proacl,p.proowner,p.prosecdef,p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where s.nspname='public' and p.proname like 'mcp_commander_tool%'
 loop
  n:=n+1;
  if not f.prosecdef or not has_function_privilege('service_role',f.oid,'EXECUTE')
    or has_function_privilege('anon',f.oid,'EXECUTE') or has_function_privilege('authenticated',f.oid,'EXECUTE')
    or exists(select 1 from aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) x where x.grantee=0 and x.privilege_type='EXECUTE')
    then raise exception 'Unexpected RPC ACL: %',f.proname;
  end if;
 end loop;
 if n<>13 then raise exception 'Unexpected RPC count %',n;end if;
 for r in select format('%I.%I',s.nspname,c.relname) from pg_class c join pg_namespace s on s.oid=c.relnamespace
 where s.nspname='centraldark_private' and c.relname in ('commander_tool_policy','commander_tool_grants','commander_tool_reservations','commander_toolsets')
 loop
  if has_table_privilege('service_role',r,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
   or has_table_privilege('anon',r,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',r,'SELECT,INSERT,UPDATE,DELETE')
  then raise exception 'Unexpected table privilege %',r;end if;
 end loop;
 if exists(select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='centraldark_private'
  and (p.proname like 'commander_tool%' or p.proname in ('commander_args_digest','commander_roots_valid','commander_boundary_valid'))
  and has_function_privilege('service_role',p.oid,'EXECUTE')) then raise exception 'Private helper exposed';end if;
 if exists(select 1 from centraldark_private.commander_toolsets) or exists(select 1 from centraldark_private.commander_tool_grants) then raise exception 'Activation minted grants';end if;
 raise notice 'ACL_MATRIX PASS: 13 security-definer RPCs service_role only, no PUBLIC/anon/authenticated, private helper/table denied, zero new grants.';
end $$;
set role anon;
do $$ begin
 begin perform public.mcp_commander_tool_list(repeat('0',64));raise exception 'anon executed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
do $$ begin
 begin perform public.mcp_commander_toolset_pending(repeat('0',64));raise exception 'authenticated executed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
declare p uuid:='60000000-0000-4000-8000-000000000001'; d uuid:='60000000-0000-4000-8000-000000000002'; g uuid:='60000000-0000-4000-8000-000000000003';
declare olddev uuid:='10000000-0000-4000-8000-000000000002';
declare v jsonb; sd text; rid uuid; ad text; pd text; claim uuid; lcall uuid; lclaim uuid;
declare cl text:='https://chatgpt.com/oauth/client.json'; resource text:='https://mcp.centralldark.com/api/mcp'; redirect text:='https://chatgpt.com/connector_platform_oauth_redirect';
declare policies jsonb:='[{"tool":"read_file","authorized_roots":[],"constraints":{"access_boundary":"native_local_machine","fixture":true}},{"tool":"write_file","authorized_roots":[],"constraints":{"access_boundary":"native_local_machine","fixture":true}}]';
begin
 if current_setting('role')<>'service_role' or current_user<>'service_role' then raise exception 'not executing as service role';end if;
 begin perform 1 from centraldark_private.commander_toolsets limit 0;raise exception 'direct table exposed';exception when insufficient_privilege then null;end;
 -- Existing path unchanged under the same trusted backend identity.
 v:=public.mcp_commander_oauth_exchange(repeat('e',64),repeat('A',43),cl,resource,redirect,repeat('f',64),repeat('0',64));
 if v->>'scope'<>'mcp.read' then raise exception 'legacy exchange denied';end if;
 lcall:=public.mcp_commander_enqueue_once(u,os,olddev,'list_processes','{}',repeat('f',64),now()+interval '30 seconds');
 lclaim:=(public.mcp_commander_claim(u,ns,olddev,lcall)->>'claim_id')::uuid;
 if lclaim is null or not public.mcp_commander_finish_once(u,ns,olddev,lcall,lclaim,'completed','{"legacy":true}',null) or public.mcp_commander_result(u,os,lcall)->>'status'<>'completed' then raise exception 'legacy service path failed';end if;
 -- Fresh pairing grants no new tools.
 perform public.mcp_commander_native_pair_start(u,ns,p,'service-role fixture',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),d,repeat('3',64),repeat('4',64));
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 if jsonb_array_length(public.mcp_commander_toolset_pending(repeat('3',64)))<>0 then raise exception 'pair created consent';end if;
 begin perform public.mcp_commander_tool_list(repeat('f',64));raise exception 'legacy scope widened';exception when insufficient_privilege then null;end;
 -- Single explicit exact-set consent.
 v:=public.mcp_commander_toolset_prepare(u,os,uc,d,g,cl,resource,redirect,'persistent',repeat('5',64),repeat('B',43),policies);
 sd:=v->>'set_digest';if v->>'decision'<>'pending' or v->>'grant_id' is not null then raise exception 'prepare created grant';end if;
 if jsonb_array_length(public.mcp_commander_toolset_pending(repeat('3',64)))<>1 then raise exception 'pending set';end if;
 v:=public.mcp_commander_toolset_preflight(repeat('3',64),g);
 if v->>'set_digest'<>sd or v->>'resource'<>resource or jsonb_array_length(v->'policies')<>2 then raise exception 'preflight incorrect';end if;
 begin perform public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,false);raise exception 'local proof bypass';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true);
 if v->>'grant_id'<>g::text or public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true)->>'grant_id'<>g::text then raise exception 'single consent/replay';end if;
 if public.mcp_commander_toolset_status(u,os,uc,g,sd)->>'decision'<>'approved' then raise exception 'browser status';end if;
 v:=public.mcp_commander_oauth_exchange(repeat('5',64),repeat('B',43),cl,resource,redirect,repeat('6',64),repeat('7',64));
 if v->>'scope'<>'mcp.tools' or jsonb_array_length(public.mcp_commander_tool_list(repeat('6',64)))<>2 then raise exception 'one exact token';end if;
 begin perform public.mcp_commander_tool_reserve(repeat('6',64),'get_config','{}',repeat('a',64),now()+interval '2 minutes');raise exception 'unselected tool accepted';exception when insufficient_privilege then null;end;
 -- Write-effect call requires proof/confirmation. No approval-bearing external token shortcut.
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'write_file','{"path":"C:/synthetic/demo.txt","content":"fixture"}',repeat('a',64),now()+interval '2 minutes');
 rid:=(v->>'reservation_id')::uuid;ad:=v->>'args_digest';
 if jsonb_array_length(public.mcp_commander_tool_pending_approvals(repeat('3',64)))<>1 then raise exception 'pending call approval';end if;
 v:=public.mcp_commander_tool_preflight(repeat('3',64),rid);pd:=v->>'policy_digest';
 if v->>'resource'<>resource or (v->>'requires_confirmation')::boolean is distinct from true then raise exception 'effect preflight';end if;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),rid,ad,pd,true,true,false);raise exception 'effect without confirmation';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_tool_decide(repeat('3',64),rid,ad,pd,true,true,true);
 if v->>'call_id'<>rid::text then raise exception 'queue approval';end if;
 v:=public.mcp_commander_tool_claim(repeat('3',64),rid,ad,pd);claim:=(v->>'claim_id')::uuid;
 if claim is null or v->>'grant_id'<>g::text or v->>'resource'<>resource then raise exception 'exact claim';end if;
 if public.mcp_commander_tool_claim(repeat('3',64),rid,ad,pd) is not null then raise exception 'duplicate claim';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),rid,claim,'completed','{"fixture":true}',null) or not public.mcp_commander_tool_finish(repeat('3',64),rid,claim,'completed','{"fixture":true}',null) then raise exception 'terminal receipt/replay';end if;
 v:=public.mcp_commander_tool_result(repeat('6',64),rid);
 if v->>'status'<>'completed' or v->'result'<>'{"fixture":true}' then raise exception 'authenticated result';end if;
 if public.mcp_commander_tool_result(repeat('f',64),rid) is not null then raise exception 'foreign grant result';end if;
 perform public.mcp_commander_oauth_revoke(repeat('7',64),cl);
 begin perform public.mcp_commander_tool_list(repeat('6',64));raise exception 'revoked grant accepted';exception when insufficient_privilege then null;end;
 raise notice 'SERVICE_ROLE_FLOW PASS: real role non-owner, all 13 exact RPCs, one grant/two tools, old path, no pair auto-grant, unselected denial, explicit effect consent, replay, result isolation and revoke.';
end $$;
reset role;
