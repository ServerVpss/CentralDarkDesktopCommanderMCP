-- Synthetic baseline only. No privileges on private reservation data to service_role.
grant usage on schema auth,centraldark_private to service_role;
grant select on auth.sessions to service_role;
grant select,insert,update on public.mcp_devices,public.mcp_remote_calls to service_role;
create table public.qa_cancel_state(name text primary key,id uuid,args_digest text,policy_digest text);
grant select,insert,update on public.qa_cancel_state to service_role;
create function public.centraldark_commander_guard_call() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status<>'pending' or new.claim_id is not null or new.claimed_at is not null or new.completed_at is not null
   or new.result is not null or new.error_message is not null then raise exception 'Call must start pending' using errcode='23514';end if;
  return new;
 end if;
 if old.status in ('completed','failed','cancelled','timed_out')
 or not ((old.status='pending' and new.status in ('executing','cancelled','timed_out')) or (old.status='executing' and new.status in ('completed','failed','cancelled','timed_out'))) then raise exception 'Invalid Commander call transition' using errcode='23514';end if;
 if new.status='executing' and (new.claim_id is null or new.claimed_at is null or old.claim_id is not null) then raise exception 'Claim receipt required' using errcode='23514';end if;
 if old.status='executing' and (new.claim_id is distinct from old.claim_id or new.claimed_at is distinct from old.claimed_at) then raise exception 'Claim receipt immutable' using errcode='23514';end if;
 if new.status in ('completed','failed','cancelled','timed_out') then new.completed_at:=now();end if;
 return new;
end $$;
create trigger centraldark_commander_guard_call before insert or update on public.mcp_remote_calls for each row execute function public.centraldark_commander_guard_call();

do $$declare f oid:='public.mcp_commander_tool_cancel_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text)'::regprocedure;begin
 if not has_function_privilege('service_role',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE')
 or exists(select 1 from pg_proc p,lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x where p.oid=f and x.grantee=0 and x.privilege_type='EXECUTE')
 then raise exception 'cancel ACL widened';end if;
end $$;

-- Fixture helpers only, always security invoker under SET ROLE service_role.
create function public.qa_cancel_call(n text) returns jsonb language sql as $$
 select public.mcp_commander_tool_cancel_inflight(q.id,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','80000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file',q.args_digest,q.policy_digest) from public.qa_cancel_state q where q.name=n
$$;
create function public.qa_cancel_claim(n text) returns jsonb language sql as $$
 select public.mcp_commander_tool_claim(repeat('3',64),q.id,q.args_digest,q.policy_digest) from public.qa_cancel_state q where q.name=n
$$;
create function public.qa_cancel_decide(n text) returns jsonb language sql as $$
 select public.mcp_commander_tool_decide(repeat('3',64),q.id,q.args_digest,q.policy_digest,true,true,true) from public.qa_cancel_state q where q.name=n
$$;
create function public.qa_cancel_result(n text) returns jsonb language sql as $$
 select public.mcp_commander_tool_result_inflight(q.id,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','80000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file') from public.qa_cancel_state q where q.name=n
$$;
create function public.qa_cancel_reserve(n text,secs integer default 100) returns uuid language plpgsql as $$
declare v jsonb; id uuid; ad text; pd text;
begin
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'write_file',jsonb_build_object('path','C:/synthetic/'||n||'.txt','content','fixture'),encode(sha256(convert_to(n,'UTF8')),'hex'),now()+(secs||' seconds')::interval);
 id:=(v->>'reservation_id')::uuid;ad:=v->>'args_digest';pd:=public.mcp_commander_tool_preflight(repeat('3',64),id)->>'policy_digest';
 insert into public.qa_cancel_state values(n,id,ad,pd);
 return id;
end $$;

set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
declare p uuid:='80000000-0000-4000-8000-000000000001'; d uuid:='80000000-0000-4000-8000-000000000002'; g uuid:='80000000-0000-4000-8000-000000000003';
declare cl text:='https://chatgpt.com/oauth/client.json'; resrc text:='https://mcp.centralldark.com/api/mcp'; redir text:='https://chatgpt.com/connector_platform_oauth_redirect';
declare v jsonb; sd text; r uuid; claim uuid; q public.qa_cancel_state;
begin
 perform public.mcp_commander_native_pair_start(u,ns,p,'cancel fixture',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),d,repeat('3',64),repeat('4',64));
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 v:=public.mcp_commander_toolset_prepare(u,os,uc,d,g,cl,resrc,redir,'persistent',repeat('5',64),repeat('B',43),'[{"tool":"write_file","authorized_roots":[],"constraints":{"access_boundary":"native_local_machine","fixture":true}}]');
 sd:=v->>'set_digest';perform public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true);
 perform public.mcp_commander_oauth_exchange(repeat('5',64),repeat('B',43),cl,resrc,redir,repeat('6',64),repeat('7',64));
 r:=public.qa_cancel_reserve('pending');
 select * into q from public.qa_cancel_state where name='pending';
 begin perform public.mcp_commander_tool_cancel_inflight(r,'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',os,d,g,cl,resrc,'write_file',q.args_digest,q.policy_digest);raise exception 'cross owner cancel';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_cancel_inflight(r,u,ns,d,g,cl,resrc,'write_file',q.args_digest,q.policy_digest);raise exception 'wrong request session cancel';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_cancel_inflight(r,u,os,d,g,cl,resrc,'write_file',repeat('9',64),q.policy_digest);raise exception 'args digest mismatch';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_cancel_inflight(r,u,os,d,g,cl,resrc,'write_file',q.args_digest,repeat('9',64));raise exception 'policy digest mismatch';exception when insufficient_privilege then null;end;
 v:=public.qa_cancel_call('pending');if v->>'status'<>'cancelled' or (v->>'cancelled')::boolean is distinct from true or v->>'call_id' is not null then raise exception 'pending cancel';end if;
 if public.qa_cancel_call('pending') is distinct from v then raise exception 'cancel replay';end if;
 if public.qa_cancel_result('pending')->>'decision'<>'cancelled' then raise exception 'cancel receipt';end if;
 if public.mcp_commander_tool_result(repeat('6',64),r)->>'decision'<>'cancelled' then raise exception 'current bearer receipt';end if;
 begin perform public.mcp_commander_tool_preflight(repeat('3',64),r);raise exception 'preflight canceled';exception when insufficient_privilege then null;end;
 begin perform public.qa_cancel_decide('pending');raise exception 'decide canceled';exception when insufficient_privilege then null;end;
 begin perform public.qa_cancel_claim('pending');raise exception 'claim canceled';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'write_file',jsonb_build_object('path','C:/synthetic/pending.txt','content','fixture'),encode(sha256(convert_to('pending','UTF8')),'hex'),now()+interval '100 seconds');
 if v->>'reservation_id'<>r::text or v->>'decision'<>'cancelled' then raise exception 'reserve canceled replay';end if;

 -- Approved but still unclaimed: cancel both existing rows, preserving decision evidence.
 r:=public.qa_cancel_reserve('approved');perform public.qa_cancel_decide('approved');
 v:=public.qa_cancel_call('approved');if v->>'status'<>'cancelled' or v->>'call_id'<>r::text then raise exception 'approved pending cancel';end if;
 if public.qa_cancel_result('approved')->>'status'<>'cancelled' then raise exception 'queued canceled receipt';end if;
 begin perform public.qa_cancel_claim('approved');raise exception 'approved canceled claim';exception when insufficient_privilege then null;end;

 -- Once claimed/executing, cancellation must never undo or mark it canceled.
 r:=public.qa_cancel_reserve('claimwin');perform public.qa_cancel_decide('claimwin');
 v:=public.qa_cancel_claim('claimwin');claim:=(v->>'claim_id')::uuid;
 v:=public.qa_cancel_call('claimwin');if v->>'status'<>'cannot_cancel' or v->>'call_status'<>'executing' or (v->>'cancelled')::boolean then raise exception 'claimed cancel';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),r,claim,'completed','{"fixture":true}',null) then raise exception 'claimed execution receipt';end if;
 v:=public.qa_cancel_call('claimwin');if v->>'status'<>'cannot_cancel' or v->>'call_status'<>'completed' then raise exception 'terminal cancel';end if;
 r:=public.qa_cancel_reserve('denied');select * into q from public.qa_cancel_state where name='denied';
 perform public.mcp_commander_tool_decide(repeat('3',64),r,q.args_digest,q.policy_digest,false,false,true);
 if public.qa_cancel_call('denied')->>'status'<>'cannot_cancel' then raise exception 'native denial overwritten';end if;
 perform public.qa_cancel_reserve('race_decide');
 perform public.qa_cancel_reserve('race_cancel');perform public.qa_cancel_decide('race_cancel');
 perform public.qa_cancel_reserve('race_claim');perform public.qa_cancel_decide('race_claim');
 perform public.qa_cancel_reserve('expired',1);
 perform public.qa_cancel_reserve('revoked');
 raise notice 'CANCEL_BASE PASS: role, exact tuple/digests, pending and approved unclaimed, replay, native deny preserved, claimed/terminal not canceled, current and inflight receipt.';
end $$;
reset role;
