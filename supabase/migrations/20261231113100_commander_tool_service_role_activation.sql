-- C13 activation: only the existing trusted commercial backend service role may
-- execute these exact entry points. No table privileges, no user grants, no toolset
-- consent, no anonymous/authenticated/public privileges and no new scope are granted.
grant execute on function
 public.mcp_commander_toolset_prepare(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb),
 public.mcp_commander_toolset_pending(text),
 public.mcp_commander_toolset_preflight(text,uuid),
 public.mcp_commander_toolset_confirm(text,uuid,text,boolean,boolean),
 public.mcp_commander_toolset_status(uuid,uuid,uuid,uuid,text),
 public.mcp_commander_tool_list(text),
 public.mcp_commander_tool_reserve(text,text,jsonb,text,timestamptz),
 public.mcp_commander_tool_preflight(text,uuid),
 public.mcp_commander_tool_decide(text,uuid,text,text,boolean,boolean,boolean),
 public.mcp_commander_tool_claim(text,uuid,text,text),
 public.mcp_commander_tool_pending_approvals(text),
 public.mcp_commander_tool_finish(text,uuid,uuid,text,jsonb,text),
 public.mcp_commander_tool_result(text,uuid)
to service_role;
