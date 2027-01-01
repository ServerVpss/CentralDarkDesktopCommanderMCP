-- Commander-only metering reference configuration and immutable revisions.
-- No bootstrap actor, paid quota, billing or authorization change.
begin;
create table centraldark_private.commander_metering_config_revisions (
 version integer primary key check(version>0),
 enabled boolean not null,
 reference_calls integer not null check(reference_calls between 1 and 10000000),
 reference_rate_micros integer not null check(reference_rate_micros between 0 and 1000000000),
 currency text not null check(currency in ('USD','BRL')),
 changed_by uuid not null,
 updated_at timestamptz not null default statement_timestamp()
);
alter table centraldark_private.commander_metering_config_revisions enable row level security;
revoke all on table centraldark_private.commander_metering_config_revisions from public,anon,authenticated,service_role;
grant select,insert on table centraldark_private.commander_metering_config_revisions to service_role;

create function centraldark_private.commander_metering_reference()
returns jsonb language sql stable security invoker set search_path='' as $reference$
 select jsonb_build_object('enabled',r.enabled,'reference_calls',r.reference_calls,
  'reference_rate_micros',r.reference_rate_micros,'currency',r.currency,
  'version',r.version,'updated_at',r.updated_at)
 from centraldark_private.commander_metering_config_revisions r
 order by r.version desc limit 1
$reference$;
revoke all on function centraldark_private.commander_metering_reference() from public,anon,authenticated,service_role;
grant execute on function centraldark_private.commander_metering_reference() to service_role;

-- The existing binding validates the actual service role, browser session and account.
create function centraldark_private.commander_metering_require_admin(p_user uuid,p_session uuid)
returns void language plpgsql stable security invoker set search_path='' as $admin$
declare identity jsonb;
begin
 if current_setting('role',true) is distinct from 'service_role' or p_user is null or p_session is null then
  raise exception 'unauthorized' using errcode='42501';
 end if;
 identity:=public.mcp_validate_session_binding(p_user,p_session);
 if identity->'valid' is distinct from 'true'::jsonb or identity->>'user_id' is distinct from p_user::text
  or identity->>'session_id' is distinct from p_session::text or identity->>'role' is distinct from 'admin' then
  raise exception 'unauthorized' using errcode='42501';
 end if;
end $admin$;
revoke all on function centraldark_private.commander_metering_require_admin(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function centraldark_private.commander_metering_require_admin(uuid,uuid) to service_role;

create function public.mcp_commander_metering_get(p_user uuid,p_session uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $get$
begin
 perform centraldark_private.commander_metering_require_admin(p_user,p_session);
 return jsonb_build_object('ok',true,'user_id',p_user::text,'session_id',p_session::text,
  'simulation',centraldark_private.commander_metering_reference());
end $get$;

create function public.mcp_commander_metering_save(p_user uuid,p_session uuid,p_expected_version integer,
 p_enabled boolean,p_reference_calls integer,p_reference_rate_micros integer,p_currency text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $save$
declare current_version integer; saved centraldark_private.commander_metering_config_revisions%rowtype;
begin
 perform centraldark_private.commander_metering_require_admin(p_user,p_session);
 if p_expected_version is null or p_expected_version<0 or p_expected_version>=2147483647
  or p_enabled is null or p_reference_calls is null or p_reference_calls not between 1 and 10000000
  or p_reference_rate_micros is null or p_reference_rate_micros not between 0 and 1000000000
  or p_currency is null or p_currency not in ('USD','BRL') then
  raise exception 'invalid_metering_config' using errcode='22023';
 end if;
 select coalesce(max(version),0) into current_version from centraldark_private.commander_metering_config_revisions;
 if current_version<>p_expected_version then raise exception 'version_conflict' using errcode='40001'; end if;
 insert into centraldark_private.commander_metering_config_revisions(version,enabled,reference_calls,reference_rate_micros,currency,changed_by)
 values(p_expected_version+1,p_enabled,p_reference_calls,p_reference_rate_micros,p_currency,p_user)
 on conflict (version) do nothing returning * into saved;
 if not found then raise exception 'version_conflict' using errcode='40001'; end if;
 return jsonb_build_object('ok',true,'user_id',p_user::text,'session_id',p_session::text,
  'simulation',jsonb_build_object('enabled',saved.enabled,'reference_calls',saved.reference_calls,
   'reference_rate_micros',saved.reference_rate_micros,'currency',saved.currency,'version',saved.version,'updated_at',saved.updated_at));
end $save$;
-- Bounded admin audit projection; actor remains in the private immutable audit.
create function public.mcp_commander_admin_metering_history(p_user_id uuid,p_session_id uuid,
 p_before_revision integer,p_limit integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $history$
declare page jsonb; next_revision integer;
begin
 perform centraldark_private.commander_metering_require_admin(p_user_id,p_session_id);
 if p_limit is null or p_limit not between 1 and 100 or (p_before_revision is not null and p_before_revision<1) then
  raise exception 'invalid_metering_history' using errcode='22023';
 end if;
 with selected as (
  select r.version,r.enabled,r.reference_calls,r.reference_rate_micros,r.currency,r.updated_at,
   row_number() over(order by r.version desc) as n
  from centraldark_private.commander_metering_config_revisions r
  where p_before_revision is null or r.version<p_before_revision
  order by r.version desc limit p_limit+1
 )
 select coalesce(jsonb_agg(jsonb_build_object('version',version,'enabled',enabled,'reference_calls',reference_calls,
  'reference_rate_micros',reference_rate_micros,'currency',currency,'updated_at',updated_at)
  order by version desc) filter(where n<=p_limit),'[]'::jsonb),
  case when count(*)>p_limit then min(version) filter(where n<=p_limit) else null end
 into page,next_revision from selected;
 return jsonb_build_object('ok',true,'user_id',p_user_id::text,'session_id',p_session_id::text,
  'history',page,'next_before_revision',next_revision);
end $history$;
revoke all on function public.mcp_commander_admin_metering_history(uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_admin_metering_history(uuid,uuid,integer,integer) to service_role;

revoke all on function public.mcp_commander_metering_get(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.mcp_commander_metering_save(uuid,uuid,integer,boolean,integer,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_metering_get(uuid,uuid),public.mcp_commander_metering_save(uuid,uuid,integer,boolean,integer,integer,text) to service_role;
commit;
