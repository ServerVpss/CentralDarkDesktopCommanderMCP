-- Synthetic session fixtures; no production identity or access token.
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),oauth_client_id uuid,scopes text);
insert into auth.sessions values
 ('dddddddd-dddd-4ddd-dddd-dddddddddddd','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null,null),
 ('dddddddd-dddd-4ddd-dddd-ddddddddddde','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',null,null),
 ('dddddddd-dddd-4ddd-dddd-dddddddddddf','aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee','openid email'),
 ('dddddddd-dddd-4ddd-dddd-dddddddddddb','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',null,null);
create or replace function public.mcp_validate_session_binding(p_user uuid,p_session uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('valid',exists(select 1 from auth.sessions where id=p_session and user_id=p_user),'user_id',p_user,'session_id',p_session,'role','admin')
$$;
create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
-- Exact deployed revoke and heartbeat fixtures.
create function public.mcp_commander_revoke(p_user uuid,p_session uuid,p_device uuid) returns boolean language plpgsql set search_path='' as $$
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,false);
 update public.mcp_devices set revoked_at=now(),status='offline' where id=p_device and user_id=p_user and revoked_at is null;
 if not found then return false; end if;
 update public.mcp_remote_calls set status='cancelled' where device_id=p_device and user_id=p_user and status in ('pending','executing');
 return true;
end $$;
create function public.mcp_commander_heartbeat(p_user uuid,p_session uuid,p_device uuid,p_ready boolean,p_capabilities jsonb) returns boolean language plpgsql set search_path='' as $$
begin
 perform centraldark_private.commander_lock_device(p_user,p_device,p_session,false);
 if p_ready is null or p_capabilities is null or jsonb_typeof(p_capabilities)<>'object' then raise exception 'Invalid readiness receipt' using errcode='22023';end if;
 update public.mcp_devices set status=case when p_ready then 'online' else 'offline' end,last_seen=now() where id=p_device and user_id=p_user;
 return found;
end $$;
-- Existing lease created BEFORE migration, must remain unchanged and nonrenewable past its deadline.
select public.mcp_commander_native_pair_start('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddd','10000000-0000-4000-8000-000000000001','legacy',repeat('a',64),repeat('b',64),now()+interval '2 minutes');
select public.mcp_commander_native_pair_approve('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddd','10000000-0000-4000-8000-000000000001',repeat('a',64),repeat('b',64),'10000000-0000-4000-8000-000000000002',repeat('c',64),repeat('d',64));
update public.mcp_devices set status='online',last_seen=now() where id='10000000-0000-4000-8000-000000000002';
select public.mcp_commander_oauth_issue('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddf','eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','https://chatgpt.com/oauth/client.json','https://mcp.centralldark.com/api/mcp','mcp.read','https://chatgpt.com/connector_platform_oauth_redirect',repeat('e',64),repeat('A',43));
create table before_leases as select d.grant_expires_at,g.expires_at from public.mcp_devices d cross join centraldark_private.commander_mcp_grants g where d.id='10000000-0000-4000-8000-000000000002' and g.id='10000000-0000-4000-8000-000000000003';
