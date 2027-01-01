import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {nativeOutcomeTerminal,type NativeDispatchOutcome} from './commander-native-receipt.js';
import {validateRemoteToolArgs,linuxNativeProfileSchema,validateLinuxNativeToolArgs,type LinuxNativeProfile} from './commander-remote-tool-policy-preflight.mjs';
import {isClientMetadataUrl} from './commander-oauth-client.js';
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
type Principal={ownerId:string;sessionId:string;clientId:string;deviceId:string;grantId:string;resource:string;scopes:string[];expiresAt:number};
type Grant=Principal&{tool:string;scope:string;active:true;policyDigest?:string;schemaDigest?:string;effect?:string;guard?:string;linuxProfile?:LinuxNativeProfile};
type Reservation={reservation_id:string;args_digest?:string;decision?:string;call_id?:string|null;status?:string;result?:unknown;native_outcome?:NativeDispatchOutcome};
type Definition={name:string;title:string;description?:string;publicOutputSchema?:Record<string,unknown>;inputSchema:Record<string,unknown>;annotations:Record<string,unknown>;policy:{remotePotential:boolean;effect:string}};
type Options={
 authenticate:(token:string)=>Promise<Principal|null>;
 legacyAvailable?:(p:Principal)=>Promise<boolean>;
 legacyCall?:(token:string,p:Principal,key:string)=>Promise<unknown>;
 exactAuthority?:(token:string,p:Principal,tool:string)=>Promise<Grant|null>;
 reserve?:(accessDigest:string,tool:string,args:unknown,requestKey:string,deadline:string)=>Promise<Reservation|null>;
 inflightResult?:(grant:Grant,reservationId:string,argsDigest:string,deadline:number)=>Promise<Reservation|null>;
 cancelInflight?:(grant:Grant,reservationId:string,argsDigest:string)=>Promise<boolean>;
 projectResult?:(grant:Grant,result:unknown)=>Promise<unknown|null>;
 historicalResult?:(token:string,p:Principal,reservationId:string)=>Promise<HistoricalReceipt|null>;
 libraryResult?:(token:string,p:Principal,tool:string|null)=>Promise<unknown>;
 now?:()=>number;
};
// Public callers cannot assert native provenance. Keep the private digest/schema intact.
export function publicInputSchema(schema:Record<string,unknown>):Record<string,unknown>{
 const project=(x:unknown):unknown=>{
  if(Array.isArray(x))return x.map(project);
  if(!x||typeof x!=='object')return x;
  const y:Record<string,unknown>={};
  for(const [k,v] of Object.entries(x)){
   if(k==='properties'&&v&&typeof v==='object'&&!Array.isArray(v))y[k]=Object.fromEntries(Object.entries(v).filter(([name])=>!['__proto__','constructor','prototype','_meta','origin'].includes(name)).map(([name,value])=>[name,project(value)]));
   else if(k==='required'&&Array.isArray(v))y[k]=v.filter(name=>!['__proto__','constructor','prototype','_meta','origin'].includes(name));
   else y[k]=project(v);
  }
  return y;
 };
 return project(schema) as Record<string,unknown>;
}
export function publicExactDescriptor(d:Definition,linuxProfile?:LinuxNativeProfile){
 const schema=linuxProfile?linuxNativeProfileSchema(d.name,linuxProfile):d.inputSchema;
 if(!schema)throw Error('unsupported_native_profile_tool');
 return {name:d.name,title:d.title,description:d.description??d.title,inputSchema:publicInputSchema(schema),annotations:d.annotations,...(d.publicOutputSchema?{outputSchema:d.publicOutputSchema}:{})};
}

const defs=new Map<string,Definition>(manifest.tools.filter((x:Definition)=>x.policy.remotePotential).map((x:Definition)=>[x.name,x]));
const RESOURCE='https://mcp.centralldark.com/api/mcp';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const same=(a:Principal,b:Principal)=>a.ownerId===b.ownerId&&a.sessionId===b.sessionId&&a.clientId===b.clientId&&a.deviceId===b.deviceId&&a.grantId===b.grantId&&a.resource===b.resource;
const err=(message:string)=>({isError:true,content:[{type:'text',text:message}]});
const HISTORY_TOOL='get_tool_result';
type HistoricalReceipt={reservation_id:string;decision:string}|{reservation_id:string;call_id:string;status:string};
const historyDecisions=['pending','approved','denied','cancelled'];
const historyStatuses=['pending','executing','completed','failed','cancelled','timed_out'];
const uuidSchema={type:'string',pattern:'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'};
// Historical status is a server projection of the original authorized reservation.
// Never expose raw result, error, arguments, credentials or inferred physical effects.
export function projectHistoricalReceipt(id:string,value:unknown):HistoricalReceipt|null{
 if(!UUID.test(id)||!value||typeof value!=='object'||Array.isArray(value))return null;
 const r=value as Record<string,unknown>;
 if(r.reservation_id!==id)return null;
 if(r.call_id==null&&r.status==null&&typeof r.decision==='string'&&historyDecisions.includes(r.decision))return {reservation_id:id,decision:r.decision};
 if(r.call_id===id&&r.decision==null&&typeof r.status==='string'&&historyStatuses.includes(r.status))return {reservation_id:id,call_id:id,status:r.status};
 return null;
}
function historyDescriptor(){
 return {name:HISTORY_TOOL,title:'Consultar recibo anterior',description:'Consulta somente o estado registrado de uma reserva autorizada, inclusive com o dispositivo offline. Nao inicia nem repete a operacao.',
  inputSchema:{type:'object',properties:{reservation_id:uuidSchema},required:['reservation_id'],additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
  outputSchema:{type:'object',properties:{reservation_id:uuidSchema,call_id:uuidSchema,decision:{type:'string',enum:historyDecisions},status:{type:'string',enum:historyStatuses}},required:['reservation_id'],additionalProperties:false,oneOf:[{required:['decision'],not:{anyOf:[{required:['call_id']},{required:['status']}]}},{required:['call_id','status'],not:{required:['decision']}}]}};
}
// Recorded metadata is neither a live descriptor nor an execution grant.
const LIBRARY_TOOL='get_tool_library';
const recordedKind='recorded_library_v1';
const digestPattern='^[0-9a-f]{64}$',digestRe=/^[0-9a-f]{64}$/;
const toolPattern='^[a-z][a-z0-9_]{0,63}$',toolRe=/^[a-z][a-z0-9_]{0,63}$/;
const timestampRe=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const visualNames=new Set(['list_monitors','list_windows','get_window_state','capture_window','set_halo_state','move_agent_cursor','interact_with_window']);
const oldRecipe='ServerVpss/CentralDark@a95ed000c2e6684982ee629dc8bcc1ac1498c7c1:CentralDark-Core/.agents/skills/centraldark-operational-method/Skills/segredo-agente-remoto/references/commander-mcp.md';
const candidateRecipe='ServerVpss/CentralDarkDesktopCommanderMCP@sha256:4c2f883c96fe25e76bd100597408f873fa9dfb0376013080ceb7777593e5498b:docs/commander-tool-library.md#visual-recipes-candidate-evidence-only';
const missionRef='ServerVpss/CentralDarkDesktopCommanderMCP@151b004e89fdeb20080cc94fd3bc854370c35b1c:checkpoint/README.md#L525-L624';
const diagramRef='ServerVpss/CentralDarkDesktopCommanderMCP@151b004e89fdeb20080cc94fd3bc854370c35b1c:checkpoint/README.md#L587-L600';
const contractRef='ServerVpss/CentralDarkDesktopCommanderMCP@sha256:'+hash(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'))+':src/commander-tool-manifest.json';
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exactKeys=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const validTimestamp=(v:unknown):v is string=>typeof v==='string'&&timestampRe.test(v)&&Number.isFinite(Date.parse(v));
function canonicalJson(v:unknown,depth=0):string{
 if(depth>64)throw Error('schema_depth');
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(x=>canonicalJson(x,depth+1)).join(',')+']';
 if(object(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(v[k],depth+1)).join(',')+'}';
 throw Error('schema_shape');
}
const receiptKeys=['reservation_id','decision','created_at','decided_at','call_id','status','claimed_at','completed_at','cancelled_at'];
const receiptKeysV1=[...receiptKeys,'native_receipt'];
function recordedNativeReceipt(v:unknown,status:unknown):Record<string,unknown>|null|undefined{
 if(v===null)return null;
 if(!object(v)||!exactKeys(v,['version','native_dispatch_elapsed_ms','terminal'])||v.version!=='native_dispatch_v1'||v.terminal!==status||(status!=='completed'&&status!=='failed'))return undefined;
 const ms=v.native_dispatch_elapsed_ms;
 if(typeof ms!=='number'||!Number.isSafeInteger(ms)||ms<0||ms>45000)return undefined;
 return {version:'native_dispatch_v1',native_dispatch_elapsed_ms:ms,terminal:status};
}
function recordedReceipt(v:unknown,completedOnly=false):Record<string,unknown>|null|undefined{
 if(v===null)return null;
 if(!object(v)||(!exactKeys(v,receiptKeys)&&!exactKeys(v,receiptKeysV1))||typeof v.reservation_id!=='string'||!UUID.test(v.reservation_id)||typeof v.decision!=='string'||!historyDecisions.includes(v.decision)||!validTimestamp(v.created_at))return undefined;
 if(!['decided_at','claimed_at','completed_at','cancelled_at'].every(k=>v[k]===null||validTimestamp(v[k])))return undefined;
 if(v.call_id===null){if(v.status!==null||v.claimed_at!==null||v.completed_at!==null||completedOnly)return undefined;}
 else if(v.call_id!==v.reservation_id||typeof v.status!=='string'||!historyStatuses.includes(v.status))return undefined;
 if(completedOnly&&(v.status!=='completed'||!validTimestamp(v.completed_at)))return undefined;
 // Previous SQL version had no measurement. Preserve that absence as null,
 // not a fabricated zero. New version is accepted only with exact receipt.
 const native_receipt=recordedNativeReceipt(Object.prototype.hasOwnProperty.call(v,'native_receipt')?v.native_receipt:null,v.status);
 if(native_receipt===undefined)return undefined;
 return {...Object.fromEntries(receiptKeys.map(k=>[k,v[k]])),native_receipt};
}
const libraryKeys=['tool','guard','effect','schema_digest','policy_digest','contract_version','contract_ref','recipe_ref','recipe_status','mission_ref','diagram_ref','native_input_schema','last_recorded','last_completed'];
export function projectRecordedLibrary(value:unknown,selected:string|null):{kind:string;tools:Array<Record<string,unknown>>}|null{
 if(!object(value)||!exactKeys(value,['kind','tools'])||value.kind!==recordedKind||!Array.isArray(value.tools)||value.tools.length>(selected===null?31:1))return null;
 const seen=new Set<string>();const tools:Array<Record<string,unknown>>=[];
 for(const entry of value.tools){
  if(!object(entry)||!exactKeys(entry,libraryKeys)||typeof entry.tool!=='string'||(selected!==null&&entry.tool!==selected)||seen.has(entry.tool))return null;
  const d=defs.get(entry.tool);
  if(!d||entry.guard!==(d.policy as {guard?:string}).guard||entry.effect!==d.policy.effect||typeof entry.schema_digest!=='string'||!digestRe.test(entry.schema_digest)||typeof entry.policy_digest!=='string'||!digestRe.test(entry.policy_digest)||entry.contract_version!=='C13.8'||entry.mission_ref!==missionRef||entry.diagram_ref!==diagramRef||entry.contract_ref!==contractRef)return null;
  const candidate=visualNames.has(entry.tool);
  if(entry.recipe_status!==(candidate?'candidate':'reference')||entry.recipe_ref!==(candidate?candidateRecipe:oldRecipe))return null;
  if(!object(entry.native_input_schema)||hash(canonicalJson(d.inputSchema))!==entry.schema_digest||hash(canonicalJson(entry.native_input_schema))!==entry.schema_digest)return null;
  const last_recorded=recordedReceipt(entry.last_recorded),last_completed=recordedReceipt(entry.last_completed,true);
  if(last_recorded===undefined||last_completed===undefined||(last_recorded===null&&last_completed!==null))return null;
  seen.add(entry.tool);
  tools.push({tool:entry.tool,guard:entry.guard,effect:entry.effect,schema_digest:entry.schema_digest,policy_digest:entry.policy_digest,contract_version:entry.contract_version,contract_ref:entry.contract_ref,recipe_ref:entry.recipe_ref,recipe_status:entry.recipe_status,mission_ref:entry.mission_ref,diagram_ref:entry.diagram_ref,input_schema:publicInputSchema(d.inputSchema),last_recorded,last_completed});
 }
 const projected={kind:recordedKind,tools};return Buffer.byteLength(JSON.stringify(projected))<=524288?projected:null;
}
const stringSchema={type:'string',maxLength:512};
const timestampSchema={type:'string',pattern:timestampRe.source};
const nullable=(schema:Record<string,unknown>)=>({anyOf:[schema,{type:'null'}]});
const recordedNativeReceiptSchema={type:'object',additionalProperties:false,required:['version','native_dispatch_elapsed_ms','terminal'],properties:{version:{const:'native_dispatch_v1'},native_dispatch_elapsed_ms:{type:'integer',minimum:0,maximum:45000},terminal:{type:'string',enum:['completed','failed']}}};
const recordedReceiptSchema={type:'object',additionalProperties:false,required:receiptKeysV1,properties:{reservation_id:uuidSchema,decision:{type:'string',enum:historyDecisions},created_at:timestampSchema,decided_at:nullable(timestampSchema),call_id:nullable(uuidSchema),status:nullable({type:'string',enum:historyStatuses}),claimed_at:nullable(timestampSchema),completed_at:nullable(timestampSchema),cancelled_at:nullable(timestampSchema),native_receipt:nullable(recordedNativeReceiptSchema)}};
function libraryDescriptor(){
 return {name:LIBRARY_TOOL,title:'Consultar biblioteca registrada',description:'Consulta contratos, receitas de referencia e ultimo estado registrado das ferramentas autorizadas, mesmo com dispositivo offline. Nao comprova disponibilidade atual, nao autoriza nem executa ferramentas.',
 inputSchema:{type:'object',properties:{tool_name:{type:'string',pattern:toolPattern}},additionalProperties:false},
 annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
 outputSchema:{type:'object',additionalProperties:false,required:['kind','tools'],properties:{kind:{const:recordedKind},tools:{type:'array',maxItems:31,items:{type:'object',additionalProperties:false,required:libraryKeys.map(k=>k==='native_input_schema'?'input_schema':k),properties:{tool:{type:'string',pattern:toolPattern},guard:stringSchema,effect:stringSchema,schema_digest:{type:'string',pattern:digestPattern},policy_digest:{type:'string',pattern:digestPattern},contract_version:{const:'C13.8'},contract_ref:stringSchema,recipe_ref:stringSchema,recipe_status:{type:'string',enum:['reference','candidate']},mission_ref:stringSchema,diagram_ref:stringSchema,input_schema:{type:'object'},last_recorded:nullable(recordedReceiptSchema),last_completed:nullable(recordedReceiptSchema)}}}}}};
}
function bounded<T>(promise:Promise<T>,ms=4000):Promise<T>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('rpc_deadline')),ms);promise.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)})})}
/** Candidate server handler only. No scope issuer, approval, guard or native executor resides here.
 * exactAuthority must be an authoritative server read, not a scope inference or client declaration.
 * SQL reserve independently verifies exact grant. Native preflight/decision/claim independently checks
 * guards and human confirmation; never manufacture those proofs here.
 */
export class CommanderExactPublicTools {
 constructor(private readonly o:Options){}
 private now(){return this.o.now?.()??Date.now()}
 private async principal(token:string,session:Principal){
  const p=await bounded(this.o.authenticate(token));
  if(!p||!isClientMetadataUrl(p.clientId)||p.resource!==RESOURCE||!same(p,session)||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=this.now()||!Array.isArray(p.scopes)||p.scopes.length!==1)return null;
  return p;
 }
 private async exact(token:string,p:Principal,tool:string){
  if(!this.o.exactAuthority||!this.o.reserve||!this.o.inflightResult||!this.o.projectResult||!p.scopes.includes('mcp.tools'))return null;
  const g=await bounded(this.o.exactAuthority(token,p,tool));
  return g&&g.active===true&&g.tool===tool&&g.scope==='mcp.tools'&&g.ownerId===p.ownerId&&g.sessionId===p.sessionId&&g.clientId===p.clientId&&g.deviceId===p.deviceId&&g.grantId===p.grantId&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>this.now()?g:null;
 }
 async list(token:string,session:Principal){
  try{
   const p=await this.principal(token,session);if(!p)return [];
   const history=p.scopes[0]==='mcp.tools'&&session.scopes[0]==='mcp.tools'&&!!this.o.historicalResult;
   const library=p.scopes[0]==='mcp.tools'&&session.scopes[0]==='mcp.tools'&&!!this.o.libraryResult;
   const metadata:Array<ReturnType<typeof publicExactDescriptor>>=[...(history?[historyDescriptor()]:[]),...(library?[libraryDescriptor()]:[])];
   const output=[...metadata];
   try {
    for(const d of defs.values()){
     if(d.name==='list_processes'&&p.scopes[0]==='mcp.read'){
      if(this.o.legacyCall&&this.o.legacyAvailable&&await bounded(this.o.legacyAvailable(p)))output.push(publicExactDescriptor(d));
     }else{
      const grant=await this.exact(token,p,d.name);
      if(grant)output.push(publicExactDescriptor(d,grant.linuxProfile));
     }
    }
   } catch { return metadata; }
   return output;
  }catch{return []}
 }
 async call(token:string,session:Principal,mcpSessionId:string,requestId:string,tool:string,args:unknown,signal?:AbortSignal){
  let cleanup:(()=>Promise<void>)|undefined;
  let finished=false;
  const cancelled=()=>signal?.aborted===true;
  const abort=()=>{if(cleanup)void cleanup()};
  signal?.addEventListener('abort',abort,{once:true});
  try{
   if(cancelled())return err('Solicitação cancelada.');
   // Server-only recovery: no native readiness, reserve, claim, projection or execution.
   if(tool===HISTORY_TOOL){
    const lookup=this.o.historicalResult;
    if(!lookup||!UUID.test(mcpSessionId)||!requestId||requestId.length>160||!args||typeof args!=='object'||Array.isArray(args))return err('Consulta de recibo invalida.');
    const input=args as Record<string,unknown>;
    if(Object.keys(input).length!==1||!Object.prototype.hasOwnProperty.call(input,'reservation_id')||typeof input.reservation_id!=='string'||!UUID.test(input.reservation_id))return err('Consulta de recibo invalida.');
    const id=input.reservation_id.toLowerCase();
    const p=await this.principal(token,session);
    if(!p||p.scopes[0]!=='mcp.tools'||session.scopes[0]!=='mcp.tools'||cancelled())return err('Recibo indisponivel ou nao autorizado.');
    const initial=projectHistoricalReceipt(id,await bounded(lookup(token,p,id)));
    if(!initial||cancelled())return err('Recibo indisponivel ou nao autorizado.');
    const current=await this.principal(token,session);
    if(!current||!same(p,current)||current.scopes[0]!=='mcp.tools'||cancelled())return err('Recibo indisponivel ou nao autorizado.');
    // Recheck the exact tool authorization in SQL immediately before disclosure.
    const result=projectHistoricalReceipt(id,await bounded(lookup(token,current,id)));
    if(!result||cancelled()||current.expiresAt<=this.now())return err('Recibo indisponivel ou nao autorizado.');
    return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};
   }
   // Server-only library, independent of live device readiness.
   if(tool===LIBRARY_TOOL){
    const lookup=this.o.libraryResult;
    if(!lookup||!UUID.test(mcpSessionId)||!requestId||requestId.length>160||!object(args)||Object.keys(args).some(k=>k!=='tool_name')||(Object.prototype.hasOwnProperty.call(args,'tool_name')&&(typeof args.tool_name!=='string'||!toolRe.test(args.tool_name))))return err('Consulta de biblioteca invalida.');
    const selected=typeof args.tool_name==='string'?args.tool_name:null;
    const p=await this.principal(token,session);
    if(!p||p.scopes[0]!=='mcp.tools'||session.scopes[0]!=='mcp.tools'||cancelled())return err('Biblioteca indisponivel ou nao autorizada.');
    const initial=projectRecordedLibrary(await bounded(lookup(token,p,selected)),selected);
    if(!initial||cancelled())return err('Biblioteca indisponivel ou nao autorizada.');
    const current=await this.principal(token,session);
    if(!current||!same(p,current)||current.scopes[0]!=='mcp.tools'||cancelled())return err('Biblioteca indisponivel ou nao autorizada.');
    const result=projectRecordedLibrary(await bounded(lookup(token,current,selected)),selected);
    if(!result||cancelled()||current.expiresAt<=this.now())return err('Biblioteca indisponivel ou nao autorizada.');
    return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};
   }
   const d=defs.get(tool);
   if(!d||!validateRemoteToolArgs(tool,args))return err('Ferramenta ou argumentos não autorizados.');
   if(!UUID.test(mcpSessionId)||!requestId||requestId.length>160)return err('Sessão inválida.');
   const p=await this.principal(token,session);if(!p)return err('Autorização expirada ou revogada.');
   const key=hash(JSON.stringify([mcpSessionId,p.grantId,requestId]));
   if(tool==='list_processes'&&p.scopes[0]==='mcp.read'){
    if(!this.o.legacyCall||!this.o.legacyAvailable||!await bounded(this.o.legacyAvailable(p)))return err('Dispositivo autorizado indisponível.');
    return bounded(this.o.legacyCall(token,p,key),20000);
   }
   const g=await this.exact(token,p,tool);if(!g||!this.o.reserve||!this.o.inflightResult||!this.o.projectResult)return err('Permissão exata ausente.');
   if(g.linuxProfile&&!validateLinuxNativeToolArgs(tool,args,g.linuxProfile))return err('Argumentos fora das capacidades autorizadas do dispositivo.');
   const effect=d.policy.effect!=='read';
   if(effect&&!this.o.cancelInflight)return err('Cancelamento seguro indisponível.');
   if(cancelled())return err('Solicitação cancelada.');
   const budget=effect?45000:20000;
   const deadline=Math.min(this.now()+budget,p.expiresAt,g.expiresAt);
   if(deadline<=this.now()+1000)return err('Autorização expirada.');
   // Same request key on replay: SQL returns same reservation or rejects changed args; never enqueue here.
   const reservePromise=this.o.reserve(hash(token),tool,args,key,new Date(deadline).toISOString());
   // If reserve returns after an HTTP abort or the RPC watchdog, cancel that exact
   // reservation when its trusted receipt arrives; never start a replacement call.
   const valid=(r:Reservation|null):r is Reservation&{args_digest:string}=>!!r&&UUID.test(r.reservation_id)&&typeof r.args_digest==='string'&&/^[a-f0-9]{64}$/.test(r.args_digest);
   const retained=reservePromise.then(r=>{
    if(valid(r)&&this.o.cancelInflight){
     let attempted:Promise<void>|undefined;
     cleanup=()=>attempted??=(this.o.cancelInflight!(g,r.reservation_id,r.args_digest).then(()=>{},()=>{}));
     if(cancelled()||finished)void cleanup();
    }
    return r;
   });
   const r=await bounded(retained,Math.min(4000,Math.max(1,deadline-Date.now())));
   if(!r||!UUID.test(r.reservation_id)||typeof r.args_digest!=='string'||! /^[a-f0-9]{64}$/.test(r.args_digest))return err('Reserva não confirmada.');
   const waitUntil=deadline;
   do {
    // The initial current bearer authorized this exact reservation. A refresh may
    // rotate it while the request is in flight. Revalidate only this immutable
    // reservation via the service-role adapter, never reauthorize a new call.
    if(cancelled()||Date.now()>=waitUntil)break;
    const receipt=await bounded(this.o.inflightResult(g,r.reservation_id,r.args_digest,deadline),Math.min(4000,Math.max(1,waitUntil-Date.now())));
    if(cancelled())return err('Solicitação cancelada.');
    if(!receipt||receipt.reservation_id!==r.reservation_id)return {isError:true,content:[{type:'text',text:JSON.stringify({reservation_id:r.reservation_id,status:'receipt_unavailable',message:'Recibo indisponível. Confira esta reserva antes de repetir a execução.'})}]};
    if(['denied','cancelled'].includes(receipt.decision??'')||['failed','cancelled','timeout','timed_out'].includes(receipt.status??'')){
     const status=receipt.decision==='denied'?'denied':receipt.decision==='cancelled'?'cancelled':receipt.status!;
     const outcome=status==='failed'&&nativeOutcomeTerminal(receipt.native_outcome)==='failed'?receipt.native_outcome!:
      status==='denied'?'authorization_rejected':status==='cancelled'?'cancelled':status==='timeout'||status==='timed_out'?'transport_uncertain':'unclassified_failure';
     const message=outcome==='local_policy_rejected'?'A política local do agente bloqueou esta operação.':
      outcome==='os_permission_denied'?'O sistema operacional negou a operação para o usuário do agente.':
      outcome==='authorization_rejected'?'Operação não autorizada.':
      outcome==='input_rejected'?'Entrada rejeitada pelo agente.':
      outcome==='target_unavailable'?'Destino indisponível.':
      outcome==='platform_unsupported'?'Operação não suportada nesta plataforma.':
      outcome==='device_unavailable'?'Dispositivo indisponível.':
      outcome==='transport_uncertain'?'Confirmação indisponível. Confira esta reserva antes de repetir a operação.':
      outcome==='tool_internal_failure'?'Falha interna registrada pelo agente.':
      outcome==='cancelled'?'Operação cancelada.':'Operação não concluída; causa não confirmada.';
     return {isError:true,content:[{type:'text',text:JSON.stringify({reservation_id:r.reservation_id,status,code:outcome,message})}]};
    }
    if(receipt.status==='completed'){
     if(receipt.call_id!==r.reservation_id)return err('Recibo inválido.');
     const projected=await bounded(this.o.projectResult(g,receipt.result),Math.min(4000,Math.max(1,waitUntil-Date.now())));
     if(projected===null||projected===undefined)return err('Resultado não autorizado.');
     const visual=!!defs.get(tool)?.publicOutputSchema;
     let image:{type:'image';mimeType:'image/png';data:string}|undefined;
     let safeResult=projected;
     if(tool==='capture_window'){
      if(!projected||typeof projected!=='object'||Array.isArray(projected))return err('Resultado visual inválido.');
      const v=projected as Record<string,unknown>,i=v.image,m=v.result;
      if(Object.keys(v).length!==2||!i||typeof i!=='object'||Array.isArray(i)||!m||typeof m!=='object'||Array.isArray(m))return err('Resultado visual inválido.');
      const im=i as Record<string,unknown>,meta=m as Record<string,unknown>;
      if(Object.keys(im).length!==3||im.type!=='image'||im.mimeType!=='image/png'||typeof im.data!=='string'||im.data.length>510000||Object.keys(meta).length!==4||meta.mime_type!=='image/png'||typeof meta.width!=='number'||typeof meta.height!=='number'||typeof meta.bytes!=='number'||!Number.isSafeInteger(meta.width)||!Number.isSafeInteger(meta.height)||!Number.isSafeInteger(meta.bytes)||meta.width<1||meta.width>960||meta.height<1||meta.height>960||meta.bytes<1||meta.bytes>382500)return err('Resultado visual inválido.');
      image={type:'image',mimeType:'image/png',data:im.data};safeResult={mime_type:'image/png',width:meta.width,height:meta.height,bytes:meta.bytes};
     }
     const structuredContent={reservation_id:r.reservation_id,result:safeResult};
     const text=JSON.stringify(structuredContent);
     if(Buffer.byteLength(text)+(image?Buffer.byteLength(image.data)+128:0)>524288)return err('Resultado fora dos limites.');

     if(Date.now()>=waitUntil)return err('Prazo de confirmação encerrado.');
     const current=await bounded(this.o.inflightResult(g,r.reservation_id,r.args_digest,deadline),Math.min(4000,Math.max(1,waitUntil-Date.now())));
     if(cancelled()||!current||current.status!=='completed'||current.call_id!==r.reservation_id||Date.now()>=waitUntil)return err('Autorização expirada ou revogada.');
     cleanup=undefined;
     return image?{content:[{type:'text',text},image],structuredContent}:visual?{content:[{type:'text',text}],structuredContent}:{content:[{type:'text',text}]};
    }
    const remaining=waitUntil-Date.now();if(cancelled())break;if(remaining<=0)break;
    await new Promise<void>(resolve=>setTimeout(resolve,Math.min(350,remaining)));
   } while(Date.now()<waitUntil);
   return {isError:true,content:[{type:'text',text:JSON.stringify({reservation_id:r.reservation_id,status:'confirmation_deadline',message:'Não houve recibo concluído dentro do prazo. Não inicie uma nova execução sem conferir o resultado anterior.'})}]};
  }catch{return err('Falha ao confirmar autorização; nenhuma execução adicional iniciada.')}finally{finished=true;signal?.removeEventListener('abort',abort);if(cleanup)await bounded(cleanup()).catch(()=>{});}
 }
}

