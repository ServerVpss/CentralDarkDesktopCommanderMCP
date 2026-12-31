do $test$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; other uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; browser uuid:='dddddddd-dddd-4ddd-dddd-ddddddddddde'; os uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddf'; foreigns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddb'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
 oldpair uuid:='10000000-0000-4000-8000-000000000001'; olddev uuid:='10000000-0000-4000-8000-000000000002'; oldg uuid:='10000000-0000-4000-8000-000000000003'; p uuid:='20000000-0000-4000-8000-000000000001'; d uuid:='20000000-0000-4000-8000-000000000002'; g uuid:='20000000-0000-4000-8000-000000000003'; g2 uuid:='20000000-0000-4000-8000-000000000004'; foreignD uuid:='20000000-0000-4000-8000-000000000005'; client text:='https://chatgpt.com/oauth/client.json'; resource text:='https://mcp.centralldark.com/api/mcp'; redir text:='https://chatgpt.com/connector_platform_oauth_redirect';
 v jsonb; call uuid; claim uuid;
begin
 if not exists(select 1 from public.mcp_devices d cross join centraldark_private.commander_mcp_grants g cross join before_leases b where d.id=olddev and g.id=oldg and d.binding_mode='lease' and g.grant_mode='lease' and d.grant_expires_at=b.grant_expires_at and g.expires_at=b.expires_at) then raise exception 'old leases altered';end if;
 v:=public.mcp_commander_native_pair_status(u,ns,oldpair,repeat('a',64));if v->>'binding_mode'<>'lease' or v->>'token_expires_at' is null then raise exception 'legacy replay status missing';end if;
 begin perform public.mcp_commander_native_pair_approve_persistent(u,ns,oldpair,repeat('a',64),repeat('b',64),gen_random_uuid(),repeat('c',64),repeat('d',64));raise exception 'old proof retroconverted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_oauth_issue_persistent(u,os,uc,olddev,g,client,resource,'mcp.read',redir,repeat('f',64),repeat('B',43));raise exception 'lease device persistent client';exception when insufficient_privilege then null;end;
 update public.mcp_devices set grant_expires_at=now()-interval '1 second' where id=olddev;
 begin perform public.mcp_commander_native_device_rotate(repeat('d',64),u,olddev,repeat('f',64),repeat('1',64));raise exception 'expired lease rotated';exception when insufficient_privilege then null;end;
 perform public.mcp_commander_native_pair_start(u,ns,p,'persistent',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 begin perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('3',64),d,repeat('4',64),repeat('5',64));raise exception 'bad code persistent';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),d,repeat('4',64),repeat('5',64));
 if v->>'binding_mode'<>'persistent' or not exists(select 1 from public.mcp_devices where id=d and binding_mode='persistent' and grant_expires_at is null and allowed_tools=array['list_processes']::text[]) then raise exception 'persistent device missing';end if;
 v:=public.mcp_commander_native_pair_status(u,ns,p,repeat('1',64));if v->>'binding_mode'<>'persistent' or v->>'token_expires_at' is null or v?'access_digest' then raise exception 'persistent replay status';end if;
 v:=public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('1',64),repeat('2',64),gen_random_uuid(),repeat('4',64),repeat('5',64));if v->>'device_id'<>d::text then raise exception 'duplicated persistent binding';end if;
 begin perform public.mcp_commander_native_pair_approve(u,ns,p,repeat('1',64),repeat('2',64),gen_random_uuid(),repeat('4',64),repeat('5',64));raise exception 'wrong confirmation mode accepted';exception when insufficient_privilege then null;end;
 -- Simulate elapsed short token lifetime and old ten-minute pairing horizon, not an infinite marker.
 update centraldark_private.commander_device_credentials set created_at=now()-interval '1 day',access_expires_at=now()-interval '1 second' where device_id=d;
 if public.mcp_commander_native_device_identity(repeat('4',64)) is not null then raise exception 'expired persistent access accepted';end if;
 v:=public.mcp_commander_native_device_rotate(repeat('5',64),u,d,repeat('6',64),repeat('7',64));if v->>'binding_mode'<>'persistent' or (v->>'token_expires_at')::timestamptz>now()+interval '5 minutes' then raise exception 'persistent refresh lifetime';end if;
 if public.mcp_commander_native_device_rotate(repeat('5',64),u,d,repeat('8',64),repeat('9',64)) is not null then raise exception 'native replay';end if;
 if public.mcp_commander_native_device_identity(repeat('6',64))->>'device_id'<>d::text then raise exception 'native identity changed';end if;
 if not public.mcp_commander_heartbeat(u,ns,d,true,'{}') then raise exception 'persistent heartbeat';end if;
 v:=public.mcp_commander_oauth_devices(u,os,uc);if jsonb_array_length(v)<>1 or v->0->>'bindingMode'<>'persistent' or v->0->'allowedTools'<>'["list_processes"]'::jsonb then raise exception 'device discovery projection';end if;
 call:=public.mcp_commander_enqueue_once(u,os,d,'list_processes','{}',repeat('a',64),now()+interval '30 seconds');
 if public.mcp_commander_enqueue_once(u,os,d,'list_processes','{}',repeat('a',64),now()+interval '30 seconds')<>call then raise exception 'queue dedup';end if;
 claim:=(public.mcp_commander_claim(u,ns,d,call)->>'claim_id')::uuid;
 if claim is null or not public.mcp_commander_finish_once(u,ns,d,call,claim,'completed','{"fixture":true}',null) then raise exception 'queue execution denied';end if;
 begin perform public.mcp_commander_oauth_issue_persistent(u,os,uc,d,g,client,resource,'write',redir,repeat('f',64),repeat('B',43));raise exception 'scope escalation';exception when check_violation then null;end;
 perform public.mcp_commander_oauth_issue_persistent(u,os,uc,d,g,client,resource,'mcp.read',redir,repeat('f',64),repeat('B',43));
 if not exists(select 1 from centraldark_private.commander_mcp_grants where id=g and grant_mode='session' and expires_at is null) then raise exception 'grant persistent missing';end if;
 v:=public.mcp_commander_oauth_exchange(repeat('f',64),repeat('B',43),client,resource,redir,repeat('8',64),repeat('9',64));if (v->>'expires_in')::int<>300 then raise exception 'external access TTL';end if;
 update centraldark_private.commander_mcp_grants set created_at=now()-interval '1 day',access_expires_at=now()-interval '1 second' where id=g;
 if public.mcp_commander_oauth_identity(repeat('8',64)) is not null then raise exception 'expired oauth access';end if;
 v:=public.mcp_commander_oauth_refresh(repeat('9',64),client,resource,'mcp.read',repeat('a',64),repeat('b',64));if (v->>'expires_in')::int<>300 then raise exception 'persistent oauth refresh';end if;
 if public.mcp_commander_oauth_refresh(repeat('9',64),client,resource,'mcp.read',repeat('c',64),repeat('d',64)) is not null then raise exception 'oauth replay';end if;
 if public.mcp_commander_oauth_identity(repeat('a',64))->>'grantId'<>g::text then raise exception 'grant identity changed';end if;
 -- OAuth client grant can be revoked without removing the paired device.
 perform public.mcp_commander_oauth_revoke(repeat('b',64),client);
 if public.mcp_commander_oauth_identity(repeat('a',64)) is not null or public.mcp_commander_native_device_identity(repeat('6',64)) is null then raise exception 'grant-only revoke';end if;
 perform public.mcp_commander_oauth_issue_persistent(u,os,uc,d,g2,client,resource,'mcp.read',redir,repeat('1',64),repeat('C',43));
 perform public.mcp_commander_oauth_exchange(repeat('1',64),repeat('C',43),client,resource,redir,repeat('c',64),repeat('d',64));
 delete from auth.sessions where id=os;
 begin perform public.mcp_commander_oauth_refresh(repeat('d',64),client,resource,'mcp.read',repeat('e',64),repeat('f',64));raise exception 'oauth logout refresh';exception when insufficient_privilege then null;end;
 if public.mcp_commander_native_device_identity(repeat('6',64)) is null then raise exception 'OAuth logout revoked native pairing';end if;
 perform public.mcp_commander_bind(other,foreigns,foreignD,'foreign',now()+interval '10 minutes',array['list_processes']);
 begin perform public.mcp_commander_account_revoke(u,browser,foreignD,false);raise exception 'cross-owner revoke';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_account_revoke(u,browser,d,true);raise exception 'ambiguous revoke';exception when invalid_parameter_value then null;end;
 delete from auth.sessions where id=ns;
 begin perform public.mcp_commander_native_device_rotate(repeat('7',64),u,d,repeat('8',64),repeat('9',64));raise exception 'native logout refresh';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_native_device_identity(repeat('6',64));raise exception 'native logout access';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_account_revoke(u,browser,d,false);if v->>'revoked_count'<>'1' then raise exception 'browser own single revoke';end if;
 v:=public.mcp_commander_account_revoke(u,browser,d,false);if v->>'revoked_count'<>'0' then raise exception 'revoke replay not idempotent';end if;
 v:=public.mcp_commander_account_revoke(u,browser,null,true);if v->>'revoked_count'<>'1' or exists(select 1 from public.mcp_devices where id=foreignD and revoked_at is not null) then raise exception 'own all revoke';end if;
 if has_function_privilege('anon','public.mcp_commander_native_pair_approve_persistent(uuid,uuid,uuid,text,text,uuid,text,text)','EXECUTE') or has_function_privilege('authenticated','public.mcp_commander_oauth_issue_persistent(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text)','EXECUTE') or has_function_privilege('anon','public.mcp_commander_account_revoke(uuid,uuid,uuid,boolean)','EXECUTE') then raise exception 'overbroad privilege';end if;
 raise notice 'PERSISTENT_PAIRING PASS: legacy unchanged, explicit consent & mode mismatch, native and OAuth short token renewal, same-device queue, session logout, independent client revoke, browser bound-session-independent revocation, isolation.';
end $test$;
-- Independent sweep/revoke proof: new consent in another live native session.
insert into auth.sessions values('dddddddd-dddd-4ddd-dddd-dddddddddddc','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null,null);
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; browser uuid:='dddddddd-dddd-4ddd-dddd-ddddddddddde'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddc'; p uuid:='30000000-0000-4000-8000-000000000001'; d uuid:='30000000-0000-4000-8000-000000000002'; oldd uuid:='30000000-0000-4000-8000-000000000003';
begin
 perform public.mcp_commander_native_pair_start(u,ns,p,'sweep persistent',repeat('6',64),repeat('7',64),now()+interval '2 minutes');
 perform public.mcp_commander_native_pair_approve_persistent(u,ns,p,repeat('6',64),repeat('7',64),d,repeat('8',64),repeat('9',64));
 perform public.mcp_commander_heartbeat(u,ns,d,true,'{}');
 perform public.mcp_commander_bind(u,ns,oldd,'expired lease',now()+interval '1 minute',array['list_processes']);
 update public.mcp_devices set status='online',last_seen=now(),grant_expires_at=now()-interval '1 second' where id=oldd;
end $$;
grant usage on schema auth to service_role;
grant select on auth.sessions to service_role;
grant select,update on public.mcp_devices,public.mcp_remote_calls to service_role;
set role service_role;
select public.mcp_commander_sweep();
reset role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; browser uuid:='dddddddd-dddd-4ddd-dddd-ddddddddddde'; ns uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddc'; d uuid:='30000000-0000-4000-8000-000000000002'; oldd uuid:='30000000-0000-4000-8000-000000000003'; call uuid;
begin
 if (select status from public.mcp_devices where id=d)<>'online' or (select status from public.mcp_devices where id=oldd)<>'offline' then raise exception 'sweep broke persistent/lease mode';end if;
 call:=public.mcp_commander_enqueue_once(u,browser,d,'list_processes','{}',repeat('b',64),now()+interval '30 seconds');
 if public.mcp_commander_account_revoke(u,browser,d,false)->>'revoked_count'<>'1' then raise exception 'live revoke failed';end if;
 if (select status from public.mcp_remote_calls where id=call)<>'cancelled' then raise exception 'revoke failed to cancel pending call';end if;
 begin perform public.mcp_commander_native_device_identity(repeat('8',64));raise exception 'revoked live session access accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_native_device_rotate(repeat('9',64),u,d,repeat('a',64),repeat('b',64));raise exception 'revoked live session refresh accepted';exception when insufficient_privilege then null;end;
 raise notice 'SWEEP_AND_LIVE_REVOKE PASS: persistent stays online, expired lease offline, active native session remains but revoked device cannot authenticate, queued call cancelled.';
end $$;
