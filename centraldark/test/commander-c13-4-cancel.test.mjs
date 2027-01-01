import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {CommanderResourceOAuth} from '../../dist/commander-resource-oauth.js';
import {PublicCommanderMcpTransport} from '../../dist/mcp-public-transport.js';
import {CommanderExactPublicTools} from '../../dist/commander-exact-public-tools.js';
import {createSupabaseExactToolAdapter} from '../../dist/commander-supabase-exact-tool-adapter.js';
const origin='https://mcp.centralldark.com',resource=origin+'/api/mcp',client='https://chatgpt.com/oauth/client.json',redirect='https://chatgpt.com/connector_platform_oauth_redirect',upstream='https://supabase.centralldark.com';
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',device='cccccccc-cccc-4ccc-cccc-cccccccccccc',upstreamClient='dddddddd-dddd-4ddd-dddd-dddddddddddd',reservation='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';
const hash=x=>createHash('sha256').update(x).digest('hex'),ch=x=>createHash('sha256').update(x).digest('base64url');
const jwt='mock.'+Buffer.from(JSON.stringify({sub:owner,session_id:session,client_id:upstreamClient,iss:upstream+'/auth/v1',exp:Math.floor(Date.now()/1000)+300})).toString('base64url')+'.signed_fixture';
let row={name:'get_config',schemaDigest:'b1fbc9064257dbfe7e33ffd2ee756295c189c194a8e3a1543a9b7952c6db240b',policyDigest:'a'.repeat(64),effect:'read',guard:'redact-config'};
let cancelled=false,cancelCount=0,effectMode=false,effectStart=0,autoCompleteAt=0;let prepared,grant,approved=false,revoked=false,done=false,upstreamVerifierChallenge,requestMap=new Map(),reservationDeadlines=new Map(),activeDeadline=null,rotateOnResult=true,rotatedToken='R'.repeat(43),nativeReady=true,autoComplete=true,resultPolls=0,denied=false,clockOffset=0,hangResult=false;
const admin={async rpc(name,a){
 if(name==='mcp_commander_oauth_devices')return {data:[{id:device,name:'Casa',bindingMode:'persistent',allowedTools:['list_processes']}]};
 if(name==='mcp_commander_toolset_prepare'){assert.deepEqual(a.p_policies.map(t=>t.tool),['get_config']);assert.equal(a.p_duration,'persistent');prepared=a;return{data:{consent_id:a.p_id,set_digest:'b'.repeat(64),decision:'pending',grant_id:null}}}
 if(name==='mcp_commander_toolset_status'){return{data:approved?{decision:'approved',grant_id:prepared.p_id,code_expires_at:new Date(Date.now()+60000).toISOString()}:{decision:'pending'}}}
 if(name==='mcp_commander_oauth_exchange'){if(!approved||grant||a.p_code_digest!==prepared.p_code_digest||a.p_challenge!==prepared.p_challenge)return{data:null};grant={ownerId:owner,sessionId:session,deviceId:device,grantId:prepared.p_id,clientId:client,resource,scopes:['mcp.tools'],expiresAt:Date.now()+300000,access:a.p_access_digest,refresh:a.p_refresh_digest};return{data:{expires_in:300,scope:'mcp.tools'}}}
 if(name==='mcp_commander_oauth_identity')return{data:!revoked&&grant?.access===a.p_access_digest?grant:null};
 if(name==='mcp_commander_oauth_refresh'){if(revoked||!grant||a.p_scope!=='mcp.tools'||a.p_refresh_digest!==grant.refresh)return{data:null};grant.access=a.p_access_digest;grant.refresh=a.p_new_refresh_digest;return{data:{expires_in:300,scope:'mcp.tools'}}}
 if(name==='mcp_commander_oauth_revoke'){revoked=true;return{data:true}}
 if(name==='mcp_commander_tool_list')return{data:!revoked&&grant?.access===a.p_access_digest?[row]:[]};
 if(name==='mcp_commander_tool_reserve'){assert.equal(a.p_tool,row.name);assert.equal(a.p_access_digest,grant.access);const prior=requestMap.get(a.p_request_key);if(prior&&JSON.stringify(prior)!==JSON.stringify(a.p_args))return{data:null};requestMap.set(a.p_request_key,a.p_args);if(!reservationDeadlines.has(a.p_request_key))reservationDeadlines.set(a.p_request_key,a.p_deadline);activeDeadline=reservationDeadlines.get(a.p_request_key);return{data:{reservation_id:reservation,decision:'pending',args_digest:'c'.repeat(64),call_id:null}}}
 if(name==='mcp_commander_tool_result_inflight'){
  assert.deepEqual(a,{p_reservation:reservation,p_user:owner,p_session:session,p_device:device,p_grant:grant.grantId,p_client:client,p_resource:resource,p_tool:row.name});
  resultPolls++;
  if(rotateOnResult){rotateOnResult=false;grant.access=hash(rotatedToken);}
  if(hangResult)return new Promise(()=>{});
  if(revoked||Date.parse(activeDeadline)<=Date.now())return{data:null};
  const binding={reservation_id:reservation,owner_id:owner,session_id:session,device_id:device,grant_id:grant.grantId,client_id:client,resource,tool:row.name,policy_digest:row.policyDigest,args_digest:'c'.repeat(64),deadline:activeDeadline};
  if(cancelled)return {data:{...binding,decision:'cancelled'}};
  if(autoCompleteAt>0&&Date.now()>=autoCompleteAt)done=true;
  if(denied)return {data:{...binding,decision:'denied'}};
  if(autoComplete&&resultPolls>=2)done=true;
  return{data:done?{...binding,call_id:reservation,status:'completed',result:{fixture:true}}:{...binding,decision:'pending'}};
 }
 if(name==='mcp_commander_tool_cancel_inflight'){
  assert.equal(a.p_reservation,reservation);assert.equal(a.p_args_digest,'c'.repeat(64));assert.equal(a.p_policy_digest,row.policyDigest);assert.equal(a.p_user,owner);assert.equal(a.p_session,session);assert.equal(a.p_device,device);assert.equal(a.p_grant,grant.grantId);assert.equal(a.p_tool,row.name);
  if(!effectMode||done||denied)return{data:{reservation_id:reservation,status:'cannot_cancel',cancelled:false}};
  cancelled=true;cancelCount++;return{data:{reservation_id:reservation,status:'cancelled',cancelled:true}};
 }
 throw Error(name)}};
const fetchImpl=async(url,o)=>{url=String(url);if(url===client)return Response.json({client_id:client,redirect_uris:[redirect],token_endpoint_auth_methods_supported:['none'],grant_types:['authorization_code']});if(url===upstream+'/auth/v1/oauth/token'){assert.equal(ch(o.body.get('code_verifier')),upstreamVerifierChallenge);return Response.json({access_token:jwt,refresh_token:'NEVER_FORWARD'});}if(url===upstream+'/auth/v1/oauth/userinfo')return Response.json({sub:owner,email:'fixture@example.invalid',email_verified:true});throw Error(url)};
const oauth=new CommanderResourceOAuth({admin,publicOrigin:origin,supabaseUrl:upstream,publishableKey:'fixture',upstreamClientId:upstreamClient,fetchImpl,exactToolsets:{resolvePolicySet:async()=>[{tool:'get_config',authorized_roots:[],constraints:{fixture:true}}]}});
const adapter=createSupabaseExactToolAdapter(admin,{nativeProof:async(_p,r)=>nativeReady?r:null,projectResult:async(_p,_r,v)=>v});
const exactTools=new CommanderExactPublicTools({authenticate:t=>oauth.authenticate(t),...adapter,now:()=>Date.now()+clockOffset});
let transport;
const server=createServer((req,res)=>{const url=new URL(req.url,origin);if(url.pathname==='/api/mcp')void transport.handle(req,res);else void oauth.handle(req,res,url).then(ok=>{if(!ok){res.statusCode=404;res.end();}}).catch(()=>{res.statusCode=500;res.end();});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const host='127.0.0.1:'+server.address().port;const base='http://'+host;
transport=new PublicCommanderMcpTransport({authenticate:t=>oauth.authenticate(t),queue:{deviceDeadline:async()=>null,enqueueOnce:async()=>{throw Error('legacy queue should not be called')},result:async()=>null},exactTools,allowedHosts:[host]});
const get=(p,h={})=>fetch(base+p,{redirect:'manual',headers:h});const post=(p,params,headers={})=>fetch(base+p,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(params)});
const verifier='test-fixture-verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaa';
const rpc=(token,body,sess,signal)=>fetch(base+'/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+token,...(sess?{'Mcp-Session-Id':sess}:{})},body:JSON.stringify(body),signal});
try{
 let r=await fetch(base+'/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}})});assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate'),/scope="mcp.tools"/);
 r=await get('/.well-known/oauth-authorization-server');assert.ok((await r.json()).scopes_supported.includes('mcp.tools'));
 r=await get('/authorize?'+new URLSearchParams({client_id:client,redirect_uri:redirect,scope:'mcp.read mcp.tools',resource,response_type:'code',state:'external-state',code_challenge:ch(verifier),code_challenge_method:'S256'}));let loc=new URL(r.headers.get('location'));upstreamVerifierChallenge=loc.searchParams.get('code_challenge');
 r=await get('/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'}));assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0],html=await r.text();assert.ok(html.includes('get_config'));assert.ok(!html.includes('type="checkbox"'));const ticket=html.match(/name="ticket" value="([^"]+)"/)[1],csrf=html.match(/name="csrf" value="([^"]+)"/)[1];
 r=await post('/authorize',{ticket,csrf,device,decision:'allow'},{Origin:origin,Cookie:cookie});assert.equal(r.status,200);assert.ok((await r.text()).includes('Aguardando'));
 assert.ok(prepared);r=await get('/authorize?wait='+ticket,{Cookie:cookie});assert.ok((await r.text()).includes('Aguardando'));assert.equal(grant,undefined);
 approved=true;r=await get('/authorize?wait='+ticket,{Cookie:cookie});const body=await r.text();loc=new URL(body.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'));const code=loc.searchParams.get('code');assert.ok(code);
 r=await get('/authorize?wait='+ticket,{Cookie:cookie});assert.equal(r.status,403);
 r=await post('/token',{grant_type:'authorization_code',client_id:client,redirect_uri:redirect,resource,scope:'mcp.read mcp.tools',code,code_verifier:verifier});assert.equal(r.status,200);let tokens=await r.json();assert.equal(tokens.scope,'mcp.tools');
 r=await post('/token',{grant_type:'refresh_token',client_id:client,resource,refresh_token:tokens.refresh_token});assert.equal(r.status,200);tokens=await r.json();assert.equal(tokens.scope,'mcp.tools');
 let token=tokens.access_token;const init={jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}};
 r=await rpc(token,init);assert.equal(r.status,200);const sess=r.headers.get('mcp-session-id');await r.json();assert.ok(sess);
 r=await rpc(token,{jsonrpc:'2.0',method:'notifications/initialized'},sess);assert.equal(r.status,202);
 r=await rpc(token,{jsonrpc:'2.0',id:2,method:'tools/list'},sess);const listed=(await r.json()).result.tools;assert.deepEqual(listed.map(t=>t.name),['get_tool_result','get_tool_library','get_config']);assert.ok(!JSON.stringify(listed.find(t=>t.name==='get_config').inputSchema).includes('origin'));
 nativeReady=false;r=await rpc(token,{jsonrpc:'2.0',id:3,method:'tools/list'},sess);assert.deepEqual((await r.json()).result.tools.map(t=>t.name),['get_tool_result','get_tool_library']);nativeReady=true;
 const call={jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'get_config',arguments:{},_meta:{progressToken:'fixture-progress', 'openai/sessionId':'fixture-client-session',authInfo:{token:'forged',scope:'mcp.read'},deviceId:'foreign',origin:'ui'}}};
 r=await rpc(token,call,sess);let result=await r.json();assert.equal(JSON.parse(result.result.content[0].text).result.fixture,true);assert.ok(resultPolls>=2);assert.equal(requestMap.size,1);
 // Original request succeeds despite access rotation; superseded credential may not start a new call.
 let old=await rpc(token,{...call,id:99},sess);assert.equal(old.status,401);assert.equal(requestMap.size,1);
 token=rotatedToken;

 r=await rpc(token,call,sess);result=await r.json();assert.equal(JSON.parse(result.result.content[0].text).result.fixture,true);assert.equal(requestMap.size,1);
 for(const name of ['notepad_search_context','give_feedback_to_desktop_commander','start_process']){r=await rpc(token,{jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:{}}},sess);result=await r.json();assert.ok(result.error||result.result.isError)}
 assert.equal(requestMap.size,1);
 // Protocol metadata is ignored; actual tool args remain strict and never reach reserve.
 for(const args of [{_meta:{origin:'ui'}},{origin:'llm'},{deviceId:'forged'}]){
  r=await rpc(token,{...call,id:55,params:{...call.params,arguments:args}},sess);result=await r.json();assert.ok(result.error||result.result.isError);
 }
 r=await rpc(token,{...call,id:56,params:{...call.params,_meta:'bad'}},sess);result=await r.json();assert.ok(result.error||result.result?.isError);
 assert.equal(requestMap.size,1);
 autoComplete=false;done=false;clockOffset=-18000;
 const timeoutCall={...call,id:6};let started=Date.now();r=await rpc(token,timeoutCall,sess);result=await r.json();assert.equal(result.result.isError,true);assert.equal(JSON.parse(result.result.content[0].text).status,'confirmation_deadline');assert.ok(Date.now()-started>=1000&&Date.now()-started<6000);assert.equal(requestMap.size,2);
 done=true;r=await rpc(token,timeoutCall,sess);result=await r.json();assert.equal(result.result.isError,true);assert.equal(requestMap.size,2);
 denied=true;done=false;clockOffset=0;r=await rpc(token,{...call,id:7},sess);result=await r.json();assert.equal(result.result.isError,true);assert.equal(requestMap.size,3);denied=false;
 hangResult=true;clockOffset=-18000;const hungCall={...call,id:8};started=Date.now();r=await rpc(token,hungCall,sess);result=await r.json();assert.equal(result.result.isError,true);assert.ok(Date.now()-started>=1000&&Date.now()-started<6000);assert.equal(requestMap.size,4);
 hangResult=false;done=true;r=await rpc(token,hungCall,sess);result=await r.json();assert.equal(result.result.isError,true);assert.equal(requestMap.size,4);

 // New exact effect case: same native manifest/schema digest, public origin removed.
 const fs=await import('node:fs');const m=JSON.parse(fs.readFileSync(new URL('../../dist/commander-tool-manifest.json',import.meta.url),'utf8'));
 const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 const tool=m.tools.find(t=>t.name==='create_directory');const saved=row;
 row={name:tool.name,schemaDigest:hash(canonical(tool.inputSchema)),policyDigest:saved.policyDigest,effect:tool.policy.effect,guard:tool.policy.guard};
 effectMode=true;done=false;clockOffset=0;autoComplete=false;cancelled=false;
 const ac=new AbortController();const effectCall={...call,id:70,params:{name:row.name,arguments:{path:'C:/fixture-only'}}};
 let aborting=rpc(token,effectCall,sess,ac.signal);aborting.catch(()=>{});
 for(let i=0;i<100&&requestMap.size<5;i++)await new Promise(r=>setTimeout(r,20));
 await new Promise(r=>setTimeout(r,500));
 assert.ok(Date.parse(activeDeadline)-Date.now()>40000);
 ac.abort();await assert.rejects(aborting);
 for(let i=0;i<50&&cancelCount===0;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(cancelled,true);assert.equal(cancelCount,1);
 const beforeReplay=requestMap.size;
 await new Promise(r=>setTimeout(r,700));r=await rpc(token,effectCall,sess);result=await r.json();assert.ok(result.result?.isError||result.error);assert.equal(requestMap.size,beforeReplay);
 // Slow human approval: clock shift makes 45s budget fit in ~23s actual
 // and explicitly proves completion beyond old 20s boundary.
 cancelled=false;done=false;clockOffset=-20000;autoCompleteAt=Date.now()+21000;
 started=Date.now();r=await rpc(token,{...effectCall,id:71},sess);result=await r.json();assert.equal(result.result.isError,undefined);assert.ok(Date.now()-started>=20000);
 autoCompleteAt=0;effectMode=false;row=saved;
 done=false;clockOffset=0;let revokeCall=rpc(token,{...call,id:9},sess);await new Promise(r=>setTimeout(r,250));
 r=await post('/token/revoke',{client_id:client,token:tokens.refresh_token});assert.equal(r.status,200);
 result=await (await revokeCall).json();assert.equal(result.result.isError,true);assert.equal(requestMap.size,7);
 r=await rpc(token,call,sess);assert.equal(r.status,401);
 console.log('C13_4_CANCEL_HTTP_E2E_PASS: preclaim HTTP abort, replay never enqueues twice, 21s actual effect completion, projected schema without native origin, one consent, native pending->approved, one grant, PKCE, silent token refresh, SDK list/call, native readiness, same-request native receipt, deadline denial, no duplicate reservation, native denial, hung RPC deadline, MCP params._meta accepted/ignored, malformed metadata and strict arguments denied, mcp.tools challenge, projected receipt, forbidden tools, revoke');
}finally{await transport.close();await new Promise(r=>server.close(r))}

