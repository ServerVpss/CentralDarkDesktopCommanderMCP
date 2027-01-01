import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {PublicCommanderMcpTransport} from '../../dist/mcp-public-transport.js';
const p={ownerId:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',deviceId:'cccccccc-cccc-4ccc-cccc-cccccccccccc',grantId:'dddddddd-dddd-4ddd-dddd-dddddddddddd',clientId:'https://chatgpt.com/oauth/client.json',resource:'https://mcp.centralldark.com/api/mcp',scopes:['mcp.read'],expiresAt:Date.now()+300000};
let ready=true,enqueues=0,exactCalls=0,active=true;
const offered=JSON.parse(readFileSync(new URL('../../dist/commander-tool-manifest.json',import.meta.url),'utf8')).tools.filter(t=>t.policy.remotePotential).map(t=>({tool:t.name}));
const transport=new PublicCommanderMcpTransport({authenticate:async t=>t==='legacy'&&active?p:null,queue:{deviceDeadline:async()=>Date.now()+60000,enqueueOnce:async()=>{enqueues++;return p.grantId},result:async()=>({call_id:p.grantId,status:'completed',result:{content:[{type:'text',text:'PID: 123, Command: example.exe, CPU: n/a, Memory: 1 K'}]}})},exactTools:{list:async()=>[],call:async()=>{exactCalls++;throw Error('must never execute under legacy')}},stepUpPolicies:async()=>ready?offered:null,allowedHosts:['127.0.0.1:34242']});
const server=createServer((req,res)=>void transport.handle(req,res));await new Promise(r=>server.listen(34242,'127.0.0.1',r));
const request=(body,sess)=>fetch('http://127.0.0.1:34242/api/mcp',{method:'POST',headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json',Authorization:'Bearer legacy',...(sess?{'Mcp-Session-Id':sess}:{})},body:JSON.stringify(body)});
const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,...(params?{params}:{})});
try{
 let r=await request(rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}));assert.equal(r.status,200);const sess=r.headers.get('mcp-session-id');await r.json();
 r=await request({jsonrpc:'2.0',method:'notifications/initialized'},sess);assert.equal(r.status,202);
 r=await request(rpc(2,'tools/list'),sess);const tools=(await r.json()).result.tools;assert.equal(tools.length,31);assert.equal(new Set(tools.map(t=>t.name)).size,31);assert.equal(tools.filter(t=>!['list_monitors','list_windows','get_window_state','capture_window','set_halo_state','move_agent_cursor','interact_with_window'].includes(t.name)).length,24);
 assert.ok(!tools.some(t=>['notepad_search_context','give_feedback_to_desktop_commander'].includes(t.name)));
 for(const t of tools){const scope=t.name==='list_processes'?'mcp.read':'mcp.tools';assert.deepEqual(t._meta.securitySchemes,[{type:'oauth2',scopes:[scope]}]);assert.equal(t.inputSchema.type,'object');assert.ok(!JSON.stringify(t.inputSchema).includes('"origin"'),t.name);}
 for(const t of tools.filter(t=>t.name!=='list_processes')){r=await request(rpc(3,'tools/call',{name:t.name,arguments:{},_meta:{progressToken:'legacy',scope:'mcp.tools',deviceId:'foreign'}}),sess);const b=(await r.json()).result;assert.equal(b.isError,true,t.name);assert.match(b._meta['mcp/www_authenticate'][0],/error="insufficient_scope".*scope="mcp.tools"/);}
 assert.equal(enqueues,0);assert.equal(exactCalls,0);
 r=await request(rpc(4,'tools/call',{name:'list_processes',arguments:{},_meta:{progressToken:'legacy',scope:'mcp.tools'}}),sess);assert.equal((await r.json()).result.isError,undefined);assert.equal(enqueues,1);assert.equal(exactCalls,0);
 ready=false;r=await request(rpc(5,'tools/list'),sess);assert.deepEqual((await r.json()).result.tools.map(t=>t.name),['list_processes']);
 r=await request(rpc(6,'tools/call',{name:'read_file',arguments:{path:'fixture'}}),sess);const denied=(await r.json()).result;assert.equal(denied.isError,true);assert.equal(denied._meta,undefined);assert.equal(enqueues,1);assert.equal(exactCalls,0);
 active=false;r=await request(rpc(7,'tools/list'),sess);assert.equal(r.status,401);
 console.log('C13_1_LEGACY_STEPUP_PASS 24 descriptors with per-tool metadata, 23 new tools challenge only, zero new enqueue/exact calls, legacy list_processes accepts protocol metadata but retains scope, readiness/revocation denial');
}finally{await transport.close();await new Promise(r=>server.close(r))}

