import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createNativeReadiness} from '../../dist/commander-native-readiness.js';
import {createSupabaseExactToolAdapter} from '../../dist/commander-supabase-exact-tool-adapter.js';
import {CommanderExactPublicTools} from '../../dist/commander-exact-public-tools.js';
import {PublicCommanderMcpTransport,createSupabaseCommanderMcpQueue} from '../../dist/mcp-public-transport.js';
const pins=['bd500c9619d2a0bd032981dbcac2b6efbfb744d177dd75d7edc9fa3dc3e81e2f','f3b90cc1e2a73dd8029c8c4e9322ffca6fa6a404a5c4be1265b3bf4d54ea03ba','90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e','8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35'];
const visual=['list_monitors','list_windows','get_window_state','capture_window'],effect=['set_halo_state','move_agent_cursor','interact_with_window'];
const all=JSON.parse(readFileSync(new URL('../../dist/commander-tool-manifest.json',import.meta.url))).tools.filter(t=>t.policy.remotePotential);
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const hash=x=>createHash('sha256').update(x).digest('hex');
const excluded=new Set(['__proto__','constructor','prototype','_meta','origin']);
function publicSchema(x){if(Array.isArray(x))return x.map(publicSchema);if(!x||typeof x!=='object')return x;return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,k==='properties'&&v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).filter(([n])=>!excluded.has(n)).map(([n,z])=>[n,publicSchema(z)])):k==='required'&&Array.isArray(v)?v.filter(n=>!excluded.has(n)):publicSchema(v)]))}
function withAuth(d,scope){const securitySchemes=[{type:'oauth2',scopes:[scope]}];return {...d,securitySchemes,_meta:{securitySchemes}}}
const expected=(d,scope='mcp.tools')=>withAuth({name:d.name,title:d.title,description:d.description??d.title,inputSchema:publicSchema(d.inputSchema),annotations:d.annotations,...(d.publicOutputSchema?{outputSchema:d.publicOutputSchema}:{})},scope);
const legacy=withAuth({name:'list_processes',title:'Listar processos',description:'Consulta somente a lista de processos do dispositivo explicitamente autorizado.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},'mcp.read');
for(const [i,pin] of pins.entries())test('Windows pinned exact HTTP descriptors '+[24,28,31,30][i],async()=>{
 const now=Date.now(),ownerId=randomUUID(),deviceId=randomUUID(),sessionId=randomUUID(),nativeSession=randomUUID(),grantId=randomUUID(),incarnation=randomUUID();
 const base={ownerId,deviceId,sessionId,grantId,clientId:'https://chatgpt.com/oauth/client.json',resource:'https://mcp.centralldark.com/api/mcp',expiresAt:now+120000},exact={...base,scopes:['mcp.tools']},read={...base,scopes:['mcp.read']};
 const selected=all.filter(t=>(i>0||!visual.includes(t.name))&&(i>1||!effect.includes(t.name))&&(i!==3||t.name!=='write_pdf'));
 assert.equal(selected.length,[24,28,31,30][i]);
 const schema=t=>hash(canonical(t.inputSchema)),policyDigest='a'.repeat(64),native='b'.repeat(64);
 const rows=selected.map(t=>({name:t.name,policyDigest,schemaDigest:schema(t),guard:t.policy.guard,effect:t.policy.effect}));
 const policies=rows.map(r=>({tool:r.name,schema_digest:r.schemaDigest,guard:r.guard,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:native,...(['set_halo_state','move_agent_cursor'].includes(r.name)?{confirmation_mode:'persistent_signal_v1'}:{})}}));
 const proofs=rows.map(r=>({grant_id:grantId,tool:r.name,policy_digest:policyDigest,schema_digest:r.schemaDigest,guard:r.guard,native_policy_digest:native}));
 let online=true,mutations=0;
 const record={id:deviceId,user_id:ownerId,bound_session_id:nativeSession,status:'online',last_seen:new Date(now).toISOString(),revoked_at:null,grant_expires_at:null,binding_mode:'persistent',allowed_tools:['list_processes'],capabilities:{runtime:'tauri-rust',motor_handshake_verified:true,tools_list_verified:true,queue_consumer_ready:true,exact_native:{protocol:'centraldark-native-tools-v1',motor_manifest_sha256:pin,channel_verified:true,motor_incarnation:incarnation,native_session_id:nativeSession,policies,proofs}}};
 const admin={from(){let d=online?record:null;return {select(){return this},eq(k,v){if(d&&d[k]!==v)d=null;return this},is(k,v){if(d&&d[k]!==v)d=null;return this},async maybeSingle(){return {data:d,error:null}}}},async rpc(n){if(n==='mcp_commander_device_executor_kind')return {data:'windows-native',error:null};if(n==='mcp_commander_tool_list')return {data:rows,error:null};mutations++;throw Error('unexpected mutation')}};
 const ready=createNativeReadiness(admin,pins[3],()=>now,'c'.repeat(64));
 if(i===3){
  const snapshot=record.capabilities.exact_native;
  const saved=[...snapshot.policies];
  const pdf=all.find(t=>t.name==='write_pdf');assert.ok(pdf);
  snapshot.policies=[...saved.slice(1),{tool:pdf.name,schema_digest:schema(pdf),guard:pdf.policy.guard,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:native}}];
  assert.equal(await ready.exactToolsets.resolvePolicySet(exact),null,'core cannot advertise optional PDF writer');
  snapshot.policies=saved;
  snapshot.motor_manifest_sha256='f'.repeat(64);
  assert.equal(await ready.exactToolsets.resolvePolicySet(exact),null,'unknown motor fails closed');
  snapshot.motor_manifest_sha256=pin;
  const previous=createNativeReadiness(admin,pins[2],()=>now,'c'.repeat(64));
  assert.equal(await previous.exactToolsets.resolvePolicySet(exact),null,'new profile not accepted by older pin');
 }
 const authenticate=async t=>t==='exact'?exact:t==='legacy'?read:null;
 const adapter=createSupabaseExactToolAdapter(admin,ready.exactReadiness);
 const exactTools=new CommanderExactPublicTools({authenticate,...adapter});
 let transport;
 const server=createServer((req,res)=>void transport.handle(req,res));await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const host='127.0.0.1:'+server.address().port;
 transport=new PublicCommanderMcpTransport({authenticate,exactTools,queue:createSupabaseCommanderMcpQueue(admin,true),stepUpPolicies:p=>ready.exactToolsets.resolvePolicySet(p),allowedHosts:[host]});
 async function send(token,s,body){const r=await fetch('http://'+host+'/api/mcp',{method:'POST',headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json',Authorization:'Bearer '+token,...(s.id?{'Mcp-Session-Id':s.id}:{})},body:JSON.stringify({jsonrpc:'2.0',...body})});if(!s.id)s.id=r.headers.get('mcp-session-id');const text=await r.text();assert.ok(r.status===200||r.status===202,r.status+': '+text);return text?JSON.parse(text):null;}
 async function init(t){let s={};await send(t,s,{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}});await send(t,s,{method:'notifications/initialized'});return s}
 const list=async(t,s)=>(await send(t,s,{id:2,method:'tools/list'})).result.tools;
 try{
  const ex=await init('exact'),m=await init('legacy');
  const actual=await list('exact',ex);assert.deepEqual(actual.filter(t=>!['get_tool_result','get_tool_library'].includes(t.name)),selected.map(t=>expected(t)));
  assert.deepEqual(actual.filter(t=>['get_tool_result','get_tool_library'].includes(t.name)).map(t=>t.name),['get_tool_result','get_tool_library']);
  assert.deepEqual(await list('legacy',m),[legacy,...selected.filter(t=>t.name!=='list_processes').map(t=>expected(t))]);
  online=false;assert.deepEqual(await list('legacy',m),[]);assert.deepEqual((await list('exact',ex)).map(t=>t.name),['get_tool_result','get_tool_library']);
  assert.equal(mutations,0);
 }finally{await transport.close();server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});
