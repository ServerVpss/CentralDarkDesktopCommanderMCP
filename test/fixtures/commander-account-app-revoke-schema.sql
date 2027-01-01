-- Minimal synthetic fixture; run only in an empty disposable database.
create schema auth;
create schema centraldark_private;
create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
create table public.mcp_devices(id uuid primary key,user_id uuid not null,revoked_at timestamptz);
create table centraldark_private.commander_mcp_grants(id uuid primary key,user_id uuid not null,device_id uuid not null,client_id text not null,revoked_at timestamptz);
create table centraldark_private.commander_tool_grants(oauth_grant_id uuid,user_id uuid,device_id uuid,client_id text,revoked_at timestamptz);
create table centraldark_private.commander_toolsets(id uuid,user_id uuid,device_id uuid,client_id text,decision text);
create function public.mcp_validate_session_binding(p_user_id uuid,p_session_id uuid) returns jsonb language sql as $$
 select jsonb_build_object('valid',p_user_id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid and p_session_id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaab'::uuid,'user_id',p_user_id,'session_id',p_session_id,'role','user')
$$;
