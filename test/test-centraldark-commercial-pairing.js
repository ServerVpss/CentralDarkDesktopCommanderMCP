import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RemoteHttpBackend} from '../dist/remote-http-backend.js';
let exchange=0, validation=0, bind=0, allowIdentity=true, now=1000;
const sub='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', session='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', device='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const token='fake.'+Buffer.from(JSON.stringify({sub,session_id:session})).toString('base64url')+'.fake';
const verifier='v'.repeat(43), challenge=createHash('sha256').update(verifier).digest('base64url');
const f=async (url,opts)=>{if(url.endsWith('/oauth/token')) {exchange++;assert.equal(opts.body.get('code_verifier'),verifier);return Response.json({access_token:token,refresh_token:'fixture-refresh'})}if(url.endsWith('/auth/v1/user')){validation++;return Response.json({id:allowIdentity?sub:'other'},{status:allowIdentity?200:401})}throw Error('unexpected')};
const backend=new RemoteHttpBackend({fetchImpl:f,now:()=>now,publishableKey:'test-only',serviceRoleKey:''});
backend.admin={rpc:async(name,args)=>{if(name==='mcp_commander_bind'){bind++;return {data:args.p_device,error:null}}return {data:true,error:null}}};
const server=backend.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
const post=async(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
const start=async()=>{const r=await post('/device/start',{code_challenge:challenge,code_challenge_method:'S256'});assert.equal(r.status,200);return (await r.json()).device_code};
try{
const id=await start();
assert.equal((await post('/device/poll',{device_code:id,code_verifier:verifier})).status,400);
assert.equal((await fetch(base+'/oauth/callback?state='+id+'&code=fixture-code')).status,200);
assert.equal(exchange,0);
assert.equal((await fetch(base+'/oauth/callback?state='+id+'&code=overwrite')).status,409);
assert.equal((await post('/device/poll',{device_code:id,code_verifier:'wrong'})).status,400);
assert.equal(exchange,0);
assert.equal((await post('/device/poll',{device_code:id,code_verifier:verifier})).status,200);
assert.equal(exchange,1);assert.equal(validation,1);assert.equal(bind,1);
assert.equal((await post('/device/poll',{device_code:id,code_verifier:verifier})).status,400);
allowIdentity=false;const id2=await start();await fetch(base+'/oauth/callback?state='+id2+'&code=fixture-code');assert.equal((await post('/device/poll',{device_code:id2,code_verifier:verifier})).status,400);assert.equal(bind,1);
assert.equal((await post('/device/revoke',{device_id:device},{Authorization:'Bearer '+token})).status,401);
allowIdentity=true;
let row=null, grant=null, nativeBinds=0, adminAllowed=true, queueReady=false, claimedOnce=false, receipt=null; const callId='abababab-abab-4aba-abab-abababababab', claimId='cdcdcdcd-cdcd-4cdc-cdcd-cdcdcdcdcdcd';
const h=value=>createHash('sha256').update(value).digest('hex');
backend.admin={rpc:async(name,args)=>{
 if(name==='mcp_commander_native_pair_start'){
   if(!adminAllowed)return {data:null,error:{code:'42501'}};
   assert.equal(args.p_user,sub);assert.equal(args.p_session,session);
   row=args;return {data:args.p_pair,error:null};
 }
 if(name==='mcp_commander_native_pair_status'){
   if(!row||args.p_pair!==row.p_pair||args.p_secret_digest!==row.p_secret_digest)return {data:{status:'denied'},error:null};
   return {data:grant?{status:'approved',binding_mode:grant.binding_mode,device_id:grant.device_id,token_expires_at:grant.token_expires_at}:{status:'pending'},error:null};
 }
 if(name==='mcp_commander_native_pair_approve'||name==='mcp_commander_native_pair_approve_persistent'){
   const mode=name.endsWith('_persistent')?'persistent':'lease'; if(grant&&grant.binding_mode!==mode)return {data:null,error:{code:'42501'}};
   if(!row||args.p_pair!==row.p_pair||args.p_secret_digest!==row.p_secret_digest||args.p_code_digest!==row.p_code_digest)return {data:null,error:{code:'42501'}};
   if(!grant){nativeBinds++;grant={ok:true,binding_mode:mode,device_id:args.p_device,owner_binding:'matched',token_expires_at:'2027-01-01T00:00:00Z',access:args.p_access_digest,refresh:args.p_refresh_digest};}
   return {data:{ok:true,binding_mode:grant.binding_mode,device_id:grant.device_id,owner_binding:'matched',token_expires_at:grant.token_expires_at},error:null};
 }
 if(name==='mcp_commander_native_device_identity')return {data:grant&&args.p_access_digest===grant.access?{device_id:grant.device_id,user_id:sub,session_id:session}:null,error:null};
 if(name==='mcp_commander_heartbeat'){assert.equal(args.p_device,grant.device_id);queueReady=args.p_ready;return {data:true,error:null};}
 if(name==='mcp_commander_pending'){if(!queueReady)return {data:null,error:{code:'42501'}};return {data:claimedOnce?[]:[{call_id:callId,device_id:grant.device_id}],error:null};}
 if(name==='mcp_commander_claim'){assert.equal(args.p_call,callId);if(claimedOnce)return {data:null,error:null};claimedOnce=true;return {data:{call_id:callId,device_id:grant.device_id,claim_id:claimId,tool_name:'list_processes',tool_args:{},timeout_at:'2027-01-01T00:00:00Z'},error:null};}
 if(name==='mcp_commander_finish_once'){assert.equal(args.p_call,callId);if(args.p_claim!==claimId)return {data:false,error:null};if(receipt===null)receipt=JSON.stringify(args.p_result);return {data:receipt===JSON.stringify(args.p_result),error:null};}
 if(name==='mcp_commander_native_device_rotate'){if(args.p_refresh_digest!==grant.refresh)return {data:null,error:null};grant.access=args.p_new_access_digest;grant.refresh=args.p_new_refresh_digest;return {data:{ok:true,binding_mode:grant.binding_mode,device_id:grant.device_id,owner_binding:'matched',token_expires_at:grant.token_expires_at},error:null};}
 if(name==='mcp_commander_revoke'){assert.equal(args.p_user,sub);grant=null;return {data:true,error:null};}
 throw Error('unexpected RPC '+name);
}};
const human={Authorization:'Bearer '+token}, startBody={device_name:'fixture',executor:'remote-bridge',surface:'tauri-windows-tray'};
assert.equal((await post('/device/pair/start',startBody)).status,401);
adminAllowed=false;assert.equal((await post('/device/pair/start',startBody,human)).status,403);adminAllowed=true;
const begin=await post('/device/pair/start',startBody,human);assert.equal(begin.status,201);
const pair=await begin.json();assert.match(pair.code,/^[A-F0-9]{4}-[A-F0-9]{4}$/);assert.equal(row.p_secret_digest,h(pair.pair_secret));assert.ok(!JSON.stringify(row).includes(pair.pair_secret));
const proof={id:pair.pair_id,secret:pair.pair_secret,expected_owner_user_id:sub};
assert.equal((await post('/device/pair/status',proof)).status,401);
assert.equal((await post('/device/pair/approve',{...proof,code:'FFFF-FFFF'},human)).status,403);
assert.equal((await post('/device/pair/approve',{...proof,expected_owner_user_id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',code:pair.code},human)).status,403);
assert.deepEqual(await (await post('/device/pair/status',proof,human)).json(),{status:'pending'});
const approved=await post('/device/pair/approve',{...proof,code:pair.code},human);assert.equal(approved.status,200);const a=await approved.json();assert.ok(a.token&&a.refresh_token);assert.notEqual(a.token,token);assert.notEqual(a.refresh_token,'fixture-refresh');
assert.equal((await post('/device/pair/approve',{...proof,code:pair.code,binding_mode:'persistent'},human)).status,403);
assert.equal((await post('/device/pair/approve',{...proof,code:pair.code,binding_mode:'unbounded'},human)).status,400);
const again=await (await post('/device/pair/approve',{...proof,code:pair.code},human)).json();assert.equal(again.device_id,a.device_id);assert.equal(again.token,a.token);assert.equal(nativeBinds,1);
const status=await (await post('/device/pair/status',proof,human)).json();assert.equal(status.token,a.token);
const devBody={device_id:a.device_id,expected_owner_user_id:sub,capabilities:{runtime:'fixture'}}, deviceHeaders={Authorization:'Bearer '+a.token};
assert.equal((await post('/device/heartbeat',devBody,deviceHeaders)).status,200);
assert.equal((await post('/device/heartbeat',{...devBody,expected_owner_user_id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'},deviceHeaders)).status,403);
assert.equal((await fetch(base+'/device/calls/pending',{headers:deviceHeaders})).status,403);
const ready=await post('/device/heartbeat',{...devBody,capabilities:{runtime:'tauri-rust',motor_handshake_verified:true,tools_list_verified:true,queue_consumer_ready:true,granted_tool:'list_processes'}},deviceHeaders);
const readyReceipt=await ready.json();assert.equal(readyReceipt.queue_ready,true);assert.equal(readyReceipt.execution_ready,false);
assert.equal((await fetch(base+'/device/calls/pending')).status,401);
const pending=await (await fetch(base+'/device/calls/pending',{headers:deviceHeaders})).json();assert.equal(pending.calls.length,1);assert.equal(pending.calls[0].tool_name,'list_processes');
assert.deepEqual(await (await fetch(base+'/device/calls/pending',{headers:deviceHeaders})).json(),{ok:true,calls:[]});
const finalBody={claim_id:claimId,status:'completed',result:{fixture:true}};
assert.equal((await post('/device/calls/'+callId+'/result',finalBody,deviceHeaders)).status,200);
assert.equal((await post('/device/calls/'+callId+'/result',finalBody,deviceHeaders)).status,200);
assert.equal((await post('/device/calls/'+callId+'/result',{...finalBody,result:{fixture:false}},deviceHeaders)).status,409);
console.log('PASS authenticated queue: not-ready denial, scoped claim, no repeat, same terminal ACK, conflict denied');
const refreshAuth=await (await post('/device/token/refresh',devBody,{Authorization:'Bearer '+a.refresh_token})).json();
assert.ok(refreshAuth.token);assert.notEqual(refreshAuth.token,a.token);
const expiredRefresh=await post('/device/token/refresh',devBody,{Authorization:'Bearer '+a.refresh_token});assert.equal(expiredRefresh.status,401);assert.equal((await expiredRefresh.json()).error,'invalid_refresh_token');
assert.equal((await post('/device/heartbeat',devBody,deviceHeaders)).status,401);
assert.equal((await post('/device/heartbeat',devBody,{Authorization:'Bearer '+refreshAuth.token})).status,200);
assert.equal((await post('/device/devices/self/revoke',devBody,{Authorization:'Bearer '+refreshAuth.token})).status,200);
assert.equal((await post('/device/heartbeat',devBody,{Authorization:'Bearer '+refreshAuth.token})).status,401);
console.log('PASS native admin, same challenge, opaque credentials, replay, heartbeat, rotate, revoke');
const beginPersistent=await post('/device/pair/start',startBody,human);assert.equal(beginPersistent.status,201);
const pairPersistent=await beginPersistent.json(), proofPersistent={id:pairPersistent.pair_id,secret:pairPersistent.pair_secret,expected_owner_user_id:sub};
const persRes=await post('/device/pair/approve',{...proofPersistent,code:pairPersistent.code,binding_mode:'persistent'},human);
assert.equal(persRes.status,200);const pers=await persRes.json();assert.equal(pers.binding_mode,'persistent');
assert.equal((await(await post('/device/pair/status',proofPersistent,human)).json()).binding_mode,'persistent');
assert.equal((await post('/device/pair/approve',{...proofPersistent,code:pairPersistent.code,binding_mode:'lease'},human)).status,403);
console.log('PASS explicit persistent mode only and no conversion of prior challenge.');
console.log('PASS C08 PKCE, autoridade, replay, revogacao invalida (fixture isolada)');
// Account portal exact route: only authority-verified session and account owner rows.
const deviceOther='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const nativeSession='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const wrongOwner='ffffffff-ffff-4fff-8fff-ffffffffffff';
const timeIso=v=>new Date(v).toISOString();
now=Date.parse('2026-12-31T10:00:00Z');
let revokeCalls=0;let reads=0,sessionValid=true,nativeValid=true,leakRow=false,queryFault=false,dbFault=false;
const ownRows=[
 {id:device,user_id:sub,device_name:'Fixture online',status:'online',created_at:timeIso(now-60000),last_seen:timeIso(now-5000),binding_mode:'lease',grant_expires_at:timeIso(now+10000),bound_session_id:nativeSession,private:'not projected'},
 {id:deviceOther,user_id:sub,device_name:'Fixture expired',status:'online',created_at:timeIso(now-60000),last_seen:timeIso(now-5000),binding_mode:'lease',grant_expires_at:timeIso(now-1),bound_session_id:nativeSession},
];
const foreignRow={...ownRows[0],user_id:wrongOwner,device_name:'not your device'};
backend.admin={
 rpc(name,args){if(name==='mcp_commander_account_revoke'){revokeCalls++;assert.equal(args.p_user,sub);assert.equal(args.p_session,session);return{abortSignal:async()=>!sessionValid||args.p_device===wrongOwner?{data:null,error:{code:'42501'}}:{data:{ok:true,revoked_count:args.p_all?2:1},error:null}}};assert.equal(name,'mcp_validate_session_binding');assert.equal(args.p_user_id,sub);assert.ok([session,nativeSession].includes(args.p_session_id));return{abortSignal:async()=>dbFault?{data:null,error:{code:'fixture'}}:{data:{valid:args.p_session_id===session?sessionValid:nativeValid,user_id:sub,session_id:args.p_session_id,role:'admin'},error:null}}},
 from(name){assert.equal(name,'mcp_devices');reads++;const q={select(columns){assert.equal(columns,'id,user_id,device_name,status,created_at,last_seen,grant_expires_at,binding_mode,bound_session_id');return q},eq(k,v){assert.equal(k,'user_id');assert.equal(v,sub);return q},is(k,v){assert.equal(k,'revoked_at');assert.equal(v,null);return q},not(k,op,v){assert.equal(k,'bound_session_id');assert.equal(op,'is');assert.equal(v,null);return q},order(){return q},limit(n){assert.equal(n,201);return q},abortSignal:async()=>({data:leakRow?[foreignRow]:ownRows,error:queryFault?{code:'fixture'}:null})};return q}
};
const account=async(headers=human,suffix='')=>fetch(base+'/device/account/devices'+suffix,{headers});
assert.equal((await account({})).status,401);assert.equal(reads,0);
assert.equal((await account({Authorization:'Bearer fixture-device-token'})).status,401);assert.equal(reads,0);
allowIdentity=false;assert.equal((await account()).status,401);assert.equal(reads,0);allowIdentity=true;
sessionValid=false;assert.equal((await account()).status,401);assert.equal(reads,0);sessionValid=true;
dbFault=true;assert.equal((await account()).status,503);assert.equal(reads,0);dbFault=false;
assert.equal((await account(human,'?user_id='+wrongOwner)).status,400);assert.equal(reads,0);
let accountResponse=await account();assert.equal(accountResponse.status,200);assert.equal(accountResponse.headers.get('cache-control'),'no-store');
let accountBody=await accountResponse.json();assert.deepEqual(accountBody.devices.map(d=>d.status),['online','offline']);assert.equal(accountBody.devices[0].device_id,device);
assert.deepEqual(Object.keys(accountBody.devices[0]).sort(),['binding_mode','device_id','device_name','last_heartbeat','paired_at','status','surface']);
assert.ok(!JSON.stringify(accountBody).includes('not projected'));assert.ok(!JSON.stringify(accountBody).includes(nativeSession));
ownRows[1].binding_mode='persistent';ownRows[1].grant_expires_at=null;
accountBody=await(await account()).json();assert.deepEqual(accountBody.devices.map(d=>d.status),['online','online']);
ownRows[1].binding_mode='lease';ownRows[1].grant_expires_at=null;
accountBody=await(await account()).json();assert.deepEqual(accountBody.devices.map(d=>d.status),['online','unknown']);
ownRows[1].grant_expires_at=timeIso(now-1);
nativeValid=false;accountBody=await(await account()).json();assert.deepEqual(accountBody.devices.map(d=>d.status),['offline','offline']);nativeValid=true;
leakRow=true;assert.equal((await account()).status,503);leakRow=false;queryFault=true;assert.equal((await account()).status,503);queryFault=false;
assert.equal((await post('/device/account/devices/revoke',{device_id:device})).status,401);
assert.equal((await post('/device/account/devices/revoke',{device_id:device,all:true},human)).status,400);
assert.equal((await post('/device/account/devices/revoke',{all:false},human)).status,400);
assert.equal(revokeCalls,0);
assert.equal((await post('/device/account/devices/revoke',{device_id:wrongOwner},human)).status,403);
sessionValid=false;assert.equal((await post('/device/account/devices/revoke',{device_id:device},human)).status,403);sessionValid=true;
assert.deepEqual(await(await post('/device/account/devices/revoke',{device_id:device},human)).json(),{ok:true,revoked_count:1});
assert.deepEqual(await(await post('/device/account/devices/revoke',{all:true},human)).json(),{ok:true,revoked_count:2});
console.log('PASS account revoke exact selection, verified owner, foreign denial, expired session, single/all confirmed.');
console.log('PASS account_devices: verified live owner/session, deny signed-out/expired/foreign selector, no cross-owner result, least data, actual readiness and grant/session expiry, account revoke controlled.');
}finally{server.close();}
