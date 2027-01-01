do $$
declare
 u uuid := 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 other_user uuid := 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 ns uuid := 'dddddddd-dddd-4ddd-dddd-dddddddddddd';
 pair uuid := '71000000-0000-4000-8000-000000000001';
 device uuid := '71000000-0000-4000-8000-000000000002';
 legacy uuid := '10000000-0000-4000-8000-000000000002';
 result jsonb;
begin
 if has_function_privilege('authenticated','public.mcp_commander_headless_pair_approve(uuid,uuid,uuid,text,text,uuid,text,text,text)','execute')
   or has_function_privilege('anon','public.mcp_commander_device_executor_kind(uuid,uuid)','execute') then
  raise exception 'headless RPC exposed to a public role';
 end if;
 if public.mcp_commander_device_executor_kind(u,legacy) is not null then
  raise exception 'legacy device unexpectedly marked headless';
 end if;
 perform public.mcp_commander_native_pair_start(u,ns,pair,'headless-fixture',repeat('1',64),repeat('2',64),now()+interval '2 minutes');
 begin
  perform public.mcp_commander_headless_pair_approve(u,ns,pair,repeat('1',64),repeat('3',64),device,repeat('4',64),repeat('5',64),'persistent');
  raise exception 'incorrect code approved';
 exception when insufficient_privilege then null;
 end;
 result:=public.mcp_commander_headless_pair_approve(u,ns,pair,repeat('1',64),repeat('2',64),device,repeat('4',64),repeat('5',64),'persistent');
 if result->>'device_id' is distinct from device::text or public.mcp_commander_device_executor_kind(u,device) is distinct from 'linux-headless'
    or public.mcp_commander_device_executor_kind(other_user,device) is not null then
  raise exception 'headless device authority changed scope';
 end if;
 result:=public.mcp_commander_native_device_identity(repeat('4',64));
 if result->>'executor_kind' is distinct from 'linux-headless' or result->>'owner_binding' is distinct from 'matched' then
  raise exception 'headless identity not proven';
 end if;
 result:=public.mcp_commander_native_device_rotate(repeat('5',64),u,device,repeat('6',64),repeat('7',64));
 if result->>'ok' is distinct from 'true' or public.mcp_commander_native_device_identity(repeat('4',64)) is not null
    or public.mcp_commander_native_device_identity(repeat('6',64))->>'executor_kind' is distinct from 'linux-headless' then
  raise exception 'rotation dropped or expanded the headless identity';
 end if;
 if (select allowed_tools from public.mcp_devices where id=device) is distinct from array['list_processes']::text[] then
  raise exception 'pairing itself expanded tool scope';
 end if;
end $$;
