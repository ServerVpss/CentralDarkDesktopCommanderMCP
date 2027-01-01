-- Synthetic isolated database only. Run after the migration under test.
insert into public.mcp_devices values ('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null),('10000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null),('20000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',null);
insert into centraldark_private.commander_mcp_grants values
 ('30000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','app-A',null),
 ('30000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','app-B',null),
 ('30000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000002','app-A',null),
 ('30000000-0000-4000-8000-000000000004','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','20000000-0000-4000-8000-000000000001','app-A',null);
insert into centraldark_private.commander_tool_grants select id,user_id,device_id,client_id,null from centraldark_private.commander_mcp_grants;
insert into centraldark_private.commander_toolsets select id,user_id,device_id,client_id,'pending' from centraldark_private.commander_mcp_grants;
insert into centraldark_private.commander_toolsets select id,user_id,device_id,client_id,'approved' from centraldark_private.commander_mcp_grants;
set role service_role;
do $$
declare u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; s uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaab'; d uuid:='10000000-0000-4000-8000-000000000001'; v jsonb;
begin
 begin perform public.mcp_commander_account_app_revoke(u,s,'20000000-0000-4000-8000-000000000001','app-A');raise exception 'foreign device accepted';exception when insufficient_privilege then null;end;
 begin perform public.mcp_commander_account_app_revoke(u,'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',d,'app-A');raise exception 'foreign session accepted';exception when insufficient_privilege then null;end;
 v:=public.mcp_commander_account_app_revoke(u,s,d,'app-A');
 if v->>'revoked_count'<>'1' then raise exception 'wrong revoke count %',v;end if;
 v:=public.mcp_commander_account_app_revoke(u,s,d,'app-A');if v->>'revoked_count'<>'0' then raise exception 'replay not idempotent';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from centraldark_private.commander_mcp_grants where revoked_at is not null)<>1 or (select count(*) from centraldark_private.commander_tool_grants where revoked_at is not null)<>1 then raise exception 'cross-grant mutation';end if;
 if exists(select 1 from public.mcp_devices where revoked_at is not null) then raise exception 'device revoked';end if;
 if (select count(*) from centraldark_private.commander_toolsets where decision='pending')<>3 or (select count(*) from centraldark_private.commander_toolsets where decision='approved')<>4 then raise exception 'pending consent survived revoke or other consent changed';end if;
 if has_function_privilege('anon','public.mcp_commander_account_app_revoke(uuid,uuid,uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.mcp_commander_account_app_revoke(uuid,uuid,uuid,text)','EXECUTE') then raise exception 'public execution';end if;
end $$;
