-- Exact production queue guard, synthetic database only; no realtime external broadcast.
create function public.centraldark_commander_guard_call() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status<>'pending' or new.claim_id is not null or new.claimed_at is not null or new.completed_at is not null
   or new.result is not null or new.error_message is not null then raise exception 'Call must start pending' using errcode='23514';end if;
  return new;
 end if;
 if old.status in ('completed','failed','cancelled','timed_out')
 or not ((old.status='pending' and new.status in ('executing','cancelled','timed_out')) or
 (old.status='executing' and new.status in ('completed','failed','cancelled','timed_out'))) then raise exception 'Invalid Commander call transition' using errcode='23514';end if;
 if new.status='executing' and (new.claim_id is null or new.claimed_at is null or old.claim_id is not null) then raise exception 'Claim receipt required' using errcode='23514';end if;
 if old.status='executing' and (new.claim_id is distinct from old.claim_id or new.claimed_at is distinct from old.claimed_at) then raise exception 'Claim receipt immutable' using errcode='23514';end if;
 if new.status in ('completed','failed','cancelled','timed_out') then new.completed_at:=now();end if;
 return new;
end $$;
create trigger centraldark_commander_guard_call before insert or update on public.mcp_remote_calls for each row execute function public.centraldark_commander_guard_call();

-- Whole-set issuer/consent is synthetic in this fixture; no new RPC executable by service_role.
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
declare p uuid:='40000000-0000-4000-8000-000000000001'; d uuid:='40000000-0000-4000-8000-000000000002'; g uuid:='40000000-0000-4000-8000-000000000003'; t uuid:='40000000-0000-4000-8000-000000000004';
declare r uuid; claim uuid; legacy uuid; lclaim uuid; other_r uuid; v jsonb; ad text; pd text:=repeat('1',64); key text:=repeat('2',64);
declare args jsonb:='{"path":"C:/fixture/example.txt","content":"synthetic"}';
declare policies jsonb:='[{"tool":"write_file","authorized_roots":["C:/fixture"],"constraints":{"limit":1,"access_boundary":"confined_roots"}},{"tool":"read_file","authorized_roots":["C:/fixture"],"constraints":{"limit":1,"access_boundary":"confined_roots"}}]';
declare sd text; read_id uuid; read_pd text; read_ad text; read_claim uuid;
declare broad_g uuid:='40000000-0000-4000-8000-000000000099'; broad_sd text; broad_r uuid; broad_ad text; broad_pd text; broad_claim uuid;
declare broad_policies jsonb:='[{"tool":"read_file","authorized_roots":[],"constraints":{"limit":1,"access_boundary":"native_local_machine"}},{"tool":"start_process","authorized_roots":[],"constraints":{"limit":1,"access_boundary":"native_local_machine"}}]';
begin
 if (select count(*) from centraldark_private.commander_tool_policy)<>24 or exists(select 1 from centraldark_private.commander_tool_policy where tool_name in ('notepad_search_context','give_feedback_to_desktop_commander')) then raise exception 'catalog mismatch'; end if;
 if exists(select 1 from centraldark_private.commander_tool_grants) then raise exception 'migration granted new tools'; end if;
 if has_function_privilege('service_role','public.mcp_commander_tool_reserve(text,text,jsonb,text,timestamptz)','EXECUTE') or has_function_privilege('authenticated','public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean)','EXECUTE') or has_table_privilege('service_role','centraldark_private.commander_tool_grants','SELECT') then raise exception 'new surface enabled'; end if;
 -- Existing mcp.read token cannot obtain any new tool authority.
 perform public.mcp_commander_oauth_exchange(repeat('e',64),repeat('A',43),'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect',repeat('f',64),repeat('0',64));
 begin perform public.mcp_commander_tool_reserve(repeat('f',64),'write_file',args,key,now()+interval '2 minutes');raise exception 'old scope widened';exception when insufficient_privilege then null;end;
 legacy:=public.mcp_commander_enqueue_once(u,os,'10000000-0000-4000-8000-000000000002','list_processes','{}',repeat('a',64),now()+interval '30 seconds');
 lclaim:=(public.mcp_commander_claim(u,ns,'10000000-0000-4000-8000-000000000002',legacy)->>'claim_id')::uuid;
 if lclaim is null or not public.mcp_commander_finish_once(u,ns,'10000000-0000-4000-8000-000000000002',legacy,lclaim,'completed','{"legacy":true}',null) or public.mcp_commander_result(u,os,legacy)->>'status'<>'completed' then raise exception 'legacy list_processes regression';end if;
 perform public.mcp_commander_native_pair_start('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-dddd-dddddddddddb','50000000-0000-4000-8000-000000000001','foreign fixture',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-dddd-dddddddddddb','50000000-0000-4000-8000-000000000001',repeat('1',64),repeat('2',64),'50000000-0000-4000-8000-000000000002',repeat('8',64),repeat('9',64));
 perform public.mcp_commander_heartbeat('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-dddd-dddddddddddb','50000000-0000-4000-8000-000000000002',true,'{}');
 perform public.mcp_commander_native_pair_start(u,ns,p,'fixture local',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),d,repeat('3',64),repeat('4',64));
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 -- Pairing alone creates neither a toolset nor granular authorization.
 if exists(select 1 from centraldark_private.commander_toolsets) or exists(select 1 from centraldark_private.commander_tool_grants) then raise exception 'pair auto granted capabilities';end if;
 begin perform public.mcp_commander_oauth_issue_persistent(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','mcp.tools','https://chatgpt.com/connector_platform_oauth_redirect',repeat('5',64),repeat('A',43));raise exception 'legacy issuer widened';exception when check_violation then null;end;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('5',64),repeat('A',43),'[{"tool":"write_file","authorized_roots":["C:/fixture/../escape"],"constraints":{"limit":1,"access_boundary":"confined_roots"}}]');raise exception 'unsafe root accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('5',64),repeat('A',43),'[{"tool":"*","authorized_roots":[],"constraints":{"limit":1,"access_boundary":"confined_roots"}}]');raise exception 'wildcard accepted';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_prepare(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('5',64),repeat('A',43),policies);sd:=v->>'set_digest';
 if v->>'decision'<>'pending' or exists(select 1 from centraldark_private.commander_tool_grants) or exists(select 1 from centraldark_private.commander_mcp_grants where id=g) then raise exception 'prepare prematurely granted';end if;
 if public.mcp_commander_toolset_prepare(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('5',64),repeat('A',43),policies)->>'set_digest'<>sd then raise exception 'prepare replay';end if;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('5',64),repeat('A',43),jsonb_build_array(policies->0));raise exception 'changed selection replay';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.mcp_commander_toolset_pending(repeat('3',64)))<>1 then raise exception 'pending set missing';end if;
 begin perform public.mcp_commander_toolset_preflight(repeat('8',64),g);raise exception 'foreign native sees set';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_preflight(repeat('3',64),g);
 if v->>'set_digest'<>sd or jsonb_array_length(v->'policies')<>2 or v->>'native_session_id'<>ns::text then raise exception 'exact set preflight';end if;
 begin perform public.mcp_commander_toolset_confirm(repeat('3',64),g,repeat('1',64),true,true);raise exception 'changed set digest approved';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,false);raise exception 'absent local policy accepted';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true);
 if v->>'grant_id'<>g::text or (select count(*) from centraldark_private.commander_tool_grants where oauth_grant_id=g)<>2 then raise exception 'one grant exact two policies missing';end if;
 if public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true)->>'grant_id'<>g::text or (select count(*) from centraldark_private.commander_tool_grants where oauth_grant_id=g)<>2 then raise exception 'confirm replay duplicated';end if;
 begin perform public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,false,true);raise exception 'conflicting set decision';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_status(u,os,uc,g,sd);if v->>'decision'<>'approved' then raise exception 'browser status';end if;
 v:=public.mcp_commander_oauth_exchange(repeat('5',64),repeat('A',43),'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect',repeat('6',64),repeat('7',64));
 if v->>'scope'<>'mcp.tools' then raise exception 'one token scope missing';end if;
 if public.mcp_commander_oauth_exchange(repeat('5',64),repeat('A',43),'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect',repeat('a',64),repeat('b',64)) is not null then raise exception 'code replay';end if;
 if jsonb_array_length(public.mcp_commander_tool_list(repeat('6',64)))<>2 then raise exception 'one token list exact pair';end if;
 select id,policy_digest into t,pd from centraldark_private.commander_tool_grants where oauth_grant_id=g and tool_name='write_file';
 select policy_digest into read_pd from centraldark_private.commander_tool_grants where oauth_grant_id=g and tool_name='read_file';
 begin update centraldark_private.commander_tool_grants set authorized_roots=array['C:/other'] where id=t;raise exception 'silent roots expansion';exception when insufficient_privilege then null;end;
 begin insert into centraldark_private.commander_tool_grants(id,oauth_grant_id,user_id,device_id,client_id,tool_name,authorized_roots,constraints,policy_digest,owner_consent_at,native_consent_at) values(gen_random_uuid(),g,u,d,'https://chatgpt.com/oauth/client.json','get_config',array[]::text[],'{"limit":1,"access_boundary":"confined_roots"}',repeat('a',64),now(),now());raise exception 'unselected tool added';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_reserve(repeat('6',64),'get_config',args,key,now()+interval '2 minutes');raise exception 'wrong tool accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args||'{"extra":true}',key,now()+interval '2 minutes');raise exception 'unknown argument accepted';exception when invalid_parameter_value then null;end;
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args,key,now()+interval '2 minutes');r:=(v->>'reservation_id')::uuid;ad:=v->>'args_digest';
 if r is null or v->>'decision'<>'pending' or exists(select 1 from public.mcp_remote_calls where id=r) then raise exception 'reservation executed without consent';end if;
 if public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args,key,now()+interval '2 minutes')->>'reservation_id'<>r::text then raise exception 'reservation replay duplicated';end if;
 begin perform public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args||'{"content":"changed"}',key,now()+interval '2 minutes');raise exception 'conflicting args replay';exception when invalid_parameter_value then null;end;
 if jsonb_array_length(public.mcp_commander_tool_pending_approvals(repeat('3',64)))<>1 then raise exception 'pending notice missing';end if;
 begin perform public.mcp_commander_tool_preflight(repeat('6',64),r);raise exception 'external bearer as native approval';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_preflight(repeat('8',64),r);raise exception 'foreign native access exposed args';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_tool_preflight(repeat('3',64),r);if v->>'args_digest'<>ad or v->'args'<>args or v->>'policy_digest'<>pd or (v->>'requires_confirmation')::boolean is distinct from true then raise exception 'preflight not exact';end if;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),r,ad,pd,true,true,false);raise exception 'write without local approval';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),r,ad,pd,true,false,true);raise exception 'guard failure ignored';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),r,repeat('b',64),pd,true,true,true);raise exception 'args digest mismatch accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_claim(repeat('3',64),r,ad,pd);raise exception 'claim before approval';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_tool_decide(repeat('3',64),r,ad,pd,true,true,true);if v->>'call_id'<>r::text or v->>'decision'<>'approved' then raise exception 'explicit approval failed';end if;
 if public.mcp_commander_tool_decide(repeat('3',64),r,ad,pd,true,true,true)->>'call_id'<>r::text or (select count(*) from public.mcp_remote_calls where id=r)<>1 then raise exception 'approval replay duplicated';end if;
 if exists(select 1 from public.mcp_commander_pending(u,ns,d)) or public.mcp_commander_claim(u,ns,d,r) is not null then raise exception 'old claim path exposed candidate';end if;
 v:=public.mcp_commander_tool_claim(repeat('3',64),r,ad,pd);claim:=(v->>'claim_id')::uuid;if claim is null or v->'tool_args'<>args then raise exception 'exact claim failed';end if;
 if public.mcp_commander_tool_claim(repeat('3',64),r,ad,pd) is not null then raise exception 'duplicate claim';end if;
 if public.mcp_commander_finish_once(u,ns,d,r,claim,'completed','{"fixture":true}',null) then raise exception 'legacy terminal path';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),r,claim,'completed','{"fixture":true}',null) then raise exception 'candidate terminal receipt';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),r,claim,'completed','{"fixture":true}',null) or public.mcp_commander_tool_finish(repeat('3',64),r,claim,'completed','{"fixture":false}',null) then raise exception 'terminal replay mismatch';end if;
 if public.mcp_commander_result(u,os,r) is not null then raise exception 'legacy result path exposed candidate';end if;
 v:=public.mcp_commander_tool_result(repeat('6',64),r);if v->>'status'<>'completed' or v->'result'<>'{"fixture":true}' then raise exception 'exact result';end if;
 if public.mcp_commander_tool_result(repeat('f',64),r) is not null then raise exception 'old OAuth grant result leakage';end if;
 -- An explicit denial is terminal; elapsed reservations cannot create queue entries.
 other_r:=(public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args,repeat('4',64),now()+interval '2 minutes')->>'reservation_id')::uuid;
 v:=public.mcp_commander_tool_decide(repeat('3',64),other_r,ad,pd,false,false,true);
 if v->>'decision'<>'denied' or exists(select 1 from public.mcp_remote_calls where id=other_r) then raise exception 'denial created call';end if;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),other_r,ad,pd,true,true,true);raise exception 'denial overridden';exception when insufficient_privilege then null;end;
 other_r:=(public.mcp_commander_tool_reserve(repeat('6',64),'write_file',args,repeat('5',64),now()+interval '2 minutes')->>'reservation_id')::uuid;
 update centraldark_private.commander_tool_reservations set created_at=now()-interval '2 minutes',deadline=now()-interval '1 second' where id=other_r;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),other_r,ad,pd,true,true,true);raise exception 'expired approval';exception when insufficient_privilege then null;end;
 -- Same external access token, separate exact read policy, no effect confirmation required.
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'read_file','{"path":"C:/fixture/read.txt"}',repeat('9',64),now()+interval '2 minutes');read_id:=(v->>'reservation_id')::uuid;read_ad:=v->>'args_digest';
 v:=public.mcp_commander_tool_preflight(repeat('3',64),read_id);
 if (v->>'requires_confirmation')::boolean is distinct from false or v->>'client_id'<>'https://chatgpt.com/oauth/client.json' or v->>'resource'<>'https://mcp.centralldark.com/api/mcp' or v->>'request_session_id'<>os::text or v->>'native_session_id'<>ns::text or v->>'canonical_policy' is null then raise exception 'claim policy envelope missing';end if;
 perform public.mcp_commander_tool_decide(repeat('3',64),read_id,read_ad,read_pd,true,true,false);
 v:=public.mcp_commander_tool_claim(repeat('3',64),read_id,read_ad,read_pd);read_claim:=(v->>'claim_id')::uuid;
 if read_claim is null or v->>'reservation_id'<>read_id::text or v->>'owner_id'<>u::text or v->>'grant_id'<>g::text or v->>'schema_digest' is null or v->>'resource'<>'https://mcp.centralldark.com/api/mcp' then raise exception 'exact read claim envelope';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),read_id,read_claim,'completed','{"read":"fixture"}',null) then raise exception 'same-token read failed';end if;
 if public.mcp_commander_tool_result(repeat('6',64),read_id)->>'status'<>'completed' then raise exception 'same-token read result';end if;
 -- Native-machine policy is explicit, never emulated by a fabricated root.
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,broad_g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('ab',32),repeat('B',43),'[{"tool":"read_file","authorized_roots":[],"constraints":{"limit":1}}]');raise exception 'implicit boundary accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,broad_g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('ab',32),repeat('B',43),'[{"tool":"read_file","authorized_roots":[],"constraints":{"access_boundary":"confined_roots"}}]');raise exception 'empty confined path roots accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,broad_g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('ab',32),repeat('B',43),'[{"tool":"read_file","authorized_roots":["C:/fixture"],"constraints":{"access_boundary":"native_local_machine"}}]');raise exception 'broad boundary with roots accepted';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_prepare(u,os,uc,d,broad_g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('ab',32),repeat('B',43),broad_policies);broad_sd:=v->>'set_digest';
 if v->>'decision'<>'pending' or exists(select 1 from centraldark_private.commander_tool_grants where oauth_grant_id=broad_g) then raise exception 'broad prepare prematurely granted';end if;
 begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,broad_g,'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('ab',32),repeat('B',43),'[{"tool":"read_file","authorized_roots":["C:/fixture"],"constraints":{"limit":1,"access_boundary":"confined_roots"}},{"tool":"start_process","authorized_roots":["C:/fixture"],"constraints":{"limit":1,"access_boundary":"confined_roots"}}]');raise exception 'boundary changed under same consent ID';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_preflight(repeat('3',64),broad_g);
 if v->>'set_digest'<>broad_sd or jsonb_array_length(v->'policies')<>2 or (v->'policies'->0->'authorized_roots')<>'[]'::jsonb or v->'policies'->0->'constraints'->>'access_boundary'<>'native_local_machine' then raise exception 'broad preflight contract';end if;
 begin perform public.mcp_commander_toolset_confirm(repeat('3',64),broad_g,broad_sd,true,false);raise exception 'broad without local policy proof';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_toolset_confirm(repeat('3',64),broad_g,broad_sd,true,true);
 if v->>'grant_id'<>broad_g::text or (select count(*) from centraldark_private.commander_tool_grants where oauth_grant_id=broad_g and cardinality(authorized_roots)=0 and constraints->>'access_boundary'='native_local_machine')<>2 then raise exception 'explicit broad grant missing';end if;
 begin update centraldark_private.commander_tool_grants set constraints=jsonb_set(constraints,'{access_boundary}','"confined_roots"') where oauth_grant_id=broad_g and tool_name='start_process';raise exception 'boundary mutation allowed';exception when insufficient_privilege or check_violation then null;end;
 v:=public.mcp_commander_oauth_exchange(repeat('ab',32),repeat('B',43),'https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','https://chatgpt.com/connector_platform_oauth_redirect',repeat('cd',32),repeat('ef',32));
 if v->>'scope'<>'mcp.tools' or jsonb_array_length(public.mcp_commander_tool_list(repeat('cd',32)))<>2 then raise exception 'broad token/list';end if;
 select policy_digest into broad_pd from centraldark_private.commander_tool_grants where oauth_grant_id=broad_g and tool_name='start_process';
 v:=public.mcp_commander_tool_reserve(repeat('cd',32),'start_process','{"command":"synthetic_only","timeout_ms":1000}',repeat('ac',32),now()+interval '2 minutes');
 broad_r:=(v->>'reservation_id')::uuid;broad_ad:=v->>'args_digest';
 v:=public.mcp_commander_tool_preflight(repeat('3',64),broad_r);
 if v->'constraints'->>'access_boundary'<>'native_local_machine' or v->'authorized_roots'<>'[]'::jsonb or (v->>'requires_confirmation')::boolean is distinct from true then raise exception 'native boundary effect envelope';end if;
 begin perform public.mcp_commander_tool_decide(repeat('3',64),broad_r,broad_ad,broad_pd,true,true,false);raise exception 'broad bypass effect approval';exception when insufficient_privilege then null;end;
 perform public.mcp_commander_tool_decide(repeat('3',64),broad_r,broad_ad,broad_pd,true,true,true);
 v:=public.mcp_commander_tool_claim(repeat('3',64),broad_r,broad_ad,broad_pd);broad_claim:=(v->>'claim_id')::uuid;
 if broad_claim is null or v->'constraints'->>'access_boundary'<>'native_local_machine' then raise exception 'broad exact claim';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),broad_r,broad_claim,'completed','{"synthetic":true}',null) or public.mcp_commander_tool_result(repeat('cd',32),broad_r)->>'status'<>'completed' then raise exception 'synthetic broad result';end if;
 perform public.mcp_commander_oauth_revoke(repeat('ef',32),'https://chatgpt.com/oauth/client.json');
 begin perform public.mcp_commander_tool_list(repeat('cd',32));raise exception 'broad revoke ignored';exception when insufficient_privilege then null;end;
 raise notice 'NATIVE_BOUNDARY PASS: explicit native machine with empty roots, confined separate, implicit/broad-with-roots/empty-confined/mutation/replay and unconfirmed effect denied; fixture only.';

 -- Revocation of granular grant invalidates only that policy.
 update centraldark_private.commander_tool_grants set revoked_at=now() where id=t;
 begin perform public.mcp_commander_tool_result(repeat('6',64),r);raise exception 'revoked result accepted';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.mcp_commander_tool_list(repeat('6',64)))<>1 or public.mcp_commander_tool_list(repeat('6',64))->0->>'name'<>'read_file' then raise exception 'per-tool revoke changed rest';end if;
 perform public.mcp_commander_oauth_revoke(repeat('7',64),'https://chatgpt.com/oauth/client.json');
 begin perform public.mcp_commander_tool_list(repeat('6',64));raise exception 'connection revoke still lists';exception when insufficient_privilege then null;end;
 raise notice 'EXACT_TOOL_AUTH PASS: single token mixed read/write, whole-set explicit consent + replay,  manifest24, default deny, existing scope not widened, exact keys and roots, local effect approval, immutable request/decision/claim/result, legacy path isolated, revoke.';
end $$;
