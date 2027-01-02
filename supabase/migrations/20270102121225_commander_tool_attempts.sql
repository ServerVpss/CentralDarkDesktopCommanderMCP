-- One durable observation per logical MCP request. This is not a queue or an execution grant.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
CREATE TABLE public.commander_tool_attempts (
 attempt_id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 device_id uuid NOT NULL,
 tool_name text NOT NULL CHECK(tool_name ~ '^[a-z][a-z0-9_]{0,63}$'),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 returned_at timestamptz,
 response_state text NOT NULL DEFAULT 'requested' CHECK(response_state IN ('requested','response_ok','response_error')),
 response_receipt_id uuid,
 elapsed_ms integer CHECK(elapsed_ms BETWEEN 0 AND 3600000),
 CHECK((returned_at IS NULL)=(response_state='requested'))
);
COMMENT ON TABLE public.commander_tool_attempts IS 'Observation only: response_ok is an MCP response, not proof of native execution. Existing reservations and remote_calls are authoritative.';
ALTER TABLE public.commander_tool_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commander_tool_attempts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.commander_tool_attempts TO authenticated,service_role;
GRANT INSERT ON public.commander_tool_attempts TO service_role;
GRANT UPDATE(returned_at,response_state,response_receipt_id,elapsed_ms) ON public.commander_tool_attempts TO service_role;
CREATE POLICY commander_tool_attempts_owner_read ON public.commander_tool_attempts FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE INDEX commander_tool_attempts_owner_time ON public.commander_tool_attempts(user_id,requested_at DESC);
CREATE INDEX commander_tool_attempts_device_time ON public.commander_tool_attempts(device_id,requested_at DESC);
CREATE OR REPLACE FUNCTION public.mcp_commander_publish_tool_attempt(p_attempt uuid,p_user uuid,p_device uuid,p_tool text) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE safe_tool text; inserted integer;
BEGIN
 IF p_attempt IS NULL OR p_user IS NULL OR p_device IS NULL OR NOT EXISTS(SELECT 1 FROM public.mcp_devices WHERE id=p_device AND user_id=p_user) THEN
 RAISE EXCEPTION 'Invalid Commander observation identity' USING ERRCODE='42501';
 END IF;
 safe_tool:=coalesce(centraldark_private.commander_observation_tool_name(p_tool),'unknown');
 INSERT INTO public.commander_tool_attempts(attempt_id,user_id,device_id,tool_name) VALUES(p_attempt,p_user,p_device,safe_tool) ON CONFLICT(attempt_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 IF inserted=0 AND NOT EXISTS(SELECT 1 FROM public.commander_tool_attempts WHERE attempt_id=p_attempt AND user_id=p_user AND device_id=p_device AND tool_name=safe_tool) THEN
 RAISE EXCEPTION 'Observation identity mismatch' USING ERRCODE='42501';
 END IF;
 IF inserted=1 THEN
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',p_attempt,'correlation_id',p_attempt,'trace_id',p_attempt,'device_id',p_device,'tool_name',safe_tool,'stage','requested','occurred_at',clock_timestamp()),'commander_tool_event','user:'||p_user::text,true);
 END IF;
 RETURN p_attempt;
END;
$fn$;
CREATE FUNCTION public.mcp_commander_complete_tool_attempt(p_attempt uuid,p_user uuid,p_device uuid,p_status text,p_elapsed_ms integer,p_reservation uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $fn$
DECLARE event_row public.commander_tool_attempts%ROWTYPE;
BEGIN
 IF p_status NOT IN ('response_ok','response_error') OR p_elapsed_ms IS NULL OR p_elapsed_ms NOT BETWEEN 0 AND 3600000 THEN
 RAISE EXCEPTION 'Invalid observation response' USING ERRCODE='22023';
 END IF;
 UPDATE public.commander_tool_attempts SET returned_at=clock_timestamp(),response_state=p_status,elapsed_ms=p_elapsed_ms,response_receipt_id=p_reservation
 WHERE attempt_id=p_attempt AND user_id=p_user AND device_id=p_device AND returned_at IS NULL RETURNING * INTO event_row;
 IF FOUND THEN
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',p_attempt,'trace_id',p_attempt,'receipt_ref',p_reservation,'device_id',p_device,'tool_name',event_row.tool_name,'stage',p_status,'elapsed_ms',p_elapsed_ms,'occurred_at',event_row.returned_at),'commander_tool_event','user:'||p_user::text,true);
 ELSIF NOT EXISTS(SELECT 1 FROM public.commander_tool_attempts WHERE attempt_id=p_attempt AND user_id=p_user AND device_id=p_device) THEN
 RAISE EXCEPTION 'Observation request not found' USING ERRCODE='42501';
 END IF;
 RETURN p_attempt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.mcp_commander_complete_tool_attempt(uuid,uuid,uuid,text,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_commander_complete_tool_attempt(uuid,uuid,uuid,text,integer,uuid) TO service_role;
CREATE OR REPLACE FUNCTION centraldark_private.commander_broadcast_reservation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE phase text; trace uuid;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.decision IN ('denied','cancelled') THEN RETURN NEW; END IF;
  phase:='reserved';
 ELSIF OLD.decision IS DISTINCT FROM NEW.decision AND NEW.decision='approved' THEN phase:='approved';
 ELSE RETURN NEW; END IF;
 IF NEW.request_key ~ '^[0-9a-f]{64}$' THEN trace:=substring(NEW.request_key from 1 for 32)::uuid; END IF;
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',NEW.id,'trace_id',trace,'device_id',NEW.device_id,'tool_name',centraldark_private.commander_observation_tool_name(NEW.tool_name),'stage',phase,'occurred_at',clock_timestamp()),'commander_tool_event','user:'||NEW.user_id::text,true);
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_RESERVATION_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
NOTIFY pgrst,'reload schema';
COMMIT;
