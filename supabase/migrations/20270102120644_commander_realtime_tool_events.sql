-- Display-only lifecycle events on the existing owner-private channel.
-- No listener, event, or status grants a tool call or creates a reservation.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
CREATE FUNCTION public.mcp_commander_publish_tool_attempt(
 p_attempt uuid,p_user uuid,p_device uuid,p_tool text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE safe_tool text;
BEGIN
 IF p_attempt IS NULL OR p_user IS NULL OR p_device IS NULL OR NOT EXISTS(
 SELECT 1 FROM public.mcp_devices WHERE id=p_device AND user_id=p_user) THEN
 RAISE EXCEPTION 'Invalid Commander observation identity' USING ERRCODE='42501';
 END IF;
 safe_tool:=CASE WHEN p_tool IN ('get_tool_library','get_tool_result') OR EXISTS(SELECT 1 FROM centraldark_private.commander_tool_policy WHERE tool_name=p_tool) THEN p_tool ELSE 'unknown' END;
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',p_attempt,'correlation_id',p_attempt,'device_id',p_device,'tool_name',safe_tool,'stage','requested','occurred_at',clock_timestamp()),'commander_tool_event','user:'||p_user::text,true);
 RETURN p_attempt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.mcp_commander_publish_tool_attempt(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_commander_publish_tool_attempt(uuid,uuid,uuid,text) TO service_role;

CREATE FUNCTION centraldark_private.commander_broadcast_error() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $fn$
BEGIN
 IF NEW.user_id IS NOT NULL AND NEW.device_id IS NOT NULL THEN
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',NEW.event_id,'correlation_id',NEW.correlation_id,'device_id',NEW.device_id,'tool_name',NEW.tool_name,'stage','error','error_code',NEW.error_code,'severity',NEW.severity,'http_status',NEW.http_status,'occurred_at',NEW.occurred_at),'commander_tool_event','user:'||NEW.user_id::text,true);
 END IF;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_ERROR_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION centraldark_private.commander_broadcast_error() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER commander_broadcast_error AFTER INSERT ON public.commander_error_logs FOR EACH ROW EXECUTE FUNCTION centraldark_private.commander_broadcast_error();

CREATE FUNCTION centraldark_private.commander_broadcast_reservation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE phase text;
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.decision IN ('denied','cancelled') THEN RETURN NEW; END IF;
   phase:='reserved';
 ELSIF OLD.decision IS DISTINCT FROM NEW.decision AND NEW.decision='approved' THEN
   phase:='approved';
 ELSE RETURN NEW; END IF;
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',NEW.id,'device_id',NEW.device_id,'tool_name',NEW.tool_name,'stage',phase,'occurred_at',clock_timestamp()),'commander_tool_event','user:'||NEW.user_id::text,true);
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_RESERVATION_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION centraldark_private.commander_broadcast_reservation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER commander_broadcast_reservation AFTER INSERT OR UPDATE OF decision ON centraldark_private.commander_tool_reservations FOR EACH ROW EXECUTE FUNCTION centraldark_private.commander_broadcast_reservation();

CREATE FUNCTION centraldark_private.commander_broadcast_call_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,centraldark_private AS $fn$
DECLARE phase text;
BEGIN
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status THEN RETURN NEW; END IF; END IF;
 phase:=CASE NEW.status WHEN 'pending' THEN 'queued' WHEN 'executing' THEN 'received' WHEN 'completed' THEN 'completed' ELSE NULL END;
 IF phase IS NULL THEN RETURN NEW; END IF;
 -- "received" describes the persisted claim, not successful native dispatch.
 PERFORM realtime.send(jsonb_build_object('version',1,'event_id',gen_random_uuid(),'correlation_id',NEW.id,'device_id',NEW.device_id,'tool_name',NEW.tool_name,'stage',phase,'occurred_at',clock_timestamp()),'commander_tool_event','user:'||NEW.user_id::text,true);
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'COMMANDER_CALL_BROADCAST_FAILED'; RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION centraldark_private.commander_broadcast_call_stage() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER commander_broadcast_call_stage AFTER INSERT OR UPDATE OF status ON public.mcp_remote_calls FOR EACH ROW EXECUTE FUNCTION centraldark_private.commander_broadcast_call_stage();
NOTIFY pgrst,'reload schema';
COMMIT;
