-- Commander commercial plan metadata only. Not a payment, quota or authorization gate.
begin;
create table centraldark_private.commander_plans (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$')
);
create table centraldark_private.commander_plan_revisions (
 plan_id uuid not null references centraldark_private.commander_plans(id),
 revision integer not null check(revision>0),
 name text not null check(char_length(name) between 1 and 120),
 description text not null check(char_length(description)<=2000),
 active boolean not null,
 currency text not null check(currency in ('USD','BRL')),
 price_minor integer check(price_minor>=0),
 renewal text not null check(renewal in ('month','year','lifetime','none')),
 monthly_limit_mode text not null check(monthly_limit_mode in ('unknown','limited','unlimited')),
 monthly_call_limit integer,
 changed_by uuid not null,
 changed_at timestamptz not null default statement_timestamp(),
 primary key(plan_id,revision),
 check ((monthly_limit_mode='limited' and monthly_call_limit is not null and monthly_call_limit>0) or (monthly_limit_mode in ('unknown','unlimited') and monthly_call_limit is null))
);
create table centraldark_private.commander_plan_tool_revisions (
 plan_id uuid not null,
 revision integer not null,
 tool_name text not null references centraldark_private.commander_tool_policy(tool_name),
 primary key(plan_id,revision,tool_name),
 foreign key(plan_id,revision) references centraldark_private.commander_plan_revisions(plan_id,revision)
);
create table centraldark_private.commander_account_plan_revisions (
 user_id uuid not null references auth.users(id) on delete cascade,
 revision integer not null check(revision>0),
 plan_id uuid,
 plan_revision integer,
 changed_by uuid not null,
 changed_at timestamptz not null default statement_timestamp(),
 primary key(user_id,revision),
 check ((plan_id is null)=(plan_revision is null)),
 foreign key(plan_id,plan_revision) references centraldark_private.commander_plan_revisions(plan_id,revision)
);
alter table centraldark_private.commander_plans enable row level security;
alter table centraldark_private.commander_plan_revisions enable row level security;
alter table centraldark_private.commander_plan_tool_revisions enable row level security;
alter table centraldark_private.commander_account_plan_revisions enable row level security;
revoke all on centraldark_private.commander_plans, centraldark_private.commander_plan_revisions, centraldark_private.commander_plan_tool_revisions, centraldark_private.commander_account_plan_revisions from public,anon,authenticated,service_role;
grant select,insert on centraldark_private.commander_plans, centraldark_private.commander_plan_revisions, centraldark_private.commander_plan_tool_revisions, centraldark_private.commander_account_plan_revisions to service_role;

create function centraldark_private.commander_plan_actor(p_user_id uuid,p_session_id uuid,p_require_admin boolean)
returns text language plpgsql stable security invoker set search_path='' as $$
declare v jsonb; r text;
begin
 if current_setting('role',true) is distinct from 'service_role' or auth.uid() is not null or p_user_id is null or p_session_id is null then
  raise exception 'commander_plan_unauthorized' using errcode='42501';
 end if;
 v:=public.mcp_validate_session_binding(p_user_id,p_session_id);
 r:=v->>'role';
 if v->'valid' is distinct from 'true'::jsonb or v->>'user_id' is distinct from p_user_id::text or v->>'session_id' is distinct from p_session_id::text or
    r is null or r not in ('admin','moderator','user') or (p_require_admin and r<>'admin') then
   raise exception 'commander_plan_unauthorized' using errcode='42501';
 end if;
 return r;
end $$;

create function centraldark_private.commander_plan_json(p_plan_id uuid,p_revision integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('plan_id',p.id,'revision',r.revision,'slug',p.slug,'name',r.name,'description',r.description,
 'active',r.active,'currency',r.currency,'price_minor',r.price_minor,'renewal',r.renewal,'monthly_limit_mode',r.monthly_limit_mode,
 'monthly_call_limit',r.monthly_call_limit,'tool_names',coalesce((select jsonb_agg(t.tool_name order by t.tool_name)
 from centraldark_private.commander_plan_tool_revisions t where t.plan_id=p.id and t.revision=r.revision),'[]'::jsonb),'changed_at',r.changed_at)
 from centraldark_private.commander_plans p join centraldark_private.commander_plan_revisions r on p.id=r.plan_id
 where p.id=p_plan_id and r.revision=p_revision
$$;

-- The existing technical policy table is deliberately not directly readable by service_role.
-- Expose only non-secret descriptor metadata to a verified account administrator.
create function centraldark_private.commander_plan_catalog_tools(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 return (select coalesce(jsonb_agg(jsonb_build_object('tool_name',tool_name,'effect',effect,'guard',guard,'schema_digest',schema_digest) order by tool_name),'[]'::jsonb) from centraldark_private.commander_tool_policy);
end $$;

create function public.mcp_commander_admin_plan_catalog(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v jsonb;
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 select coalesce(jsonb_agg(centraldark_private.commander_plan_json(h.plan_id,h.revision) order by p.slug),'[]'::jsonb)
 into v from (select plan_id,max(revision) revision from centraldark_private.commander_plan_revisions group by plan_id) h
 join centraldark_private.commander_plans p on p.id=h.plan_id;
 return jsonb_build_object('plans',v,'tools',centraldark_private.commander_plan_catalog_tools(p_user_id,p_session_id));
end $$;

create function public.mcp_commander_admin_save_plan(p_user_id uuid,p_session_id uuid,p_plan_id uuid,p_expected_revision integer,p_document jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_id uuid:=p_plan_id; v_head integer; v_slug text; v_tools text[]; v_price integer; v_limit integer; v_catalog jsonb; v_keys constant text[]:=array['slug','name','description','active','currency','price_minor','renewal','monthly_limit_mode','monthly_call_limit','tool_names'];
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 if p_expected_revision is null or p_expected_revision<0 or jsonb_typeof(p_document) is distinct from 'object' or not(p_document ?& v_keys) or (p_document-v_keys) is distinct from '{}'::jsonb then
   raise exception 'commander_plan_invalid' using errcode='22023';
 end if;
 if jsonb_typeof(p_document->'slug')<>'string' or jsonb_typeof(p_document->'name')<>'string' or jsonb_typeof(p_document->'description')<>'string'
 or jsonb_typeof(p_document->'active')<>'boolean' or jsonb_typeof(p_document->'currency')<>'string' or jsonb_typeof(p_document->'renewal')<>'string'
 or jsonb_typeof(p_document->'monthly_limit_mode')<>'string' or jsonb_typeof(p_document->'tool_names')<>'array' or (p_document->>'slug') !~ '^[a-z0-9][a-z0-9-]{0,62}$'
 or char_length(btrim(p_document->>'name')) not between 1 and 120 or char_length(p_document->>'name')>120 or char_length(p_document->>'description')>2000
 or (p_document->>'currency') not in ('USD','BRL') or (p_document->>'renewal') not in ('month','year','lifetime','none') or (p_document->>'monthly_limit_mode') not in ('unknown','limited','unlimited') then
  raise exception 'commander_plan_invalid' using errcode='22023';
 end if;
 if p_document->'price_minor'<>'null'::jsonb then
  if jsonb_typeof(p_document->'price_minor')<>'number' or (p_document->>'price_minor') !~ '^(0|[1-9][0-9]{0,9})$' or (p_document->>'price_minor')::numeric>2147483647 then
   raise exception 'commander_plan_invalid' using errcode='22023'; end if;
  v_price:=(p_document->>'price_minor')::integer;
 end if;
 if p_document->'monthly_call_limit'<>'null'::jsonb then
  if jsonb_typeof(p_document->'monthly_call_limit')<>'number' or (p_document->>'monthly_call_limit') !~ '^[1-9][0-9]{0,9}$' or (p_document->>'monthly_call_limit')::numeric>2147483647 then
   raise exception 'commander_plan_invalid' using errcode='22023'; end if;
  v_limit:=(p_document->>'monthly_call_limit')::integer;
 end if;
 if ((p_document->>'monthly_limit_mode')='limited') is distinct from (v_limit is not null) then raise exception 'commander_plan_invalid' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_document->'tool_names') t where jsonb_typeof(t)<>'string') then raise exception 'commander_plan_invalid' using errcode='22023'; end if;
 select coalesce(array_agg(t order by t),array[]::text[]) into v_tools from jsonb_array_elements_text(p_document->'tool_names') t;
 v_catalog:=centraldark_private.commander_plan_catalog_tools(p_user_id,p_session_id);
 if cardinality(v_tools)<>(select count(distinct t) from unnest(v_tools) t) or exists(select 1 from unnest(v_tools) t where not exists(select 1 from jsonb_array_elements(v_catalog) pol where pol->>'tool_name'=t)) then
   raise exception 'commander_plan_invalid_tool' using errcode='22023';
 end if;
 if v_id is null then
  if p_expected_revision<>0 then raise exception 'commander_plan_conflict' using errcode='40001'; end if;
  insert into centraldark_private.commander_plans(slug) values(p_document->>'slug') returning id into v_id;
  v_head:=0;
 else
  perform pg_advisory_xact_lock(hashtextextended(v_id::text,173801));
  select p.slug into v_slug from centraldark_private.commander_plans p where id=v_id;
  select max(revision) into v_head from centraldark_private.commander_plan_revisions where plan_id=v_id;
  if v_head is null or v_head<>p_expected_revision then raise exception 'commander_plan_conflict' using errcode='40001'; end if;
  if v_slug is distinct from p_document->>'slug' then raise exception 'commander_plan_immutable_slug' using errcode='22023'; end if;
  if (centraldark_private.commander_plan_json(v_id,v_head)-array['plan_id','revision','changed_at']) = (p_document-'tool_names') || jsonb_build_object('tool_names',to_jsonb(v_tools)) then
   return jsonb_build_object('plan',centraldark_private.commander_plan_json(v_id,v_head));
  end if;
 end if;
 insert into centraldark_private.commander_plan_revisions(plan_id,revision,name,description,active,currency,price_minor,renewal,monthly_limit_mode,monthly_call_limit,changed_by)
 values(v_id,v_head+1,p_document->>'name',p_document->>'description',(p_document->>'active')::boolean,p_document->>'currency',v_price,p_document->>'renewal',p_document->>'monthly_limit_mode',v_limit,p_user_id);
 insert into centraldark_private.commander_plan_tool_revisions(plan_id,revision,tool_name)
 select v_id,v_head+1,t from unnest(v_tools) t;
 return jsonb_build_object('plan',centraldark_private.commander_plan_json(v_id,v_head+1));
exception when unique_violation then raise exception 'commander_plan_conflict' using errcode='40001';
end $$;

create function public.mcp_commander_admin_save_assignment(p_user_id uuid,p_session_id uuid,p_target_user_id uuid,p_expected_revision integer,p_plan_id uuid,p_plan_revision integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_head centraldark_private.commander_account_plan_revisions; v_revision integer; v_active boolean; v_current integer; v_new centraldark_private.commander_account_plan_revisions;
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 if p_target_user_id is null or p_expected_revision is null or p_expected_revision<0 or ((p_plan_id is null)<>(p_plan_revision is null)) then raise exception 'commander_assignment_invalid' using errcode='22023'; end if;
 select * into v_head from centraldark_private.commander_account_plan_revisions where user_id=p_target_user_id order by revision desc limit 1;
 v_revision:=coalesce(v_head.revision,0);
 if p_expected_revision<>v_revision then raise exception 'commander_assignment_conflict' using errcode='40001'; end if;
 if v_revision>0 and v_head.plan_id is not distinct from p_plan_id and v_head.plan_revision is not distinct from p_plan_revision then
  return jsonb_build_object('assignment',to_jsonb(v_head)-'changed_by');
 end if;
 if p_plan_id is not null then
   perform pg_advisory_xact_lock(hashtextextended(p_plan_id::text,173801));
   select revision,active into v_current,v_active from centraldark_private.commander_plan_revisions where plan_id=p_plan_id order by revision desc limit 1;
   if v_current is null or v_current<>p_plan_revision or not v_active then raise exception 'commander_assignment_plan_unavailable' using errcode='22023'; end if;
 end if;
 insert into centraldark_private.commander_account_plan_revisions(user_id,revision,plan_id,plan_revision,changed_by)
 values(p_target_user_id,v_revision+1,p_plan_id,p_plan_revision,p_user_id) returning * into v_new;
 return jsonb_build_object('assignment',to_jsonb(v_new)-'changed_by');
exception when unique_violation then raise exception 'commander_assignment_conflict' using errcode='40001';
 when foreign_key_violation then raise exception 'commander_assignment_invalid_target' using errcode='22023';
end $$;

create function public.mcp_commander_admin_plan_assignments(p_user_id uuid,p_session_id uuid,p_after_user_id uuid,p_limit integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v jsonb; n integer;
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'commander_assignment_invalid_limit' using errcode='22023'; end if;
 with heads as (select distinct on (user_id) * from centraldark_private.commander_account_plan_revisions where p_after_user_id is null or user_id>p_after_user_id order by user_id,revision desc limit p_limit+1),
 p as (select * from heads order by user_id limit p_limit)
 select coalesce(jsonb_agg(to_jsonb(p)-'changed_by' order by p.user_id),'[]'::jsonb),(select count(*) from heads) into v,n from p;
 return jsonb_build_object('assignments',v,'has_more',n>p_limit);
end $$;

create function public.mcp_commander_account_plan(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_role text; v_head centraldark_private.commander_account_plan_revisions; v_plan jsonb;
begin
 v_role:=centraldark_private.commander_plan_actor(p_user_id,p_session_id,false);
 select * into v_head from centraldark_private.commander_account_plan_revisions where user_id=p_user_id order by revision desc limit 1;
 if v_head.plan_id is not null then v_plan:=centraldark_private.commander_plan_json(v_head.plan_id,v_head.plan_revision); end if;
 return jsonb_build_object('assignment',case when v_head.revision is null then null else to_jsonb(v_head)-'changed_by' end,'plan',v_plan,'role',v_role,
 'limit_mode',case when v_role='admin' then 'unlimited' else coalesce(v_plan->>'monthly_limit_mode','unknown') end);
end $$;

create function public.mcp_commander_admin_plan_history(p_user_id uuid,p_session_id uuid,p_plan_id uuid,p_target_user_id uuid,p_before_revision integer,p_limit integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v jsonb;
begin
 perform centraldark_private.commander_plan_actor(p_user_id,p_session_id,true);
 if (p_plan_id is null)=(p_target_user_id is null) or p_limit is null or p_limit not between 1 and 100 then raise exception 'commander_plan_history_invalid' using errcode='22023';end if;
 if p_plan_id is not null then
 select coalesce(jsonb_agg(centraldark_private.commander_plan_json(r.plan_id,r.revision)||jsonb_build_object('changed_by',r.changed_by) order by r.revision desc),'[]'::jsonb) into v
 from (select * from centraldark_private.commander_plan_revisions where plan_id=p_plan_id and (p_before_revision is null or revision<p_before_revision) order by revision desc limit p_limit) r;
 else
 select coalesce(jsonb_agg(to_jsonb(r) order by revision desc),'[]'::jsonb) into v from
 (select * from centraldark_private.commander_account_plan_revisions where user_id=p_target_user_id and (p_before_revision is null or revision<p_before_revision) order by revision desc limit p_limit) r;
 end if;
 return jsonb_build_object('history',v);
end $$;

revoke all on function centraldark_private.commander_plan_actor(uuid,uuid,boolean),centraldark_private.commander_plan_json(uuid,integer),centraldark_private.commander_plan_catalog_tools(uuid,uuid),public.mcp_commander_admin_plan_catalog(uuid,uuid),public.mcp_commander_admin_save_plan(uuid,uuid,uuid,integer,jsonb),public.mcp_commander_admin_save_assignment(uuid,uuid,uuid,integer,uuid,integer),public.mcp_commander_admin_plan_assignments(uuid,uuid,uuid,integer),public.mcp_commander_account_plan(uuid,uuid),public.mcp_commander_admin_plan_history(uuid,uuid,uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function centraldark_private.commander_plan_actor(uuid,uuid,boolean),centraldark_private.commander_plan_json(uuid,integer),centraldark_private.commander_plan_catalog_tools(uuid,uuid),public.mcp_commander_admin_plan_catalog(uuid,uuid),public.mcp_commander_admin_save_plan(uuid,uuid,uuid,integer,jsonb),public.mcp_commander_admin_save_assignment(uuid,uuid,uuid,integer,uuid,integer),public.mcp_commander_admin_plan_assignments(uuid,uuid,uuid,integer),public.mcp_commander_account_plan(uuid,uuid),public.mcp_commander_admin_plan_history(uuid,uuid,uuid,uuid,integer,integer) to service_role;
commit;

