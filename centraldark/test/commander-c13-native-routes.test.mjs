import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {RemoteHttpBackend} from '../../dist/remote-http-backend.js';
const token='A'.repeat(43),bad='B'.repeat(43),digest=createHash('sha256').update(token).digest('hex'),id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',claim='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',args='c'.repeat(64),policy='d'.repeat(64),set='e'.repeat(64);
let calls=[],fault=null;
const backend=new RemoteHttpBackend({serviceRoleKey:'fixture-service-role-not-real',publishableKey:'fixture-public',exactToolsets:{resolvePolicySet:async()=>null},exactReadiness:{nativeProof:async()=>null,projectResult:async()=>null}});
backend.admin.rpc=async(name,a)=>{calls.push([name,a]);if(name==='mcp_commander_native_device_identity')return{data:a.p_access_digest===digest?{owner_id:id}:null};if(fault)return{error:{code:fault}};
 if(name==='mcp_commander_tool_finish')return{data:true};
 return{data:{fixture:name}};};
const disabled=new RemoteHttpBackend({serviceRoleKey:'',publishableKey:'fixture-public'});
const server=createServer((req,res)=>void (req.url.startsWith('/disabled')?(req.url=req.url.slice(9),disabled.handle(req,res)):backend.handle(req,res)));
await new Promise(r=>server.listen(34241,'127.0.0.1',r));const base='http://127.0.0.1:34241';
const req=(path,method='GET',body,auth=token,extra={})=>fetch(base+path,{method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(method==='POST'?{'Content-Type':'application/json'}:{}),...extra},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const routes=[
 ['/device/toolsets/pending','GET',undefined,'mcp_commander_toolset_pending',{}],
 ['/device/toolsets/'+id+'/preflight','GET',undefined,'mcp_commander_toolset_preflight',{p_id:id}],
 ['/device/toolsets/'+id+'/confirm','POST',{set_digest:set,confirm:true,local_policy_ok:true},'mcp_commander_toolset_confirm',{p_id:id,p_set_digest:set,p_confirm:true,p_local_policy_ok:true}],
 ['/device/calls/approvals','GET',undefined,'mcp_commander_tool_pending_approvals',{}],
 ['/device/calls/'+id+'/preflight','GET',undefined,'mcp_commander_tool_preflight',{p_reservation:id}],
 ['/device/calls/'+id+'/decide','POST',{args_digest:args,policy_digest:policy,approve:true,guard_ok:true,local_confirmation:true},'mcp_commander_tool_decide',{p_reservation:id,p_args_digest:args,p_policy_digest:policy,p_approve:true,p_guard_ok:true,p_local_confirmation:true}],
 ['/device/calls/'+id+'/claim','POST',{args_digest:args,policy_digest:policy},'mcp_commander_tool_claim',{p_reservation:id,p_args_digest:args,p_policy_digest:policy}],
 ['/device/calls/'+id+'/finish','POST',{claim_id:claim,status:'completed',result:{fixture:true}},'mcp_commander_tool_finish',{p_reservation:id,p_claim:claim,p_status:'completed',p_result:{fixture:true},p_error:null}]
];
try{
 for(const [path,method,b,name,expected] of routes){calls=[];let r=await req(path,method,b);assert.equal(r.status,200,path);assert.equal((await r.json()).ok,true);assert.deepEqual(calls,[['mcp_commander_native_device_identity',{p_access_digest:digest}],[name,{p_native_digest:digest,...expected}]]);}
 for(const [path,method,b] of routes){
  calls=[];let r=await req(path,method,b,null);assert.equal(r.status,401);assert.equal(calls.length,0);
  r=await req(path,method,b,bad);assert.equal(r.status,401);assert.equal(calls.length,1);
  calls=[];r=await req('/disabled'+path,method,b);assert.equal(r.status,503);assert.equal(calls.length,0);
  r=await req(path+'?owner=foreign',method,b);assert.equal(r.status,400);assert.equal(calls.length,0);
  r=await req(path,method,b,token,{Origin:'https://chatgpt.com'});assert.equal(r.status,400);assert.equal(calls.length,0);
  if(method==='POST'){r=await req(path,method,{...b,p_native_digest:'other'});assert.equal(r.status,400);assert.equal(calls.length,path.endsWith('/finish')?0:1);}
 }
 calls=[];let r=await req('/device/calls/wrong/claim','POST',{args_digest:args,policy_digest:policy});assert.equal(r.status,400);assert.equal(calls.length,0);
 r=await req('/device/calls/'+id+'/claim','GET');assert.equal(r.status,405);assert.equal(calls.length,0);
 r=await req('/device/calls/'+id+'/finish','POST',{claim_id:claim,status:'failed',result:{secret:'no'}});assert.equal(r.status,400);
 r=await req('/device/calls/'+id+'/finish','POST',{claim_id:claim,status:'failed',result:null});assert.equal(r.status,200);assert.equal(calls.at(-1)[1].p_error,'LOCAL_EXECUTION_FAILED');
 for(const [code,status] of [['42501',403],['22023',400],['XX000',503]]){fault=code;r=await req('/device/calls/approvals');assert.equal(r.status,status)}fault=null;
 console.log('C13_NATIVE_ROUTE_HTTP_PASS eight exact mappings, native digest identity, disabled defaults, foreign token, origin/query/injected body, methods/UUID, result/error mapping');
}finally{await backend.publicMcp?.close();await new Promise(r=>server.close(r))}

