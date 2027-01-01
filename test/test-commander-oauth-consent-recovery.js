import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {CommanderResourceOAuth} from '../dist/commander-resource-oauth.js';
import {RemoteHttpBackend} from '../dist/remote-http-backend.js';
const origin='https://mcp.centralldark.com',resource=origin+'/api/mcp',upstream='https://supabase.centralldark.com',client='https://chatgpt.com/oauth/client.json',redirect='https://chatgpt.com/connector_platform_oauth_redirect';
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',a='cccccccc-cccc-4ccc-cccc-cccccccccccc',b='dddddddd-dddd-4ddd-dddd-dddddddddddd',upstreamClient='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ch=x=>createHash('sha256').update(x).digest('base64url');
let now=Date.now(),tokenCalls=0,calls=[],allowRead=false;
const admin={async rpc(name,args){calls.push({name,args});if(name==='mcp_commander_oauth_issue_persistent'){assert.equal(allowRead,true);assert.equal(args.p_device,a);assert.equal(args.p_scope,'mcp.read');return {data:args.p_id};}assert.equal(name,'mcp_commander_oauth_devices');assert.equal(args.p_user,owner);assert.equal(args.p_session,session);return {data:[{id:a,name:'Casa <fixture>',bindingMode:'persistent',allowedTools:['list_processes']},{id:b,name:'Contabo <script>fixture</script>',bindingMode:'persistent',allowedTools:['list_processes']}]};}};
const fetchImpl=async (url,opts)=>{
 if(String(url)===client)return Response.json({client_id:client,redirect_uris:[redirect],token_endpoint_auth_methods_supported:['none'],grant_types:['authorization_code']});
 if(String(url)===upstream+'/auth/v1/oauth/token'){tokenCalls++;return Response.json({access_token:'fixture.'+Buffer.from(JSON.stringify({sub:owner,session_id:session,client_id:upstreamClient,iss:upstream+'/auth/v1',exp:Math.floor(now/1000)+300})).toString('base64url')+'.signature',refresh_token:'NEVER_DELIVER'});}
 if(String(url)===upstream+'/auth/v1/oauth/userinfo')return Response.json({sub:owner,email:'fixture<script>@example.invalid',email_verified:true});
 throw Error('unexpected fetch');
};
const exactToolsets={resolvePolicySet:async ({deviceId})=>(deviceId===a?['list_processes']:['list_directory','list_processes','start_process']).map(tool=>({tool,authorized_roots:[],constraints:{}}))};
const oauth=new CommanderResourceOAuth({admin,publicOrigin:origin,supabaseUrl:upstream,publishableKey:'fixture-public',upstreamClientId:upstreamClient,fetchImpl,now:()=>now,exactToolsets});
const server=createServer((req,res)=>{void oauth.handle(req,res,new URL(req.url,origin)).then(ok=>{if(!ok){res.statusCode=404;res.end('legacy');}}).catch(e=>{res.statusCode=500;res.end(String(e));});});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port,browser={Accept:'text/html,application/xhtml+xml'},get=(path,headers={})=>fetch(base+path,{redirect:'manual',headers}),post=(path,data,headers={})=>fetch(base+path,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(data)});
const params={client_id:client,redirect_uri:redirect,scope:'mcp.tools',resource,response_type:'code',state:'fixture-state',code_challenge:ch('a'.repeat(43)),code_challenge_method:'S256'};
const expectRecovery=async(r,status)=>{const response=await r;assert.equal(response.status,status);assert.equal(response.headers.get('location'),null);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('referrer-policy'),'no-referrer');assert.match(response.headers.get('content-security-policy'),/form-action 'self'/);const body=await response.text();assert.match(body,/Solicitação indisponível/);assert.match(body,/nova solicitação/);assert.ok(!body.includes('fixture-state')&&!body.includes('NEVER_DELIVER')&&!body.includes('name="ticket"')&&!body.includes('http-equiv="refresh"'));return body;};
async function consent(){
 const a=await get('/authorize?'+new URLSearchParams(params));assert.equal(a.status,303);
 const loc=new URL(a.headers.get('location'));const callback='/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'});
 const r=await get(callback,browser);assert.equal(r.status,200);assert.equal(r.headers.get('referrer-policy'),'strict-origin');
 assert.match(r.headers.get('content-security-policy'),/form-action 'self'/);assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict; Max-Age=300/);
 const html=await r.text(),cookie=r.headers.get('set-cookie').split(';')[0];
 assert.equal((html.match(/type="radio" name="device"/g)||[]).length,2);assert.ok(!html.includes(' checked')&&!html.includes('type="checkbox"')&&!html.includes('<select'));
 assert.match(html,/Contabo &lt;script&gt;fixture&lt;\/script&gt;/);assert.match(html,/fixture&lt;script&gt;@example.invalid/);
 assert.ok(html.includes('Ver capacidades exatas (1)')&&html.includes('Ver capacidades exatas (3)')&&html.includes('list_directory')&&html.includes('start_process'));
 assert.ok(html.includes('Arquivos e diretórios')&&html.includes('Terminal e processos')&&html.includes('Execução'));
 assert.ok(!html.includes('<script>')&&!html.includes('NEVER_DELIVER')&&!html.includes(owner)&&!html.includes(session));
 assert.match(html,/name="decision" value="deny" formnovalidate/);
 return {callback,ticket:html.match(/name="ticket" value="([^"]+)"/)[1],csrf:html.match(/name="csrf" value="([^"]+)"/)[1],cookie};
}
try{
 let c=await consent(),before=calls.length;
 await expectRecovery(post('/authorize',{ticket:c.ticket,csrf:'wrong',device:a,decision:'allow'},{...browser,Origin:origin,Cookie:c.cookie}),403);
 assert.equal(calls.length,before);
 const machine=await post('/authorize',{ticket:c.ticket,csrf:'wrong',device:a,decision:'allow'},{Origin:origin,Cookie:c.cookie});assert.equal(machine.status,403);assert.deepEqual(await machine.json(),{error:'invalid_consent'});
 const denied=await post('/authorize',{ticket:c.ticket,csrf:c.csrf,decision:'deny'},{...browser,Origin:origin,Cookie:c.cookie});assert.equal(denied.status,200);
 const final=await denied.text();assert.match(final,/connector_platform_oauth_redirect/);assert.match(final,/access_denied/);assert.match(final,/Autorização não concluída/);assert.ok(!final.includes('Autorização confirmada'));assert.equal(calls.length,before);
 await expectRecovery(post('/authorize',{ticket:c.ticket,csrf:c.csrf,device:a,decision:'allow'},{...browser,Origin:origin,Cookie:c.cookie}),403);
 assert.equal(calls.length,before);
 c=await consent();before=calls.length;now+=300001;
 await expectRecovery(post('/authorize',{ticket:c.ticket,csrf:c.csrf,device:b,decision:'allow'},{...browser,Origin:origin,Cookie:c.cookie}),403);assert.equal(calls.length,before);
 await expectRecovery(get('/authorize?wait='+c.ticket,{...browser,Cookie:c.cookie}),403);assert.equal(calls.length,before);
 const waitMachine=await get('/authorize?wait='+c.ticket,{Cookie:c.cookie});assert.equal(waitMachine.status,403);assert.deepEqual(await waitMachine.json(),{error:'invalid_consent'});
 assert.equal(tokenCalls,2);
 // Exact successful local read consent is not yet a completed connector.
 allowRead=true;const started=await get('/authorize?'+new URLSearchParams({...params,scope:'mcp.read'}));const loc=new URL(started.headers.get('location'));const cr=await get('/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'}),browser);const ch=await cr.text(),cookie=cr.headers.get('set-cookie').split(';')[0];
 const ok=await post('/authorize',{ticket:ch.match(/name="ticket" value="([^"]+)"/)[1],csrf:ch.match(/name="csrf" value="([^"]+)"/)[1],device:a,decision:'allow'},{...browser,Origin:origin,Cookie:cookie});assert.equal(ok.status,200);const okBody=await ok.text();assert.match(okBody,/Autorização confirmada/);assert.match(okBody,/Volte ao ChatGPT para concluir a conexão/);assert.ok(!okBody.includes('Conexão concluída'));assert.equal(tokenCalls,3);
}finally{server.close();}
// The existing backend owns unknown callback fallback, including device pairing.
// Browser receives instructions, machine client retains its exact JSON contract.
const backend=new RemoteHttpBackend({publishableKey:'fixture',serviceRoleKey:'',fetchImpl:async()=>{throw Error('external_network_forbidden');}});
const fallback=backend.listen(0,'127.0.0.1');await new Promise(r=>fallback.once('listening',r));
try{
 const url='http://127.0.0.1:'+fallback.address().port+'/oauth/callback?state=fixture-state&code=never-repeat';
 await expectRecovery(fetch(url,{headers:browser,redirect:'manual'}),400);
 const machine=await fetch(url,{redirect:'manual'});assert.equal(machine.status,400);assert.deepEqual(await machine.json(),{error:'authorization_expired'});
}finally{fallback.close();}
console.log(JSON.stringify({status:'PASS',radioCards:2,exactPolicyDetails:true,xssEscaped:true,noExternalNetwork:true,csrfDenied:true,oneUse:true,expiredRecovery:true,machineJsonPreserved:true,noGrantOnFailedOrCancelled:true}));
