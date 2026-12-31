-- C13.3 synthetic QA state (not part of migration).
grant usage on schema auth,centraldark_private to service_role;
grant select on auth.sessions to service_role;
grant select,insert,update on public.mcp_devices,public.mcp_remote_calls to service_role;
create table public.qa_inflight_state(name text primary key,id uuid,deadline timestamptz);
grant select,insert,update on public.qa_inflight_state to service_role;
-- Exact queue transition guard from production (no realtime side-effects in fixture).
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

do $$
declare f oid:='public.mcp_commander_tool_result_inflight(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure;
begin
 if not has_function_privilege('service_role',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE')
 or exists(select 1 from pg_proc p, lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x where p.oid=f and x.grantee=0 and x.privilege_type='EXECUTE')
 then raise exception 'inflight ACL widened';end if;
 raise notice 'INFLIGHT_ACL PASS: service_role only.';
end $$;

set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
declare p uuid:='70000000-0000-4000-8000-000000000001'; d uuid:='70000000-0000-4000-8000-000000000002'; g uuid:='70000000-0000-4000-8000-000000000003';
declare cl text:='https://chatgpt.com/oauth/client.json'; resrc text:='https://mcp.centralldark.com/api/mcp'; redir text:='https://chatgpt.com/connector_platform_oauth_redirect';
declare policies jsonb:='[{"tool":"read_file","authorized_roots":[],"constraints":{"access_boundary":"native_local_machine","fixture":true}},{"tool":"write_file","authorized_roots":[],"constraints":{"access_boundary":"native_local_machine","fixture":true}}]';
declare v jsonb; before jsonb; receipt jsonb; sd text; rid uuid; ad text; pd text; claim uuid; deny_r uuid; deny_ad text; deny_pd text;
begin
 perform public.mcp_commander_native_pair_start(u,ns,p,'inflight fixture',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),d,repeat('3',64),repeat('4',64));
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 v:=public.mcp_commander_toolset_prepare(u,os,uc,d,g,cl,resrc,redir,'persistent',repeat('5',64),repeat('B',43),policies);
 sd:=v->>'set_digest';
 perform public.mcp_commander_toolset_confirm(repeat('3',64),g,sd,true,true);
 v:=public.mcp_commander_oauth_exchange(repeat('5',64),repeat('B',43),cl,resrc,redir,repeat('6',64),repeat('7',64));
 if v->>'scope'<>'mcp.tools' then raise exception 'fixture token missing';end if;
 v:=public.mcp_commander_tool_reserve(repeat('6',64),'write_file','{"path":"C:/synthetic/fixture.txt","content":"fixture"}',repeat('a',64),now()+interval '2 minutes');
 rid:=(v->>'reservation_id')::uuid;ad:=v->>'args_digest';
 before:=public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file');
 if before->>'decision'<>'pending' or before->>'owner_id'<>u::text or before->>'args_digest'<>ad or before->>'resource'<>resrc then raise exception 'prior binding shape';end if;
 -- Rotate while reservation remains pending; previous token is invalid for every public path.
 v:=public.mcp_commander_oauth_refresh(repeat('7',64),cl,resrc,'mcp.tools',repeat('8',64),repeat('9',64));
 if v->>'scope'<>'mcp.tools' or public.mcp_commander_oauth_identity(repeat('6',64)) is not null then raise exception 'old access not invalidated';end if;
 begin perform public.mcp_commander_tool_reserve(repeat('6',64),'write_file','{"path":"C:/synthetic/new.txt","content":"fixture"}',repeat('b',64),now()+interval '2 minutes');raise exception 'old bearer new reservation';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result(repeat('6',64),rid);raise exception 'old bearer result accepted';exception when insufficient_privilege then null;end;
 receipt:=public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file');
 if receipt is distinct from before then raise exception 'rotation changed original receipt binding or deadline';end if;
 -- Deny exact identity mismatches, not a generic service bypass.
 begin perform public.mcp_commander_tool_result_inflight(rid,'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',os,d,g,cl,resrc,'write_file');raise exception 'foreign owner';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,ns,d,g,cl,resrc,'write_file');raise exception 'wrong request session';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,gen_random_uuid(),g,cl,resrc,'write_file');raise exception 'wrong device';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,gen_random_uuid(),cl,resrc,'write_file');raise exception 'wrong grant';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,g,'https://other.example/client',resrc,'write_file');raise exception 'wrong client';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,'https://other.example/api/mcp','write_file');raise exception 'wrong resource';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'read_file');raise exception 'wrong tool';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_tool_result_inflight(gen_random_uuid(),u,os,d,g,cl,resrc,'write_file');raise exception 'substituted reservation';exception when insufficient_privilege then null;end;
 -- Approve, claim, finish once after client rotation with same exact native identity.
 v:=public.mcp_commander_tool_preflight(repeat('3',64),rid);pd:=v->>'policy_digest';
 begin perform public.mcp_commander_tool_decide(repeat('3',64),rid,ad,pd,true,true,false);raise exception 'rotation bypassed effect approval';exception when insufficient_privilege then null;end;
 perform public.mcp_commander_tool_decide(repeat('3',64),rid,ad,pd,true,true,true);
 v:=public.mcp_commander_tool_claim(repeat('3',64),rid,ad,pd);claim:=(v->>'claim_id')::uuid;
 if claim is null or public.mcp_commander_tool_claim(repeat('3',64),rid,ad,pd) is not null then raise exception 'claim replay';end if;
 if not public.mcp_commander_tool_finish(repeat('3',64),rid,claim,'completed','{"fixture":true}',null) then raise exception 'receipt execution';end if;
 receipt:=public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file');
 if receipt->>'status'<>'completed' or receipt->'result'<>'{"fixture":true}' or receipt->>'policy_digest'<>pd or receipt->>'args_digest'<>ad or receipt->>'deadline'<>before->>'deadline' then raise exception 'terminal continuation failed';end if;
 if public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file') is distinct from receipt then raise exception 'receipt replay changed';end if;
 if public.mcp_commander_tool_reserve(repeat('8',64),'write_file','{"path":"C:/synthetic/fixture.txt","content":"fixture"}',repeat('a',64),now()+interval '2 minutes')->>'reservation_id'<>rid::text then raise exception 'new token replay duplicated effect';end if;
 -- Device readiness remains decisive even with original reservation.
 perform public.mcp_commander_heartbeat(u,ns,d,false,'{}');
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file');raise exception 'not-ready device accepted';exception when insufficient_privilege then null;end;
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 if public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'write_file')->>'status'<>'completed' then raise exception 'restored device receipt';end if;
 -- Denied reservation exposes denial only, with no call/result.
 v:=public.mcp_commander_tool_reserve(repeat('8',64),'read_file','{"path":"C:/synthetic/no.txt"}',repeat('c',64),now()+interval '2 minutes');deny_r:=(v->>'reservation_id')::uuid;deny_ad:=v->>'args_digest';
 deny_pd:=public.mcp_commander_tool_preflight(repeat('3',64),deny_r)->>'policy_digest';
 perform public.mcp_commander_tool_decide(repeat('3',64),deny_r,deny_ad,deny_pd,false,false,true);
 v:=public.mcp_commander_tool_result_inflight(deny_r,u,os,d,g,cl,resrc,'read_file');
 if v->>'decision'<>'denied' or v?'call_id' or v?'result' then raise exception 'denied reservation leaked result';end if;
 insert into public.qa_inflight_state values('completed',rid,(receipt->>'deadline')::timestamptz);
 raise notice 'INFLIGHT_ROTATION PASS: old token invalid, pending and real terminal fixture survive rotation, exact bindings/mismatch/denial/readiness, replay once.';
end $$;
reset role;

-- Make original access lifetime genuinely short; reserve clips immutable deadline and
-- then refresh extends current token, not the earlier reservation.
update centraldark_private.commander_mcp_grants set access_expires_at=clock_timestamp()+interval '4 seconds' where id='70000000-0000-4000-8000-000000000003';
insert into public.qa_inflight_state select 'original_access_expiry',id,access_expires_at from centraldark_private.commander_mcp_grants where id='70000000-0000-4000-8000-000000000003';
set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; d uuid:='70000000-0000-4000-8000-000000000002'; g uuid:='70000000-0000-4000-8000-000000000003'; cl text:='https://chatgpt.com/oauth/client.json'; resrc text:='https://mcp.centralldark.com/api/mcp'; rid uuid; v jsonb; cap timestamptz;
begin
 select deadline into cap from public.qa_inflight_state where name='original_access_expiry';
 v:=public.mcp_commander_tool_reserve(repeat('8',64),'read_file','{"path":"C:/synthetic/expiry.txt"}',repeat('d',64),now()+interval '2 minutes');rid:=(v->>'reservation_id')::uuid;
 v:=public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'read_file');
 if (v->>'deadline')::timestamptz is distinct from cap then raise exception 'reserve not clipped to original access expiry';end if;
 perform public.mcp_commander_oauth_refresh(repeat('9',64),cl,resrc,'mcp.tools',repeat('a',64),repeat('b',64));
 if public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'read_file')->>'deadline' is distinct from v->>'deadline' then raise exception 'rotation extended reservation';end if;
 insert into public.qa_inflight_state values('expired_reservation',rid,cap);
end $$;
reset role;
select pg_sleep(5);
set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; d uuid:='70000000-0000-4000-8000-000000000002'; g uuid:='70000000-0000-4000-8000-000000000003'; cl text:='https://chatgpt.com/oauth/client.json'; resrc text:='https://mcp.centralldark.com/api/mcp'; rid uuid; old uuid;
begin
 select id into rid from public.qa_inflight_state where name='expired_reservation';
 select id into old from public.qa_inflight_state where name='completed';
 if public.mcp_commander_oauth_identity(repeat('a',64)) is null then raise exception 'rotated grant should remain active';end if;
 begin perform public.mcp_commander_tool_result_inflight(rid,u,os,d,g,cl,resrc,'read_file');raise exception 'original expiry bypassed';exception when insufficient_privilege then null;end;
 if public.mcp_commander_tool_result_inflight(old,u,os,d,g,cl,resrc,'write_file')->>'status'<>'completed' then raise exception 'longer separate reservation wrongly expired';end if;
 raise notice 'INFLIGHT_HARD_CAP PASS: actual elapsed original token expiry denies receipt despite current fresh token.';
end $$;
reset role;

-- Independently prove native and OAuth session loss, policy revoked/changed, and grant revoke.
delete from auth.sessions where id='dddddddd-dddd-4ddd-dddd-dddddddddddd';
set role service_role;
do $$ declare r uuid;begin
 select id into r from public.qa_inflight_state where name='completed';
 begin perform public.mcp_commander_tool_result_inflight(r,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file');raise exception 'native logout bypassed';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into auth.sessions values('dddddddd-dddd-4ddd-dddd-dddddddddddd','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null,null);
delete from auth.sessions where id='dddddddd-dddd-4ddd-dddd-dddddddddddf';
set role service_role;
do $$ declare r uuid;begin
 select id into r from public.qa_inflight_state where name='completed';
 begin perform public.mcp_commander_tool_result_inflight(r,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file');raise exception 'OAuth logout bypassed';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into auth.sessions values('dddddddd-dddd-4ddd-dddd-dddddddddddf','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee','openid email');
update centraldark_private.commander_tool_reservations set policy_digest=repeat('e',64) where id=(select id from public.qa_inflight_state where name='completed');
set role service_role;
do $$ declare r uuid;begin
 select id into r from public.qa_inflight_state where name='completed';
 begin perform public.mcp_commander_tool_result_inflight(r,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file');raise exception 'policy digest tamper bypassed';exception when insufficient_privilege then null;end;
end $$;
reset role;
update centraldark_private.commander_tool_reservations r set policy_digest=t.policy_digest from centraldark_private.commander_tool_grants t where r.tool_grant_id=t.id and r.id=(select id from public.qa_inflight_state where name='completed');
set role service_role;
do $$ declare r uuid;v jsonb;begin
 select id into r from public.qa_inflight_state where name='completed';
 v:=public.mcp_commander_tool_result_inflight(r,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file');
 if v->>'status'<>'completed' then raise exception 'receipt not restored';end if;
 perform public.mcp_commander_oauth_revoke(repeat('b',64),'https://chatgpt.com/oauth/client.json');
 begin perform public.mcp_commander_tool_result_inflight(r,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','write_file');raise exception 'grant revoke bypassed';exception when insufficient_privilege then null;end;
 raise notice 'INFLIGHT_REVOKE PASS: independent native logout, upstream logout, policy tamper, current grant revoke all deny.';
end $$;
reset role;
