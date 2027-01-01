import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
// Normal repository execution uses the built dist/ (as other centraldark/test fixtures).
// COMMANDER_TEST_DIST is optional only for testing the exact isolated candidate build.
// All identities, DB rows, consent and presence below are synthetic. No live credentials,
// schema capture, public network, production grant, native execution or hardware proof.
const dist=path.resolve(process.env.COMMANDER_TEST_DIST||path.resolve(import.meta.dirname,'../../dist'));
const load=name=>import(pathToFileURL(path.join(dist,name)).href);
const {createNativeReadiness}=await load('commander-native-readiness.js');
const {CommanderResourceOAuth}=await load('commander-resource-oauth.js');
const {CommanderExactPublicTools}=await load('commander-exact-public-tools.js');
const {createSupabaseExactToolAdapter}=await load('commander-supabase-exact-tool-adapter.js');
const {PublicCommanderMcpTransport}=await load('mcp-public-transport.js');
const manifest=JSON.parse(fs.readFileSync(path.join(dist,'commander-tool-manifest.json'),'utf8'));
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const hash=x=>createHash('sha256').update(x).digest('hex'), h='a'.repeat(64), now=Date.now();
const vis=new Set(['list_monitors','list_windows','get_window_state','capture_window','set_halo_state','move_agent_cursor','interact_with_window']);
const rows=manifest.tools.filter(t=>t.policy.remotePotential).map(t=>({name:t.name,policyDigest:h,schemaDigest:hash(canonical(t.inputSchema)),guard:t.policy.guard,effect:t.policy.effect}));
const oldPin='bd500c9619d2a0bd032981dbcac2b6efbfb744d177dd75d7edc9fa3dc3e81e2f',newPin='90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e';
const ownerId=randomUUID(),sessionId=randomUUID(),upstream=randomUUID(),CLIENT='https://chatgpt.com/oauth/client.json',REDIRECT='https://chatgpt.com/connector_platform_oauth_redirect',origin='https://mcp.centralldark.com',resource=origin+'/api/mcp',supabase='https://fixture.invalid';
const A={ownerId,sessionId,clientId:CLIENT,resource,scopes:['mcp.tools'],expiresAt:now+120000,deviceId:randomUUID(),grantId:randomUUID()},B={...A,deviceId:randomUUID(),grantId:randomUUID()};
const tokenA='A'.repeat(43),tokenB='B'.repeat(43),selected=new Map([[hash(tokenA),A],[hash(tokenB),B]]);
const oldRows=rows.filter(x=>!vis.has(x.name));assert.equal(oldRows.length,24);assert.equal(rows.length,31);
function device(p,pin,chosen,name){
 const native={protocol:'centraldark-native-tools-v1',motor_manifest_sha256:pin,channel_verified:true,motor_incarnation:randomUUID(),native_session_id:sessionId,policies:chosen.map(r=>({tool:r.name,schema_digest:r.schemaDigest,guard:r.guard,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:h,...(['set_halo_state','move_agent_cursor'].includes(r.name)?{confirmation_mode:'persistent_signal_v1'}:{})}})),proofs:chosen.map(r=>({grant_id:p.grantId,tool:r.name,policy_digest:h,schema_digest:r.schemaDigest,guard:r.guard,native_policy_digest:h}))};
 return {id:p.deviceId,user_id:ownerId,bound_session_id:sessionId,status:'online',last_seen:new Date(now).toISOString(),revoked_at:null,name, capabilities:{runtime:'tauri-rust',motor_handshake_verified:true,tools_list_verified:true,queue_consumer_ready:true,exact_native:native}};
}
const devices=[device(A,oldPin,oldRows,'fixture-A'),device(B,newPin,rows,'fixture-B')],prepares=[];
const admin={
 from(table){assert.equal(table,'mcp_devices');let result=devices;return {select(){return this},eq(k,v){result=result.filter(x=>x[k]===v);return this},is(k,v){result=result.filter(x=>x[k]===v);return this},async maybeSingle(){assert.ok(result.length<=1);return {data:result[0]??null,error:null}}}},
 async rpc(name,args){
  if(name==='mcp_commander_oauth_identity')return {data:selected.get(args.p_access_digest)??null,error:null};
  if(name==='mcp_commander_oauth_devices'){assert.equal(args.p_user,ownerId);assert.equal(args.p_session,sessionId);return {data:devices.map(d=>({id:d.id,name:d.name,bindingMode:'persistent',allowedTools:['list_processes']})),error:null}}
  if(name==='mcp_commander_tool_list'){const p=selected.get(args.p_access_digest);return {data:p?.deviceId===A.deviceId?oldRows:p?.deviceId===B.deviceId?rows:null,error:null}}
  if(name==='mcp_commander_toolset_prepare'){prepares.push(args);return {data:{consent_id:args.p_id,set_digest:h,decision:'pending',grant_id:null},error:null}}
  throw Error('unexpected RPC '+name);
 }
};
const oldR=createNativeReadiness(admin,oldPin,()=>now), newer=createNativeReadiness(admin,newPin,()=>now);
assert.equal((await oldR.exactToolsets.resolvePolicySet(A)).length,24);assert.equal(await oldR.exactToolsets.resolvePolicySet(B),null);
assert.equal((await newer.exactToolsets.resolvePolicySet(A)).length,24);assert.equal((await newer.exactToolsets.resolvePolicySet(B)).length,31);
assert.equal(await newer.exactReadiness.nativeProof({...A,deviceId:B.deviceId},rows[0]),null);
console.log('PASS legacy pin mode 24 only; C13.8 both legacy 24/new 31; wrong grant/device proof rejected');
const jwt='x.'+Buffer.from(JSON.stringify({sub:ownerId,session_id:sessionId,client_id:upstream,iss:supabase+'/auth/v1',exp:Math.floor(now/1000)+120})).toString('base64url')+'.fixture';
const mockFetch=async url=>{const u=String(url);if(u===CLIENT)return Response.json({client_id:CLIENT,redirect_uris:[REDIRECT],token_endpoint_auth_methods_supported:['none'],grant_types:['authorization_code']});if(u.endsWith('/oauth/token'))return Response.json({access_token:jwt});if(u.endsWith('/oauth/userinfo'))return Response.json({sub:ownerId,email_verified:true,email:'fixture@example.invalid'});throw Error('unexpected network '+u)};
const oauthFor=(klass,r)=>new klass({admin,publicOrigin:origin,supabaseUrl:supabase,publishableKey:'fixture',upstreamClientId:upstream,fetchImpl:mockFetch,now:()=>now,exactToolsets:r.exactToolsets});
const oldO=oauthFor(CommanderResourceOAuth,oldR),newO=oauthFor(CommanderResourceOAuth,newer);
async function consent(oauth,want,expected){
 const srv=createServer((req,res)=>oauth.handle(req,res,new URL(req.url,origin)).catch(e=>{res.statusCode=500;res.end(String(e))}));
 await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve));
 try{
 const host='http://127.0.0.1:'+srv.address().port;
 const params=new URLSearchParams({client_id:CLIENT,redirect_uri:REDIRECT,state:'fixture',scope:'mcp.tools',resource,response_type:'code',code_challenge_method:'S256',code_challenge:'C'.repeat(43)});
 const first=await fetch(host+'/authorize?'+params,{redirect:'manual'});assert.equal(first.status,303);
 const state=new URL(first.headers.get('location')).searchParams.get('state');
 const cb=await fetch(host+'/oauth/callback?'+new URLSearchParams({state,code:'fixture'}));const html=await cb.text();assert.equal(cb.status,200);
 // The current consent screen requires an explicit native radio selection.
 const radios=Array.from(html.matchAll(/<input\b[^>]*\btype="radio"[^>]*>/g),m=>m[0]);
 const deviceInputs=Array.from(html.matchAll(/<input\b[^>]*\bname="device"[^>]*>/g),m=>m[0]);
 assert.equal(radios.length,expected.length);assert.deepEqual(deviceInputs,radios);
 assert.ok(radios.every(tag=>/\srequired(?:\s|=|>)/.test(tag)&&!/\schecked(?:\s|=|>)/.test(tag)));
 const radioIds=radios.map(tag=>/\svalue="([^"]+)"/.exec(tag)?.[1]);
 assert.deepEqual(radioIds.sort(),[...expected].sort());
 for(const d of devices)if(!expected.includes(d.id))assert.ok(!radioIds.includes(d.id));
 const ticket=/name="ticket" value="([^"]+)"/.exec(html)[1],csrf=/name="csrf" value="([^"]+)"/.exec(html)[1],cookie=cb.headers.get('set-cookie').split(';')[0];const count=prepares.length;
 const post=await fetch(host+'/authorize',{method:'POST',headers:{origin,cookie,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({ticket,csrf,device:want,decision:'allow'}),redirect:'manual'});const body=await post.text();assert.equal(post.status,200);
 if(expected.includes(want)){assert.ok(body.includes('Aguardando'));assert.equal(prepares.length,count+1);assert.equal(prepares.at(-1).p_device,want);assert.equal(prepares.at(-1).p_policies.length,want===A.deviceId?24:31);assert.deepEqual(prepares.at(-1).p_policies.map(p=>p.tool).sort(),(want===A.deviceId?oldRows:rows).map(p=>p.name).sort());}
 else{assert.ok(body.includes('access_denied'));assert.equal(prepares.length,count)}
 }finally{srv.closeAllConnections();await new Promise(resolve=>srv.close(resolve));}
}
await consent(oldO,A.deviceId,[A.deviceId]);await consent(oldO,B.deviceId,[A.deviceId]);await consent(newO,B.deviceId,[A.deviceId,B.deviceId]);await consent(newO,A.deviceId,[A.deviceId,B.deviceId]);
console.log('PASS real OAuth GET/callback/POST two explicit IDs selected independently; legacy-only pin mode rejects new pin; synthetic pending only');
const adapter=createSupabaseExactToolAdapter(admin,newer.exactReadiness);
const opts={...adapter,authenticate:t=>newO.authenticate(t)},handler=new CommanderExactPublicTools(opts);
let transport;const denied=async()=>{throw Error('no queue mutation')};const server=createServer((req,res)=>transport.handle(req,res).catch(e=>{if(!res.headersSent)res.writeHead(500);res.end(String(e))}));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const host='127.0.0.1:'+server.address().port;transport=new PublicCommanderMcpTransport({authenticate:opts.authenticate,queue:{deviceDeadline:denied,enqueueOnce:denied,result:denied},exactTools:handler,allowedHosts:[host]});
 async function post(token,session,body){
  const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream','Authorization':'Bearer '+token};if(session.sid)headers['Mcp-Session-Id']=session.sid;if(session.version)headers['MCP-Protocol-Version']=session.version;
  const r=await fetch('http://'+host+'/api/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',...body}),signal:AbortSignal.timeout(8000)});const raw=await r.text();if(!session.sid)session.sid=r.headers.get('mcp-session-id');return {status:r.status,json:raw?JSON.parse(raw):null};
 }
 async function init(token){const session={};const init=await post(token,session,{id:1,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'two-device-fixture',version:'1'}}});assert.equal(init.status,200);session.version=init.json.result.protocolVersion;await post(token,session,{method:'notifications/initialized'});return session}
 const sa=await init(tokenA),sb=await init(tokenB);assert.notEqual(sa.sid,sb.sid);
 const list=async(t,s)=>(await post(t,s,{id:2,method:'tools/list',params:{}})).json.result.tools.map(x=>x.name).filter(x=>rows.some(r=>r.name===x));
 assert.equal((await list(tokenA,sa)).length,24);assert.equal((await list(tokenB,sb)).length,31);
 assert.equal((await post(tokenA,sb,{id:3,method:'tools/list',params:{}})).status,404);
 assert.equal((await post(tokenB,sa,{id:3,method:'tools/list',params:{}})).status,404);
 devices[1].status='offline';assert.equal((await list(tokenB,sb)).length,0);assert.equal((await list(tokenA,sa)).length,24);
 devices[1].status='online';assert.equal((await list(tokenB,sb)).length,31);assert.equal((await list(tokenA,sa)).length,24);
 console.log('PASS two actual MCP HTTP sessions coexist, cross-token 404, B offline only removes B native tools; recovery same ID');
}finally{await transport?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
console.log('TWO_DEVICE_PARITY_PASS synthetic identity/presence; no physical device, grant, production or execution');
