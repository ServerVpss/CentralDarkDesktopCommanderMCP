import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {PublicCommanderMcpTransport} from '../../dist/mcp-public-transport.js';
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',D='dddddddd-dddd-4ddd-dddd-dddddddddddd',E='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee',C='cccccccc-cccc-4ccc-cccc-cccccccccccc';
const resource='https://mcp.centralldark.com/api/mcp';
let valid=true,enqueues=0,hold=null,held=0;
const p={ownerId:A,sessionId:B,grantId:C,deviceId:D,clientId:'https://chatgpt.com/oauth/client.json',resource,scopes:['mcp.read'],expiresAt:Date.now()+120000};
const keys=new Set();
const transport=new PublicCommanderMcpTransport({allowedHosts:['127.0.0.1:34239'],authenticate:async t=>valid&&t==='good'?p:t==='foreign'?{...p,ownerId:E}:t==='othergrant'?{...p,ownerId:E,grantId:E}:t==='wrongscope'?{...p,scopes:['write']}:t==='wrongresource'?{...p,resource:'https://other.example/api/mcp'}:null,queue:{deviceDeadline:async p=>{assert.equal(p.deviceId,D);return Date.now()+60000},enqueueOnce:async(p,key,time)=>{assert.equal(p.ownerId,A);assert.match(key,/^[a-f0-9]{64}$/);assert.ok(Date.parse(time)>Date.now());if(!keys.has(key)){keys.add(key);enqueues++}return E},result:async(p,id)=>{if(hold){held++;await hold}assert.equal(p.ownerId,A);assert.equal(id,E);return{call_id:id,status:'completed',result:{content:[{type:'text',text:'PID: 123, Command: /private/path/node --secret=DO_NOT_LEAK, CPU: 1.2, Memory: 2.3\nPID: 456, Command: example.exe, CPU: n/a, Memory: 123,456 K'}]}}}}});
const server=createServer((req,res)=>void transport.handle(req,res));
await new Promise(resolve=>server.listen(34239,'127.0.0.1',resolve));
const url='http://127.0.0.1:34239/api/mcp';
const request=async (token,body,sess,more={},method='POST')=>fetch(url,{method,headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(sess?{'Mcp-Session-Id':sess}:{}),...more},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const init={jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}};
const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,...(params?{params}:{})});
try{
let r=await request(null,init);assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate'),/oauth-protected-resource/);assert.ok(r.headers.get('www-authenticate').includes('scope="mcp.read"'));
assert.equal((await request('wrongscope',init)).status,401);
assert.equal((await request('wrongresource',init)).status,401);
assert.equal((await request('good',init,null,{Origin:'https://evil.example'})).status,403);
r=await request('good',init);assert.equal(r.status,200);const sess=r.headers.get('mcp-session-id');assert.ok(sess);assert.ok((await r.json()).result.protocolVersion);
r=await request('good',{jsonrpc:'2.0',method:'notifications/initialized'},sess);assert.equal(r.status,202);
r=await request('good',rpc(2,'tools/list'),sess);assert.equal(r.status,200);const tools=(await r.json()).result.tools;assert.deepEqual(tools.map(t=>t.name),['list_processes']);assert.equal(tools[0].annotations.readOnlyHint,true);
assert.equal((await request('foreign',rpc(2,'tools/list'),sess)).status,404);
const call=rpc(3,'tools/call',{name:'list_processes',arguments:{}});
r=await request('good',call,sess);assert.equal(r.status,200);let body=await r.json();assert.deepEqual(JSON.parse(body.result.content[0].text).result,{processes:[{pid:123,name:'node',cpu:'1.2',memory:'2.3'},{pid:456,name:'example.exe',cpu:'n/a',memory:'123,456 K'}],omitted:0});assert.ok(!body.result.content[0].text.includes('DO_NOT_LEAK'));assert.ok(!body.result.content[0].text.includes('/private/path'));assert.equal(enqueues,1);
r=await request('good',call,sess);assert.equal(r.status,200);body=await r.json();assert.ok(!body.result.isError);assert.equal(enqueues,1);
r=await request('good',rpc(4,'tools/call',{name:'list_processes',arguments:{deviceId:E}}),sess);body=await r.json();assert.ok(body.error||body.result?.isError);assert.equal(enqueues,1);
r=await request('good',rpc(5,'tools/call',{name:'stop_process',arguments:{}}),sess);body=await r.json();assert.ok(body.error||body.result?.isError);assert.equal(enqueues,1);
valid=false;r=await request('good',call,sess);assert.equal(r.status,401);assert.equal(enqueues,1);valid=true;
assert.equal((await request('good',null,sess,{},'GET')).status,405);
assert.equal((await request('good',null,sess,{},'DELETE')).status,200);
assert.equal((await request('good',call,sess)).status,404);
// The actual ChatGPT client may initialize repeatedly without DELETE. Quota remains four;
// reclaim LRU only among idle sessions of the exact authorization grant.
const initialize=async(token='good')=>{const response=await request(token,init);assert.equal(response.status,200);const id=response.headers.get('mcp-session-id');await response.json();assert.ok(id);assert.equal((await request(token,{jsonrpc:'2.0',method:'notifications/initialized'},id)).status,202);return id};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const awaitHeld=async(n)=>{for(let i=0;i<100&&held<n;i++)await delay(10);assert.ok(held>=n)};
const other=await initialize('othergrant');
const slots=[];for(let i=0;i<4;i++){slots.push(await initialize());await delay(3)}
let release;held=0;hold=new Promise(resolve=>release=resolve);
const activeCall=request('good',rpc(10,'tools/call',{name:'list_processes',arguments:{}}),slots[0]);
await awaitHeld(1);
const fifth=await initialize();
assert.equal((await request('good',rpc(20,'tools/list'),slots[1])).status,404);
assert.equal((await request('good',init,slots[1])).status,404);
assert.equal((await request('good',rpc(21,'tools/list'),slots[0])).status,200);
assert.equal((await request('othergrant',rpc(22,'tools/list'),other)).status,200);
assert.equal((await request('foreign',init)).status,429);
hold=null;release();const activeResponse=await activeCall;assert.equal(activeResponse.status,200);assert.ok(!(await activeResponse.json()).result.isError);
// Deliberate concurrent incoming requests: no active session can be reclaimed.
const concurrent=[slots[0],slots[2],slots[3],fifth];
held=0;hold=new Promise(resolve=>release=resolve);
const calls=concurrent.map((id,i)=>request('good',rpc(30+i,'tools/call',{name:'list_processes',arguments:{}}),id));await awaitHeld(4);
assert.equal((await request('good',init)).status,429);
hold=null;release();for(const pending of calls){const result=await pending;assert.equal(result.status,200);assert.ok(!(await result.json()).result.isError)}
// Exercise >4 initializes and explicit session expiry without waiting 5 minutes.
// Test-only manipulation of the transpiled JS private Map changes the clock anchor, not production.
const seenBefore=enqueues;const latest=await initialize();const newest=await initialize();
const replay=rpc(32,'tools/call',{name:'list_processes',arguments:{}});
r=await request('good',replay,newest);assert.equal(r.status,200);assert.ok(!(await r.json()).result.isError);
r=await request('good',replay,newest);assert.equal(r.status,200);assert.ok(!(await r.json()).result.isError);assert.equal(enqueues,seenBefore+1);
transport.sessions.get(newest).seen=Date.now()-300001;
assert.equal((await request('good',rpc(34,'tools/list'),newest)).status,404);
assert.equal((await request('good',rpc(35,'tools/list'),latest)).status,200);
assert.equal((await request('othergrant',rpc(36,'tools/list'),other)).status,200);
console.log('SESSION_LRU PASS: repeated initializes, same-grant LRU, active call preserved, all-active rejection, cross-owner/other-grant isolation, stale reinitialization, idle TTL, replay once.');
console.log('PUBLIC_MCP_PROTOCOL PASS: discovery challenge, resource+scope, origin, SDK initialize/list/call, explicit device, cross-owner, idempotency, wrong args/tool, revocation, GET/DELETE.');
}finally{await transport.close();await new Promise(resolve=>server.close(resolve))}
