import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const {RemoteHttpBackend}=await import(process.env.COMMANDER_TEST_BACKEND_MODULE?pathToFileURL(process.env.COMMANDER_TEST_BACKEND_MODULE).href:'../dist/remote-http-backend.js');
const manifest=JSON.parse(readFileSync(process.env.COMMANDER_TEST_MANIFEST||new URL('../src/commander-tool-manifest.json',import.meta.url),'utf8'));
const canonical=value=>value===null||typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='cccccccc-cccc-4ccc-8ccc-cccccccccccc',S='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',badS='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const D='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',E='ffffffff-ffff-4fff-8fff-ffffffffffff';
const now='2027-01-01T04:00:00Z',at='2027-01-01T03:59:00Z';
const token=(sub,session_id=S)=>'fixture.'+Buffer.from(JSON.stringify({sub,session_id})).toString('base64url')+'.fixture';
const authA={Authorization:'Bearer '+token(A)},authB={Authorization:'Bearer '+token(B)};
const blank=()=>manifest.tools.filter(t=>t.policy.remotePotential).map(t=>({name:t.name,effect:t.policy.effect,guard:t.policy.guard,
 schema_digest:createHash('sha256').update(canonical(t.inputSchema)).digest('hex'),
 availability:'not_granted',verification:'untested',receipt_at:null,last_success_at:null,last_status:null,failure_class:'none'}));
assert.equal(blank().length,31);
function snapshot(owner,session){
 const tools=blank(),config=tools.find(x=>x.name==='get_config'),other=tools.find(x=>x.name==='move_agent_cursor');
 Object.assign(config,{availability:'unknown',verification:'confirmed',receipt_at:at,last_success_at:at,last_status:'completed'});
 Object.assign(other,{availability:'unknown',verification:'unknown',receipt_at:at,last_status:'completed'});
 return {ok:true,user_id:owner,session_id:session,as_of:now,devices:[{device_id:owner===A?D:E,device_name:owner===A?'fixture A':'fixture B',presence:'online',tools}]};
}
let calls=[],fault='',badIdentity=false;
const backend=new RemoteHttpBackend({publishableKey:'fixture',serviceRoleKey:'',nativeReceiptV2Enabled:false,fetchImpl:async(url,o)=>{
 assert.match(String(url),/\/auth\/v1\/user$/);const sub=JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1],'base64url')).sub;
 return Response.json({id:badIdentity?'mismatch':sub});
}});
backend.admin={rpc(name,args){calls.push({name,args});return {abortSignal:async()=>{
 assert.equal(name,'mcp_commander_account_catalog');assert.deepEqual(Object.keys(args).sort(),['p_session','p_user']);
 const owner=args.p_user,session=args.p_session;
 if(session!==S||![A,B].includes(owner))return {data:null,error:{code:'42501'}};
 if(fault==='db')return {data:null,error:{code:'fixture'}};
 const data=snapshot(owner,session),device=data.devices[0],tools=device.tools,config=tools.find(x=>x.name==='get_config'),other=tools.find(x=>x.name==='move_agent_cursor');
 switch(fault){
 case 'foreign':data.user_id=B;break;
 case 'foreign-session':data.session_id=badS;break;
 case 'missing-tool':tools.pop();break;
 case 'duplicate-tool':tools[0]=tools[1];break;
 case 'duplicate-device':data.devices.push(device);break;
 case 'unknown-tool':tools[0].name='unknown_tool';break;
 case 'wrong-schema':tools[0].schema_digest='0'.repeat(64);break;
 case 'wrong-policy':tools[0].guard='wrong';break;
 case 'raw-private':tools[0].result={secret:'never project'};break;
 case 'raw-owner':device.bound_session_id=badS;break;
 case 'raw-top':data.private='never project';break;
 case 'future':config.receipt_at='2027-01-01T05:00:00Z';break;
 case 'invalid-confirmed':config.last_success_at=null;break;
 case 'stale-confirmed':config.last_success_at='2027-01-01T03:58:00Z';break;
 case 'bad-untested':other.verification='untested';break;
 case 'offline-ready':device.presence='offline';config.availability='ready';break;
 case 'false-timeout':Object.assign(other,{last_status:'timed_out',verification:'failed',failure_class:'timeout'});break;
 case 'unknown-timeout':Object.assign(other,{last_status:'timed_out',verification:'unknown',failure_class:'timeout'});break;
 case 'denied':Object.assign(config,{last_status:'denied',verification:'unknown',receipt_at:now,failure_class:'authorization'});break;
 case 'false-denied':Object.assign(config,{last_status:'denied',verification:'unknown',receipt_at:now,failure_class:'none'});break;
 case 'failed':Object.assign(other,{last_status:'failed',verification:'failed',failure_class:'unknown'});break;
 case 'typed':Object.assign(config,{last_outcome:'verified_result'});Object.assign(other,{last_outcome:'unverified_result'});break;
 case 'typed-auth':Object.assign(config,{last_outcome:'authorization_rejected',last_status:'failed',verification:'failed',failure_class:'authorization',receipt_at:now});break;
 case 'typed-auth-wrong-class':Object.assign(config,{last_outcome:'authorization_rejected',last_status:'failed',verification:'failed',failure_class:'unknown',receipt_at:now});break;
 case 'legacy-auth-false':Object.assign(config,{last_status:'failed',verification:'failed',failure_class:'authorization',receipt_at:now});break;
 case 'typed-other-false-auth':Object.assign(config,{last_outcome:'tool_internal_failure',last_status:'failed',verification:'failed',failure_class:'authorization',receipt_at:now});break;
 case 'typed-failure':Object.assign(other,{last_outcome:'tool_internal_failure',last_status:'failed',verification:'failed',failure_class:'unknown'});break;
 case 'typed-local':Object.assign(config,{last_outcome:'local_policy_rejected',last_status:'failed',verification:'failed',failure_class:'unknown',receipt_at:now});break;
 case 'typed-os':Object.assign(config,{last_outcome:'os_permission_denied',last_status:'failed',verification:'failed',failure_class:'unknown',receipt_at:now});break;
 case 'typed-invalid':Object.assign(other,{last_outcome:'tool_internal_failure'});break;
 case 'typed-unknown':Object.assign(other,{last_outcome:'not_an_outcome',last_status:null});break;
 case 'typed-contradiction':Object.assign(config,{last_outcome:'unverified_result'});break;
 case 'typed-ambiguous':Object.assign(config,{last_outcome:null,last_status:null,verification:'unknown',failure_class:'unknown',receipt_at:now});break;
 case 'empty':data.devices=[];break;
 }
 return {data,error:null};
}}}};
const server=backend.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port,path='/device/account/catalog';
const get=(h=authA,suffix='')=>fetch(base+path+suffix,{headers:h});
let checks=0;const status=async(r,n)=>{const response=await r;assert.equal(response.status,n);checks++;return response};
try{
 await status(get({}),401);await status(get({Authorization:'Bearer fixture-device-token'}),401);assert.equal(calls.length,0);
 badIdentity=true;await status(get(),401);badIdentity=false;assert.equal(calls.length,0);
 await status(get(authA,'?user_id='+B),400);assert.equal(calls.length,0);
 await status(get({Authorization:'Bearer '+token(A,badS)}),401);
 const before=calls.length,r=await status(get(),200);assert.equal(calls.length,before+1);assert.equal(r.headers.get('cache-control'),'no-store');const data=await r.json();
 assert.deepEqual(Object.keys(data).sort(),['as_of','devices','ok']);assert.equal(data.devices.length,1);assert.equal(data.devices[0].device_id,D);assert.equal(data.devices[0].tools.length,31);assert.equal(data.devices[0].tools.find(x=>x.name==='get_config').verification,'confirmed');assert.equal(data.devices[0].tools.find(x=>x.name==='get_config').availability,'unknown');assert.equal(data.devices[0].tools.find(x=>x.name==='move_agent_cursor').verification,'unknown');
 assert.deepEqual(calls.at(-1).args,{p_user:A,p_session:S});assert.ok(!JSON.stringify(data).includes(A));assert.ok(!JSON.stringify(data).includes(S));
 const b=await(await status(get(authB),200)).json();assert.equal(b.devices[0].device_id,E);assert.deepEqual(calls.at(-1).args,{p_user:B,p_session:S});
 for(const name of ['db','foreign','foreign-session','missing-tool','duplicate-tool','duplicate-device','unknown-tool','wrong-schema','wrong-policy','raw-private','raw-owner','raw-top','future','invalid-confirmed','stale-confirmed','bad-untested','offline-ready','false-timeout','false-denied']){fault=name;const invalid=await status(get(),503);assert.deepEqual(await invalid.json(),{ok:false,error:'account_catalog_unavailable'});}
 fault='unknown-timeout';assert.equal((await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='move_agent_cursor').verification,'unknown');
 fault='failed';assert.equal((await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='move_agent_cursor').failure_class,'unknown');
 fault='denied';const denied=(await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config');assert.equal(denied.failure_class,'authorization');assert.equal(denied.verification,'unknown');assert.equal(denied.last_status,'denied');assert.equal(denied.last_success_at,at);
 fault='empty';assert.deepEqual((await(await status(get(),200)).json()).devices,[]);
 fault='typed';assert.equal(Object.hasOwn((await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config'),'last_outcome'),false);
 // Gate only affects public projection; trust boundary still validates typed SQL fields.
 fault='typed-auth';const oldAuth=(await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config');assert.equal(oldAuth.failure_class,'unknown');assert.equal(Object.hasOwn(oldAuth,'last_outcome'),false);assert.equal(oldAuth.last_success_at,at);
 backend.nativeReceiptV2Enabled=true;
 fault='typed';const typed=(await(await status(get(),200)).json()).devices[0].tools;assert.equal(typed.find(x=>x.name==='get_config').last_outcome,'verified_result');assert.equal(typed.find(x=>x.name==='move_agent_cursor').last_outcome,'unverified_result');
 fault='typed-failure';assert.equal((await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='move_agent_cursor').last_outcome,'tool_internal_failure');
 fault='typed-auth';const typedAuth=(await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config');assert.equal(typedAuth.last_outcome,'authorization_rejected');assert.equal(typedAuth.last_status,'failed');assert.equal(typedAuth.failure_class,'authorization');assert.equal(typedAuth.verification,'failed');assert.equal(typedAuth.last_success_at,at);
 for(const [feature,outcome] of [['typed-local','local_policy_rejected'],['typed-os','os_permission_denied']]){fault=feature;const projected=(await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config');assert.equal(projected.last_outcome,outcome);assert.equal(projected.last_status,'failed');assert.equal(projected.failure_class,'unknown');assert.equal(projected.last_success_at,at);}
 fault='typed-ambiguous';const ambiguous=(await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config');assert.equal(ambiguous.last_outcome,null);assert.equal(ambiguous.last_status,null);assert.equal(ambiguous.last_success_at,at);assert.equal(ambiguous.verification,'unknown');
 for(const name of ['typed-invalid','typed-unknown','typed-contradiction','typed-auth-wrong-class','legacy-auth-false','typed-other-false-auth']){fault=name;await status(get(),503);}
 fault='';assert.equal((await(await status(get(),200)).json()).devices[0].tools.find(x=>x.name==='get_config').last_outcome,null);
 const count=calls.length;
 const options=await status(fetch(base+path,{method:'OPTIONS',headers:{Origin:'https://mcp.centralldark.com'}}),204);assert.equal(options.headers.get('access-control-allow-origin'),'https://mcp.centralldark.com');assert.equal(options.headers.get('allow'),'GET, OPTIONS');
 await status(fetch(base+path,{method:'OPTIONS',headers:{Origin:'https://other.invalid'}}),403);
 await status(fetch(base+path,{method:'POST',headers:authA}),405);
 await status(fetch(base+path,{method:'DELETE',headers:authA}),405);assert.equal(calls.length,count);
 console.log(JSON.stringify({status:'PASS',statusAssertions:checks,rpcCalls:calls.length,exact31:true,ownerIsolation:true,rawPrivateRejected:true,historyNotReadiness:true,timeoutUnknown:true,readOnly:true,externalNetworkAllowed:0}));
}finally{server.close();}
