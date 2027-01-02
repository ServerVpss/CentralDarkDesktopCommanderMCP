-- Observation names are fixed to the product manifest, not arbitrary client strings.
-- No SELECT on private authorization policy is granted to telemetry.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
CREATE FUNCTION centraldark_private.commander_observation_tool_name(p_tool text) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $name$
SELECT CASE WHEN p_tool IS NULL THEN NULL WHEN p_tool IN ('capture_window','create_directory','edit_block','force_terminate','get_config','get_file_info','get_more_search_results','get_recent_tool_calls','get_tool_library','get_tool_result','get_usage_stats','get_window_state','interact_with_process','interact_with_window','kill_process','list_directory','list_monitors','list_processes','list_searches','list_sessions','list_windows','move_agent_cursor','move_file','read_file','read_multiple_files','read_process_output','set_config_value','set_halo_state','start_process','start_search','stop_search','write_file','write_pdf') THEN p_tool ELSE 'unknown' END;
$name$;
REVOKE ALL ON FUNCTION centraldark_private.commander_observation_tool_name(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION centraldark_private.commander_observation_tool_name(text) TO service_role;
CREATE OR REPLACE FUNCTION public.mcp_commander_record_error(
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
 safe_tool:=centraldark_private.commander_observation_tool_name(p_tool);
 INSERT INTO public.commander_error_logs(event_id,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id,http_status,elapsed_ms)
 VALUES(p_event_id,p_source,p_stage,p_code,p_severity,p_user,p_device,safe_tool,p_correlation,p_http_status,p_elapsed_ms)
 ON CONFLICT(event_id) DO NOTHING;
 RETURN p_event_id;
END;
$fn$;
CREATE OR REPLACE FUNCTION centraldark_private.commander_capture_queue_error() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE ec text; safe_tool text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status THEN RETURN NEW; END IF; END IF;
 IF NEW.status NOT IN ('failed','timed_out','cancelled') THEN RETURN NEW; END IF;
 ec:=CASE NEW.status WHEN 'failed' THEN 'CALL_FAILED' WHEN 'timed_out' THEN 'CALL_TIMED_OUT' ELSE 'CALL_CANCELLED' END;
 safe_tool:=centraldark_private.commander_observation_tool_name(NEW.tool_name);
 INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
 VALUES(coalesce(NEW.completed_at,clock_timestamp()),'database','result',ec,CASE WHEN NEW.status='cancelled' THEN 'warning' ELSE 'error' END,NEW.user_id,NEW.device_id,safe_tool,NEW.id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_ERROR_CAPTURE_FAILED queue'; RETURN NEW;
END;
$fn$;
CREATE OR REPLACE FUNCTION centraldark_private.commander_capture_reservation_error() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE ec text; safe_tool text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.decision=NEW.decision THEN RETURN NEW; END IF; END IF;
 IF NEW.decision NOT IN ('denied','cancelled') OR NEW.call_id IS NOT NULL THEN RETURN NEW; END IF;
 ec:=CASE NEW.decision WHEN 'denied' THEN 'RESERVATION_DENIED_BEFORE_DISPATCH' ELSE 'RESERVATION_CANCELLED_BEFORE_DISPATCH' END;
 safe_tool:=centraldark_private.commander_observation_tool_name(NEW.tool_name);
 INSERT INTO public.commander_error_logs(occurred_at,source,stage,error_code,severity,user_id,device_id,tool_name,correlation_id)
 VALUES(coalesce(NEW.cancelled_at,NEW.decided_at,clock_timestamp()),'database','reserve',ec,'warning',NEW.user_id,NEW.device_id,safe_tool,NEW.id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_ERROR_CAPTURE_FAILED reservation'; RETURN NEW;
END;
$fn$;
CREATE OR REPLACE FUNCTION public.mcp_commander_publish_tool_attempt(
 p_attempt uuid,p_user uuid,p_device uuid,p_tool text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE safe_tool text;
BEGIN
 IF p_attempt IS NULL OR p_user IS NULL OR p_device IS NULL OR NOT EXISTS(
 SELECT 1 FROM public.mcp_devices WHERE id=p_device AND user_id=p_user) THEN
 RAISE EXCEPTION 'Invalid Commander observation identity' USING ERRCODE='42501';
 END IF;
 safe_tool:=centraldark_private.commander_observation_tool_name(p_tool);
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',p_attempt,'correlation_id',p_attempt,'device_id',p_device,'tool_name',safe_tool,'stage','requested','occurred_at',clock_timestamp()),'commander_tool_event','user:'||p_user::text,true);
 RETURN p_attempt;
END;
$fn$;
CREATE OR REPLACE FUNCTION centraldark_private.commander_broadcast_reservation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE phase text;
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.decision IN ('denied','cancelled') THEN RETURN NEW; END IF;
   phase:='reserved';
 ELSIF OLD.decision IS DISTINCT FROM NEW.decision AND NEW.decision='approved' THEN
   phase:='approved';
 ELSE RETURN NEW; END IF;
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',NEW.id,'device_id',NEW.device_id,'tool_name',centraldark_private.commander_observation_tool_name(NEW.tool_name),'stage',phase,'occurred_at',clock_timestamp()),'commander_tool_event','user:'||NEW.user_id::text,true);
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_RESERVATION_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
CREATE OR REPLACE FUNCTION centraldark_private.commander_broadcast_call_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE phase text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status THEN RETURN NEW; END IF; END IF;
 phase:=CASE NEW.status WHEN 'pending' THEN 'queued' WHEN 'executing' THEN 'received' WHEN 'completed' THEN 'completed' ELSE NULL END;
 IF phase IS NULL THEN RETURN NEW; END IF;
 -- "received" describes the persisted claim, not successful native dispatch.
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',NEW.id,'device_id',NEW.device_id,'tool_name',centraldark_private.commander_observation_tool_name(NEW.tool_name),'stage',phase,'occurred_at',clock_timestamp()),'commander_tool_event','user:'||NEW.user_id::text,true);
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_CALL_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
NOTIFY pgrst,'reload schema';
COMMIT;
