import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {SupabaseClient} from '@supabase/supabase-js';
import {CommanderObservability,traceId} from './commander-observability.js';
import {CommanderExactPublicTools,publicExactDescriptor} from './commander-exact-public-tools.js';
import {linuxNativeProfileSchema,type LinuxNativeProfile} from './commander-remote-tool-policy-preflight.mjs';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {ListToolsRequestSchema,CallToolRequestSchema,type ListToolsResult,type CallToolResult} from '@modelcontextprotocol/sdk/types.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type {AuthInfo} from '@modelcontextprotocol/sdk/server/auth/types.js';
import {isInitializeRequest} from '@modelcontextprotocol/sdk/types.js';
import {z} from 'zod';
const RESOURCE='https://mcp.centralldark.com/api/mcp',SCOPE='mcp.read',TOOL='list_processes';
const DESCRIPTORS=JSON.parse(readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8')).tools.filter((t:any)=>t.policy.remotePotential);
const authDescriptor=(scope:string)=>[{type:'oauth2',scopes:[scope]}];
const withAuth=(d:any,scope:string)=>({...d,securitySchemes:authDescriptor(scope),_meta:{...(d._meta??{}),securitySchemes:authDescriptor(scope)}});
const legacyDescriptor=()=>withAuth({name:TOOL,title:'Listar processos',description:'Consulta somente a lista de processos do dispositivo explicitamente autorizado.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},SCOPE);
type StepUpPolicy={tool:string;linuxProfile?:LinuxNativeProfile};
const exactDescriptors=(policies:StepUpPolicy[],legacy:boolean)=>DESCRIPTORS.filter((t:any)=>(!legacy||t.name!==TOOL)&&policies.some(p=>p.tool===t.name)).map((t:any)=>withAuth(publicExactDescriptor(t,policies.find(p=>p.tool===t.name)?.linuxProfile),'mcp.tools'));
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export type CommanderMcpPrincipal={ownerId:string;sessionId:string;clientId:string;resource:string;scopes:string[];grantId:string;expiresAt:number;deviceId:string};
type Receipt={call_id:string;status:string;result:unknown};
export type CommanderMcpQueue={deviceDeadline:(p:CommanderMcpPrincipal)=>Promise<number|null>;enqueueOnce:(p:CommanderMcpPrincipal,key:string,deadline:string)=>Promise<string|null>;result:(p:CommanderMcpPrincipal,id:string)=>Promise<Receipt|null>};
type Options={authenticate:(token:string)=>Promise<CommanderMcpPrincipal|null>;queue:CommanderMcpQueue;resource?:string;allowedHosts?:string[];allowedOrigins?:string[];exactTools?:CommanderExactPublicTools;observability?:CommanderObservability;stepUpPolicies?:(p:CommanderMcpPrincipal)=>Promise<StepUpPolicy[]|null>};
type Session={p:CommanderMcpPrincipal;server:McpServer|Server;transport:StreamableHTTPServerTransport;id?:string;closed:boolean;active:Set<string>;aborters:Map<string,AbortController>;seen:number};
const same=(a:CommanderMcpPrincipal,b:CommanderMcpPrincipal)=>a.ownerId===b.ownerId&&a.sessionId===b.sessionId&&a.clientId===b.clientId&&a.resource===b.resource&&a.grantId===b.grantId&&a.deviceId===b.deviceId&&a.scopes.length===b.scopes.length&&a.scopes.every((x,i)=>x===b.scopes[i]);
const idKey=(id:unknown)=>typeof id==='string'&&id.length>0&&id.length<=128?'s:'+id:typeof id==='number'&&Number.isSafeInteger(id)?'n:'+id:null;
function bounded<T>(p:Promise<T>,ms=4000):Promise<T>{return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('deadline')),ms);p.then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)})})}
function fail(res:ServerResponse,status:number,message:string){if(res.headersSent||res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32000,message}}))}
function readBody(req:IncomingMessage):Promise<unknown>{return new Promise((resolve,reject)=>{let size=0,done=false;const chunks:Buffer[]=[];const finish=(err?:string,value?:unknown)=>{if(done)return;done=true;clearTimeout(timer);req.removeListener('data',data);req.removeListener('end',end);req.removeListener('aborted',abort);req.removeListener('error',abort);if(err){req.resume();reject(Error(err))}else resolve(value)};const data=(c:Buffer)=>{const b=Buffer.from(c);size+=b.length;if(size>32768)finish('request_too_large');else chunks.push(b)};const end=()=>{try{finish(undefined,JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch{finish('invalid_json')}};const abort=()=>finish('request_aborted');const timer=setTimeout(()=>finish('request_timeout'),4000);req.on('data',data);req.once('end',end);req.once('aborted',abort);req.once('error',abort)})}
export function createSupabaseCommanderMcpQueue(admin:SupabaseClient,headlessEnabled=false):CommanderMcpQueue{return{
async deviceDeadline(p){
 if(headlessEnabled){
  const executor=await admin.rpc('mcp_commander_device_executor_kind',{p_user:p.ownerId,p_device:p.deviceId});
  if(executor.error||executor.data==='linux-headless')return null;
 }
 const{data,error}=await admin.from('mcp_devices').select('id,grant_expires_at,binding_mode,last_seen,allowed_tools,capabilities').eq('id',p.deviceId).eq('user_id',p.ownerId).eq('status','online').is('revoked_at',null).maybeSingle();if(error||!data||data.id!==p.deviceId||data.capabilities?.runtime==='node-linux-headless'||!Array.isArray(data.allowed_tools)||!data.allowed_tools.includes(TOOL))return null;const e=Date.parse(data.grant_expires_at),l=Date.parse(data.last_seen);const now=Date.now();if(!Number.isFinite(l)||l>now||l<=now-900000)return null;if(data.binding_mode==='persistent'&&data.grant_expires_at===null)return now+20000;return data.binding_mode==='lease'&&Number.isFinite(e)&&e>now?e:null;
},
async enqueueOnce(p,key,deadline){const{data,error}=await admin.rpc('mcp_commander_enqueue_once',{p_user:p.ownerId,p_session:p.sessionId,p_device:p.deviceId,p_tool:TOOL,p_args:{},p_key:key,p_timeout:deadline});return !error&&typeof data==='string'&&UUID.test(data)?data:null},
async result(p,id){const{data,error}=await admin.rpc('mcp_commander_result',{p_user:p.ownerId,p_session:p.sessionId,p_call:id});return !error&&data&&data.call_id===id&&typeof data.status==='string'?{call_id:data.call_id,status:data.status,result:data.result}:null}}}
export function projectProcesses(raw:unknown):{processes:Array<{pid:number;name:string;cpu:string;memory:string}>;omitted:number}|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const r=raw as {isError?:unknown;content?:unknown};
 if(r.isError===true||!Array.isArray(r.content)||r.content.length!==1)return null;
 const item=r.content[0] as {type?:unknown;text?:unknown};
 if(!item||item.type!=='text'||typeof item.text!=='string'||Buffer.byteLength(item.text)>524288)return null;
 const processes:Array<{pid:number;name:string;cpu:string;memory:string}>=[];let omitted=0;
 for(const line of item.text.split(/\r?\n/).filter(Boolean)){
  const m=/^PID: (\d{1,10}), Command: (.+), CPU: (n\/a|\d{1,5}(?:\.\d{1,3})?%?), Memory: (\d{1,12}(?:[.,]\d{1,3})*(?:\s?[KMGTP]%?)?|n\/a|)$/i.exec(line);
  if(!m){omitted++;continue}
  const pid=Number(m[1]);if(!Number.isSafeInteger(pid)||pid<0){omitted++;continue}
  // Windows tasklist gives image name; Unix ps supplies a full command including arguments.
  // Export only a conservative executable basename. Never export argv, paths or raw errors.
  const token=m[2].trim().split(/\s+/)[0]??'';const base=token.split(/[\\/]/).pop()??'';
  const name=/^[A-Za-z0-9_.+\-]{1,128}$/.test(base)?base:'[nome omitido]';
  if(processes.length>=5000){omitted++;continue}
  processes.push({pid,name,cpu:m[3],memory:m[4]});
 }
 if(!processes.length&&item.text.trim()!=='')return null;
 return{processes,omitted};
}

export class PublicCommanderMcpTransport {
private readonly sessions=new Map<string,Session>();private readonly pending=new Set<Session>();private readonly resource:string;private readonly metadata:string;private readonly hosts:Set<string>;private readonly origins:Set<string>;private readonly timer:ReturnType<typeof setInterval>;
constructor(private readonly options:Options){this.resource=options.resource??RESOURCE;this.metadata=new URL('/.well-known/oauth-protected-resource',this.resource).href;this.hosts=new Set(options.allowedHosts??[new URL(this.resource).host,'commandermcp.centralldark.com']);this.origins=new Set(options.allowedOrigins??[new URL(this.resource).origin,'https://chatgpt.com']);this.timer=setInterval(()=>this.prune(),60000);this.timer.unref()}
private async identity(token:string){if(!token||token.length>16384)return null;try{const p=await bounded(this.options.authenticate(token));return p&&UUID.test(p.ownerId)&&UUID.test(p.sessionId)&&UUID.test(p.deviceId)&&UUID.test(p.grantId)&&typeof p.clientId==='string'&&p.clientId&&p.resource===this.resource&&Array.isArray(p.scopes)&&p.scopes.length===1&&(p.scopes[0]===SCOPE||(!!this.options.exactTools&&p.scopes[0]==='mcp.tools'))&&Number.isSafeInteger(p.expiresAt)&&p.expiresAt>Date.now()?{...p,scopes:[...p.scopes]}:null}catch{return null}}
private release(s:Session){if(s.closed)return;s.closed=true;for(const c of s.aborters.values())c.abort();if(s.id&&this.sessions.get(s.id)===s)this.sessions.delete(s.id);this.pending.delete(s);void s.server.close().catch(()=>{})}
private prune(){for(const s of this.sessions.values())if(s.active.size===0&&Date.now()-s.seen>=300000)this.release(s)}
async close(){clearInterval(this.timer);const all=[...this.sessions.values(),...this.pending];this.sessions.clear();this.pending.clear();await Promise.all(all.map(async s=>{s.closed=true;for(const c of s.aborters.values())c.abort();await s.server.close().catch(()=>{})}))}
private async createSession(p:CommanderMcpPrincipal){
 // Keep the published caps. Reclaim only an initialized, idle session of this exact grant
 // (owner/session/client/resource/device), oldest activity first. Pending initialization,
 // active requests and unrelated grants never become eviction candidates.
 const counts=()=>{const all=[...this.sessions.values(),...this.pending];return{global:all.length,grant:all.filter(s=>s.p.grantId===p.grantId).length}};
 let count=counts();
 while(count.global>=128||count.grant>=4){
  const oldest=[...this.sessions.values()].filter(s=>!s.closed&&s.active.size===0&&same(s.p,p)).sort((a,b)=>a.seen-b.seen)[0];
  if(!oldest)return null;
  this.release(oldest);count=counts();
 }
const exact=p.scopes[0]==='mcp.tools';
const server=this.options.exactTools? new Server({name:'CentralDark Desktop Commander',version:'1.0.0'},{capabilities:{tools:{}}}):new McpServer({name:'CentralDark Desktop Commander',version:'1.0.0'});const transport=new StreamableHTTPServerTransport({sessionIdGenerator:randomUUID,enableJsonResponse:true,onsessioninitialized:id=>{if(s.closed)return;s.id=id;this.pending.delete(s);this.sessions.set(id,s)},onsessionclosed:()=>this.release(s)});const s:Session={p,server,transport,closed:false,active:new Set(),aborters:new Map(),seen:Date.now()};this.pending.add(s);
const legacyCall=async(_args:unknown,extra:any)=>{
const error=(text:string)=>({isError:true,content:[{type:'text' as const,text}]});const id=idKey(extra.requestId),token=extra.authInfo?.token;if(!token||!id||!s.id||s.closed||extra.signal.aborted)return error('Sessão inválida.');
const verify=async()=>{if(s.closed||extra.signal.aborted)return null;const a=await this.identity(token);return a&&same(s.p,a)&&!s.closed&&!extra.signal.aborted?a:null};
const started=Date.now(),owner=await verify();if(!owner)return error('Autorização expirada ou revogada.');
const key=createHash('sha256').update(JSON.stringify([s.id,owner.grantId,id])).digest('hex');
try{const expiry=await bounded(this.options.queue.deviceDeadline(owner));const deadline=Math.min(started+20000,owner.expiresAt,expiry??0);if(!Number.isFinite(deadline)||deadline<=Date.now()+1000)return error('Dispositivo autorizado indisponível.');if(!await verify())return error('Autorização expirada ou revogada.');const call=await bounded(this.options.queue.enqueueOnce(owner,key,new Date(deadline).toISOString()));if(!call||!UUID.test(call))return error('Fila não confirmou a chamada.');
while(Date.now()<deadline&&!extra.signal.aborted&&!s.closed){const current=await verify();if(!current)return error('Autorização expirada ou revogada.');const left=deadline-Date.now();if(left<=0)break;const r:Receipt|null=await bounded(this.options.queue.result(current,call),Math.min(left,4000));if(!r||r.call_id!==call)return error('Recibo indisponível ou não autorizado.');if(r.status==='completed'){if(!await verify())return error('Autorização expirada ou revogada.');const projected=projectProcesses(r.result);if(!projected)return error("Resultado local inválido.");const payload=JSON.stringify({call_id:call,result:projected});if(r.result===null||r.result===undefined||Buffer.byteLength(payload)>524288)return error('Resultado fora dos limites.');return{content:[{type:'text' as const,text:payload}]}}
if(!['pending','executing'].includes(r.status))return error('A execução local não foi concluída.');await new Promise<void>(resolve=>setTimeout(resolve,Math.min(500,Math.max(1,deadline-Date.now()))))}
return error('Tempo de confirmação encerrado; nenhuma outra execução iniciada.')}catch{return error('Falha ao confirmar a chamada; nenhuma outra execução iniciada.')}};
if(server instanceof Server){
 const exactTools=this.options.exactTools;
 if(!exactTools){this.release(s);return null;}
 const stepUp=async(token:string):Promise<StepUpPolicy[]>=>{try{
  const a=await this.identity(token);if(!a||!same(s.p,a)||s.closed||!this.options.stepUpPolicies)return [];
  const rows=await bounded(this.options.stepUpPolicies(a));
  if(!Array.isArray(rows)||rows.length<1||rows.length>31||new Set(rows.map(x=>x.tool)).size!==rows.length||
   rows.some(x=>!DESCRIPTORS.some((d:any)=>d.name===x.tool)||(x.linuxProfile!==undefined&&!linuxNativeProfileSchema(x.tool,x.linuxProfile))))return [];
  return rows;
 }catch{return [];}};
 const legacyAvailable=async()=>{try{const expiry=await bounded(this.options.queue.deviceDeadline(s.p));return typeof expiry==='number'&&Number.isFinite(expiry)&&expiry>Date.now()+1000;}catch{return false;}};
 server.setRequestHandler(ListToolsRequestSchema,async(_request,extra)=>{
  const token=extra.authInfo?.token;if(!token||!s.id||s.closed||extra.signal.aborted)return {tools:[]};
  if(exact){const tools=await exactTools.list(token,s.p);return {tools:tools.map(t=>withAuth(t,'mcp.tools'))} as ListToolsResult;}
  const [legacyReady,policies]=await Promise.all([legacyAvailable(),stepUp(token)]);
  const legacy=legacyReady&&!policies.some(t=>t.linuxProfile!==undefined);
  const tools=[...(legacy?[legacyDescriptor()]:[]),...exactDescriptors(policies,legacy)];
  return {tools} as ListToolsResult;
 });
 server.setRequestHandler(CallToolRequestSchema,async(request,extra)=>{
  const obs=this.options.observability;
  const observedId=idKey(extra.requestId);
  const trace=s.id&&observedId?traceId(s.id,s.p.grantId,observedId):randomUUID();
  const started=Date.now(),tool=request.params.name;
  const observed=obs?.attempt(s.p,tool,trace);
  const run=async():Promise<CallToolResult>=>{
  const token=extra.authInfo?.token,id=idKey(extra.requestId);
  if(!token||!id||!s.id||s.closed||extra.signal.aborted)return {isError:true,content:[{type:'text',text:'Sessão inválida.'}]};
  if(!exact){
   const policies=await stepUp(token);
   if(request.params.name===TOOL&&!policies.some(t=>t.linuxProfile!==undefined)&&await legacyAvailable()){
    const args=request.params.arguments??{};
    if(Object.keys(args).length!==0)return {isError:true,content:[{type:'text',text:'Argumentos inválidos.'}]};
    return await legacyCall(args,extra) as CallToolResult;
   }
   if(policies.some(t=>t.tool===request.params.name)){
    return {isError:true,content:[{type:'text',text:'Autorize as capacidades adicionais no dispositivo antes de executar.'}],_meta:{'mcp/www_authenticate':[`Bearer resource_metadata="${this.metadata}", error="insufficient_scope", error_description="Authorize the selected device capabilities", scope="mcp.tools"`]}};
   }
   return {isError:true,content:[{type:'text',text:'Ferramenta não autorizada.'}]};
  }
  // MCP protocol metadata is not tool arguments or authorization. The SDK validates its
  // envelope; only name/arguments reach the exact gate, with auth from verified transport context.
  const http=s.aborters.get(id);
  if(!http||http.signal.aborted)return {isError:true,content:[{type:'text',text:'Solicitação cancelada.'}]};
  const signal=AbortSignal.any([extra.signal,http.signal]);
  return await exactTools.call(token,s.p,s.id,id,request.params.name,request.params.arguments??{},signal) as CallToolResult;
  };
  try{const result=await run();if(obs)void observed?.then(()=>obs.finish(s.p,tool,trace,started,result)).catch(()=>{});return result;}
  catch(e){if(obs)void observed?.then(()=>obs.finish(s.p,tool,trace,started,{isError:true,content:[{type:'text',text:'TOOL_HANDLER_EXCEPTION'}]})).catch(()=>{});throw e;}
 });
}else server.registerTool(TOOL,{title:'Listar processos',description:'Consulta somente a lista de processos do dispositivo explicitamente autorizado.',inputSchema:z.object({}).strict(),annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},_meta:{securitySchemes:authDescriptor(SCOPE)}},legacyCall);
;try{await server.connect(transport);return s}catch{this.release(s);return null}}
async handle(req:IncomingMessage,res:ServerResponse){this.prune();res.setHeader('Cache-Control','no-store');res.setHeader('Vary','Origin');const{host,origin}=req.headers;if(typeof host!=='string'||!this.hosts.has(host)||origin!==undefined&&(typeof origin!=='string'||!this.origins.has(origin)))return fail(res,403,'invalid_origin_or_host');if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Expose-Headers','Mcp-Session-Id, WWW-Authenticate')}
if(req.method==='OPTIONS'){res.setHeader('Allow','POST, DELETE, OPTIONS');res.setHeader('Access-Control-Allow-Methods','POST, DELETE, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version');res.statusCode=204;res.end();return}
const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1],p=token?await this.identity(token):null;if(!token||!p){res.setHeader('WWW-Authenticate',`Bearer resource_metadata="${this.metadata}", scope="${this.options.exactTools?'mcp.tools':SCOPE}"${token?', error="invalid_token"':''}`);return fail(res,401,'authorization_required')}
if(req.method!=='POST'&&req.method!=='DELETE'){res.setHeader('Allow','POST, DELETE, OPTIONS');return fail(res,405,'method_not_allowed')}
const raw=req.headers['mcp-session-id'];
let body:unknown;if(req.method==='POST'){if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']??'')))return fail(res,415,'application_json_required');if(Number(req.headers['content-length'])>32768)return fail(res,413,'request_too_large');try{body=await readBody(req)}catch(e){const m=e instanceof Error?e.message:'invalid_request';return fail(res,m==='request_too_large'?413:m==='request_timeout'?408:400,m)}if(!body||typeof body!=='object'||Array.isArray(body))return fail(res,400,'single_jsonrpc_message_required');if(Object.prototype.hasOwnProperty.call(body,'id')&&!idKey((body as Record<string,unknown>).id))return fail(res,400,'invalid_request_id')}
// Resolve the session after reading the body. Do not hold an unpinned Session
// across an asynchronous read where an idle LRU reclamation could invalidate it.
let s=typeof raw==='string'&&UUID.test(raw)?this.sessions.get(raw):undefined;
if(raw!==undefined&&(!s||s.closed||!same(s.p,p)))return fail(res,404,'session_not_found');
let created=false;if(!s){if(req.method!=='POST'||!isInitializeRequest(body))return fail(res,400,'initialize_required');s=await this.createSession(p)??undefined;if(!s)return fail(res,429,'session_limit_reached');created=true}else if(isInitializeRequest(body))return fail(res,400,'already_initialized');
if(s.active.size>=4)return fail(res,429,'request_limit_reached');const mid=body?idKey((body as Record<string,unknown>).id):null;if(mid&&s.active.has(mid))return fail(res,409,'request_already_running');const active=mid??randomUUID();s.active.add(active);const controller=new AbortController();if(mid)s.aborters.set(mid,controller);
const disconnect=()=>{if(!res.writableFinished)controller.abort()};
req.once('aborted',disconnect);res.once('close',disconnect);
if(req.aborted||res.destroyed)controller.abort();
s.seen=Date.now();const ar=req as IncomingMessage&{auth?:AuthInfo};ar.auth={token,clientId:p.clientId,resource:new URL(p.resource),scopes:p.scopes,expiresAt:Math.floor(p.expiresAt/1000)};
try{await s.transport.handleRequest(ar,res,body)}catch{fail(res,500,'transport_error')}finally{req.removeListener('aborted',disconnect);res.removeListener('close',disconnect);if(mid)s.aborters.delete(mid);s.active.delete(active);s.seen=Date.now();delete ar.auth;if(created&&!s.id)this.release(s)}}}
