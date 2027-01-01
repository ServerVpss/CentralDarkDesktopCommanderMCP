import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {linuxNativeProfileSchema,validateLinuxNativeToolArgs} from "../../dist/commander-remote-tool-policy-preflight.mjs";
import {createNativeReadiness,linuxHeadlessSnapshot} from "../../dist/commander-native-readiness.js";
import {CommanderExactPublicTools} from "../../dist/commander-exact-public-tools.js";
import {createSupabaseExactToolAdapter} from "../../dist/commander-supabase-exact-tool-adapter.js";
import {CommanderResourceOAuth} from "../../dist/commander-resource-oauth.js";
import {PublicCommanderMcpTransport} from "../../dist/mcp-public-transport.js";

const manifest=JSON.parse(readFileSync(new URL("../../dist/commander-tool-manifest.json",import.meta.url)));
const canonical=x=>x===null||typeof x!=="object"?JSON.stringify(x):Array.isArray(x)?"["+x.map(canonical).join(",")+"]":"{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
const hash=x=>createHash("sha256").update(x).digest("hex");
const five=["read_file","write_file","edit_block","list_processes","start_process"],legacy=["read_file","list_processes","start_process"];
const pin="a".repeat(64),native="b".repeat(64),policy="c".repeat(64);
const rows=manifest.tools.filter(d=>five.includes(d.name)).map(d=>({name:d.name,policyDigest:policy,schemaDigest:hash(canonical(d.inputSchema)),guard:d.policy.guard,effect:d.policy.effect}));
const profile="linux-native-v2",oldProfile="linux-native-v1";
const origin="https://mcp.centralldark.com",resource=origin+"/api/mcp",clientId="https://chatgpt.com/oauth/client.json",redirect="https://chatgpt.com/connector_platform_oauth_redirect";
function fixture(){
 const now=Date.now(),ownerId=randomUUID(),sessionId=randomUUID(),deviceId=randomUUID(),grantId=randomUUID(),upstream=randomUUID();
 const p={ownerId,sessionId,deviceId,grantId,clientId,resource,scopes:["mcp.tools"],expiresAt:now+120000};
 const other={...p,deviceId:randomUUID(),grantId:randomUUID()};
 const privatePolicies=rows.map(d=>({tool:d.name,schema_digest:d.schemaDigest,guard:d.guard,authorized_roots:[],constraints:{access_boundary:"native_local_machine",native_policy_digest:native}}));
 const checked=rows.filter(d=>["read_file","write_file"].includes(d.name));
 const caps={runtime:"node-linux-headless",motor_handshake_verified:true,tools_list_verified:true,queue_consumer_ready:true,exact_native:{protocol:"centraldark-native-tools-v1",policy_profile:profile,channel_verified:true,motor_manifest_sha256:pin,native_session_id:sessionId,motor_incarnation:randomUUID(),policies:privatePolicies,proofs:checked.map(d=>({grant_id:grantId,tool:d.name,policy_digest:policy,schema_digest:d.schemaDigest,guard:d.guard,native_policy_digest:native}))}};
 const legacyCaps=structuredClone(caps);
 delete legacyCaps.exact_native.policy_profile;
 legacyCaps.exact_native.policies=privatePolicies.filter(d=>legacy.includes(d.tool));
 legacyCaps.exact_native.proofs=[];
 const devices=[{id:deviceId,user_id:ownerId,bound_session_id:sessionId,status:"online",revoked_at:null,last_seen:new Date(now).toISOString(),name:"fixture-Linux-v2",capabilities:caps},{id:other.deviceId,user_id:ownerId,bound_session_id:sessionId,status:"online",revoked_at:null,last_seen:new Date(now).toISOString(),name:"fixture-Linux-v1",capabilities:legacyCaps}];
 const token="A".repeat(43),otherToken="B".repeat(43),auth=new Map([[hash(token),p],[hash(otherToken),other]]),prepares=[],reservations=[];
 const admin={
  from(table){assert.equal(table,"mcp_devices");let list=devices;return {select(){return this},eq(k,v){list=list.filter(d=>d[k]===v);return this},is(k,v){list=list.filter(d=>d[k]===v);return this},async maybeSingle(){return {data:list[0]??null,error:null}}}},
  async rpc(name,args){
   if(name==="mcp_commander_device_executor_kind")return {data:"linux-headless",error:null};
   if(name==="mcp_commander_oauth_identity")return {data:auth.get(args.p_access_digest)??null,error:null};
   if(name==="mcp_commander_oauth_devices")return {data:devices.map(d=>({id:d.id,name:d.name,bindingMode:"persistent",allowedTools:["list_processes"]})),error:null};
   if(name==="mcp_commander_tool_list")return {data:auth.get(args.p_access_digest)?.deviceId===deviceId?checked:[],error:null};
   if(name==="mcp_commander_toolset_prepare"){prepares.push(args);return {data:{consent_id:args.p_id,set_digest:policy,decision:"pending",grant_id:null},error:null}}
   if(name==="mcp_commander_tool_reserve"){reservations.push(args);return {data:null,error:null}}
   throw Error("unexpected RPC "+name);
  }
 };
 const supabase="https://fixture.invalid";
 const jwt="x."+Buffer.from(JSON.stringify({sub:ownerId,session_id:sessionId,client_id:upstream,iss:supabase+"/auth/v1",exp:Math.floor(now/1000)+120})).toString("base64url")+".fixture";
 const mockFetch=async url=>{const u=String(url);if(u===clientId)return Response.json({client_id:clientId,redirect_uris:[redirect],token_endpoint_auth_methods_supported:["none"],grant_types:["authorization_code"]});if(u.endsWith("/oauth/token"))return Response.json({access_token:jwt});if(u.endsWith("/oauth/userinfo"))return Response.json({sub:ownerId,email_verified:true,email:"fixture@example.invalid"});throw Error("unexpected external request")};
 const ready=createNativeReadiness(admin,"",()=>now,pin);
 const oauth=new CommanderResourceOAuth({admin,publicOrigin:origin,supabaseUrl:supabase,publishableKey:"fixture",upstreamClientId:upstream,fetchImpl:mockFetch,now:()=>now,exactToolsets:ready.exactToolsets});
 const adapter=createSupabaseExactToolAdapter(admin,ready.exactReadiness);
 return {p,other,token,otherToken,caps,legacyCaps,devices,ready,oauth,prepares,reservations,adapter,admin,now};
}
test("Linux profile schema exact subset, old pilot restrictions, no authority fields",()=>{
 assert.equal(linuxNativeProfileSchema("write_file",oldProfile),null);
 assert.equal(linuxNativeProfileSchema("capture_window",profile),null);
 assert.equal(validateLinuxNativeToolArgs("read_file",{path:"/etc/hostname",length:1},oldProfile),true);
 assert.equal(validateLinuxNativeToolArgs("read_file",{path:"/etc/hostname",length:2},oldProfile),false);
 assert.equal(validateLinuxNativeToolArgs("start_process",{command:"hostname",timeout_ms:3000},oldProfile),true);
 for(const [name,args] of [["read_file",{path:"/tmp/fixture",offset:-2,length:2}],["write_file",{path:"/tmp/fixture",content:"",mode:"rewrite"}],["edit_block",{file_path:"/tmp/fixture",old_string:"old",new_string:"new",expected_replacements:1}],["start_process",{command:"hostname",timeout_ms:30000}],["list_processes",{}]])assert.equal(validateLinuxNativeToolArgs(name,args,profile),true,name);
 for(const [name,args] of [["read_file",{path:"https://example.invalid",isUrl:true}],["read_file",{path:"relative"}],["read_file",{path:"/tmp/a",sheet:"A"}],["write_file",{path:"/tmp/a\u0000b",content:"x"}],["write_file",{path:"/tmp/a",content:"x",origin:"ui"}],["edit_block",{file_path:"/tmp/a",range:"A1",content:"x"}],["edit_block",{file_path:"/tmp/a",old_string:"a",new_string:"b",expected_replacements:0}],["start_process",{command:"hostname",timeout_ms:30001}],["start_process",{command:"hostname",timeout_ms:3000,shell:"node:local"}],["start_process",{command:"hostname",timeout_ms:3000,_meta:{owner:"root"}}]])assert.equal(validateLinuxNativeToolArgs(name,args,profile),false,name);
});
test("native profile readiness is exact pinned device subset and old grants do not silently broaden",async()=>{
 const f=fixture(),{caps,legacyCaps,p,ready}=f;
 assert.equal(linuxHeadlessSnapshot(caps,p.sessionId,pin).policies.size,5);
 assert.equal(linuxHeadlessSnapshot(legacyCaps,p.sessionId,pin).policies.size,3);
 assert.equal(linuxHeadlessSnapshot(caps,p.sessionId,"d".repeat(64)),null);
 const bad=structuredClone(caps);bad.exact_native.policy_profile="untrusted";assert.equal(linuxHeadlessSnapshot(bad,p.sessionId,pin),null);
 const extra=structuredClone(caps);extra.exact_native.policies.push({...extra.exact_native.policies[0],tool:"capture_window"});assert.equal(linuxHeadlessSnapshot(extra,p.sessionId,pin),null);
 const partial=structuredClone(caps);partial.exact_native.policies=partial.exact_native.policies.filter(x=>x.tool!=="start_process");assert.equal(linuxHeadlessSnapshot(partial,p.sessionId,pin).policies.size,4);
 const tooMany=structuredClone(caps);tooMany.exact_native.proofs=Array(41).fill(caps.exact_native.proofs[0]);assert.equal(linuxHeadlessSnapshot(tooMany,p.sessionId,pin),null);
 assert.equal(await ready.exactReadiness.nativeProof({...p,deviceId:f.other.deviceId},rows[0]),null);
 const proof=await ready.exactReadiness.nativeProof(p,rows.find(x=>x.name==="read_file"));assert.equal(proof.linuxProfile,profile);
 caps.exact_native.policies.find(x=>x.tool==="read_file").constraints.native_policy_digest="d".repeat(64);
 assert.equal(await ready.exactReadiness.nativeProof(p,rows.find(x=>x.name==="read_file")),null);
});
test("actual OAuth v2 selects exact subset; no implicit grant or stale/foreign selection",async()=>{
 const f=fixture(),{oauth,p,other,prepares}=f;
 const server=createServer((req,res)=>oauth.handle(req,res,new URL(req.url,origin)).catch(()=>{res.statusCode=500;res.end()}));
 await new Promise(ok=>server.listen(0,"127.0.0.1",ok));const host="http://127.0.0.1:"+server.address().port;
 async function run(selection,{stale=false,device=p.deviceId}={}){
  const params=new URLSearchParams({client_id:clientId,redirect_uri:redirect,state:"fixture",scope:"mcp.tools",resource,response_type:"code",code_challenge_method:"S256",code_challenge:"C".repeat(43)});
  const first=await fetch(host+"/authorize?"+params,{redirect:"manual"});assert.equal(first.status,303);
  const state=new URL(first.headers.get("location")).searchParams.get("state");
  const cb=await fetch(host+"/oauth/callback?"+new URLSearchParams({state,code:"fixture"}));assert.equal(cb.status,200);
  const html=await cb.text(),tags=[...html.matchAll(/<input\b[^>]*type="checkbox"[^>]*>/g)].map(x=>x[0]);
  assert.equal(tags.length,5);assert.ok(tags.every(x=>!x.includes("checked")&&x.includes(p.deviceId)));
  assert.ok(!tags.some(x=>x.includes(other.deviceId)));
  const ticket=/name="ticket" value="([^"]+)"/.exec(html)[1],csrf=/name="csrf" value="([^"]+)"/.exec(html)[1];
  const form=new URLSearchParams({ticket,csrf,device,decision:"allow"});
  for(const [k,v] of selection)form.append(k,v);
  const before=prepares.length;
  if(stale)f.caps.exact_native.policies[0].constraints.native_policy_digest="d".repeat(64);
  const res=await fetch(host+"/authorize",{method:"POST",headers:{origin,cookie:cb.headers.get("set-cookie").split(";")[0],"content-type":"application/x-www-form-urlencoded"},body:form,redirect:"manual"});
  if(stale)f.caps.exact_native.policies[0].constraints.native_policy_digest=native;
  return {res,text:await res.text(),before};
 }
 const key=t=>"tool:"+p.deviceId+":"+t;
 try{
  let r=await run([[key("read_file"),"1"],[key("write_file"),"1"]]);
  assert.match(r.text,/Aguardando/);assert.equal(prepares.length,r.before+1);
  assert.deepEqual(prepares.at(-1).p_policies.map(t=>t.tool),["read_file","write_file"]);
  assert.ok(prepares.at(-1).p_policies.every(t=>Object.keys(t).sort().join(",")==="authorized_roots,constraints,tool"));
  for(const selection of [[],[[key("read_file"),"1"],[key("read_file"),"1"]],[[key("capture_window"),"1"]],[[key("read_file"),"yes"]],[["tool:"+other.deviceId+":read_file","1"]]]){
   r=await run(selection); assert.equal(prepares.length,r.before);
  }
  r=await run([[key("read_file"),"1"]],{stale:true});assert.equal(prepares.length,r.before);
  r=await run([], {device:other.deviceId});assert.match(r.text,/Aguardando/);assert.deepEqual(prepares.at(-1).p_policies.map(t=>t.tool).sort(),[...legacy].sort());
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});
test("real MCP list/call respects grant and profile; legacy step-up only advertised names, no new reserve",async()=>{
 const f=fixture(),{p,token,otherToken,oauth,adapter,reservations}=f;
 const handler=new CommanderExactPublicTools({...adapter,authenticate:t=>oauth.authenticate(t)});
 let mode="exact",online=true,transport;
 const principal={...p,scopes:["mcp.read"]};
 const authenticate=async t=>!online?null:mode==="legacy"?(t===token?principal:null):oauth.authenticate(t);
 const server=createServer((req,res)=>transport.handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()}));
 await new Promise(ok=>server.listen(0,"127.0.0.1",ok));const host="127.0.0.1:"+server.address().port;
 let legacyCalls=0;
 transport=new PublicCommanderMcpTransport({authenticate,exactTools:handler,queue:{deviceDeadline:async()=>Date.now()+60000,enqueueOnce:async()=>{legacyCalls++;return null},result:async()=>null},stepUpPolicies:async x=>(await f.ready.exactToolsets.resolvePolicySet(x)),allowedHosts:[host]});
 async function post(t,s,body){const headers={Accept:"application/json, text/event-stream","Content-Type":"application/json",Authorization:"Bearer "+t};if(s.id)headers["Mcp-Session-Id"]=s.id;const res=await fetch("http://"+host+"/api/mcp",{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",...body})});const txt=await res.text();if(!s.id)s.id=res.headers.get("mcp-session-id");return {status:res.status,json:txt?JSON.parse(txt):null};}
 async function initialize(t){const s={};assert.equal((await post(t,s,{id:1,method:"initialize",params:{protocolVersion:"2025-11-25",clientInfo:{name:"fixture",version:"1"},capabilities:{}}})).status,200);await post(t,s,{method:"notifications/initialized"});return s}
 const call=(t,s,id,name,args)=>post(t,s,{id,method:"tools/call",params:{name,arguments:args}});
 try{
  const s=await initialize(token);
  const tools=(await post(token,s,{id:2,method:"tools/list"})).json.result.tools;
  const actual=tools.filter(t=>five.includes(t.name));assert.deepEqual(actual.map(x=>x.name).sort(),["read_file","write_file"]);
  assert.equal(actual.find(t=>t.name==="read_file").inputSchema.properties.isUrl.const,false);
  assert.equal(actual.find(t=>t.name==="read_file").inputSchema.properties.sheet,undefined);
  assert.equal((await call(token,s,3,"read_file",{path:"https://fixture.invalid",isUrl:true})).json.result.isError,true);assert.equal(reservations.length,0);
  assert.equal((await call(token,s,4,"start_process",{command:"hostname",timeout_ms:3000})).json.result.isError,true);assert.equal(reservations.length,0);
  assert.equal((await call(token,s,5,"write_file",{path:"/tmp/fixture",content:"x"})).json.result.isError,true);assert.equal(reservations.length,1);assert.equal(reservations[0].p_tool,"write_file");
  assert.equal((await post(otherToken,s,{id:6,method:"tools/list"})).status,404);
  mode="legacy";const legacySession=await initialize(token);
  const offer=(await post(token,legacySession,{id:7,method:"tools/list"})).json.result.tools;
  assert.deepEqual(offer.map(t=>t.name).sort(),[...five].sort());assert.ok(offer.every(t=>t.securitySchemes[0].scopes[0]==="mcp.tools"));
  const result=(await call(token,legacySession,8,"list_processes",{})).json.result;assert.equal(result.isError,true);assert.match(result._meta["mcp/www_authenticate"][0],/insufficient_scope/);assert.equal(legacyCalls,0);
  const bad=(await call(token,legacySession,9,"capture_window",{})).json.result;assert.equal(bad.isError,true);assert.equal(bad._meta,undefined);
  assert.equal(reservations.length,1);online=false;assert.equal((await post(token,legacySession,{id:10,method:"tools/list"})).status,401);
 }finally{await transport.close();server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});

const scopedVariant=(tool,roots=['/opt/fixture workspace'])=>({authorized_roots:tool==='start_process'?[]:roots,
 constraints:{access_boundary:tool==='start_process'?'native_local_machine':'confined_roots',native_policy_digest:'d'.repeat(64),
 confirmation_mode:'persistent_scoped_effect_v1',scope_digest:'e'.repeat(64)}});
function configureScoped(f){
 f.caps.exact_native.policy_profile='linux-native-v3';
 f.caps.exact_native.policies=structuredClone(f.caps.exact_native.policies);
 for(const p of f.caps.exact_native.policies)if(['write_file','edit_block','start_process'].includes(p.tool))p.persistent_scope=scopedVariant(p.tool);
 return f;
}
test("v3 scoped snapshot accepts only exact local advertised scope; old proof and schemas remain",async()=>{
 const f=configureScoped(fixture()),{caps,p,ready}=f;
 const snapshot=linuxHeadlessSnapshot(caps,p.sessionId,pin);assert.equal(snapshot.policies.size,5);
 assert.deepEqual(snapshot.policies.get('write_file').persistentScope,scopedVariant('write_file'));
 assert.equal(snapshot.policies.get('read_file').persistentScope,undefined);
 assert.deepEqual(linuxNativeProfileSchema('write_file','linux-native-v3'),linuxNativeProfileSchema('write_file','linux-native-v2'));
 assert.equal(validateLinuxNativeToolArgs('start_process',{command:'hostname',timeout_ms:3000,shell:'node:local'},'linux-native-v3'),false);
 const row=rows.find(x=>x.name==='write_file');
 assert.ok(await ready.exactReadiness.nativeProof(p,row),'earlier per-call proof remains current');
 const proof=caps.exact_native.proofs.find(x=>x.tool==='write_file');
 proof.policy_digest='f'.repeat(64);proof.native_policy_digest='d'.repeat(64);
 const scopedRow={...row,policyDigest:'f'.repeat(64)};
 assert.equal(await ready.exactReadiness.nativeProof(p,row),null);
 assert.ok(await ready.exactReadiness.nativeProof(p,scopedRow));
 assert.equal(await ready.exactReadiness.nativeProof({...p,grantId:randomUUID()},scopedRow),null);
 caps.exact_native.policies.find(x=>x.tool==='write_file').persistent_scope.constraints.native_policy_digest='a'.repeat(64);
 assert.equal(await ready.exactReadiness.nativeProof(p,scopedRow),null);
 const invalid=[
  v=>v.authorized_roots=['/'],v=>v.authorized_roots=['relative'],v=>v.authorized_roots=['/a/../b'],
  v=>v.authorized_roots=['/a//b'],v=>v.authorized_roots=['/a/'],v=>v.authorized_roots=['/a?b'],
  v=>v.authorized_roots=['/a','/a'],v=>v.authorized_roots=Array.from({length:9},(_,i)=>'/a'+i),
  v=>v.constraints.extra='no',v=>v.constraints.scope_digest='bad',v=>v.constraints.native_policy_digest=native,
  v=>v.constraints.confirmation_mode='persistent_signal_v1',v=>v.constraints.access_boundary='native_local_machine'];
 for(const mut of invalid){const bad=structuredClone(caps),v=bad.exact_native.policies.find(x=>x.tool==='write_file').persistent_scope;mut(v);assert.equal(linuxHeadlessSnapshot(bad,p.sessionId,pin),null);}
 const badRead=structuredClone(caps);badRead.exact_native.policies.find(x=>x.tool==='read_file').persistent_scope=scopedVariant('write_file');
 assert.equal(linuxHeadlessSnapshot(badRead,p.sessionId,pin),null);
 const badLegacy=structuredClone(caps);badLegacy.exact_native.policy_profile='linux-native-v2';assert.equal(linuxHeadlessSnapshot(badLegacy,p.sessionId,pin),null);
});
test("actual OAuth v3 continuous selection is explicit, exact, scoped, device-bound and stale-safe",async()=>{
 const f=configureScoped(fixture()),{oauth,p,other,prepares}=f;
 const server=createServer((req,res)=>oauth.handle(req,res,new URL(req.url,origin)).catch(()=>{res.statusCode=500;res.end()}));
 await new Promise(ok=>server.listen(0,"127.0.0.1",ok));const host="http://127.0.0.1:"+server.address().port;
 const key=t=>'tool:'+p.deviceId+':'+t,mode=t=>'mode:'+p.deviceId+':'+t;
 async function run(selection,{stale=false,device=p.deviceId}={}){
  const params=new URLSearchParams({client_id:clientId,redirect_uri:redirect,state:"fixture",scope:"mcp.tools",resource,response_type:"code",code_challenge_method:"S256",code_challenge:"C".repeat(43)});
  const first=await fetch(host+"/authorize?"+params,{redirect:"manual"});assert.equal(first.status,303);
  const state=new URL(first.headers.get("location")).searchParams.get("state");
  const cb=await fetch(host+"/oauth/callback?"+new URLSearchParams({state,code:"fixture"}));assert.equal(cb.status,200);
  const html=await cb.text(),tags=[...html.matchAll(/<input\b[^>]*type="checkbox"[^>]*>/g)].map(x=>x[0]);
  assert.equal(tags.length,8);assert.ok(tags.every(x=>!x.includes("checked")&&x.includes(p.deviceId)));
  assert.equal(tags.filter(x=>x.includes("mode:")).length,3);assert.match(html,/Acesso contínuo/);assert.match(html,/opt\/fixture workspace/);
  assert.ok(!html.includes('scope_digest')&&!html.includes('native_policy_digest')&&!html.includes('e'.repeat(64)));
  const ticket=/name="ticket" value="([^"]+)"/.exec(html)[1],csrf=/name="csrf" value="([^"]+)"/.exec(html)[1];
  const form=new URLSearchParams({ticket,csrf,device,decision:"allow"});
  for(const [k,v] of selection)form.append(k,v);
  const before=prepares.length;
  const scope=f.caps.exact_native.policies.find(x=>x.tool==='write_file').persistent_scope;
  if(stale)scope.constraints.scope_digest='f'.repeat(64);
  const res=await fetch(host+"/authorize",{method:"POST",headers:{origin,cookie:cb.headers.get("set-cookie").split(";")[0],"content-type":"application/x-www-form-urlencoded"},body:form,redirect:"manual"});
  if(stale)scope.constraints.scope_digest='e'.repeat(64);
  return {res,text:await res.text(),before};
 }
 try{
  let r=await run([[key('write_file'),'1']]);assert.match(r.text,/Aguardando/);assert.equal(prepares.length,r.before+1);
  assert.deepEqual(prepares.at(-1).p_policies,[{tool:'write_file',authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:native}}]);
  r=await run([[key('read_file'),'1'],[key('write_file'),'1'],[mode('write_file'),'1'],[key('start_process'),'1'],[mode('start_process'),'1']]);
  assert.match(r.text,/Aguardando/);assert.equal(prepares.length,r.before+1);
  const result=prepares.at(-1).p_policies;assert.equal(result.length,3);
  assert.deepEqual(result.find(x=>x.tool==='write_file'),{tool:'write_file',...scopedVariant('write_file')});
  assert.deepEqual(result.find(x=>x.tool==='start_process'),{tool:'start_process',...scopedVariant('start_process')});
  assert.deepEqual(result.find(x=>x.tool==='read_file').constraints,{access_boundary:'native_local_machine',native_policy_digest:native});
  for(const selection of [
   [[mode('write_file'),'1']],[[key('read_file'),'1'],[mode('read_file'),'1']],[[key('write_file'),'1'],[mode('write_file'),'yes']],
   [[key('write_file'),'1'],[mode('write_file'),'1'],[mode('write_file'),'1']],
   [[key('write_file'),'1'],['mode:'+other.deviceId+':write_file','1']],[[key('write_file'),'1'],['authorized_roots','/']]]){
   r=await run(selection);assert.equal(prepares.length,r.before);
  }
  r=await run([[key('write_file'),'1'],[mode('write_file'),'1']],{stale:true});assert.equal(prepares.length,r.before);
  r=await run([[mode('write_file'),'1']],{device:other.deviceId});assert.equal(prepares.length,r.before);
  r=await run([],{device:other.deviceId});assert.match(r.text,/Aguardando/);assert.deepEqual(prepares.at(-1).p_policies.map(t=>t.tool).sort(),[...legacy].sort());
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});
