export const CATALOG_PATH = "/device/account/catalog";
type Presence = "online" | "offline" | "unknown";
type Availability = "ready" | "not_granted" | "not_ready" | "unknown";
type Verification = "confirmed" | "failed" | "unknown" | "untested";
type LastStatus = "pending" | "executing" | "completed" | "failed" | "cancelled" | "timed_out" | "denied" | null;
type FailureClass = "none" | "timeout" | "authorization" | "cancelled" | "unknown";
type LastOutcome = "local_policy_rejected" | "os_permission_denied";
export type ExpectedTool = {name:string;effect:string;guard:string};
export type CatalogTool = ExpectedTool & {schema_digest:string;availability:Availability;verification:Verification;receipt_at:string|null;last_success_at:string|null;last_status:LastStatus;failure_class:FailureClass;last_outcome?:LastOutcome};
export type CatalogDevice = { device_id:string;device_name:string;presence:Presence;tools:CatalogTool[] };
export type CatalogSnapshot = {as_of:string;devices:CatalogDevice[]};
export type DisplayStatus = "ON" | "OFF" | "BLOQUEADO" | "PENDENTE";
function obj(value:unknown):Record<string,unknown>{
  if(value===null||typeof value!=="object"||Array.isArray(value))throw Error("invalid catalog object");
  return value as Record<string,unknown>;
}
function enumValue<T extends string>(value:unknown,allowed:readonly T[]):T{
  if(typeof value!=="string"||!(allowed as readonly string[]).includes(value))throw Error("invalid catalog enum");
  return value as T;
}
function string(value:unknown):string{
  if(typeof value!=="string"||!value.trim())throw Error("invalid catalog string");
  return value;
}
function timestamp(value:unknown,ceiling=Infinity):string{
  const v=string(value);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v))||Date.parse(v)>ceiling)throw Error("invalid catalog timestamp");
  return v;
}
export function readCatalog(value:unknown,expected:readonly ExpectedTool[]):CatalogSnapshot{
  const root=obj(value);
  if(root.ok!==true||!Array.isArray(root.devices))throw Error("invalid catalog response");
  const as_of=timestamp(root.as_of);
  const limit=Date.parse(as_of);
  const allowed=new Map(expected.map(tool=>[tool.name,tool]));
  if(allowed.size!==31||expected.length!==31)throw Error("invalid local catalog");
  const seen=new Set<string>();
  const devices=root.devices.map(raw=>{
    const d=obj(raw);const device_id=string(d.device_id),device_name=string(d.device_name);
    if(seen.has(device_id)||!Array.isArray(d.tools)||d.tools.length!==allowed.size)throw Error("invalid device catalog");
    seen.add(device_id);
    const presence=enumValue(d.presence,["online","offline","unknown"]);
    const toolsSeen=new Set<string>();
    const tools=d.tools.map(rawTool=>{
      const t=obj(rawTool),name=string(t.name),policy=allowed.get(name);
      if(!policy||toolsSeen.has(name)||t.effect!==policy.effect||t.guard!==policy.guard||typeof t.schema_digest!=="string"||!/^[a-f0-9]{64}$/.test(t.schema_digest))throw Error("invalid tool identity");
      toolsSeen.add(name);
      const availability=enumValue(t.availability,["ready","not_granted","not_ready","unknown"]);
      const verification=enumValue(t.verification,["confirmed","failed","unknown","untested"]);
      const receipt_at=t.receipt_at===null?null:timestamp(t.receipt_at,limit);
      const last_success_at=t.last_success_at===null?null:timestamp(t.last_success_at,limit);
      const last_status=t.last_status===null?null:enumValue(t.last_status,["pending","executing","completed","failed","cancelled","timed_out","denied"]);
      const failure_class=enumValue(t.failure_class,["none","timeout","authorization","cancelled","unknown"]);
      const last_outcome=t.last_outcome===undefined||t.last_outcome===null?null:enumValue(t.last_outcome,["local_policy_rejected","os_permission_denied"]);
      if(verification==="confirmed"&&(!receipt_at||last_status!=="completed"||failure_class!=="none"))throw Error("invalid confirmed receipt");
      if(last_outcome!==null&&(last_status!=="failed"||verification!=="failed"||failure_class!=="unknown"||!receipt_at))throw Error("invalid classified failure receipt");
      return {...policy,schema_digest:t.schema_digest,availability,verification,receipt_at,last_success_at,last_status,failure_class,...(last_outcome!==null?{last_outcome}:{})};
    });
    return {device_id,device_name,presence,tools};
  });
  return {as_of,devices};
}
export function toolStatus(tool:CatalogTool|undefined,presence:Presence="unknown"):DisplayStatus{
  if(!tool)return "PENDENTE";
  if(tool.availability==="not_granted")return "BLOQUEADO";
  if(presence==="offline"||tool.availability==="not_ready")return "OFF";
  if(presence==="online"&&tool.availability==="ready"&&tool.verification==="confirmed")return "ON";
  // A failure receipt is not by itself evidence of a broken implementation.
  return "PENDENTE";
}
export function toolStatusReason(tool:CatalogTool|undefined,presence:Presence="unknown"):string{
  if(!tool)return "Consulta ainda não confirmada";
  if(tool.availability==="not_granted")return "Sem autorização vigente";
  if(presence==="offline")return "Dispositivo offline";
  if(tool.availability==="not_ready")return "Disponibilidade não pronta";
  if(toolStatus(tool,presence)==="ON")return "Disponível e verificada";
  if(presence!=="online")return "Presença não confirmada";
  if(tool.availability!=="ready")return "Prontidão não comprovada";
  return "Resultado ainda não comprovado";
}
export function receiptLabel(tool:CatalogTool|undefined):string{
  if(!tool)return "Sem prova consultada";
  if(tool.verification==="confirmed")return "Retorno confirmado";
  if(tool.last_status==="timed_out"||tool.failure_class==="timeout")return "Tempo limite excedido";
  if(tool.last_status==="denied"||tool.failure_class==="authorization")return "Autorização recusada";
  if(tool.last_status==="cancelled"||tool.failure_class==="cancelled")return "Chamada cancelada";
  if(tool.last_outcome==="local_policy_rejected")return "Ação recusada pelas regras locais";
  if(tool.last_outcome==="os_permission_denied")return "Sem permissão no sistema";
  if(tool.verification==="failed"||tool.last_status==="failed")return "Falha registrada; causa não comprovada";
  if(tool.last_status==="completed")return "Retorno registrado; verificação pendente";
  if(tool.last_status==="pending"||tool.last_status==="executing")return "Chamada ainda em andamento";
  return "Sem resultado comprovado";
}
