import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {RemoteHttpBackend}=await import(process.env.COMMANDER_TEST_BACKEND_MODULE?pathToFileURL(process.env.COMMANDER_TEST_BACKEND_MODULE).href:'../dist/remote-http-backend.js');
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='cccccccc-cccc-4ccc-8ccc-cccccccccccc',S='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',badS='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const token=(sub,session_id=S)=>'fixture.'+Buffer.from(JSON.stringify({sub,session_id})).toString('base64url')+'.fixture';
const authA={Authorization:'Bearer '+token(A)},authB={Authorization:'Bearer '+token(B)};
let rpcCalls=[],badIdentity=false,usageFault='',configFault='',observed='2027-01-01T02:30:00Z',simulation=null;
const backend=new RemoteHttpBackend({publishableKey:'fixture',serviceRoleKey:'',fetchImpl:async(url,o)=>{
 assert.match(String(url),/\/auth\/v1\/user$/);const sub=JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1],'base64url')).sub;
 return Response.json({id:badIdentity?'mismatch':sub});
}});
function buckets(){return (Date.parse(observed)<Date.parse('2027-01-01T03:00:00Z')?['2026-07','2026-08','2026-09','2026-10','2026-11','2026-12']:['2026-08','2026-09','2026-10','2026-11','2026-12','2027-01']).map((month,i)=>({month,calls:i===5?156:0,completed:i===5?148:0,private:'not projected'}))}
backend.admin={rpc(name,args){rpcCalls.push({name,args});return {abortSignal:async()=>{
 const owner=args.p_user,session=args.p_session,admin=owner===A;
 if(session!==S||![A,B].includes(owner))return {data:null,error:{code:'42501'}};
 if(name==='mcp_commander_account_usage'){
  if(usageFault==='db')return {data:null,error:{code:'fixture'}};
  let history=buckets();if(usageFault==='malformed')history[5].completed=157;if(usageFault==='wrongmonth')history[0].month='2025-01';if(usageFault==='missing')history.pop();
  const comparison_history=['2026-08','2026-09','2026-10','2026-11','2026-12','2027-01'].map((month,i)=>({month,calls:i===4?49:i===5?57:0,unclassified_failed:i===4?3:0}));
  if(usageFault==='badcomparison')comparison_history[5].calls=-1;
  return {data:{ok:true,user_id:usageFault==='foreign'?B:owner,session_id:session,role:admin?'admin':'user',as_of:observed,history,simulation,comparison_history},error:null};
 }
 assert.ok(['mcp_commander_metering_get','mcp_commander_metering_save'].includes(name));
 if(!admin)return {data:null,error:{code:'42501'}};
 if(configFault==='db')return {data:null,error:{code:'fixture'}};
 if(name.endsWith('_save')){
  if(args.p_expected_version!==(simulation?.version??0))return {data:null,error:{code:'40001'}};
  simulation={enabled:args.p_enabled,reference_calls:args.p_reference_calls,reference_rate_micros:args.p_reference_rate_micros,currency:args.p_currency,version:args.p_expected_version+1,updated_at:'2027-01-01T02:31:00Z',changed_by:'never project'};
 }
 return {data:{ok:true,user_id:configFault==='foreign'?B:owner,session_id:session,simulation},error:null};
}}}};
const server=backend.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port,usage='/device/account/usage',admin='/admin/commander/metering';
const get=(path,h=authA)=>fetch(base+path,{headers:h});
const post=(body,h=authA)=>fetch(base+admin,{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(body)});
const request={expected_version:0,enabled:true,reference_calls:10000,reference_rate_micros:2000,currency:'USD'};
let assertions=0;const status=async(r,n)=>{assert.equal((await r).status,n);assertions++};
try{
 await status(get(usage,{}),401);await status(get(usage,{Authorization:'Bearer fixture-device-token'}),401);assert.equal(rpcCalls.length,0);
 badIdentity=true;await status(get(usage),401);badIdentity=false;assert.equal(rpcCalls.length,0);
 await status(get(usage+'?user_id='+B),400);assert.equal(rpcCalls.length,0);
 await status(get(usage,{Authorization:'Bearer '+token(A,badS)}),401);
 const r=await get(usage);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const u=await r.json();assert.equal(u.current_month,'2026-12');assert.equal(u.history.length,6);assert.equal(u.comparison.current_month,'2027-01');assert.equal(u.comparison.monthly_calls,57);assert.equal(u.comparison.monthly_unclassified_failed,0);assert.equal(u.comparison.history[4].unclassified_failed,3);assert.equal(u.comparison.coverage,'confirmed_subset');assert.equal(u.monthly_calls,156);assert.equal(u.monthly_completed,148);assert.deepEqual(u.quota,{mode:'unlimited',limit:null});assert.equal(u.history_basis,'retained_records');assert.equal(u.timezone,'America/Bahia');assert.equal(u.simulation,null);assert.ok(!JSON.stringify(u).includes('not projected'));assert.ok(!JSON.stringify(u).includes(A));assert.deepEqual(rpcCalls.at(-1).args,{p_user:A,p_session:S});
 const ub=await(await get(usage,authB)).json();assert.deepEqual(ub.quota,{mode:'unknown',limit:null});assert.deepEqual(rpcCalls.at(-1).args,{p_user:B,p_session:S});
 observed='2027-01-01T03:00:00Z';assert.equal((await(await get(usage)).json()).current_month,'2027-01');observed='2027-01-01T02:30:00Z';
 for(const fault of ['db','foreign','malformed','wrongmonth','missing','badcomparison']){usageFault=fault;await status(get(usage),503);}usageFault='';
 await status(get(admin,{}),401);await status(get(admin,authB),403);await status(get(admin+'?version=0'),400);assert.deepEqual(await(await get(admin)).json(),{ok:true,simulation:null});
 await status(post(request,authB),403);
 const before=rpcCalls.length;
 for(const body of [{...request,actor_id:B},{...request,rate_micros:2000},{...request,expected_version:-1},{...request,reference_calls:0},{...request,reference_rate_micros:-1},{...request,currency:'EUR'},{...request,reference_calls:1.5},{...request,enabled:'true'}])await status(post(body),400);
 assert.equal(rpcCalls.length,before);
 await status(fetch(base+admin,{method:'POST',headers:authA,body:'hello'}),415);
 await status(fetch(base+admin,{method:'POST',headers:{...authA,'Content-Type':'application/json'},body:'x'.repeat(2050)}),413);
 await status(fetch(base+admin,{method:'POST',headers:{...authA,'Content-Type':'application/json'},body:'{' }),400);
 const saved=await(await post(request)).json();assert.equal(saved.simulation.version,1);assert.equal(saved.simulation.reference_rate_micros,2000);assert.ok(!JSON.stringify(saved).includes('never project'));assert.deepEqual(rpcCalls.at(-1).args,{p_user:A,p_session:S,p_expected_version:0,p_enabled:true,p_reference_calls:10000,p_reference_rate_micros:2000,p_currency:'USD'});
 assert.deepEqual(await(await get(admin)).json(),saved);assert.deepEqual((await(await get(usage,authB)).json()).simulation,saved.simulation);
 await status(post(request),409);assert.equal(simulation.version,1);
 const next=await(await post({...request,expected_version:1,enabled:false,currency:'BRL'})).json();assert.equal(next.simulation.version,2);assert.equal(next.simulation.currency,'BRL');assert.equal(next.simulation.enabled,false);
 configFault='db';await status(get(admin),503);await status(post({...request,expected_version:2}),503);configFault='foreign';await status(get(admin),503);configFault='';
 const opt=await fetch(base+admin,{method:'OPTIONS',headers:{Origin:'https://mcp.centralldark.com'}});assert.equal(opt.status,204);assert.equal(opt.headers.get('access-control-allow-origin'),'https://mcp.centralldark.com');assert.equal(opt.headers.get('allow'),'GET, POST, OPTIONS');
 await status(fetch(base+admin,{method:'OPTIONS',headers:{Origin:'https://other.invalid'}}),403);
 await status(fetch(base+usage,{method:'POST',headers:authA}),405);await status(fetch(base+admin,{method:'DELETE',headers:authA}),405);
 console.log(JSON.stringify({status:'PASS',statusAssertions:assertions,rpcCalls:rpcCalls.length,ownerIsolation:true,BahiaBoundary:true,adminRole:true,invalidFieldsRejected:true,CAS:true,simulationReadback:true,transportNoStore:true,optionsScoped:true,externalNetworkAllowed:0}));
}finally{server.close();}