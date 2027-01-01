import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
const {RemoteHttpBackend}=await import(process.env.COMMANDER_TEST_BACKEND_MODULE?pathToFileURL(process.env.COMMANDER_TEST_BACKEND_MODULE).href:'../dist/remote-http-backend.js');
const routes={'/device/account/plan':['GET','OPTIONS'],'/admin/commander/plans':['GET','OPTIONS'],'/admin/commander/plans/save':['POST','OPTIONS'],'/admin/commander/assignments':['POST','OPTIONS'],'/admin/commander/assignments/save':['POST','OPTIONS'],'/admin/commander/history':['POST','OPTIONS']};

const user='12345678-1234-1234-1234-123456789abc';
const session='12345678-1234-1234-1234-123456789def';
const target='22345678-1234-1234-1234-123456789abc';
const planId='32345678-1234-1234-1234-123456789abc';
const document={slug:'basic',name:'Básico',description:'Plano de teste',active:true,currency:'BRL',price_minor:1000,renewal:'month',monthly_limit_mode:'limited',monthly_call_limit:100,tool_names:['read_file']};
const plan={plan_id:planId,revision:1,...document,changed_at:'2027-01-01T00:00:00Z'};
const assigned={user_id:target,revision:1,plan_id:planId,plan_revision:1,changed_at:'2027-01-01T00:00:00Z'};
const config={version:2,enabled:true,reference_calls:100,reference_rate_micros:123,currency:'BRL',updated_at:'2027-01-01T00:00:00Z'};


async function harness(t,{role='admin',binding,respond,configured=true}={}){
 const calls=[];
 const rpc=async(name,args)=>{
  calls.push({name,args});
  if(name==='mcp_validate_session_binding')return {data:binding??{valid:true,user_id:user,session_id:session,role},error:null};
  return respond?respond(name,args):{data:{
   mcp_commander_account_plan:{assignment:{...assigned,user_id:user},plan,role,limit_mode:role==='admin'?'unlimited':'limited'},
   mcp_commander_admin_plan_catalog:{plans:[{...plan,private:'must not expose'}],tools:[{tool_name:'read_file',effect:'read',guard:'fixture',schema_digest:'a'.repeat(64),secret:'not exposed'}]},
   mcp_commander_admin_save_plan:{plan},mcp_commander_admin_plan_assignments:{assignments:[assigned],has_more:false},
   mcp_commander_admin_save_assignment:{assignment:assigned},mcp_commander_admin_plan_history:{history:[{...plan,changed_by:user}]},
   mcp_commander_admin_metering_history:{ok:true,user_id:user,session_id:session,history:[{...config,changed_by:user}],next_before_revision:null}
  }[name],error:null};
 };
 const token='fixture.'+Buffer.from(JSON.stringify({sub:user,session_id:session})).toString('base64url')+'.fixture';
 const backend=new RemoteHttpBackend({publishableKey:'fixture',serviceRoleKey:'',fetchImpl:async(url,opts)=>{
  assert.match(String(url),/\/auth\/v1\/user$/);assert.equal(opts.headers.Authorization,'Bearer '+token);
  return Response.json({id:user});
 }});
 if(configured) backend.admin={rpc:(name,args)=>({abortSignal:()=>rpc(name,args)})};
 const server=backend.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 async function request(path,{method='GET',body,raw=false,auth=true,type='application/json'}={}){
  const res=await fetch(origin+path,{method,headers:{...(auth?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'content-type':type})},...(body===undefined?{}:{body:raw?body:JSON.stringify(body)})});
  const out=res.status===204?null:await res.json();return {status:res.status,out,cache:res.headers.get('cache-control')};
 }
 return {calls,request};
}

test('exact routes and query-free owner/admin paths; no wildcard or new server',async t=>{
 const h=await harness(t);
 assert.deepEqual(Object.keys(routes),['/device/account/plan','/admin/commander/plans','/admin/commander/plans/save','/admin/commander/assignments','/admin/commander/assignments/save','/admin/commander/history']);
 for(const path of Object.keys(routes)){
  assert.equal((await h.request(path+'/')).status,404);
  assert.equal((await h.request(path+'?user_id='+target)).status,400);
  assert.equal((await h.request(path,{method:'DELETE'})).status,405);
  assert.equal((await h.request(path,{method:'OPTIONS',auth:false})).status,204);
 }
 assert.equal(h.calls.length,0);
});

test('owner plan and admin catalogs use verified actor, sanitize data, preserve no-store',async t=>{
 const h=await harness(t);
 const a=await h.request('/device/account/plan');
 assert.equal(a.status,200);assert.equal(a.cache,'no-store');assert.equal(a.out.assignment.user_id,user);assert.equal(a.out.limit_mode,'unlimited');assert.equal(a.out.role,'admin');
 assert.deepEqual(h.calls[1],{name:'mcp_commander_account_plan',args:{p_user_id:user,p_session_id:session}});
 const b=await h.request('/admin/commander/plans');assert.equal(b.status,200);assert.deepEqual(b.out.plans,[plan]);
 assert.deepEqual(b.out.tools,[{tool_name:'read_file',effect:'read',guard:'fixture',schema_digest:'a'.repeat(64)}]);
});

test('unauthenticated, non-admin, stale, and wrong binding fail closed',async t=>{
 const h=await harness(t,{role:'user'});
 assert.equal((await h.request('/admin/commander/plans',{auth:false})).status,401);assert.equal(h.calls.length,0);
 assert.equal((await h.request('/admin/commander/plans')).status,403);assert.equal(h.calls.length,1);
 assert.equal((await h.request('/device/account/plan')).status,200);
 const stale=await harness(t,{binding:{valid:false,user_id:user,session_id:session,role:'admin'}});
 assert.equal((await stale.request('/admin/commander/plans')).status,401);assert.equal(stale.calls.length,1);
 const wrong=await harness(t,{binding:{valid:true,user_id:target,session_id:session,role:'admin'}});
 assert.equal((await wrong.request('/admin/commander/plans')).status,401);assert.equal(wrong.calls.length,1);
 const absent=await harness(t,{configured:false});assert.equal((await absent.request('/device/account/plan')).status,503);
});

test('create and update plan use exact actor CAS and cannot inject arbitrary permission fields',async t=>{
 const h=await harness(t);
 const call=(body)=>h.request('/admin/commander/plans/save',{method:'POST',body});
 assert.equal((await call({plan_id:null,expected_revision:0,document})).status,200);
 assert.deepEqual(h.calls.at(-1),{name:'mcp_commander_admin_save_plan',args:{p_user_id:user,p_session_id:session,p_plan_id:null,p_expected_revision:0,p_document:document}});
 assert.equal((await call({plan_id:planId,expected_revision:1,document})).status,200);
 for(const body of [
 {plan_id:null,expected_revision:1,document},
 {plan_id:planId,expected_revision:0,document},
 {plan_id:null,expected_revision:0,document:{...document,grant_all:true}},
 {plan_id:null,expected_revision:0,document:{...document,tool_names:['read_file','read_file']}},
 {plan_id:null,expected_revision:0,document:{...document,monthly_call_limit:null}},
 {plan_id:null,expected_revision:0,document:{...document,slug:' bad'}},
 {plan_id:null,expected_revision:0,document:{...document,price_minor:-1}},
 {plan_id:null,expected_revision:0,document:{...document,name:'  '}},
 {plan_id:null,expected_revision:0,document,p_user_id:target}
 ]) assert.equal((await call(body)).status,400);
 assert.equal(h.calls.filter(c=>c.name==='mcp_commander_admin_save_plan').length,2);
});

test('assignment list and save are bounded, CAS exact and target distinct from actor',async t=>{
 const h=await harness(t);
 let r=await h.request('/admin/commander/assignments',{method:'POST',body:{after_user_id:null,limit:100}});
 assert.equal(r.status,200);assert.deepEqual(r.out.assignments,[assigned]);assert.equal(r.out.has_more,false);
 const save={target_user_id:target,expected_revision:0,plan_id:planId,plan_revision:1};
 r=await h.request('/admin/commander/assignments/save',{method:'POST',body:save});
 assert.equal(r.status,200);
 assert.deepEqual(h.calls.at(-1),{name:'mcp_commander_admin_save_assignment',args:{p_user_id:user,p_session_id:session,p_target_user_id:target,p_expected_revision:0,p_plan_id:planId,p_plan_revision:1}});
 for(const body of [{...save,plan_revision:null},{...save,actor:user},{...save,expected_revision:-1},{...save,target_user_id:'bad'}])assert.equal((await h.request('/admin/commander/assignments/save',{method:'POST',body})).status,400);
 assert.equal((await h.request('/admin/commander/assignments',{method:'POST',body:{after_user_id:null,limit:101}})).status,400);
 assert.equal(h.calls.filter(c=>c.name==='mcp_commander_admin_save_assignment').length,1);
});

test('admin history exact plan/assignment XOR and bounded cursors; no actor UUID exposed',async t=>{
 const h=await harness(t);
 const b={plan_id:planId,target_user_id:null,before_revision:null,limit:10};
 const r=await h.request('/admin/commander/history',{method:'POST',body:b});
 assert.equal(r.status,200);assert.deepEqual(r.out.history,[plan]);assert.equal('changed_by' in r.out.history[0],false);
 assert.deepEqual(h.calls.at(-1).args,{p_user_id:user,p_session_id:session,p_plan_id:planId,p_target_user_id:null,p_before_revision:null,p_limit:10});
 for(const body of [{...b,target_user_id:target},{...b,plan_id:null},{...b,before_revision:0},{...b,limit:101}]) assert.equal((await h.request('/admin/commander/history',{method:'POST',body})).status,400);
 const c=await h.request('/admin/commander/history',{method:'POST',body:{config:true,plan_id:null,target_user_id:null,before_revision:null,limit:10}});
 assert.equal(c.status,200);assert.deepEqual(c.out,{ok:true,history:[config],next_before_revision:null});
 assert.deepEqual(h.calls.at(-1),{name:'mcp_commander_admin_metering_history',args:{p_user_id:user,p_session_id:session,p_before_revision:null,p_limit:10}});
});

test('SQL independent rejection and CAS mapped without exposing raw errors',async t=>{
 for(const [code,status,error] of [['42501',403,'forbidden'],['22023',400,'invalid_plan_request'],['40001',409,'revision_conflict'],['XX000',503,'plan_backend_unavailable']]){
  const h=await harness(t,{respond:()=>({data:null,error:{code,message:'sensitive SQL detail'}})});
  const r=await h.request('/admin/commander/plans/save',{method:'POST',body:{plan_id:planId,expected_revision:1,document}});
  assert.equal(r.status,status);assert.deepEqual(r.out,{ok:false,error});
 }
});

test('malformed JSON and oversize rejected without invoking mutation RPC',async t=>{
 const h=await harness(t);
 for(const [body,status,type] of [['{',400,'application/json'],['[]',400,'application/json'],['"x"',400,'application/json'],['x'.repeat(65537),413,'application/json'],['{}',415,'text/plain']]){
  const r=await h.request('/admin/commander/plans/save',{method:'POST',body,raw:true,type});assert.equal(r.status,status);
 }
 assert.equal(h.calls.filter(c=>c.name!=='mcp_validate_session_binding').length,0);
});

test('cross-owner/malformed output fails closed, never leaks raw RPC data',async t=>{
 const h=await harness(t,{respond:()=>({data:{assignment:assigned,plan,role:'admin',limit_mode:'unlimited'},error:null})});
 assert.deepEqual((await h.request('/device/account/plan')).out,{ok:false,error:'plan_backend_unavailable'});
 const bad=await harness(t,{respond:()=>({data:{plans:[],tools:[{tool_name:'x',effect:'read',guard:'g',schema_digest:'bad',private:'secret'}]},error:null})});
 assert.deepEqual((await bad.request('/admin/commander/plans')).out,{ok:false,error:'plan_backend_unavailable'});
});
