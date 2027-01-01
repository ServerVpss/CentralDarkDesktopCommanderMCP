import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import {createToolsetConsentAdapter} from './commander-toolset-consent-adapter.js';
import type {LinuxNativeProfile,LinuxPersistentScope} from './commander-remote-tool-policy-preflight.mjs';
import {commanderOAuthDocument,commanderOAuthConsentBody,commanderOAuthRecoveryBody,commanderOAuthWaitingBody} from './commander-oauth-consent-html.js';
import {CHATGPT_CLIENT_ID,CHATGPT_REDIRECT_URI,isClientMetadataUrl,isRedirectUri,readClientMetadata} from './commander-oauth-client.js';
type ToolPolicy={tool:string;authorized_roots:string[];constraints:Record<string,unknown>;linuxProfile?:LinuxNativeProfile;persistentScope?:LinuxPersistentScope};
export type ExactToolsetOptions={resolvePolicySet:(context:{ownerId:string;sessionId:string;deviceId:string;upstreamClientId:string})=>Promise<ToolPolicy[]|null>};


const SCOPE='mcp.read';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPAQUE=/^[A-Za-z0-9_-]{43}$/;
const VERIFIER=/^[A-Za-z0-9._~-]{43,128}$/;
const TTL=5*60_000;
const MAX_PENDING=128;
const random=()=>randomBytes(32).toString('base64url');
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const challenge=(s:string)=>createHash('sha256').update(s).digest('base64url');
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const safeEqual=(a:string,b:string)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const loopback=(u:URL)=>u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname);
function redirectMatches(registered:string,requested:string):boolean{
 if(registered===requested)return true;
 let a:URL,b:URL;try{a=new URL(registered);b=new URL(requested)}catch{return false}
 // RFC 8252 section 7.3: loopback redirects may use any ephemeral port.
 // Match scheme, host, path and query; ignore port for loopback only.
 return loopback(a)&&loopback(b)&&a.hostname===b.hostname&&a.pathname===b.pathname&&a.search===b.search
  &&!a.username&&!a.password&&!a.hash&&!b.username&&!b.password&&!b.hash;
}

type Principal={ownerId:string;sessionId:string;clientId:string;resource:string;scopes:string[];grantId:string;expiresAt:number;deviceId:string};
type ExternalFlow={state:string;challenge:string;upstreamVerifier:string;expires:number;scope:string;clientId:string;redirectUri:string};
type Device={id:string;name:string;bindingMode:'lease'|'persistent';allowedTools:string[];policySet?:ToolPolicy[]};
type Consent={flow:ExternalFlow;user:string;session:string;devices:Device[];csrf:string;cookie:string;expires:number};
type Options={admin:SupabaseClient|null;publicOrigin:string;supabaseUrl:string;publishableKey:string;upstreamClientId:string;fetchImpl?:typeof fetch;now?:()=>number;exactToolsets?:ExactToolsetOptions};

function headers(res:ServerResponse):void {
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Content-Type-Options','nosniff');
}
function json(res:ServerResponse,status:number,data:unknown):void {
 headers(res);res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));
}
function redirect(res:ServerResponse,location:string):void {
 headers(res);res.statusCode=303;res.setHeader('Location',location);res.end();
}
function html(res:ServerResponse,status:number,body:string):void {
 headers(res);res.statusCode=status;res.setHeader('Content-Type','text/html; charset=utf-8');
 // Fetch Standard: no-referrer serializes Origin to null for HTML form POSTs.
 // Send only the HTTPS origin (never callback query/code) while retaining exact Origin and CSRF checks.
 if(status===200)res.setHeader('Referrer-Policy','strict-origin');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
 res.setHeader('X-Frame-Options','DENY');
 res.end(commanderOAuthDocument(body));
}
export function wantsOAuthHtml(req:IncomingMessage):boolean {
 return String(req.headers.accept||'').split(',').some(value=>value.trim().split(';')[0].toLowerCase()==='text/html');
}
export function sendOAuthRecoveryPage(res:ServerResponse,status:number):void {html(res,status,commanderOAuthRecoveryBody());}
function invalidConsent(req:IncomingMessage,res:ServerResponse):void {
 if(wantsOAuthHtml(req))sendOAuthRecoveryPage(res,403);else json(res,403,{error:'invalid_consent'});
}
function unique(p:URLSearchParams):boolean {
 return Array.from(new Set(p.keys())).every(k=>p.getAll(k).length===1);
}
async function form(req:IncomingMessage):Promise<URLSearchParams|null>{
 if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/x-www-form-urlencoded'))return null;
 let bytes=0;const chunks:Buffer[]=[];
 for await(const c of req){const b=Buffer.from(c);bytes+=b.length;if(bytes>8192)return null;chunks.push(b);}
 const p=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));return unique(p)?p:null;
}
function claims(token:string):Record<string,unknown>|null{
 if(token.length>16384)return null;
 try{const parts=token.split('.');if(parts.length!==3||!parts[2])return null;return JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));}catch{return null;}
}

export class CommanderResourceOAuth {
 readonly resource:string;
 private readonly flows=new Map<string,ExternalFlow>();
 private readonly consents=new Map<string,Consent>();
 private readonly waiting=new Map<string,{flow:ExternalFlow;context:Parameters<ReturnType<typeof createToolsetConsentAdapter>['status']>[0];pending:NonNullable<Awaited<ReturnType<ReturnType<typeof createToolsetConsentAdapter>['prepare']>>>;code:string;cookie:string;expires:number}>();
 private scopes(){return this.options.exactToolsets?[SCOPE,'mcp.tools']:[SCOPE]}
 private requestedScope(v:string|null){if(v===null)return null;const xs=v.split(' ');if(xs.length===1&&this.scopes().includes(xs[0]))return xs[0];if(this.options.exactToolsets&&xs.length===2&&new Set(xs).size===2&&xs.includes(SCOPE)&&xs.includes('mcp.tools'))return 'mcp.tools';return null;}

 private async policySet(ownerId:string,sessionId:string,deviceId:string){return this.options.exactToolsets?.resolvePolicySet({ownerId,sessionId,deviceId,upstreamClientId:this.options.upstreamClientId})??null}

 private readonly fetcher:typeof fetch;
 private readonly now:()=>number;
 constructor(private readonly options:Options) {
  this.resource=options.publicOrigin+'/api/mcp';this.fetcher=options.fetchImpl??fetch;this.now=options.now??Date.now;
 }
 private get admin():SupabaseClient|null{return this.options.admin;}
 private prune():void {
  const now=this.now();for(const [k,v] of this.flows)if(v.expires<=now)this.flows.delete(k);
  for(const [k,v] of this.consents)if(v.expires<=now)this.consents.delete(k);
  for(const [k,v] of this.waiting)if(v.expires<=now)this.waiting.delete(k);
 }
 private returnClient(res:ServerResponse,flow:ExternalFlow,value:{code:string}|{error:string},formComplete=false):void {
  const url=new URL(flow.redirectUri);url.search=new URLSearchParams({...value,state:flow.state,iss:this.options.publicOrigin}).toString();
  if(!formComplete){redirect(res,url.href);return;}
  // End the same-origin form POST before navigating to the exact registered client callback.
  // Chromium can block external redirect chains under form-action 'self'. Keep the policy intact.
  const target=esc(url.href);
  headers(res);res.statusCode=200;res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  res.setHeader('X-Frame-Options','DENY');
  const consentConfirmed='code' in value,chatgpt=flow.clientId===CHATGPT_CLIENT_ID,app=chatgpt?'ChatGPT':'aplicativo';
  res.end('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url='+target+'"><title>CentralDark Commander</title><h1>'+(consentConfirmed?'Autorização confirmada':'Autorização não concluída')+'</h1><p>'+(consentConfirmed?'Volte ao '+app+' para concluir a conexão.':'Retornando ao '+app+'. Se necessário, comece uma nova solicitação pelo conector.')+'</p><a rel="noreferrer" href="'+target+'">Continuar para '+(chatgpt?'ChatGPT':'o aplicativo')+'</a></html>');
 }
 private async checkClient(clientId:string,redirectUri:string):Promise<boolean>{
  if(!isClientMetadataUrl(clientId)||!isRedirectUri(redirectUri))return false;
  if(clientId===CHATGPT_CLIENT_ID)return redirectUri===CHATGPT_REDIRECT_URI;
  try{
   const d=JSON.parse(await readClientMetadata(clientId,this.fetcher));
   if(!d||typeof d!=='object'||Array.isArray(d)||d.client_id!==clientId)return false;
   if(!Array.isArray(d.redirect_uris)||!d.redirect_uris.some((u:unknown)=>typeof u==='string'&&isRedirectUri(u)&&redirectMatches(u,redirectUri)))return false;
   const methods=Array.isArray(d.token_endpoint_auth_methods_supported)?d.token_endpoint_auth_methods_supported:[];
   if(!methods.includes('none')&&d.token_endpoint_auth_method!=='none')return false;
   return Array.isArray(d.grant_types)&&d.grant_types.includes('authorization_code');
  }catch{return false;}
 }
 private async verifyUpstream(token:string):Promise<{user:string;session:string;email:string}|null>{
  const p=claims(token);if(!p||typeof p.sub!=='string'||!UUID.test(p.sub)||typeof p.session_id!=='string'||!UUID.test(p.session_id)
   ||p.client_id!==this.options.upstreamClientId||p.iss!==this.options.supabaseUrl+'/auth/v1'
   ||typeof p.exp!=='number'||p.exp*1000<=this.now())return null;
  // GoTrue validates the exact bearer signature, expiry, active session and account at UserInfo.
  // Claims are trusted only after that authority confirms the same subject; the SQL broker separately verifies session.oauth_client_id.
  try{
   const r=await this.fetcher(this.options.supabaseUrl+'/auth/v1/oauth/userinfo',{redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{apikey:this.options.publishableKey,Authorization:'Bearer '+token}});
   const u=await r.json();return r.ok&&u.sub===p.sub&&u.email_verified===true&&typeof u.email==='string'
    ?{user:p.sub,session:p.session_id,email:u.email}:null;
  }catch{return null;}
 }
 async authenticate(token:string):Promise<Principal|null>{
  if(!this.admin||!OPAQUE.test(token))return null;
  const r=await this.admin.rpc('mcp_commander_oauth_identity',{p_access_digest:digest(token)});
  const p=r.data as Principal|null;
  if(r.error||!p||!UUID.test(p.ownerId)||!UUID.test(p.sessionId)||!UUID.test(p.deviceId)||!UUID.test(p.grantId)
   ||!isClientMetadataUrl(p.clientId)||p.resource!==this.resource||!Array.isArray(p.scopes)||p.scopes.length!==1||!this.scopes().includes(p.scopes[0])
   ||!Number.isFinite(p.expiresAt)||p.expiresAt<=this.now())return null;
  return p;
 }
 async handle(req:IncomingMessage,res:ServerResponse,url:URL):Promise<boolean>{
  this.prune();
  const path=url.pathname, method=req.method;
  if(method==='GET'&&['/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/api/mcp'].includes(path)){
   json(res,200,{resource:this.resource,authorization_servers:[this.options.publicOrigin],scopes_supported:this.scopes(),bearer_methods_supported:['header'],resource_name:'CentralDark Desktop Commander'});return true;
  }
  if(method==='GET'&&path==='/.well-known/oauth-authorization-server'){
   json(res,200,{issuer:this.options.publicOrigin,authorization_endpoint:this.options.publicOrigin+'/authorize',token_endpoint:this.options.publicOrigin+'/token',
    revocation_endpoint:this.options.publicOrigin+'/token/revoke',authorization_response_iss_parameter_supported:true,
    client_id_metadata_document_supported:true,token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],
    response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256'],scopes_supported:this.scopes()});return true;
  }
  const authRequest=path==='/authorize'&&method==='GET'&&url.searchParams.has('client_id');
  const consent=path==='/authorize'&&method==='POST'&&String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded');
  const wait=path==='/authorize'&&method==='GET'&&url.searchParams.has('wait');
  const callback=path==='/oauth/callback'&&method==='GET'&&this.flows.has(url.searchParams.get('state')||'');
  const tokenRoute=(path==='/token'||path==='/token/revoke')&&method==='POST';
  if(!authRequest&&!consent&&!callback&&!tokenRoute&&!wait)return false;
  if(!this.admin||!this.options.publishableKey){json(res,503,{error:'temporarily_unavailable'});return true;}
  if(wait){
   const ticket=url.searchParams.get('wait')||'',w=this.waiting.get(ticket);
   const cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-commander_consent='))?.split('=')[1]||'';
   if(!unique(url.searchParams)||url.searchParams.size!==1||!w||!safeEqual(w.cookie,cookie)){invalidConsent(req,res);return true;}
   const status=await createToolsetConsentAdapter(this.admin).status(w.context,w.pending);
   if(!status||status.decision==='denied'||status.decision==='expired'){
    this.waiting.delete(ticket);res.setHeader('Set-Cookie','__Host-commander_consent=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
    this.returnClient(res,w.flow,{error:'access_denied'},true);return true;
   }
   if(status.decision==='approved'){
    this.waiting.delete(ticket);res.setHeader('Set-Cookie','__Host-commander_consent=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
    this.returnClient(res,w.flow,{code:w.code},true);return true;
   }
   html(res,200,commanderOAuthWaitingBody(ticket));return true;
  }
  if(authRequest){
   const p=url.searchParams;const requestedState=p.get('state')||'';
   const clientId=p.get('client_id')||'',redirectUri=p.get('redirect_uri')||'';
   if(!unique(p)||!isClientMetadataUrl(clientId)||!isRedirectUri(redirectUri)||!requestedState||requestedState.length>1024){
    json(res,400,{error:'invalid_client_or_redirect'});return true;
   }
   const flow:ExternalFlow={state:requestedState,challenge:p.get('code_challenge')||'',upstreamVerifier:random(),expires:this.now()+TTL,scope:this.requestedScope(p.get('scope'))||'',clientId,redirectUri};
   if(!await this.checkClient(clientId,redirectUri)){json(res,400,{error:'invalid_client'});return true;}
   if(p.get('resource')!==this.resource||!this.scopes().includes(flow.scope)||p.get('response_type')!=='code'||p.get('code_challenge_method')!=='S256'||!OPAQUE.test(flow.challenge)){
    this.returnClient(res,flow,{error:'invalid_request'});return true;
   }
   if(this.flows.size+this.consents.size+this.waiting.size>=MAX_PENDING){
    json(res,503,{error:'temporarily_unavailable'});return true;
   }
   const upstreamState=random();this.flows.set(upstreamState,flow);
   const u=new URL(this.options.supabaseUrl+'/auth/v1/oauth/authorize');
   u.search=new URLSearchParams({response_type:'code',client_id:this.options.upstreamClientId,redirect_uri:this.options.publicOrigin+'/oauth/callback',
    scope:'email',code_challenge:challenge(flow.upstreamVerifier),code_challenge_method:'S256',state:upstreamState}).toString();
   redirect(res,u.href);return true;
  }
  if(callback){
   const state=url.searchParams.get('state')!;const flow=this.flows.get(state)!;this.flows.delete(state);
   if(!unique(url.searchParams)||url.searchParams.has('error')||!url.searchParams.get('code')||flow.expires<=this.now()){
    this.returnClient(res,flow,{error:'access_denied'});return true;
   }
   try{
    const r=await this.fetcher(this.options.supabaseUrl+'/auth/v1/oauth/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/x-www-form-urlencoded',apikey:this.options.publishableKey},
      body:new URLSearchParams({grant_type:'authorization_code',client_id:this.options.upstreamClientId,redirect_uri:this.options.publicOrigin+'/oauth/callback',
      code:url.searchParams.get('code')!,code_verifier:flow.upstreamVerifier})});
    if(!r.ok){console.warn('COMMANDER_OAUTH_UPSTREAM_TOKEN_HTTP_'+r.status);this.returnClient(res,flow,{error:'server_error'});return true;}
    const data=await r.json();
    const id=typeof data.access_token==='string'?await this.verifyUpstream(data.access_token):null;
    if(!id){console.warn('COMMANDER_OAUTH_UPSTREAM_IDENTITY_REJECTED');this.returnClient(res,flow,{error:'access_denied'});return true;}
    // Never persist or forward upstream access/refresh tokens.
    const d=await this.admin.rpc('mcp_commander_oauth_devices',{p_user:id.user,p_session:id.session,p_upstream_client:this.options.upstreamClientId});
    if(d.error||!Array.isArray(d.data)){console.warn('COMMANDER_OAUTH_DEVICE_SCOPE_REJECTED');this.returnClient(res,flow,{error:'access_denied'});return true;}
    let devices:Device[]=d.data.filter((x:Device)=>typeof x.id==='string'&&UUID.test(x.id)&&typeof x.name==='string'&&(x.bindingMode==='persistent'||x.bindingMode==='lease')&&Array.isArray(x.allowedTools))
     .map((x:Device):Device=>({id:x.id,name:x.name,bindingMode:x.bindingMode==='persistent'?'persistent':'lease',
      allowedTools:Array.isArray(x.allowedTools)?x.allowedTools.filter(t=>t==='list_processes'):[] }))
     .filter(x=>x.allowedTools.includes('list_processes')).slice(0,50);
    if(flow.scope==='mcp.tools'){
     const projected=await Promise.all(devices.filter(x=>x.bindingMode==='persistent').map(async x=>({...x,policySet:await this.policySet(id.user,id.session,x.id)??undefined})));
     devices=projected.filter(x=>Array.isArray(x.policySet)&&x.policySet.length>0&&x.policySet.length<=31);
    }
    if(!devices.length){
     html(res,409,'<h1>Nenhum dispositivo vinculado disponível</h1><p>No Segredo Agente Remoto, confirme o vínculo e tente conectar novamente pelo aplicativo.</p>');return true;
    }
    const ticket=random(),csrf=random(),cookie=random();
    const appName=flow.clientId===CHATGPT_CLIENT_ID?'ChatGPT':'seu aplicativo';
    this.consents.set(ticket,{flow,user:id.user,session:id.session,devices,csrf,cookie,expires:this.now()+TTL});
    res.setHeader('Set-Cookie','__Host-commander_consent='+cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=300');
    html(res,200,commanderOAuthConsentBody(flow.scope,id.email,devices,ticket,csrf,appName));return true;
   }catch{this.returnClient(res,flow,{error:'server_error'});return true;}
  }
  if(consent){
   const p=await form(req);const ticket=p?.get('ticket')||'';const c=this.consents.get(ticket);
   const cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-commander_consent='))?.split('=')[1]||'';
   if(!p||!c||c.expires<=this.now()||req.headers.origin!==this.options.publicOrigin||!safeEqual(c.csrf,p.get('csrf')||'')||!safeEqual(c.cookie,cookie)){
    console.warn('COMMANDER_OAUTH_CONSENT_REJECTED',JSON.stringify({body:!!p,ticket:!!c,expired:!!c&&c.expires<=this.now(),origin:req.headers.origin===this.options.publicOrigin?'matched':req.headers.origin==='null'?'null':req.headers.origin?'other':'absent',csrf:!!c&&!!p&&safeEqual(c.csrf,p.get('csrf')||''),cookie:!!c&&safeEqual(c.cookie,cookie)}));
    invalidConsent(req,res);return true;
   }
   this.consents.delete(ticket);
   const device=c.devices.find(x=>x.id===p.get('device'));
   const selectable=!!device&&c.flow.scope==='mcp.tools'&&!!device.policySet?.length&&device.policySet.every(t=>t.linuxProfile==='linux-native-v2'||t.linuxProfile==='linux-native-v3');
   const selectionKey=(name:string)=>'tool:'+device!.id+':'+name;
   const selectedKeys=selectable?new Set(device!.policySet!.map(t=>selectionKey(t.tool))):new Set<string>();
   const modeKey=(name:string)=>'mode:'+device!.id+':'+name;
   const allowedModes=selectable?device!.policySet!.filter(t=>t.linuxProfile==='linux-native-v3'&&t.persistentScope):[];
   const modeKeys=new Set(allowedModes.map(t=>modeKey(t.tool)));
   const exactFields=Array.from(p.keys()).every(k=>['ticket','csrf','device','decision'].includes(k)||((selectedKeys.has(k)||modeKeys.has(k))&&p.get(k)==='1'))&&
    allowedModes.every(t=>p.get(modeKey(t.tool))!=='1'||p.get(selectionKey(t.tool))==='1');
   if(!exactFields||p.get('decision')!=='allow'||!device||!device.allowedTools.includes('list_processes')){
    this.returnClient(res,c.flow,{error:'access_denied'},true);return true;
   }
   const code=random(),grantId=randomUUID();
   if(c.flow.scope==='mcp.tools'){
    if(device.bindingMode!=='persistent'||!device.policySet){this.returnClient(res,c.flow,{error:'access_denied'},true);return true;}
    const current=await this.policySet(c.user,c.session,device.id);
    if(!current||JSON.stringify(current)!==JSON.stringify(device.policySet)){this.returnClient(res,c.flow,{error:'access_denied'},true);return true;}
    const context={ownerId:c.user,sessionId:c.session,upstreamClientId:this.options.upstreamClientId,deviceId:device.id,bindingMode:device.bindingMode,clientId:c.flow.clientId,resource:this.resource,scope:c.flow.scope,redirect:c.flow.redirectUri};
    const tools=current.filter(t=>!selectable||p.get(selectionKey(t.tool))==='1').map(t=>t.tool);
    if(!tools.length){this.returnClient(res,c.flow,{error:'access_denied'},true);return true;}
    const pending=await createToolsetConsentAdapter(this.admin,async(_context,name)=>{
     const policy=current.find(t=>t.tool===name);if(!policy)return null;
     if(p.get(modeKey(name))!=='1')return policy;
     if(policy.linuxProfile!=='linux-native-v3'||!policy.persistentScope)return null;
     return {tool:policy.tool,authorized_roots:policy.persistentScope.authorized_roots,constraints:policy.persistentScope.constraints};
    }).prepare(context,{duration:'persistent',tools},grantId,digest(code),c.flow.challenge);
    if(!pending||pending.decision==='denied'){this.returnClient(res,c.flow,{error:'access_denied'},true);return true;}
    this.waiting.set(ticket,{flow:c.flow,context,pending,code,cookie:c.cookie,expires:c.expires});
    html(res,200,commanderOAuthWaitingBody(ticket));return true;
   }
   res.setHeader('Set-Cookie','__Host-commander_consent=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');

   const issueRpc=device.bindingMode==='persistent'?'mcp_commander_oauth_issue_persistent':'mcp_commander_oauth_issue';
   const r=await this.admin.rpc(issueRpc,{p_user:c.user,p_session:c.session,p_upstream_client:this.options.upstreamClientId,p_device:p.get('device'),
    p_id:grantId,p_client:c.flow.clientId,p_resource:this.resource,p_scope:SCOPE,p_redirect:c.flow.redirectUri,p_code_digest:digest(code),p_challenge:c.flow.challenge});
   if(r.error||r.data!==grantId){this.returnClient(res,c.flow,{error:'access_denied'},true);return true;}
   this.returnClient(res,c.flow,{code},true);return true;
  }
  const p=await form(req);
  const clientId=p?.get('client_id')||'';
  if(!p||!isClientMetadataUrl(clientId)||req.headers.authorization||p.has('client_secret')||p.has('client_assertion')){
   json(res,400,{error:'invalid_client'});return true;
  }
  if(path==='/token/revoke'){
   const t=p.get('token')||'';if(OPAQUE.test(t)){const revoked=await this.admin.rpc('mcp_commander_oauth_revoke',{p_digest:digest(t),p_client:clientId});if(revoked.error){json(res,503,{error:'temporarily_unavailable'});return true;}}
   json(res,200,{});return true;
  }
  if(p.get('resource')!==this.resource||p.has('scope')&&!this.requestedScope(p.get('scope'))){json(res,400,{error:'invalid_target'});return true;}
  const access=random(),refresh=random();let r;
  if(p.get('grant_type')==='authorization_code'){
   const code=p.get('code')||'',verifier=p.get('code_verifier')||'',redirectUri=p.get('redirect_uri')||'';
   if(!OPAQUE.test(code)||!VERIFIER.test(verifier)||!isRedirectUri(redirectUri)){json(res,400,{error:'invalid_grant'});return true;}
   r=await this.admin.rpc('mcp_commander_oauth_exchange',{p_code_digest:digest(code),p_challenge:challenge(verifier),p_client:clientId,p_resource:this.resource,p_redirect:redirectUri,p_access_digest:digest(access),p_refresh_digest:digest(refresh)});
  }else if(p.get('grant_type')==='refresh_token'){
   const t=p.get('refresh_token')||'';if(!OPAQUE.test(t)){json(res,400,{error:'invalid_grant'});return true;}
   const requested=this.requestedScope(p.get('scope'));
   const refreshArgs={p_refresh_digest:digest(t),p_client:clientId,p_resource:this.resource,p_scope:requested||SCOPE,p_access_digest:digest(access),p_new_refresh_digest:digest(refresh)};
   r=await this.admin.rpc('mcp_commander_oauth_refresh',refreshArgs);
   if(!requested&&this.options.exactToolsets&&!r.error&&r.data===null)r=await this.admin.rpc('mcp_commander_oauth_refresh',{...refreshArgs,p_scope:'mcp.tools'});
  }else{json(res,400,{error:'unsupported_grant_type'});return true;}
  if(r.error||!r.data||typeof r.data.expires_in!=='number'||!Number.isInteger(r.data.expires_in)||r.data.expires_in<=0||r.data.expires_in>300||!this.scopes().includes(r.data.scope)||(p.has('scope')&&r.data.scope!==this.requestedScope(p.get('scope')))){json(res,400,{error:'invalid_grant'});return true;}
  json(res,200,{access_token:access,refresh_token:refresh,token_type:'Bearer',expires_in:r.data.expires_in,scope:r.data.scope});return true;
 }
}
