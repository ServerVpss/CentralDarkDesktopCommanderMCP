-- Commander-specific, owner-scoped, append-only error evidence. No payloads or secrets.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
CREATE TABLE public.commander_error_logs (
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 source text NOT NULL CHECK (source IN ('mcp_gateway','native_gateway','http_gateway','database','device_report','operator_observation')),
 stage text NOT NULL CHECK (stage ~ '^[a-z][a-z0-9_]{0,39}$'),
 error_code text NOT NULL CHECK (error_code ~ '^[A-Z][A-Z0-9_]{0,63}$'),
 severity text NOT NULL DEFAULT 'error' CHECK (severity IN ('warning','error','critical')),
 user_id uuid,
 device_id uuid,
 tool_name text CHECK (tool_name ~ '^[a-z][a-z0-9_]{0,63}$'),
 correlation_id uuid,
 http_status integer CHECK (http_status BETWEEN 100 AND 599),
 elapsed_ms integer CHECK (elapsed_ms BETWEEN 0 AND 3600000),
 diagnostic_state text NOT NULL DEFAULT 'pending' CHECK (diagnostic_state IN ('pending','investigating','resolved','not_failure')),
 resolution_code text CHECK (resolution_code ~ '^[A-Z][A-Z0-9_]{0,63}$'),
 CHECK (device_id IS NULL OR user_id IS NOT NULL)
);
COMMENT ON TABLE public.commander_error_logs IS 'Sanitized Commander-only error receipts; cancellation is a warning, not proof of execution failure. Null owner is admin-only.';
ALTER TABLE public.commander_error_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commander_error_logs FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.commander_error_logs TO authenticated,service_role;
GRANT INSERT ON public.commander_error_logs TO service_role;
GRANT UPDATE (diagnostic_state,resolution_code) ON public.commander_error_logs TO service_role;
CREATE POLICY commander_error_logs_owner_read ON public.commander_error_logs FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE INDEX commander_error_logs_owner_time ON public.commander_error_logs(user_id,occurred_at DESC);
CREATE INDEX commander_error_logs_diagnostic ON public.commander_error_logs(diagnostic_state,occurred_at DESC);
CREATE UNIQUE INDEX commander_error_logs_db_receipt ON public.commander_error_logs(source,stage,error_code,correlation_id) WHERE source='database' AND correlation_id IS NOT NULL;
CREATE FUNCTION public.mcp_commander_record_error(
 p_event_id uuid,p_source text,p_stage text,p_code text,p_severity text,p_user uuid,p_device uuid,p_tool text,p_correlation uuid,p_http_status integer,p_elapsed_ms integer
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE safe_tool text;
BEGIN
 IF p_event_id IS NULL OR p_source NOT IN ('mcp_gateway','native_gateway','http_gateway','device_report','operator_observation') OR
 p_stage NOT IN ('request','authentication','authorization','catalog','reserve','queue','preflight','decision','claim','dispatch','result','timeout','transport','pairing','refresh','heartbeat','internal','diagnostic') OR
 p_code IS NULL OR p_code !~ '^[A-Z][A-Z0-9_]{0,63}$' OR
 p_severity NOT IN ('warning','error','critical') THEN RAISE EXCEPTION 'Invalid Commander error envelope' USING ERRCODE='22023'; END IF;
 IF p_device IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.mcp_devices d WHERE d.id=p_device AND d.user_id=p_user) THEN
   RAISE EXCEPTION 'Invalid Commander error owner/device binding' USING ERRCODE='42501';
 END IF;
 safe_tool:=CASE WHEN p_tool IS NULL THEN NULL WHEN p_tool IN ('get_tool_library','get_tool_result') OR EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=p_tool) THEN p_tool ELSE 'unknown' END;
 INSERT INTO public.commander_error_logs(event_id,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id,http_status,elapsed_ms)
 VALUES(p_event_id,p_source,p_stage,p_code,p_severity,p_user,p_device,safe_tool,p_correlation,p_http_status,p_elapsed_ms)
 ON CONFLICT(event_id) DO NOTHING;
 RETURN p_event_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.mcp_commander_record_error(uuid,text,text,text,text,uuid,uuid,text,uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_commander_record_error(uuid,text,text,text,text,uuid,uuid,text,uuid,integer,integer) TO service_role;

-- Terminal queue failures remain durable even if the HTTP response is lost.
CREATE FUNCTION centraldark_private.commander_capture_queue_error() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE ec text; safe_tool text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status THEN RETURN NEW; END IF; END IF;
 IF NEW.status NOT IN ('failed','timed_out','cancelled') THEN RETURN NEW; END IF;
 ec:=CASE NEW.status WHEN 'failed' THEN 'CALL_FAILED' WHEN 'timed_out' THEN 'CALL_TIMED_OUT' ELSE 'CALL_CANCELLED' END;
 safe_tool:=CASE WHEN EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=NEW.tool_name) THEN NEW.tool_name ELSE 'unknown' END;
 INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
 VALUES(coalesce(NEW.completed_at,clock_timestamp()),'database','result',ec,CASE WHEN NEW.status='cancelled' THEN 'warning' ELSE 'error' END,NEW.user_id,NEW.device_id,safe_tool,NEW.id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_ERROR_CAPTURE_FAILED queue'; RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION centraldark_private.commander_capture_queue_error() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER commander_capture_queue_error AFTER INSERT OR UPDATE OF status ON public.mcp_remote_calls FOR EACH ROW EXECUTE FUNCTION centraldark_private.commander_capture_queue_error();

CREATE FUNCTION centraldark_private.commander_capture_reservation_error() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE ec text; safe_tool text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.decision=NEW.decision THEN RETURN NEW; END IF; END IF;
 IF NEW.decision NOT IN ('denied','cancelled') OR NEW.call_id IS NOT NULL THEN RETURN NEW; END IF;
 ec:=CASE NEW.decision WHEN 'denied' THEN 'RESERVATION_DENIED_BEFORE_DISPATCH' ELSE 'RESERVATION_CANCELLED_BEFORE_DISPATCH' END;
 safe_tool:=CASE WHEN EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=NEW.tool_name) THEN NEW.tool_name ELSE 'unknown' END;
 INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
 VALUES(coalesce(NEW.cancelled_at,NEW.decided_at,clock_timestamp()),'database','reserve',ec,'warning',NEW.user_id,NEW.device_id,safe_tool,NEW.id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_ERROR_CAPTURE_FAILED reservation'; RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION centraldark_private.commander_capture_reservation_error() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER commander_capture_reservation_error AFTER INSERT OR UPDATE OF decision ON centraldark_private.commander_tool_reservations FOR EACH ROW EXECUTE FUNCTION centraldark_private.commander_capture_reservation_error();

-- Reconcile only previously persisted terminal receipts, not invented exceptions.
INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
SELECT coalesce(c.completed_at,c.created_at),'database','result',
CASE c.status WHEN 'failed' THEN 'CALL_FAILED' WHEN 'timed_out' THEN 'CALL_TIMED_OUT' ELSE 'CALL_CANCELLED' END,
CASE WHEN c.status='cancelled' THEN 'warning' ELSE 'error' END,c.user_id,c.device_id,
CASE WHEN EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=c.tool_name) THEN c.tool_name ELSE 'unknown' END,c.id
FROM public.mcp_remote_calls c WHERE c.status IN ('failed','timed_out','cancelled') ON CONFLICT DO NOTHING;
INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
SELECT coalesce(r.cancelled_at,r.decided_at,r.created_at),'database','reserve',
CASE r.decision WHEN 'denied' THEN 'RESERVATION_DENIED_BEFORE_DISPATCH' ELSE 'RESERVATION_CANCELLED_BEFORE_DISPATCH' END,
'warning',r.user_id,r.device_id,
CASE WHEN EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=r.tool_name) THEN r.tool_name ELSE 'unknown' END,r.id
FROM centraldark_private.commander_tool_reservations r WHERE r.decision IN ('denied','cancelled') AND r.call_id IS NULL ON CONFLICT DO NOTHING;
NOTIFY pgrst,'reload schema';
COMMIT;
