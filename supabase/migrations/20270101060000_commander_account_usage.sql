-- Account portal metering: count retained Commander queue rows only.
-- No new ledger, quota, billing or mutation. Device deletion can remove history.
begin;
create function public.mcp_commander_account_usage(p_user uuid,p_session uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $usage$
declare
 identity jsonb;
 observed timestamptz := statement_timestamp();
 month_start timestamp := date_trunc('month',observed at time zone 'America/Bahia');
 utc_month_start timestamp := date_trunc('month',observed at time zone 'UTC');
 history jsonb;
 comparison_history jsonb;
begin
 if current_setting('role',true) is distinct from 'service_role' or p_user is null or p_session is null then
  raise exception 'unauthorized' using errcode='42501';
 end if;
 identity := public.mcp_validate_session_binding(p_user,p_session);
 if identity->'valid' is distinct from 'true'::jsonb or identity->>'user_id' is distinct from p_user::text
  or identity->>'session_id' is distinct from p_session::text then
  raise exception 'unauthorized' using errcode='42501';
 end if;

 with months as (
  select m as local_month from generate_series(month_start-interval '5 months',month_start,interval '1 month') m
 ), counted as (
  select date_trunc('month',c.created_at at time zone 'America/Bahia') as local_month,
   count(*) as calls,count(*) filter (where c.status='completed') as completed
  from public.mcp_remote_calls c
  where c.user_id=p_user
   and c.created_at>=((month_start-interval '5 months') at time zone 'America/Bahia')
   and c.created_at<observed
  group by 1
 )
 select jsonb_agg(jsonb_build_object('month',to_char(m.local_month,'YYYY-MM'),
  'calls',coalesce(c.calls,0),'completed',coalesce(c.completed,0)) order by m.local_month)
 into history from months m left join counted c using(local_month);

 -- The comparison uses UTC completion time, not the Bahia creation-time ledger.
 -- Confirmed returned results are a lower bound; generic terminal failures are
 -- unclassified and excluded from any simulated charge. Reference exemptions:
 -- upstream wonderwhy-er/DesktopCommanderMCP@f293ae3f src/utils/monthly-usage.ts.
 with months as (
  select m as utc_month from generate_series(utc_month_start-interval '5 months',utc_month_start,interval '1 month') m
 ), counted as (
  select date_trunc('month',c.completed_at at time zone 'UTC') as utc_month,
   count(*) filter(where c.status='completed' and c.result is not null and c.result<>'null'::jsonb) as calls,
   count(*) filter(where c.status='failed') as unclassified_failed
  from public.mcp_remote_calls c
  where c.user_id=p_user and c.claimed_at is not null
   and c.completed_at>=((utc_month_start-interval '5 months') at time zone 'UTC')
   and c.completed_at<observed
   and c.status in ('completed','failed')
   and c.tool_name not in ('ping','shutdown','force_terminate','kill_process','list_sessions','list_processes','get_usage_stats')
  group by 1
 )
 select jsonb_agg(jsonb_build_object('month',to_char(m.utc_month,'YYYY-MM'),
  'calls',coalesce(c.calls,0),'unclassified_failed',coalesce(c.unclassified_failed,0)) order by m.utc_month)
 into comparison_history from months m left join counted c using(utc_month);

 return jsonb_build_object('ok',true,'user_id',p_user::text,'session_id',p_session::text,
  'role',identity->>'role','as_of',observed,'history',history,'comparison_history',comparison_history,
  'simulation',centraldark_private.commander_metering_reference());
end $usage$;
revoke all on function public.mcp_commander_account_usage(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mcp_commander_account_usage(uuid,uuid) to service_role;
commit;
