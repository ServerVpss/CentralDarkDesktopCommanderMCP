-- Universal CIMD public OAuth clients (OpenCode, Hermes and other compatible apps).
-- Reuses existing grants/toolsets/RPCs. No new table, client registry, permission system or execution surface.
-- ChatGPT remains valid and keeps its existing callback; loopback redirect ports follow RFC 8252.
begin;
do $guard$
begin
 if md5(pg_get_functiondef('centraldark_private.commander_account_catalog_private(uuid,uuid)'::regprocedure)) is distinct from '83169acd687fa519acc183084ea237a9'
  or md5(pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure)) is distinct from 'e28b3ee1e91009928e9c7329eee88b31'
  or coalesce(md5(pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure)),'') not in ('2ba0ed7e8d53851741c12b5b54f828cc','054b71bab0bd7ab26cb70099ecefe646')
 then raise exception 'Commander OAuth CIMD baseline drift'; end if;
 if (select count(*) from pg_constraint where conname in (
   'commander_mcp_grants_client_id_check','commander_mcp_grants_redirect_uri_check',
   'commander_tool_grants_client_id_check','commander_toolsets_client_id_check',
   'commander_toolsets_redirect_uri_check'))<>5 then
  raise exception 'Commander OAuth CIMD constraint baseline drift';
 end if;
end $guard$;

create or replace function centraldark_private.commander_valid_oauth_client_id(p text)
returns boolean language sql immutable set search_path='' as $client$
 select p is not null
  and char_length(p) between 8 and 512
  and p ~ '^https://[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+(:[0-9]{1,5})?/[A-Za-z0-9._~%!$&''()*+,;=:@/-]+$'
$client$;
revoke all on function centraldark_private.commander_valid_oauth_client_id(text) from public,anon,authenticated,service_role;

create or replace function centraldark_private.commander_valid_oauth_redirect_uri(p text)
returns boolean language sql immutable set search_path='' as $redirect$
 select p is not null
  and char_length(p) between 8 and 2048
  and p !~ '[[:space:]"''<>]'
  and strpos(p,chr(92))=0 and strpos(p,'#')=0
  and p ~ '^[A-Za-z][A-Za-z0-9+.-]*://[^/@?#[:space:]"''<>]+(/[^?#[:space:]"''<>]*)?(\?[^#[:space:]"''<>]*)?$'
  and p !~* '^(javascript|data|vbscript|file|blob):'
$redirect$;
revoke all on function centraldark_private.commander_valid_oauth_redirect_uri(text) from public,anon,authenticated,service_role;

alter table centraldark_private.commander_mcp_grants drop constraint commander_mcp_grants_client_id_check;
alter table centraldark_private.commander_mcp_grants add constraint commander_mcp_grants_client_id_check
 check (centraldark_private.commander_valid_oauth_client_id(client_id));
alter table centraldark_private.commander_mcp_grants drop constraint commander_mcp_grants_redirect_uri_check;
alter table centraldark_private.commander_mcp_grants add constraint commander_mcp_grants_redirect_uri_check
 check (centraldark_private.commander_valid_oauth_redirect_uri(redirect_uri));

alter table centraldark_private.commander_tool_grants drop constraint commander_tool_grants_client_id_check;
alter table centraldark_private.commander_tool_grants add constraint commander_tool_grants_client_id_check
 check (centraldark_private.commander_valid_oauth_client_id(client_id));

alter table centraldark_private.commander_toolsets drop constraint commander_toolsets_client_id_check;
alter table centraldark_private.commander_toolsets add constraint commander_toolsets_client_id_check
 check (centraldark_private.commander_valid_oauth_client_id(client_id));
alter table centraldark_private.commander_toolsets drop constraint commander_toolsets_redirect_uri_check;
alter table centraldark_private.commander_toolsets add constraint commander_toolsets_redirect_uri_check
 check (centraldark_private.commander_valid_oauth_redirect_uri(redirect_uri));

-- Narrow source replacement preserves every other invariant/lock/limit in the current bodies.
do $patch$
declare fn text; old text; new text; amended text;
begin
 select pg_get_functiondef('centraldark_private.commander_account_catalog_private(uuid,uuid)'::regprocedure) into fn;
 old:=$old$  where g.user_id=p_user and g.scope='mcp.tools' and g.client_id='https://chatgpt.com/oauth/client.json'$old$;
 new:=$new$  where g.user_id=p_user and g.scope='mcp.tools' and centraldark_private.commander_valid_oauth_client_id(g.client_id)$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander catalog client patch anchor drift';end if;
 execute amended;

 select pg_get_functiondef('public.mcp_commander_tool_library(text,text)'::regprocedure) into fn;
 old:=$old$ if not found or g.scope is distinct from 'mcp.tools' or g.client_id is distinct from 'https://chatgpt.com/oauth/client.json'$old$;
 new:=$new$ if not found or g.scope is distinct from 'mcp.tools' or g.client_id is null or not centraldark_private.commander_valid_oauth_client_id(g.client_id)$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander library client patch anchor drift';end if;
 execute amended;

 select pg_get_functiondef('public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb)'::regprocedure) into fn;
 old:=$old$ or p_redirect is distinct from 'https://chatgpt.com/connector_platform_oauth_redirect'$old$;
 new:=$new$ or p_redirect is null or not centraldark_private.commander_valid_oauth_redirect_uri(p_redirect)$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander prepare redirect patch anchor drift';end if;
 fn:=amended;
 old:=$old$ or p_client is distinct from 'https://chatgpt.com/oauth/client.json'$old$;
 new:=$new$ or p_client is null or not centraldark_private.commander_valid_oauth_client_id(p_client)$new$;
 amended:=replace(fn,old,new);
 if amended=fn or (length(fn)-length(replace(fn,old,'')))<>length(old) then raise exception 'Commander prepare client patch anchor drift';end if;
 execute amended;
end $patch$;

do $post$
begin
 if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','centraldark_private') and p.prosrc ilike '%chatgpt%') then
  raise exception 'Commander OAuth hardcoded client remains';
 end if;
 if not centraldark_private.commander_valid_oauth_client_id('https://chatgpt.com/oauth/client.json')
  or not centraldark_private.commander_valid_oauth_client_id('https://opencode.ai/oauth/opencode/client.json')
  or not centraldark_private.commander_valid_oauth_client_id('https://hermesagent.com/oauth/client-metadata.json')
  or centraldark_private.commander_valid_oauth_client_id('http://127.0.0.1/client.json')
  or centraldark_private.commander_valid_oauth_client_id('https://bad.invalid/client.json?x=1')
  or not centraldark_private.commander_valid_oauth_redirect_uri('https://chatgpt.com/connector_platform_oauth_redirect')
  or not centraldark_private.commander_valid_oauth_redirect_uri('http://127.0.0.1:46531/callback')
  or not centraldark_private.commander_valid_oauth_redirect_uri('http://127.0.0.1:27890/callback')
  or not centraldark_private.commander_valid_oauth_redirect_uri('http://localhost:27890/callback')
  or centraldark_private.commander_valid_oauth_redirect_uri('javascript:alert(1)')
  or centraldark_private.commander_valid_oauth_redirect_uri('https://chatgpt.com/cb#fragment') then
  raise exception 'Commander OAuth client format check failed';
 end if;
end $post$;
commit;
