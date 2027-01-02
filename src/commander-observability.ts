import {createHash,randomUUID} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';

const manifest=JSON.parse(readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
const tools=new Set<string>([...manifest.tools.filter((t:any)=>t.policy.remotePotential).map((t:any)=>t.name),'get_tool_library','get_tool_result']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Identity={ownerId:string;deviceId:string};
type Source='mcp_gateway'|'native_gateway'|'http_gateway';
type Stage='request'|'authentication'|'authorization'|'catalog'|'reserve'|'queue'|'preflight'|'decision'|'claim'|'dispatch'|'result'|'timeout'|'transport'|'pairing'|'refresh'|'heartbeat'|'internal'|'diagnostic';
type Failure={stage:Stage;code:string;severity:'warning'|'error'|'critical'};
const safeTool=(tool:unknown)=>typeof tool==='string'&&tools.has(tool)?tool:'unknown';
const safeId=(value:unknown)=>typeof value==='string'&&uuid.test(value)?value:null;
const safeCode=(code:unknown)=>typeof code==='string'&&/^[A-Z][A-Z0-9_]{0,63}$/.test(code)?code:'UNCLASSIFIED_FAILURE';
const safeIdentity=(p?:Identity|null)=>p&&safeId(p.ownerId)&&safeId(p.deviceId)?{p_user:p.ownerId,p_device:p.deviceId}:{p_user:null,p_device:null};
export const traceId=(sessionId:string,grantId:string,requestId:string)=>{
 const h=createHash('sha256').update(JSON.stringify([sessionId,grantId,requestId])).digest('hex');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-');
};
const failure=(stage:Stage,code:string,severity:Failure['severity']='error'):Failure=>({stage,code,severity});
const fixed=new Map<string,Failure>([
 ['TOOL_HANDLER_EXCEPTION',failure('internal','TOOL_HANDLER_EXCEPTION')],
 ['Sessão inválida.',failure('authentication','MCP_SESSION_INVALID','warning')],
 ['Autorização expirada ou revogada.',failure('authorization','AUTHORIZATION_EXPIRED_OR_REVOKED','warning')],
 ['Permissão exata ausente.',failure('authorization','EXACT_PERMISSION_MISSING','warning')],
 ['Ferramenta ou argumentos não autorizados.',failure('authorization','TOOL_OR_ARGUMENTS_REJECTED','warning')],
 ['Argumentos inválidos.',failure('request','ARGUMENTS_INVALID','warning')],
 ['Ferramenta não autorizada.',failure('authorization','TOOL_NOT_AUTHORIZED','warning')],
 ['Autorize as capacidades adicionais no dispositivo antes de executar.',failure('authorization','ADDITIONAL_CONSENT_REQUIRED','warning')],
 ['Dispositivo autorizado indisponível.',failure('queue','DEVICE_UNAVAILABLE')],
 ['Argumentos fora das capacidades autorizadas do dispositivo.',failure('preflight','NATIVE_ARGUMENTS_REJECTED','warning')],
 ['Cancelamento seguro indisponível.',failure('reserve','SAFE_CANCEL_UNAVAILABLE')],
 ['Solicitação cancelada.',failure('request','REQUEST_CANCELLED','warning')],
 ['Autorização expirada.',failure('authorization','AUTHORIZATION_EXPIRED','warning')],
 ['Reserva não confirmada.',failure('reserve','RESERVATION_UNCONFIRMED')],
 ['Fila não confirmou a chamada.',failure('queue','QUEUE_UNCONFIRMED')],
 ['Recibo indisponível ou não autorizado.',failure('result','RECEIPT_UNAVAILABLE')],
 ['Recibo inválido.',failure('result','RECEIPT_INVALID')],
 ['Resultado não autorizado.',failure('result','RESULT_NOT_AUTHORIZED','warning')],
 ['Resultado visual inválido.',failure('result','VISUAL_RESULT_INVALID')],
 ['Resultado local inválido.',failure('result','NATIVE_RESULT_INVALID')],
 ['Resultado fora dos limites.',failure('result','RESULT_LIMIT_EXCEEDED')],
 ['Prazo de confirmação encerrado.',failure('timeout','CONFIRMATION_DEADLINE')],
 ['Tempo de confirmação encerrado; nenhuma outra execução iniciada.',failure('timeout','CONFIRMATION_DEADLINE')],
 ['Falha ao confirmar autorização; nenhuma execução adicional iniciada.',failure('internal','EXACT_CONFIRMATION_FAILED')],
 ['Falha ao confirmar a chamada; nenhuma outra execução iniciada.',failure('internal','CALL_CONFIRMATION_FAILED')],
 ['A execução local não foi concluída.',failure('dispatch','NATIVE_CALL_NOT_COMPLETED')],
 ['Consulta de recibo invalida.',failure('request','HISTORICAL_RECEIPT_INVALID','warning')],
 ['Recibo indisponivel ou nao autorizado.',failure('result','HISTORICAL_RECEIPT_UNAVAILABLE','warning')],
 ['Consulta de biblioteca invalida.',failure('catalog','LIBRARY_REQUEST_INVALID','warning')],
 ['Biblioteca indisponivel ou nao autorizada.',failure('catalog','LIBRARY_UNAVAILABLE','warning')],
]);
const outcomes=new Set(['local_policy_rejected','os_permission_denied','authorization_rejected','input_rejected','target_unavailable','platform_unsupported','device_unavailable','transport_uncertain','tool_internal_failure','cancelled','unclassified_failure']);
export function classifyToolFailure(result:unknown):Failure|null{
 if(!result||typeof result!=='object'||(result as any).isError!==true)return null;
 const v=(result as any).content?.[0]?.text;
 if(typeof v!=='string')return failure('result','TOOL_ERROR_UNCLASSIFIED');
 const mapped=fixed.get(v);if(mapped)return mapped;
 // Only exact, trusted response fields. Never store free-form message, arguments or output.
 if(v.length<=2048)try{
  const r=JSON.parse(v);
  if(r?.status==='confirmation_deadline')return failure('timeout','CONFIRMATION_DEADLINE');
  if(r?.status==='receipt_unavailable')return failure('result','RECEIPT_UNAVAILABLE');
  if(typeof r?.code==='string'&&outcomes.has(r.code))return failure(r.code==='transport_uncertain'?'transport':r.code==='authorization_rejected'?'authorization':'dispatch',r.code.toUpperCase(),r.code==='cancelled'||r.code==='authorization_rejected'?'warning':'error');
 }catch{/* no payload crosses the boundary */}
 return failure('result','TOOL_ERROR_UNCLASSIFIED');
}
export function responseReservation(result:unknown):string|null{
 if(!result||typeof result!=='object')return null;
 const r=result as any;
 const known=safeId(r.structuredContent?.reservation_id??r.structuredContent?.call_id);
 if(known)return known;
 const v=r.content?.[0]?.text;
 if(typeof v!=='string'||v.length>524288)return null;
 try{const j=JSON.parse(v);return safeId(j?.reservation_id??j?.call_id);}catch{return null;}
}
export class CommanderObservability {
 private readonly anonymous=new Map<string,{minute:number,count:number}>();
 private readonly deferred:Array<{args:Record<string,unknown>;fallback:Record<string,unknown>}>=[];
 private draining=false;
 constructor(private readonly admin:Pick<SupabaseClient,'rpc'>){}
 private async write(name:string,args:Record<string,unknown>,fallback:Record<string,unknown>){
  try{
   const q=this.admin.rpc(name,args);
   const result=await q.abortSignal(AbortSignal.timeout(1500));
   if(!result.error&&result.data===(args.p_event_id??args.p_attempt))return true;
  }catch{/* deliberately no exception bodies, URLs, headers or arguments */}
  // The existing container log is the fallback evidence when Supabase is unavailable.
  console.warn(JSON.stringify({component:'commander_observability',code:'TELEMETRY_WRITE_UNCONFIRMED',...fallback}));
  return false;
 }
 private async drainDeferred(){
  if(this.draining)return;
  this.draining=true;
  try{
   // Only authenticated activity drains anonymous diagnostics. Never put a
   // database RPC on an unauthenticated request path.
   for(let i=0;i<4&&this.deferred.length;i++){
    const item=this.deferred[0];
    if(!await this.write('mcp_commander_record_error',item.args,item.fallback))break;
    this.deferred.shift();
   }
  }finally{this.draining=false;}
 }
 async attempt(p:Identity,tool:string,id:string){
  const scope=safeIdentity(p);if(!scope.p_user||!scope.p_device||!safeId(id))return;
  void this.drainDeferred();
  await this.write('mcp_commander_publish_tool_attempt',{p_attempt:id,...scope,p_tool:safeTool(tool)},{event_id:id,stage:'requested',tool:safeTool(tool)});
 }
 async finish(p:Identity,tool:string,id:string,started:number,result:unknown){
  const f=classifyToolFailure(result);
  const elapsed=Math.max(0,Math.min(3600000,Date.now()-started));
  const reservation=responseReservation(result);
  await this.write('mcp_commander_complete_tool_attempt',{p_attempt:id,...safeIdentity(p),p_status:f?'response_error':'response_ok',p_elapsed_ms:elapsed,p_reservation:reservation},{event_id:id,stage:'response',tool:safeTool(tool),status:f?'error':'ok'});
  if(f)await this.error('mcp_gateway',f,p,tool,id,null,elapsed);
 }
 async error(source:Source,f:Failure,p?:Identity|null,tool?:string|null,correlation?:string|null,http?:number|null,elapsed?:number|null){
  const scope=safeIdentity(p),code=safeCode(f.code);
  // Unknown identities are intentionally aggregated at the existing log boundary
  // to prevent anonymous Internet requests filling the database with arbitrary rows.
  if(!scope.p_user){
   const key=source+':'+f.stage+':'+code,minute=Math.floor(Date.now()/60000),prev=this.anonymous.get(key);
   if(prev?.minute===minute){prev.count++;if(prev.count>10){if(prev.count===11)console.warn(JSON.stringify({component:'commander_observability',code:'ANONYMOUS_ERROR_RATE_LIMIT',source,stage:f.stage,error_code:code}));return;}}
   else{if(this.anonymous.size>=128)this.anonymous.clear();this.anonymous.set(key,{minute,count:1});}
  }
  const id=randomUUID(),status=Number.isInteger(http)&&http!>=100&&http!<=599?http:null;
  const args={p_event_id:id,p_source:source,p_stage:f.stage,p_code:code,p_severity:f.severity,...scope,p_tool:tool==null?null:safeTool(tool),p_correlation:scope.p_user?safeId(correlation):null,p_http_status:status,p_elapsed_ms:Number.isInteger(elapsed)&&elapsed!>=0&&elapsed!<=3600000?elapsed:null};
  const fallback={event_id:id,source,stage:f.stage,error_code:code,http_status:status,tool:tool==null?null:safeTool(tool)};
  if(!scope.p_user){
   console.warn(JSON.stringify({component:'commander_observability',...fallback}));
   if(this.deferred.length<256)this.deferred.push({args,fallback});
   return;
  }
  if(!await this.write('mcp_commander_record_error',args,fallback)&&this.deferred.length<256)this.deferred.push({args,fallback});
 }
}
export function nativeRouteFailure(action:string,code:string,status:number):Failure{
 const stage:Stage=action==='pending'?'queue':action==='confirm'?'authorization':action==='decide'?'decision':action==='claim'?'claim':action==='finish'?'result':action==='preflight'?'preflight':'request';
 return failure(stage,'NATIVE_'+safeCode(code.toUpperCase()),status===401||status===403||status===409?'warning':'error');
}
