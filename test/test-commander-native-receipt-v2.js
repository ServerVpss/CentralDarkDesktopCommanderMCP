import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {RemoteHttpBackend}=await import(process.env.COMMANDER_TEST_BACKEND_MODULE?pathToFileURL(process.env.COMMANDER_TEST_BACKEND_MODULE).href:'../dist/remote-http-backend.js');
const target='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',claim='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const token='a'.repeat(43),digest='b'.repeat(64),claimData={call_id:target,claim_id:claim,tool_name:'get_config',tool_args:{},timeout_at:'2027-01-01T04:00:00Z'};
const paths={claim:'/device/calls/'+target+'/claim',finish:'/device/calls/'+target+'/finish'};
const outcomeTerminal={verified_result:'completed',unverified_result:'completed',input_rejected:'failed',target_unavailable:'failed',authorization_rejected:'failed',platform_unsupported:'failed',device_unavailable:'failed',transport_uncertain:'failed',tool_internal_failure:'failed',unclassified_failure:'failed',local_policy_rejected:'failed',os_permission_denied:'failed'};
const result={content:[{type:'text',text:'fixture'}]};
const legacy=(status='completed')=>({claim_id:claim,status,result:status==='completed'?result:null});
const v1=(status='completed')=>({...legacy(status),native_receipt:{version:'native_dispatch_v1',terminal:status,native_dispatch_elapsed_ms:7}});
const v2=(outcome='verified_result',elapsed=7)=>({...legacy(outcomeTerminal[outcome]),native_receipt:{version:'native_dispatch_v2',terminal:outcomeTerminal[outcome],native_dispatch_elapsed_ms:elapsed,outcome}});
let checks=0;
async function fixture(enabled){
 let calls=[],fault='';
 const backend=new RemoteHttpBackend({publishableKey:'fixture',serviceRoleKey:'',nativeReceiptV2Enabled:enabled,fetchImpl:async()=>{throw Error('external_network_forbidden');}});
 backend.exactNativeEnabled=true;
 backend.admin={rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='mcp_commander_native_device_identity')return fault==='identity'?{data:null,error:{code:'42501'}}:{data:{fixture:true},error:null};
  if(name==='mcp_commander_tool_claim')return fault==='claim-null'?{data:null,error:null}:fault==='claim-bad'?{data:{call_id:target},error:null}:{data:claimData,error:null};
  assert.equal(name,'mcp_commander_tool_finish');
  return fault==='conflict'?{data:false,error:null}:fault==='sql-denied'?{data:null,error:{code:'42501'}}:{data:true,error:null};
 }};
 const server=backend.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,headers={})=>fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
 const expect=async(req,n)=>{const r=await req;assert.equal(r.status,n);checks++;return r};
 try{
  let r=await expect(post(paths.claim,{args_digest:digest,policy_digest:digest}),200);
  assert.deepEqual(await r.json(),{ok:true,data:claimData});
  assert.equal(r.headers.get('x-centraldark-native-receipt-version'),enabled?'native_dispatch_v2':null);
  fault='claim-null';r=await expect(post(paths.claim,{args_digest:digest,policy_digest:digest}),200);assert.equal(r.headers.get('x-centraldark-native-receipt-version'),null);
  fault='claim-bad';r=await expect(post(paths.claim,{args_digest:digest,policy_digest:digest}),200);assert.equal(r.headers.get('x-centraldark-native-receipt-version'),null);
  fault='identity';r=await expect(post(paths.claim,{args_digest:digest,policy_digest:digest}),401);assert.equal(r.headers.get('x-centraldark-native-receipt-version'),null);fault='';
  await expect(post(paths.finish,legacy()),200);assert.deepEqual(Object.keys(calls.at(-1).args).sort(),['p_claim','p_error','p_native_digest','p_reservation','p_result','p_status']);
  await expect(post(paths.finish,v1()),200);assert.deepEqual(calls.at(-1).args.p_native_receipt,v1().native_receipt);
  await expect(post(paths.finish,v1('failed')),200);assert.equal(calls.at(-1).args.p_error,'LOCAL_EXECUTION_FAILED');
  const invalidV1=v1();invalidV1.native_receipt.native_dispatch_elapsed_ms=null;const beforeV1=calls.length;await expect(post(paths.finish,invalidV1),400);assert.equal(calls.length,beforeV1);
  if(!enabled){const before=calls.length;await expect(post(paths.finish,v2()),400);assert.equal(calls.length,before);return;}
  for(const outcome of Object.keys(outcomeTerminal)){
   const payload=v2(outcome);await expect(post(paths.finish,payload),200);
   assert.deepEqual(calls.at(-1).args.p_native_receipt,payload.native_receipt);assert.equal(calls.at(-1).args.p_error,payload.status==='failed'?'LOCAL_EXECUTION_FAILED':null);
  }
  await expect(post(paths.finish,v2('transport_uncertain',null)),200);assert.equal(calls.at(-1).args.p_native_receipt.native_dispatch_elapsed_ms,null);
  await expect(post(paths.finish,v2('verified_result',null)),200);
  const invalid=[
   {...v2(),native_receipt:{...v2().native_receipt,extra:'no'}},
   {...v2(),native_receipt:{...v2().native_receipt,outcome:'constructor'}},
   {...v2(),native_receipt:{...v2().native_receipt,outcome:'tool_internal_failure'}},
   {...v2(),native_receipt:{...v2().native_receipt,version:'native_dispatch_v3'}},
   {...v2(),native_receipt:{...v2().native_receipt,native_dispatch_elapsed_ms:45001}},
   {...v2(),native_receipt:{...v2().native_receipt,native_dispatch_elapsed_ms:1.5}},
   {...v2(),result:{...result,isError:true}},
   {...v2(),result:[]},
   {...v2('tool_internal_failure'),result},
   {...v2(),native_receipt:{...v2().native_receipt,terminal:'failed'}}
  ];
  for(const payload of invalid){const before=calls.length;await expect(post(paths.finish,payload),400);assert.equal(calls.length,before);}
  await expect(post(paths.finish,{...v2('unverified_result'),result:{...result,isError:true}}),200);
  fault='conflict';await expect(post(paths.finish,v2()),409);fault='sql-denied';await expect(post(paths.finish,v2()),403);fault='';
  const before=calls.length;
  await expect(post(paths.finish+'?owner=foreign',v2()),400);
  await expect(post(paths.finish,v2(),{Origin:'https://mcp.centralldark.com'}),400);
  await expect(post(paths.finish,v2(),{Authorization:'Bearer fixture'}),401);
  assert.equal(calls.length,before);
 }finally{server.close();}
}
await fixture(false);await fixture(true);
console.log(JSON.stringify({status:'PASS',httpAssertions:checks,legacySixArgs:true,v1Exact:true,v2Gate:true,claimHeader:true,oldJsonExact:true,enum12:true,nullableElapsed:true,invalidBeforeRpc:true,uncertainNoRetry:true,externalNetworkAllowed:0}));
