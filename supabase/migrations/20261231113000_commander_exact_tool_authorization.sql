-- CANDIDATE ONLY: no current grants, scope or tool availability are changed.
-- Scope mcp.tools requires a separately confirmed explicit immutable toolset; no wildcard.
-- Existing mcp.read/list_processes remains on its current path.
create table centraldark_private.commander_tool_policy (
 tool_name text primary key,
 effect text not null check(effect in ('read','write','execute')),
 guard text not null,
 requires_roots boolean not null,
 input_keys text[] not null,
 required_keys text[] not null,
 schema_digest text not null check(schema_digest ~ '^[a-f0-9]{64}$')
);
insert into centraldark_private.commander_tool_policy(tool_name,effect,guard,requires_roots,input_keys,required_keys,schema_digest) values
('get_config','read','redact-config',false,array['origin']::text[],array[]::text[],'b1fbc9064257dbfe7e33ffd2ee756295c189c194a8e3a1543a9b7952c6db240b'),
('set_config_value','write','no-remote-policy-expansion',false,array['key','value','origin']::text[],array['key','value']::text[],'17498e0aba9db8e1c0b9695162dd6299400246b6f28b208a2c9cdef72ab85a93'),
('read_file','read','path-or-network',true,array['path','isUrl','offset','length','sheet','range','options','origin']::text[],array['path']::text[],'056ee2cb6ef267ee5ee93da114c6a5da8d9f07a078251b3386e0acb9fb1a9787'),
('read_multiple_files','read','all-paths',true,array['paths']::text[],array['paths']::text[],'cd8c99678458799777898b2140163d8efebe497c81e233a3a9801af96d3444a5'),
('write_file','write','path',true,array['path','content','mode','origin']::text[],array['path','content']::text[],'d10b58f0e832dc6e8cf7458ee4ff7cf559fd19ccae0e62c843ae0127f23fc95c'),
('write_pdf','write','all-paths-and-options',true,array['path','content','outputPath','options']::text[],array['path','content']::text[],'9c0a9a190359f7be23726bf207cabffd737ee82c55100aebfddb5f62f0fe7d50'),
('create_directory','write','path',true,array['path']::text[],array['path']::text[],'2f8608730083530f48f482a8311b4565cb1e65526a5d1e6a8f20746eedf5555e'),
('list_directory','read','path',true,array['path','depth','origin']::text[],array['path']::text[],'23865dfb748ca69f9d10fd264bfb8a135c2ed0b1a182472c90c15ffee5c9ce6f'),
('move_file','write','all-paths',true,array['source','destination']::text[],array['source','destination']::text[],'884dd9a33fcf3d9422bfe2ecc41a2f831c616c88db36a26efc4c27f784ddeb4c'),
('start_search','read','path-and-limits',true,array['path','pattern','searchType','filePattern','ignoreCase','maxResults','includeHidden','contextLines','timeout_ms','earlyTermination','literalSearch','origin']::text[],array['path','pattern']::text[],'47423e3c5d70cc0f5ff2ab537790a48ea26a69b7cd7bfc1f7d994b022f1d0a26'),
('get_more_search_results','read','owned-search',false,array['sessionId','offset','length']::text[],array['sessionId']::text[],'51a08ccecaae342d0d43f9eb2e49720ff439513c3c2b973448a330637d3eec24'),
('stop_search','write','owned-search',false,array['sessionId']::text[],array['sessionId']::text[],'103c37850b1d469e61c8cfd64c6fd657b895551578bd0e2e7d54ba9f696d4bd2'),
('list_searches','read','owned-searches',false,array[]::text[],array[]::text[],'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5'),
('get_file_info','read','path',true,array['path']::text[],array['path']::text[],'2f8608730083530f48f482a8311b4565cb1e65526a5d1e6a8f20746eedf5555e'),
('edit_block','write','path',true,array['file_path','old_string','new_string','expected_replacements','range','content','options','origin']::text[],array['file_path']::text[],'741dac21cdf2d5ee5233f1318ff42c6cff29d76bf9047120607915e531c35640'),
('start_process','execute','native-command-policy',true,array['command','timeout_ms','shell','verbose_timing','origin']::text[],array['command','timeout_ms']::text[],'41c0a6fda7a89c45cc30b191805e75aa63a0cb8f058a3d022d49720587b2a4bc'),
('read_process_output','read','owned-process',false,array['pid','timeout_ms','offset','length','verbose_timing']::text[],array['pid']::text[],'c49ebdb47c683f95f0adace537d713e50ed2de407dcde9896b196e8f53570695'),
('interact_with_process','execute','owned-process-and-native-policy',false,array['pid','input','timeout_ms','wait_for_prompt','verbose_timing']::text[],array['pid','input']::text[],'477f02a58a6dfcb53895f87a2fc55c78ed4441cc6e16bab3049b1b51db0c14cd'),
('force_terminate','write','owned-process',false,array['pid']::text[],array['pid']::text[],'312f031f9a9d1a1a409e732dac2df92dfcfbc75a75ee2a2d9962f899ff77dff9'),
('list_sessions','read','owned-sessions',false,array[]::text[],array[]::text[],'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5'),
('list_processes','read','device',false,array[]::text[],array[]::text[],'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5'),
('kill_process','write','positive-pid-and-impact',false,array['pid']::text[],array['pid']::text[],'312f031f9a9d1a1a409e732dac2df92dfcfbc75a75ee2a2d9962f899ff77dff9'),
('get_usage_stats','read','caller-data',false,array[]::text[],array[]::text[],'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5'),
('get_recent_tool_calls','read','redact-caller-history',false,array['maxResults','toolName','since']::text[],array[]::text[],'77614f8709c2867edfd2bcb8d748d8dfbfb63704303970dc032391f4024c1333');
alter table centraldark_private.commander_tool_policy enable row level security;
alter table centraldark_private.commander_tool_policy force row level security;
revoke all on centraldark_private.commander_tool_policy from public,anon,authenticated,service_role;

create function centraldark_private.commander_args_digest(p_args jsonb)
returns text language sql immutable strict set search_path='' as $$
 select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_args::text,'UTF8')),'hex')
$$;
revoke all on function centraldark_private.commander_args_digest(jsonb) from public,anon,authenticated,service_role;
create function centraldark_private.commander_roots_valid(p_roots text[])
returns boolean language sql immutable strict set search_path='' as $$
 select cardinality(p_roots)<=32 and not exists(select 1 from unnest(p_roots) r
 where r is null or char_length(r)>1024 or not (r ~ '^[A-Za-z]:[/\\\\].+' or r ~ '^/[^/].*')
 or r ~ '[[:cntrl:]<>|?*]' or r ~ '(^|[/\\\\])\.\.($|[/\\\\])')
$$;
revoke all on function centraldark_private.commander_roots_valid(text[]) from public,anon,authenticated,service_role;

-- Boundary is explicit and included in each immutable policy digest.
-- native_local_machine does NOT bypass local motor settings/ACLs: it requests the
-- existing native allowedDirectories/blockedCommands policy, not fake confined roots.
create function centraldark_private.commander_boundary_valid(p_roots text[],p_constraints jsonb,p_requires_roots boolean)
returns boolean language sql immutable strict set search_path='' as $$
 select centraldark_private.commander_roots_valid(p_roots) and
 case p_constraints->>'access_boundary'
   when 'native_local_machine' then jsonb_typeof(p_constraints->'access_boundary')='string' and cardinality(p_roots)=0
   when 'confined_roots' then jsonb_typeof(p_constraints->'access_boundary')='string' and (not p_requires_roots or cardinality(p_roots)>0)
   else false
 end
$$;
revoke all on function centraldark_private.commander_boundary_valid(text[],jsonb,boolean) from public,anon,authenticated,service_role;

-- A future separately reviewed issuer must bind a new exact OAuth tool scope and
-- explicit device-local policy consent. Existing grants are never backfilled or widened.
create table centraldark_private.commander_tool_grants (
 id uuid primary key,
 oauth_grant_id uuid not null references centraldark_private.commander_mcp_grants(id) on delete cascade,
 user_id uuid not null,
 device_id uuid not null,
 client_id text not null check(client_id='https://chatgpt.com/oauth/client.json'),
 tool_name text not null references centraldark_private.commander_tool_policy(tool_name),
 authorized_roots text[] not null check(centraldark_private.commander_roots_valid(authorized_roots)),
 constraints jsonb not null check(jsonb_typeof(constraints)='object' and constraints<>'{}'::jsonb and octet_length(constraints::text)<=8192),
 check(centraldark_private.commander_boundary_valid(authorized_roots,constraints,false)),
 policy_digest text not null check(policy_digest ~ '^[a-f0-9]{64}$'),
 owner_consent_at timestamptz not null,
 native_consent_at timestamptz not null,
 revoked_at timestamptz,
 foreign key(device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade,
 unique(oauth_grant_id,tool_name)
);
alter table centraldark_private.commander_tool_grants enable row level security;
alter table centraldark_private.commander_tool_grants force row level security;
revoke all on centraldark_private.commander_tool_grants from public,anon,authenticated,service_role;

-- This records authorization of ONE immutable request, not an execution queue.
-- Only a verified decision creates the corresponding id in existing mcp_remote_calls.
create table centraldark_private.commander_tool_reservations(
 id uuid primary key default gen_random_uuid(),
 tool_grant_id uuid not null references centraldark_private.commander_tool_grants(id) on delete cascade,
 oauth_grant_id uuid not null references centraldark_private.commander_mcp_grants(id) on delete cascade,
 user_id uuid not null,
 device_id uuid not null,
 tool_name text not null references centraldark_private.commander_tool_policy(tool_name),
 request_key text not null check(request_key ~ '^[a-f0-9]{64}$'),
 args jsonb not null check(jsonb_typeof(args)='object' and octet_length(args::text)<=65536),
 args_digest text not null check(args_digest=centraldark_private.commander_args_digest(args)),
 policy_digest text not null check(policy_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 deadline timestamptz not null,
 decision text not null default 'pending' check(decision in ('pending','approved','denied')),
 decided_at timestamptz,
 native_session_id uuid,
 local_confirmation boolean,
 call_id uuid unique references public.mcp_remote_calls(id) on delete set null,
 unique(oauth_grant_id,request_key),
 foreign key(device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade,
 check(deadline>created_at),
 check((decision='pending')=(decided_at is null)),
 check((decision='pending')=(native_session_id is null)),
 check((decision='pending')=(local_confirmation is null)),
 check(call_id is null or (decision='approved' and call_id=id))
);
alter table centraldark_private.commander_tool_reservations enable row level security;
alter table centraldark_private.commander_tool_reservations force row level security;
revoke all on centraldark_private.commander_tool_reservations from public,anon,authenticated,service_role;

-- One OAuth resource scope, one connection token. Exact immutable tool rows are the authority.
-- The new consent RPCs remain unavailable to service_role until full native/backend integration.
alter table centraldark_private.commander_mcp_grants drop constraint commander_mcp_grants_scope_check;
alter table centraldark_private.commander_mcp_grants add constraint commander_mcp_grants_scope_check check(scope in ('mcp.read','mcp.tools'));

create table centraldark_private.commander_toolsets (
 id uuid primary key,
 user_id uuid not null,
 request_session_id uuid not null,
 upstream_client_id uuid not null,
 device_id uuid not null,
 client_id text not null check(client_id='https://chatgpt.com/oauth/client.json'),
 resource text not null check(resource='https://mcp.centralldark.com/api/mcp'),
 redirect_uri text not null check(redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect'),
 duration text not null check(duration in ('lease','persistent')),
 policies jsonb not null check(jsonb_typeof(policies)='array'),
 tool_names text[] not null check(cardinality(tool_names) between 1 and 24),
 set_digest text not null check(set_digest ~ '^[a-f0-9]{64}$'),
 code_digest text not null unique check(code_digest ~ '^[a-f0-9]{64}$'),
 code_challenge text not null check(code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
 created_at timestamptz not null default now(),
 consent_expires_at timestamptz not null,
 decision text not null default 'pending' check(decision in ('pending','approved','denied')),
 decided_at timestamptz,
 native_session_id uuid,
 oauth_grant_id uuid unique references centraldark_private.commander_mcp_grants(id) on delete cascade,
 foreign key(device_id,user_id) references public.mcp_devices(id,user_id) on delete cascade,
 check(consent_expires_at>created_at),
 check((decision='pending')=(decided_at is null)),
 check((decision='pending')=(native_session_id is null)),
 check((decision='approved')=(oauth_grant_id is not null)),
 check(oauth_grant_id is null or oauth_grant_id=id)
);
alter table centraldark_private.commander_toolsets enable row level security;
alter table centraldark_private.commander_toolsets force row level security;
revoke all on centraldark_private.commander_toolsets from public,anon,authenticated,service_role;

create function centraldark_private.commander_toolset_document(s centraldark_private.commander_toolsets)
returns jsonb language sql immutable strict set search_path='' as $$
 select jsonb_build_object('consent_id',s.id,'owner_id',s.user_id,'request_session_id',s.request_session_id,
 'device_id',s.device_id,'client_id',s.client_id,'resource',s.resource,'scope','mcp.tools','duration',s.duration,'policies',s.policies)
$$;
revoke all on function centraldark_private.commander_toolset_document(centraldark_private.commander_toolsets) from public,anon,authenticated,service_role;
create function centraldark_private.commander_toolset_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and ((to_jsonb(old)-array['decision','decided_at','native_session_id','oauth_grant_id']) is distinct from
  (to_jsonb(new)-array['decision','decided_at','native_session_id','oauth_grant_id'])
  or old.decision<>'pending' or new.decision='pending') then
  raise exception 'Toolset consent immutable after decision' using errcode='42501';
 end if;
 if new.set_digest is distinct from centraldark_private.commander_args_digest(centraldark_private.commander_toolset_document(new))
 then raise exception 'Toolset digest mismatch' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function centraldark_private.commander_toolset_guard() from public,anon,authenticated,service_role;
create trigger commander_toolset_immutable before insert or update on centraldark_private.commander_toolsets for each row execute function centraldark_private.commander_toolset_guard();

create function public.mcp_commander_toolset_prepare(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,
 p_client text,p_resource text,p_redirect text,p_duration text,p_code_digest text,p_challenge text,p_policies jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v centraldark_private.commander_toolsets; old centraldark_private.commander_toolsets;
declare item jsonb; pol centraldark_private.commander_tool_policy; roots text[]; names text[]:=array[]::text[]; normalized jsonb:='[]'::jsonb; policy jsonb;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 if p_id is null or p_duration is null or p_duration not in ('lease','persistent') or p_client is distinct from 'https://chatgpt.com/oauth/client.json'
  or p_resource is distinct from 'https://mcp.centralldark.com/api/mcp' or p_redirect is distinct from 'https://chatgpt.com/connector_platform_oauth_redirect'
  or p_code_digest is null or p_code_digest !~ '^[a-f0-9]{64}$' or p_challenge is null or p_challenge !~ '^[A-Za-z0-9_-]{43}$'
  or p_policies is null or jsonb_typeof(p_policies)<>'array' or jsonb_array_length(p_policies) not between 1 and 24
  or octet_length(p_policies::text)>262144 then raise exception 'Explicit toolset required' using errcode='22023'; end if;
 select * into d from public.mcp_devices where id=p_device and user_id=p_user;
 if not found then raise exception 'Device not authorized' using errcode='42501';end if;
 d:=centraldark_private.commander_lock_device(p_user,p_device,d.bound_session_id,true);
 if d.last_seen<=now()-interval '90 seconds' or (p_duration='persistent' and d.binding_mode is distinct from 'persistent')
 then raise exception 'Device lifecycle not authorized' using errcode='42501'; end if;
 for item in select value from jsonb_array_elements(p_policies) order by value->>'tool' loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'tool') is distinct from 'string' or
    jsonb_typeof(item->'authorized_roots') is distinct from 'array' or jsonb_typeof(item->'constraints') is distinct from 'object'
    or exists(select 1 from jsonb_object_keys(item) k where k not in ('tool','authorized_roots','constraints'))
    or item->'constraints'='{}'::jsonb or octet_length((item->'constraints')::text)>8192
    or exists(select 1 from jsonb_array_elements(item->'authorized_roots') x where jsonb_typeof(x)<>'string')
  then raise exception 'Explicit per-tool policy required' using errcode='22023'; end if;
  select * into pol from centraldark_private.commander_tool_policy where tool_name=item->>'tool';
  if not found or pol.tool_name=any(names) then raise exception 'Unknown or duplicate tool' using errcode='42501'; end if;
  roots:=array(select jsonb_array_elements_text(item->'authorized_roots'));
  if not centraldark_private.commander_boundary_valid(roots,item->'constraints',pol.requires_roots)
  then raise exception 'Local roots required' using errcode='42501'; end if;
  policy:=jsonb_build_object('tool',pol.tool_name,'schema_digest',pol.schema_digest,'guard',pol.guard,'authorized_roots',roots,'constraints',item->'constraints');
  names:=array_append(names,pol.tool_name);
  normalized:=normalized||jsonb_build_array(policy||jsonb_build_object('policy_digest',centraldark_private.commander_args_digest(policy),'requires_confirmation',pol.effect<>'read'));
 end loop;
 v.id:=p_id;v.user_id:=p_user;v.request_session_id:=p_session;v.upstream_client_id:=p_upstream_client;v.device_id:=p_device;v.client_id:=p_client;v.resource:=p_resource;v.redirect_uri:=p_redirect;v.duration:=p_duration;v.policies:=normalized;v.tool_names:=names;v.code_digest:=p_code_digest;v.code_challenge:=p_challenge;
 v.set_digest:=centraldark_private.commander_args_digest(centraldark_private.commander_toolset_document(v));
 -- Lock after device, serialize all requests for this account OAuth session.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 select * into old from centraldark_private.commander_toolsets where id=p_id for update;
 if found then
  if old.user_id<>p_user or old.request_session_id<>p_session or old.upstream_client_id<>p_upstream_client or old.device_id<>p_device
    or old.set_digest<>v.set_digest or old.code_digest<>p_code_digest or old.code_challenge<>p_challenge or old.redirect_uri<>p_redirect
  then raise exception 'Conflicting toolset replay' using errcode='42501'; end if;
  return jsonb_build_object('consent_id',old.id,'set_digest',old.set_digest,'decision',old.decision,'grant_id',old.oauth_grant_id);
 end if;
 if (select count(*) from centraldark_private.commander_toolsets where user_id=p_user and request_session_id=p_session and decision='pending' and consent_expires_at>now())>=4 then raise exception 'Consent limit' using errcode='54000';end if;
 insert into centraldark_private.commander_toolsets(id,user_id,request_session_id,upstream_client_id,device_id,client_id,resource,redirect_uri,duration,policies,tool_names,set_digest,code_digest,code_challenge,consent_expires_at)
 values(v.id,v.user_id,v.request_session_id,v.upstream_client_id,v.device_id,v.client_id,v.resource,v.redirect_uri,v.duration,v.policies,v.tool_names,v.set_digest,v.code_digest,v.code_challenge,now()+interval '2 minutes');
 return jsonb_build_object('consent_id',v.id,'set_digest',v.set_digest,'decision','pending','grant_id',null);
end $$;

create function centraldark_private.commander_toolset_native(p_native_digest text,p_id uuid)
returns centraldark_private.commander_toolsets language plpgsql set search_path='' as $$
declare c centraldark_private.commander_device_credentials; s centraldark_private.commander_toolsets;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_native_digest and access_expires_at>now();
 if not found then raise exception 'Native credential required' using errcode='42501';end if;
 select * into s from centraldark_private.commander_toolsets where id=p_id and user_id=c.user_id and device_id=c.device_id;
 if not found or s.consent_expires_at<=now() then raise exception 'Toolset consent unavailable' using errcode='42501';end if;
 perform centraldark_private.commander_assert_oauth_session(s.user_id,s.request_session_id,s.upstream_client_id);
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,true);
 if not exists(select 1 from centraldark_private.commander_device_credentials where device_id=c.device_id and session_id=c.session_id and access_digest=p_native_digest and access_expires_at>now()) then raise exception 'Native credential changed' using errcode='42501';end if;
 select * into s from centraldark_private.commander_toolsets where id=p_id and user_id=c.user_id and device_id=c.device_id for update;
 if not found or s.consent_expires_at<=now() then raise exception 'Toolset consent unavailable' using errcode='42501';end if;
 return s;
end $$;
revoke all on function centraldark_private.commander_toolset_native(text,uuid) from public,anon,authenticated,service_role;

create function public.mcp_commander_toolset_pending(p_native_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_native_digest and access_expires_at>now();
 if not found then raise exception 'Native credential required' using errcode='42501';end if;
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,true);
 return coalesce((select jsonb_agg(jsonb_build_object('consent_id',id,'client_id',client_id) order by created_at) from
 (select * from centraldark_private.commander_toolsets where user_id=c.user_id and device_id=c.device_id and decision='pending' and consent_expires_at>now() order by created_at limit 4) s),'[]'::jsonb);
end $$;

create function public.mcp_commander_toolset_preflight(p_native_digest text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s centraldark_private.commander_toolsets; ns uuid;
begin
 s:=centraldark_private.commander_toolset_native(p_native_digest,p_id);
 select session_id into ns from centraldark_private.commander_device_credentials where device_id=s.device_id and access_digest=p_native_digest;
 return centraldark_private.commander_toolset_document(s)||jsonb_build_object('canonical_toolset',centraldark_private.commander_toolset_document(s)::text,'set_digest',s.set_digest,'native_session_id',ns,'consent_expires_at',s.consent_expires_at,'decision',s.decision);
end $$;

create function public.mcp_commander_toolset_confirm(p_native_digest text,p_id uuid,p_set_digest text,p_confirm boolean,p_local_policy_ok boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s centraldark_private.commander_toolsets; d public.mcp_devices; ns uuid; p jsonb; v_exp timestamptz; gm text;
begin
 s:=centraldark_private.commander_toolset_native(p_native_digest,p_id);
 select session_id into ns from centraldark_private.commander_device_credentials where device_id=s.device_id and access_digest=p_native_digest;
 if p_set_digest is distinct from s.set_digest or p_confirm is null or p_local_policy_ok is null or (p_confirm and not p_local_policy_ok)
 then raise exception 'Exact toolset local consent required' using errcode='42501';end if;
 if s.decision<>'pending' then
  if (s.decision='approved') is distinct from p_confirm or s.native_session_id is distinct from ns then raise exception 'Conflicting toolset decision replay' using errcode='42501';end if;
  return jsonb_build_object('consent_id',s.id,'decision',s.decision,'grant_id',s.oauth_grant_id);
 end if;
 if not p_confirm then
  update centraldark_private.commander_toolsets set decision='denied',decided_at=now(),native_session_id=ns where id=s.id;
  return jsonb_build_object('consent_id',s.id,'decision','denied','grant_id',null);
 end if;
 d:=centraldark_private.commander_lock_device(s.user_id,s.device_id,ns,true);
 if d.last_seen<=now()-interval '90 seconds' or (s.duration='persistent' and d.binding_mode is distinct from 'persistent') then raise exception 'Device no longer authorized' using errcode='42501';end if;
 gm:=case when s.duration='persistent' then 'session' else 'lease' end;
 v_exp:=case when gm='session' then null when d.binding_mode='persistent' then now()+interval '10 minutes' else least(now()+interval '10 minutes',d.grant_expires_at) end;
 if gm='lease' and v_exp<=now()+interval '15 seconds' then raise exception 'Device grant expired' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(s.user_id::text||s.request_session_id::text,0));
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=s.user_id and session_id=s.request_session_id and revoked_at is null
  and (grant_mode='session' or expires_at>now()))>=8 then raise exception 'OAuth grant limit' using errcode='54000';end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at,grant_mode)
 values(s.id,s.user_id,s.request_session_id,s.upstream_client_id,s.device_id,s.client_id,s.resource,'mcp.tools',s.redirect_uri,s.code_digest,s.code_challenge,least(now()+interval '60 seconds',coalesce(v_exp,now()+interval '60 seconds')),v_exp,gm);
 update centraldark_private.commander_toolsets set decision='approved',decided_at=now(),native_session_id=ns,oauth_grant_id=s.id where id=s.id;
 for p in select value from jsonb_array_elements(s.policies) loop
  insert into centraldark_private.commander_tool_grants(id,oauth_grant_id,user_id,device_id,client_id,tool_name,authorized_roots,constraints,policy_digest,owner_consent_at,native_consent_at)
  values(gen_random_uuid(),s.id,s.user_id,s.device_id,s.client_id,p->>'tool',array(select jsonb_array_elements_text(p->'authorized_roots')),p->'constraints',p->>'policy_digest',s.created_at,now());
 end loop;
 return jsonb_build_object('consent_id',s.id,'decision','approved','grant_id',s.id);
end $$;

create function public.mcp_commander_toolset_status(p_user uuid,p_session uuid,p_upstream_client uuid,p_id uuid,p_set_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s centraldark_private.commander_toolsets; g centraldark_private.commander_mcp_grants;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 select * into s from centraldark_private.commander_toolsets where id=p_id and user_id=p_user and request_session_id=p_session and upstream_client_id=p_upstream_client and set_digest=p_set_digest;
 if not found or s.consent_expires_at<=now() then return jsonb_build_object('decision','expired');end if;
 if s.decision='approved' then
  select * into g from centraldark_private.commander_mcp_grants where id=s.oauth_grant_id and code_used_at is null and code_expires_at>now();
  if not found or centraldark_private.commander_mcp_grant_identity(g) is null then return jsonb_build_object('decision','expired');end if;
  return jsonb_build_object('decision','approved','grant_id',g.id,'code_expires_at',g.code_expires_at);
 end if;
 return jsonb_build_object('decision',s.decision);
end $$;

create function public.mcp_commander_tool_list(p_access_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; s centraldark_private.commander_toolsets;
begin
 select * into g from centraldark_private.commander_mcp_grants where access_digest=p_access_digest and access_expires_at>now() and scope='mcp.tools' and code_used_at is not null for update;
 if not found or centraldark_private.commander_mcp_grant_identity(g) is null then raise exception 'Current toolset token required' using errcode='42501';end if;
 select * into s from centraldark_private.commander_toolsets where oauth_grant_id=g.id and user_id=g.user_id and device_id=g.device_id and client_id=g.client_id and decision='approved';
 if not found then raise exception 'Toolset consent required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('name',t.tool_name,'policyDigest',t.policy_digest,'schemaDigest',p.schema_digest,'effect',p.effect,'guard',p.guard) order by t.tool_name)
 from centraldark_private.commander_tool_grants t join centraldark_private.commander_tool_policy p on p.tool_name=t.tool_name
 where t.oauth_grant_id=g.id and t.user_id=g.user_id and t.device_id=g.device_id and t.client_id=g.client_id and t.revoked_at is null and t.tool_name=any(s.tool_names) and exists(select 1 from jsonb_array_elements(s.policies) x where x->>'tool'=t.tool_name and x->>'policy_digest'=t.policy_digest)), '[]'::jsonb);
end $$;
revoke all on function public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb),public.mcp_commander_toolset_pending(text),public.mcp_commander_toolset_preflight(text,uuid),public.mcp_commander_toolset_confirm(text,uuid,text,boolean,boolean),public.mcp_commander_toolset_status(uuid,uuid,uuid,uuid,text),public.mcp_commander_tool_list(text) from public,anon,authenticated,service_role;

-- All callers lock grant first, then device (via the existing owner/session authority).
create function centraldark_private.commander_tool_authority(p_grant uuid,p_tool text)
returns centraldark_private.commander_tool_grants language plpgsql set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; t centraldark_private.commander_tool_grants;
declare pol centraldark_private.commander_tool_policy;
begin
 select * into g from centraldark_private.commander_mcp_grants where id=p_grant for update;
 if not found or g.scope is distinct from 'mcp.tools' or g.code_used_at is null
    or centraldark_private.commander_mcp_grant_identity(g) is null then raise exception 'Exact tool OAuth authority required' using errcode='42501'; end if;
 select * into t from centraldark_private.commander_tool_grants where oauth_grant_id=g.id and tool_name=p_tool
  and user_id=g.user_id and device_id=g.device_id and client_id=g.client_id and revoked_at is null for update;
 if not found then raise exception 'Exact tool grant required' using errcode='42501'; end if;
 if not exists(select 1 from centraldark_private.commander_toolsets s where s.oauth_grant_id=g.id and s.user_id=g.user_id
  and s.device_id=g.device_id and s.client_id=g.client_id and s.decision='approved' and p_tool=any(s.tool_names)
  and exists(select 1 from jsonb_array_elements(s.policies) p where p->>'tool'=p_tool and p->>'policy_digest'=t.policy_digest))
 then raise exception 'Tool absent from confirmed exact set' using errcode='42501';end if;
 select * into pol from centraldark_private.commander_tool_policy where tool_name=p_tool;
 if not found or not centraldark_private.commander_boundary_valid(t.authorized_roots,t.constraints,pol.requires_roots) then raise exception 'Local root policy required' using errcode='42501'; end if;
 return t;
end $$;
revoke all on function centraldark_private.commander_tool_authority(uuid,text) from public,anon,authenticated,service_role;

create function public.mcp_commander_tool_reserve(p_access_digest text,p_tool text,p_args jsonb,p_request_key text,p_deadline timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; t centraldark_private.commander_tool_grants;
declare r centraldark_private.commander_tool_reservations; pol centraldark_private.commander_tool_policy;
declare v_digest text;
begin
 if p_access_digest is null or p_request_key is null or p_request_key !~ '^[a-f0-9]{64}$' or p_args is null or jsonb_typeof(p_args)<>'object'
    or octet_length(p_args::text)>65536 or p_deadline is null or p_deadline<=now() or p_deadline>now()+interval '5 minutes'
    then raise exception 'Invalid request reservation' using errcode='22023'; end if;
 select * into g from centraldark_private.commander_mcp_grants where access_digest=p_access_digest and access_expires_at>now() for update;
 if not found then raise exception 'Current OAuth access required' using errcode='42501'; end if;
 t:=centraldark_private.commander_tool_authority(g.id,p_tool);
 select * into pol from centraldark_private.commander_tool_policy where tool_name=p_tool;
 if exists(select 1 from jsonb_object_keys(p_args) k where not(k=any(pol.input_keys))) or not(p_args ?& pol.required_keys)
 then raise exception 'Argument keys outside exact schema' using errcode='22023'; end if;
 v_digest:=centraldark_private.commander_args_digest(p_args);
 select * into r from centraldark_private.commander_tool_reservations where oauth_grant_id=g.id and request_key=p_request_key for update;
 if found then
  if r.tool_grant_id<>t.id or r.tool_name<>p_tool or r.args_digest<>v_digest or r.args is distinct from p_args or r.policy_digest<>t.policy_digest
  then raise exception 'Conflicting request replay' using errcode='22023'; end if;
  return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'call_id',r.call_id,'args_digest',r.args_digest);
 end if;
 if (select count(*) from centraldark_private.commander_tool_reservations where oauth_grant_id=g.id and deadline>now() and decision='pending')>=4
 then raise exception 'Pending approval limit' using errcode='54000'; end if;
 insert into centraldark_private.commander_tool_reservations(tool_grant_id,oauth_grant_id,user_id,device_id,tool_name,request_key,args,args_digest,policy_digest,deadline)
 values(t.id,g.id,g.user_id,g.device_id,p_tool,p_request_key,p_args,v_digest,t.policy_digest,least(p_deadline,g.access_expires_at,coalesce(g.expires_at,p_deadline))) returning * into r;
 return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'args_digest',r.args_digest,'call_id',null);
end $$;

-- Device access credential is distinct from client OAuth. No browser/client bearer can approve.
-- The local client MUST validate the exact input schema, canonical roots and policy by guard,
-- render actual arguments and require a human confirmation for every write/execute (even
-- historical grant-only entries), then recheck the guard immediately before local effect.
create function centraldark_private.commander_tool_native_context(p_access_digest text,p_reservation uuid)
returns centraldark_private.commander_tool_reservations language plpgsql set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; t centraldark_private.commander_tool_grants; c centraldark_private.commander_device_credentials;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_access_digest and access_expires_at>now();
 if not found then raise exception 'Native device access required' using errcode='42501'; end if;
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation and user_id=c.user_id and device_id=c.device_id;
 if not found then raise exception 'Reservation not authorized' using errcode='42501'; end if;
 t:=centraldark_private.commander_tool_authority(r.oauth_grant_id,r.tool_name);
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,true);
 if not exists(select 1 from centraldark_private.commander_device_credentials where device_id=c.device_id and session_id=c.session_id and access_digest=p_access_digest and access_expires_at>now())
 then raise exception 'Native access changed' using errcode='42501'; end if;
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation for update;
 if not found or r.tool_grant_id<>t.id or r.policy_digest<>t.policy_digest or r.deadline<=now()
    or r.args_digest<>centraldark_private.commander_args_digest(r.args)
 then raise exception 'Reservation policy changed or expired' using errcode='42501'; end if;
 return r;
end $$;
revoke all on function centraldark_private.commander_tool_native_context(text,uuid) from public,anon,authenticated,service_role;

create function public.mcp_commander_tool_preflight(p_native_digest text,p_reservation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; t centraldark_private.commander_tool_grants; p centraldark_private.commander_tool_policy; g centraldark_private.commander_mcp_grants; ns uuid; policy jsonb;
begin
 r:=centraldark_private.commander_tool_native_context(p_native_digest,p_reservation);
 select * into t from centraldark_private.commander_tool_grants where id=r.tool_grant_id;
 select * into p from centraldark_private.commander_tool_policy where tool_name=r.tool_name;
 select * into g from centraldark_private.commander_mcp_grants where id=r.oauth_grant_id;
 select bound_session_id into ns from public.mcp_devices where id=r.device_id;
 policy:=jsonb_build_object('tool',r.tool_name,'schema_digest',p.schema_digest,'guard',p.guard,'authorized_roots',t.authorized_roots,'constraints',t.constraints);
 return jsonb_build_object('reservation_id',r.id,'owner_id',r.user_id,'device_id',r.device_id,'grant_id',r.oauth_grant_id,'client_id',g.client_id,'request_session_id',g.session_id,'native_session_id',ns,'resource',g.resource,
  'tool',r.tool_name,'args',r.args,'canonical_args',r.args::text,'args_digest',r.args_digest,
  'policy_digest',r.policy_digest,'schema_digest',p.schema_digest,'guard',p.guard,'canonical_policy',policy::text,
  'requires_confirmation',(p.effect<>'read'),'authorized_roots',t.authorized_roots,'constraints',t.constraints,
  'deadline',r.deadline,'decision',r.decision);
end $$;

create function public.mcp_commander_tool_decide(p_native_digest text,p_reservation uuid,p_args_digest text,p_policy_digest text,p_approve boolean,p_guard_ok boolean,p_local_confirmation boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; pol centraldark_private.commander_tool_policy; ns uuid; os uuid;
begin
 r:=centraldark_private.commander_tool_native_context(p_native_digest,p_reservation);
 select session_id into ns from centraldark_private.commander_device_credentials where device_id=r.device_id and access_digest=p_native_digest;
 select session_id into os from centraldark_private.commander_mcp_grants where id=r.oauth_grant_id;
 select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;
 if p_args_digest is distinct from r.args_digest or p_policy_digest is distinct from r.policy_digest or p_approve is null or p_guard_ok is null or p_local_confirmation is null
 then raise exception 'Decision envelope mismatch' using errcode='42501'; end if;
 if p_approve and (not p_guard_ok or (pol.effect<>'read' and not p_local_confirmation))
 then raise exception 'Local guard or explicit effect consent required' using errcode='42501'; end if;
 if r.decision<>'pending' then
   if (r.decision='approved') is distinct from p_approve or r.native_session_id is distinct from ns or r.local_confirmation is distinct from p_local_confirmation
      then raise exception 'Conflicting decision replay' using errcode='42501'; end if;
   return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'call_id',r.call_id);
 end if;
 if p_approve then
   insert into public.mcp_remote_calls(id,user_id,device_id,tool_name,tool_args,metadata,timeout_at,request_session_id)
   values(r.id,r.user_id,r.device_id,r.tool_name,r.args,jsonb_build_object('commander_authorization_version','remote-tool-v1','reservation_id',r.id,'oauth_grant_id',r.oauth_grant_id,'tool_grant_id',r.tool_grant_id,'args_digest',r.args_digest,'policy_digest',r.policy_digest),least(r.deadline,now()+interval '30 seconds'),os);
 end if;
 update centraldark_private.commander_tool_reservations set decision=case when p_approve then 'approved' else 'denied' end,decided_at=now(),native_session_id=ns,local_confirmation=p_local_confirmation,call_id=case when p_approve then id else null end where id=r.id returning * into r;
 return jsonb_build_object('reservation_id',r.id,'decision',r.decision,'call_id',r.call_id);
end $$;

create function public.mcp_commander_tool_claim(p_native_digest text,p_reservation uuid,p_args_digest text,p_policy_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; c public.mcp_remote_calls; pol centraldark_private.commander_tool_policy;
begin
 r:=centraldark_private.commander_tool_native_context(p_native_digest,p_reservation);
 select * into pol from centraldark_private.commander_tool_policy where tool_name=r.tool_name;
 if r.decision<>'approved' or r.call_id is null or r.args_digest is distinct from p_args_digest or r.policy_digest is distinct from p_policy_digest
    or (pol.effect<>'read' and r.local_confirmation is distinct from true) then raise exception 'Approved exact claim required' using errcode='42501'; end if;
 update public.mcp_remote_calls set status='executing',claim_id=gen_random_uuid(),claimed_at=now()
 where id=r.call_id and user_id=r.user_id and device_id=r.device_id and tool_name=r.tool_name and tool_args=r.args
 and metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text
 and metadata->>'args_digest'=r.args_digest and metadata->>'policy_digest'=r.policy_digest and status='pending' and timeout_at>now()
 returning * into c;
 if not found then return null; end if;
 return public.mcp_commander_tool_preflight(p_native_digest,p_reservation)||jsonb_build_object('call_id',c.id,'claim_id',c.claim_id,'tool_name',c.tool_name,'tool_args',c.tool_args,'timeout_at',c.timeout_at);
end $$;

revoke all on function public.mcp_commander_tool_reserve(text,text,jsonb,text,timestamptz),public.mcp_commander_tool_preflight(text,uuid),public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean),public.mcp_commander_tool_claim(text,uuid,text,text) from public,anon,authenticated,service_role;
-- Candidate remains disabled even for backend service role until new issuer and native guards pass.
-- No grants, existing scope expansion, API wiring, or executor registration here.

CREATE OR REPLACE FUNCTION public.mcp_commander_pending(p_user uuid, p_session uuid, p_device uuid)
 RETURNS TABLE(call_id uuid, device_id uuid)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform centraldark_private.commander_lock_device(p_user,p_device,p_session,true);
  return query select c.id,c.device_id from public.mcp_remote_calls c
    where c.user_id=p_user and c.device_id=p_device and c.status='pending' and not(c.metadata ? 'commander_authorization_version') and c.timeout_at>now()
    order by c.created_at limit 100;
end $function$;

CREATE OR REPLACE FUNCTION public.mcp_commander_claim(p_user uuid, p_session uuid, p_device uuid, p_call uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d public.mcp_devices; c public.mcp_remote_calls;
begin
  d:=centraldark_private.commander_lock_device(p_user,p_device,p_session,true);
  select * into c from public.mcp_remote_calls where id=p_call and device_id=p_device and user_id=p_user
    and status='pending' and not(metadata ? 'commander_authorization_version') and timeout_at>now() for update;
  if not found then return null; end if;
  perform centraldark_private.commander_assert_session(p_user,c.request_session_id,true);
  if not(c.tool_name=any(d.allowed_tools)) then raise exception 'Tool grant lost' using errcode='42501'; end if;
  update public.mcp_remote_calls set status='executing',claim_id=gen_random_uuid(),claimed_at=now()
    where id=c.id and status='pending' returning * into c;
  if not found then return null; end if;
  return jsonb_build_object('call_id',c.id,'device_id',c.device_id,'tool_name',c.tool_name,
    'tool_args',c.tool_args,'metadata',c.metadata,'timeout_at',c.timeout_at,'claim_id',c.claim_id);
end $function$;

-- Pending authorization notices expose only minimal identifiers, not arguments.
-- Per-reservation preflight is the authoritative read of exact args and grant.
create function public.mcp_commander_tool_pending_approvals(p_native_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c centraldark_private.commander_device_credentials;
begin
 select * into c from centraldark_private.commander_device_credentials where access_digest=p_native_digest and access_expires_at>now();
 if not found then raise exception 'Native device access required' using errcode='42501'; end if;
 perform centraldark_private.commander_lock_device(c.user_id,c.device_id,c.session_id,true);
 return coalesce((select jsonb_agg(jsonb_build_object('reservation_id',r.id,'tool',r.tool_name) order by r.created_at)
   from (select r.* from centraldark_private.commander_tool_reservations r join centraldark_private.commander_tool_grants t on t.id=r.tool_grant_id
   join centraldark_private.commander_mcp_grants g on g.id=r.oauth_grant_id where r.user_id=c.user_id and r.device_id=c.device_id and
   r.decision='pending' and r.deadline>now() and t.revoked_at is null and g.revoked_at is null and
   (g.grant_mode='session' or g.expires_at>now()) and g.scope='mcp.tools'
   order by r.created_at limit 16) r),'[]'::jsonb);
end $$;

create function public.mcp_commander_tool_finish(p_native_digest text,p_reservation uuid,p_claim uuid,p_status text,p_result jsonb,p_error text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_tool_reservations; c public.mcp_remote_calls;
begin
 r:=centraldark_private.commander_tool_native_context(p_native_digest,p_reservation);
 if r.decision<>'approved' or r.call_id is null or p_claim is null or p_status is null or p_status not in ('completed','failed')
 or (p_status='completed' and (p_result is null or p_error is not null or octet_length(p_result::text)>524288))
 or (p_status='failed' and (p_result is not null or p_error is distinct from 'LOCAL_EXECUTION_FAILED'))
 then raise exception 'Invalid terminal receipt' using errcode='22023'; end if;
 update public.mcp_remote_calls set status=p_status,result=p_result,error_message=p_error
 where id=r.call_id and user_id=r.user_id and device_id=r.device_id and claim_id=p_claim and tool_args=r.args
 and metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text
 and metadata->>'args_digest'=r.args_digest and metadata->>'policy_digest'=r.policy_digest
 and status='executing' and timeout_at>now();
 if found then return true; end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=r.user_id and device_id=r.device_id and claim_id=p_claim
 and metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text;
 if not found then return false; end if;
 return c.status=p_status and c.result is not distinct from p_result and c.error_message is not distinct from p_error;
end $$;

-- Output is a private receipt, NOT a public MCP tool result. A reviewed per-tool
-- output projection must remove secrets before any future API is wired.
create function public.mcp_commander_tool_result(p_access_digest text,p_reservation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; r centraldark_private.commander_tool_reservations; t centraldark_private.commander_tool_grants; c public.mcp_remote_calls;
begin
 select * into g from centraldark_private.commander_mcp_grants where access_digest=p_access_digest and access_expires_at>now() for update;
 if not found then raise exception 'Current OAuth access required' using errcode='42501'; end if;
 select * into r from centraldark_private.commander_tool_reservations where id=p_reservation and oauth_grant_id=g.id and user_id=g.user_id and device_id=g.device_id;
 if not found then return null; end if;
 t:=centraldark_private.commander_tool_authority(g.id,r.tool_name);
 if r.tool_grant_id<>t.id or r.policy_digest<>t.policy_digest then raise exception 'Reservation policy changed' using errcode='42501'; end if;
 if r.call_id is null then return jsonb_build_object('reservation_id',r.id,'decision',r.decision); end if;
 select * into c from public.mcp_remote_calls where id=r.call_id and user_id=r.user_id and device_id=r.device_id and
 metadata->>'commander_authorization_version'='remote-tool-v1' and metadata->>'reservation_id'=r.id::text;
 if not found then return null; end if;
 return jsonb_build_object('reservation_id',r.id,'call_id',c.id,'status',c.status,'result',c.result,'error_message',c.error_message);
end $$;
revoke all on function public.mcp_commander_tool_pending_approvals(text),public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text),public.mcp_commander_tool_result(text,uuid) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.mcp_commander_finish(p_user uuid, p_session uuid, p_device uuid, p_call uuid, p_claim uuid, p_status text, p_result jsonb, p_error text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform centraldark_private.commander_lock_device(p_user,p_device,p_session,false);
  if p_status is null or p_status is null or p_status not in ('completed','failed') or p_claim is null
    or (p_status='completed' and p_result is null) or (p_status='failed' and coalesce(p_error,'')='')
    then raise exception 'Invalid terminal receipt' using errcode='22023'; end if;
  update public.mcp_remote_calls set status=p_status,result=case when p_status='completed' then p_result else null end,
    error_message=case when p_status='failed' then p_error else null end
    where id=p_call and user_id=p_user and device_id=p_device and claim_id=p_claim
      and status='executing' and timeout_at>now() and not(metadata ? 'commander_authorization_version');
  return found;
end $function$;

CREATE OR REPLACE FUNCTION public.mcp_commander_result(p_user uuid, p_session uuid, p_call uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare c public.mcp_remote_calls;
begin
  perform centraldark_private.commander_assert_session(p_user,p_session,true);
  select * into c from public.mcp_remote_calls where id=p_call and user_id=p_user and request_session_id=p_session and not(metadata ? 'commander_authorization_version');
  if not found then return null; end if;
  return jsonb_build_object('call_id',c.id,'status',c.status,'result',c.result,'error_message',c.error_message,
    'completed_at',c.completed_at,'timeout_at',c.timeout_at);
end $function$;

create or replace function public.mcp_commander_finish_once(
 p_user uuid,p_session uuid,p_device uuid,p_call uuid,p_claim uuid,p_status text,p_result jsonb,p_error text
) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.mcp_remote_calls;
begin
 perform centraldark_private.commander_lock_device(p_user,p_device,p_session,false);
 if p_status not in ('completed','failed') or p_claim is null
   or (p_status='completed' and (p_result is null or p_error is not null))
   or (p_status='failed' and (p_result is not null or coalesce(p_error,'')='')) then
    raise exception 'Invalid terminal receipt' using errcode='22023';
 end if;
 if public.mcp_commander_finish(p_user,p_session,p_device,p_call,p_claim,p_status,p_result,p_error) then
    return true;
 end if;
 select * into c from public.mcp_remote_calls where id=p_call and user_id=p_user and device_id=p_device and claim_id=p_claim and not(metadata ? 'commander_authorization_version');
 if not found then return false; end if;
 -- Lost final HTTP response can be acknowledged, but cannot cause re-execution or overwrite.
 return c.status=p_status and c.result is not distinct from p_result and c.error_message is not distinct from p_error;
end $$;
-- Immutable exact grant binding; new roots, constraints, tool or schema require a new consent.
create function centraldark_private.commander_tool_grant_guard()
returns trigger language plpgsql set search_path='' as $$
declare g centraldark_private.commander_mcp_grants; p centraldark_private.commander_tool_policy; expected text;
begin
 if tg_op='UPDATE' then
  if (to_jsonb(old)-'revoked_at') is distinct from (to_jsonb(new)-'revoked_at')
    or old.revoked_at is not null or new.revoked_at is null
  then raise exception 'Exact consent is immutable; revoke and obtain a new grant' using errcode='42501'; end if;
  return new;
 end if;
 select * into g from centraldark_private.commander_mcp_grants where id=new.oauth_grant_id;
 if not found or g.user_id<>new.user_id or g.device_id<>new.device_id or g.client_id<>new.client_id
  or g.scope is distinct from 'mcp.tools' or g.revoked_at is not null
  or new.owner_consent_at>now() or new.native_consent_at>now() or new.revoked_at is not null
 then raise exception 'Exact OAuth/client/device consent required' using errcode='42501'; end if;
 select * into p from centraldark_private.commander_tool_policy where tool_name=new.tool_name;
 if not exists(select 1 from centraldark_private.commander_toolsets s where s.oauth_grant_id=g.id and s.user_id=g.user_id and s.device_id=g.device_id and
 s.client_id=g.client_id and s.decision='approved' and new.tool_name=any(s.tool_names) and
 exists(select 1 from jsonb_array_elements(s.policies) x where x->>'tool'=new.tool_name and x->>'policy_digest'=new.policy_digest))
 then raise exception 'Grant absent from confirmed exact set' using errcode='42501';end if;
 if not found or not centraldark_private.commander_boundary_valid(new.authorized_roots,new.constraints,p.requires_roots)
 then raise exception 'Exact tool root policy required' using errcode='42501'; end if;
 expected:=centraldark_private.commander_args_digest(jsonb_build_object('tool',new.tool_name,'schema_digest',p.schema_digest,
  'guard',p.guard,'authorized_roots',new.authorized_roots,'constraints',new.constraints));
 if new.policy_digest is distinct from expected then raise exception 'Local policy digest mismatch' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function centraldark_private.commander_tool_grant_guard() from public,anon,authenticated,service_role;
create trigger commander_exact_tool_grant_immutable before insert or update on centraldark_private.commander_tool_grants
for each row execute function centraldark_private.commander_tool_grant_guard();

create or replace function public.mcp_commander_oauth_issue(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,p_client text,p_resource text,p_scope text,p_redirect text,p_code_digest text,p_challenge text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v_exp timestamptz;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 if p_scope is distinct from 'mcp.read' then raise exception 'Legacy issuer scope fixed' using errcode='23514'; end if;
 select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
 d:=centraldark_private.commander_lock_device(p_user,d.id,d.bound_session_id,true);
 if not('list_processes'=any(d.allowed_tools)) or d.last_seen<=now()-interval '90 seconds' then
   raise exception 'Device not ready or scope denied' using errcode='42501'; end if;
 v_exp:=case when d.binding_mode='persistent' then now()+interval '10 minutes' else least(now()+interval '10 minutes',d.grant_expires_at) end;
 if v_exp<=now()+interval '15 seconds' then raise exception 'Device grant expired' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and grant_mode='lease' and expires_at<=now();
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and (grant_mode='session' or (grant_mode='lease' and expires_at>now())) and revoked_at is null)>=8 then
   raise exception 'OAuth grant limit reached' using errcode='54000'; end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at)
 values(p_id,p_user,p_session,p_upstream_client,d.id,p_client,p_resource,p_scope,p_redirect,p_code_digest,p_challenge,least(now()+interval '60 seconds',v_exp),v_exp);
 return p_id;
end $$;

create or replace function public.mcp_commander_oauth_issue_persistent(p_user uuid,p_session uuid,p_upstream_client uuid,p_device uuid,p_id uuid,p_client text,p_resource text,p_scope text,p_redirect text,p_code_digest text,p_challenge text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.mcp_devices; v_exp timestamptz;
begin
 perform centraldark_private.commander_assert_oauth_session(p_user,p_session,p_upstream_client);
 if p_scope is distinct from 'mcp.read' then raise exception 'Legacy issuer scope fixed' using errcode='23514'; end if;
 select * into d from public.mcp_devices where id=p_device and user_id=p_user for update;
 if not found then raise exception 'Device not authorized' using errcode='42501'; end if;
 d:=centraldark_private.commander_lock_device(p_user,d.id,d.bound_session_id,true);
 if not('list_processes'=any(d.allowed_tools)) or d.last_seen<=now()-interval '90 seconds' then
   raise exception 'Device not ready or scope denied' using errcode='42501'; end if;
 if d.binding_mode is distinct from 'persistent' then raise exception 'Persistent consent requires a persistent device' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_session::text,0));
 delete from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and grant_mode='lease' and expires_at<=now();
 if (select count(*) from centraldark_private.commander_mcp_grants where user_id=p_user and session_id=p_session and (grant_mode='session' or (grant_mode='lease' and expires_at>now())) and revoked_at is null)>=8 then
   raise exception 'OAuth grant limit reached' using errcode='54000'; end if;
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,expires_at,grant_mode)
 values(p_id,p_user,p_session,p_upstream_client,d.id,p_client,p_resource,p_scope,p_redirect,p_code_digest,p_challenge,now()+interval '60 seconds',null,'session');
 return p_id;
end $$;
