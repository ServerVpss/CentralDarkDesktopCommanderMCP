-- Synthetic auth sessions, no production data.
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),oauth_client_id uuid,scopes text);
insert into auth.sessions values('dddddddd-dddd-4ddd-dddd-dddddddddddd','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee','openid email');
select public.mcp_commander_bind('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddd','11111111-1111-4111-8111-111111111111','CASA',now()+interval '10 minutes',array['list_processes']);
update public.mcp_devices set status='online',last_seen=now() where id='11111111-1111-4111-8111-111111111111';
do $test$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; s uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; uc uuid:='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee'; dev uuid:='11111111-1111-4111-8111-111111111111'; g uuid:='22222222-2222-4222-8222-222222222222';
 client text:='https://chatgpt.com/oauth/client.json'; resource text:='https://mcp.centralldark.com/api/mcp'; redirecturi text:='https://chatgpt.com/connector_platform_oauth_redirect';
 v jsonb;
begin
 if jsonb_array_length(public.mcp_commander_oauth_devices(u,s,uc))<>1 then raise exception 'device discovery failed'; end if;
 begin perform public.mcp_commander_oauth_devices(u,s,gen_random_uuid()); raise exception 'wrong upstream client accepted'; exception when insufficient_privilege then null; end;
 begin perform public.mcp_commander_oauth_devices('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',s,uc); raise exception 'foreign owner accepted'; exception when insufficient_privilege then null; end;
 begin perform public.mcp_commander_oauth_issue(u,s,uc,gen_random_uuid(),g,client,resource,'mcp.read',redirecturi,repeat('a',64),repeat('A',43)); raise exception 'wrong device accepted'; exception when insufficient_privilege then null; end;
 begin perform public.mcp_commander_oauth_issue(u,s,uc,dev,g,client,resource,'write',redirecturi,repeat('a',64),repeat('A',43)); raise exception 'wrong scope accepted'; exception when check_violation then null; end;
 if public.mcp_commander_oauth_issue(u,s,uc,dev,g,client,resource,'mcp.read',redirecturi,repeat('a',64),repeat('A',43))<>g then raise exception 'issue failed'; end if;
 if public.mcp_commander_oauth_exchange(repeat('a',64),repeat('B',43),client,resource,redirecturi,repeat('b',64),repeat('c',64)) is not null then raise exception 'bad PKCE accepted'; end if;
 if public.mcp_commander_oauth_exchange(repeat('a',64),repeat('A',43),client,'https://other.invalid',redirecturi,repeat('b',64),repeat('c',64)) is not null then raise exception 'bad resource accepted'; end if;
 if public.mcp_commander_oauth_exchange(repeat('a',64),repeat('A',43),'other',resource,redirecturi,repeat('b',64),repeat('c',64)) is not null then raise exception 'bad client accepted'; end if;
 if public.mcp_commander_oauth_exchange(repeat('a',64),repeat('A',43),client,resource,'https://other.invalid',repeat('b',64),repeat('c',64)) is not null then raise exception 'bad redirect accepted'; end if;
 v:=public.mcp_commander_oauth_exchange(repeat('a',64),repeat('A',43),client,resource,redirecturi,repeat('b',64),repeat('c',64));
 if v is null or v->>'scope'<>'mcp.read' then raise exception 'exchange failed'; end if;
 if public.mcp_commander_oauth_exchange(repeat('a',64),repeat('A',43),client,resource,redirecturi,repeat('d',64),repeat('e',64)) is not null then raise exception 'code replay accepted'; end if;
 v:=public.mcp_commander_oauth_identity(repeat('b',64));if v is null or v->>'deviceId'<>dev::text or v->>'ownerId'<>u::text or v->>'resource'<>resource then raise exception 'identity failed'; end if;
 if public.mcp_commander_oauth_identity(repeat('c',64)) is not null then raise exception 'refresh used as access'; end if;
 if public.mcp_commander_oauth_refresh(repeat('c',64),client,resource,'write',repeat('d',64),repeat('e',64)) is not null then raise exception 'refresh scope escalation'; end if;
 if public.mcp_commander_oauth_refresh(repeat('c',64),client,resource,'mcp.read',repeat('d',64),repeat('e',64)) is null then raise exception 'refresh failed'; end if;
 if public.mcp_commander_oauth_identity(repeat('b',64)) is not null then raise exception 'old access accepted'; end if;
 if public.mcp_commander_oauth_refresh(repeat('c',64),client,resource,'mcp.read',repeat('f',64),repeat('1',64)) is not null then raise exception 'refresh replay'; end if;
 perform public.mcp_commander_oauth_revoke(repeat('e',64),client);
 if public.mcp_commander_oauth_identity(repeat('d',64)) is not null then raise exception 'revocation failed'; end if;
 if has_function_privilege('anon','public.mcp_commander_oauth_identity(text)','EXECUTE') or has_function_privilege('authenticated','public.mcp_commander_oauth_identity(text)','EXECUTE') or has_table_privilege('service_role','centraldark_private.commander_mcp_grants','SELECT') then raise exception 'overbroad privileges'; end if;
 raise notice 'OAUTH_SQL_PASS: 20 assertions';
end $test$;
