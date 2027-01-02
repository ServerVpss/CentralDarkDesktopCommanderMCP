import assert from 'node:assert/strict';
import {createNativeReadiness} from '../../dist/commander-native-readiness.js';
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',device='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',session='cccccccc-cccc-4ccc-cccc-cccccccccccc',nativeSession='dddddddd-dddd-4ddd-dddd-dddddddddddd',grant='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee',incarnation='ffffffff-ffff-4fff-ffff-ffffffffffff',pin='bd500c9619d2a0bd032981dbcac2b6efbfb744d177dd75d7edc9fa3dc3e81e2f',policyDigest='b'.repeat(64),nativeDigest='c'.repeat(64),now=Date.now();
const p={ownerId:owner,deviceId:device,sessionId:session,grantId:grant,clientId:'https://chatgpt.com/oauth/client.json',resource:'https://mcp.centralldark.com/api/mcp',scopes:['mcp.tools'],expiresAt:now+10000};
const row={name:'get_config',policyDigest,schemaDigest:'b1fbc9064257dbfe7e33ffd2ee756295c189c194a8e3a1543a9b7952c6db240b',guard:'redact-config',effect:'read'};
const processRow={name:'list_processes',policyDigest,schemaDigest:'f973399805c1c233633f5196cf8e2ad40ee100b94996d711dcd030813b671bc5',guard:'device',effect:'read'};
const policy=r=>({tool:r.name,schema_digest:r.schemaDigest,guard:r.guard,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:nativeDigest}});
const proof=r=>({grant_id:grant,tool:r.name,policy_digest:r.policyDigest,schema_digest:r.schemaDigest,guard:r.guard,native_policy_digest:nativeDigest});
const good={id:device,user_id:owner,bound_session_id:nativeSession,status:'online',last_seen:new Date(now-5000).toISOString(),revoked_at:null,capabilities:{runtime:'tauri-rust',motor_handshake_verified:true,tools_list_verified:true,queue_consumer_ready:true,exact_native:{protocol:'centraldark-native-tools-v1',motor_manifest_sha256:pin,channel_verified:true,motor_incarnation:incarnation,native_session_id:nativeSession,policies:[policy(row),policy(processRow)],proofs:[proof(row),proof(processRow)]}}};
let d=structuredClone(good),fault=false,filters=[];
const admin={from(table){assert.equal(table,'mcp_devices');const q={select(){return q},eq(k,v){filters.push([k,v]);return q},is(k,v){filters.push([k,v]);return q},async maybeSingle(){return fault?{error:{message:'denied'}}:{data:d}}};return q}};
assert.equal(createNativeReadiness(admin,'bad'),undefined);
const registry=createNativeReadiness(admin,pin,()=>now),{exactReadiness:r,exactToolsets:s}=registry;
assert.equal((await s.resolvePolicySet(p)).length,2);assert.deepEqual(filters,[['id',device],['user_id',owner],['status','online'],['revoked_at',null]]);
assert.deepEqual(await r.nativeProof(p,row),{policyDigest,schemaDigest:row.schemaDigest,guard:row.guard});
for(const mutate of [
 x=>x.id='other',x=>x.user_id='other',x=>x.status='offline',x=>x.revoked_at=new Date(now).toISOString(),x=>x.last_seen=new Date(now-90000).toISOString(),x=>x.last_seen=new Date(now+1).toISOString(),
 x=>x.capabilities.runtime='browser',x=>x.capabilities.motor_handshake_verified=false,x=>x.capabilities.queue_consumer_ready=false,x=>x.capabilities.exact_native.motor_manifest_sha256='f'.repeat(64),x=>x.capabilities.exact_native.motor_manifest_sha256='1edc5982e007aa4242d462010d3eced108e8a8c80d641f51969f92481f333adb',x=>x.capabilities.exact_native.channel_verified=false,x=>x.capabilities.exact_native.native_session_id=session,x=>x.capabilities.exact_native.motor_incarnation='bad',
 x=>x.capabilities.exact_native.policies[0].authorized_roots=['/'],x=>x.capabilities.exact_native.policies[0].constraints.access_boundary='confined_roots',x=>delete x.capabilities.exact_native.policies[0].constraints.access_boundary,x=>x.capabilities.exact_native.policies[0].constraints.native_policy_digest='wrong',x=>x.capabilities.exact_native.policies[0].schema_digest='wrong',x=>x.capabilities.exact_native.policies[0].guard='wrong',x=>x.capabilities.exact_native.policies.push(x.capabilities.exact_native.policies[0])]){
 d=structuredClone(good);mutate(d);assert.equal(await s.resolvePolicySet(p),null);assert.equal(await r.nativeProof(p,row),null);
}
for(const mutate of [x=>x.capabilities.exact_native.proofs=[],x=>x.capabilities.exact_native.proofs[0].grant_id=owner,x=>x.capabilities.exact_native.proofs[0].policy_digest='f'.repeat(64),x=>x.capabilities.exact_native.proofs[0].schema_digest='f'.repeat(64),x=>x.capabilities.exact_native.proofs[0].guard='wrong',x=>x.capabilities.exact_native.proofs[0].native_policy_digest='f'.repeat(64),x=>x.capabilities.exact_native.proofs.push(x.capabilities.exact_native.proofs[0])]){
 d=structuredClone(good);mutate(d);assert.equal(await r.nativeProof(p,row),null);
}
d=structuredClone(good);
for(const change of [{clientId:'https://evil.invalid'},{resource:'https://evil.invalid'},{scopes:['mcp.read']},{expiresAt:now},{expiresAt:NaN},{grantId:owner},{ownerId:device},{deviceId:owner}])assert.equal(await r.nativeProof({...p,...change},row),null);
for(const change of [{policyDigest:'f'.repeat(64)},{schemaDigest:'f'.repeat(64)},{guard:'wrong'},{effect:'write'}])assert.equal(await r.nativeProof(p,{...row,...change}),null);
fault=true;assert.equal(await r.nativeProof(p,row),null);fault=false;
const content=value=>({content:[{type:'text',text:JSON.stringify(value)}]});
assert.deepEqual(await r.projectResult(p,row,content({fileReadLineLimit:100})),{fileReadLineLimit:100});
assert.equal(await r.projectResult(p,row,content({serviceRoleKey:'no'})),null);
assert.equal(await r.projectResult(p,row,content({fileReadLineLimit:-1})),null);
assert.equal(await r.projectResult(p,row,{content:[{type:'image',data:'secret'}]}),null);
assert.equal(await r.projectResult(p,row,{isError:true,content:[{type:'text',text:'secret'}]}),null);
const proc=await r.projectResult(p,processRow,{content:[{type:'text',text:'PID: 123, Command: /private/path/node --secret=DO_NOT_LEAK, CPU: 1.2, Memory: 2.3'}]});assert.deepEqual(proc,{processes:[{pid:123,name:'node',cpu:'1.2',memory:'2.3'}],omitted:0});
// Existing exact consent screen receives the versioned mode only from a
// compatible native registry. Legacy policy and explicit old proofs remain valid.
const fs=await import('node:fs');const crypto=await import('node:crypto');
const manifest=JSON.parse(fs.readFileSync(new URL('../../src/commander-tool-manifest.json',import.meta.url),'utf8'));
const canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
const writeDef=manifest.tools.find(t=>t.name==='create_directory');
const writeRow={name:writeDef.name,policyDigest,schemaDigest:crypto.createHash('sha256').update(canon(writeDef.inputSchema)).digest('hex'),guard:writeDef.policy.guard,effect:writeDef.policy.effect};
const corePin='8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35';
const coreRegistry=createNativeReadiness(admin,corePin,()=>now);
const current=structuredClone(good);current.capabilities.exact_native.motor_manifest_sha256=corePin;
current.capabilities.exact_native.policies.push(policy(writeRow));
current.capabilities.exact_native.proofs.push(proof(writeRow));
d=structuredClone(current);
assert.equal((await coreRegistry.exactToolsets.resolvePolicySet(p)).find(x=>x.tool===writeRow.name).constraints.confirmation_mode,undefined);
d.capabilities.exact_native.policies.at(-1).persistent_file_mode='persistent_native_file_v1';
assert.equal((await coreRegistry.exactToolsets.resolvePolicySet(p)).find(x=>x.tool===writeRow.name).constraints.confirmation_mode,'persistent_native_file_v1');
assert.ok(await coreRegistry.exactReadiness.nativeProof(p,writeRow));
for(const mutate of [
 x=>x.capabilities.exact_native.policies.at(-1).persistent_file_mode='unrecognized',
 x=>x.capabilities.exact_native.policies[0].persistent_file_mode='persistent_native_file_v1',
 x=>x.capabilities.exact_native.motor_manifest_sha256=pin,
 x=>x.capabilities.exact_native.policies.at(-1).authorized_roots=['C:/'],
]){
 d=structuredClone(current);d.capabilities.exact_native.policies.at(-1).persistent_file_mode='persistent_native_file_v1';mutate(d);
 assert.equal(await coreRegistry.exactToolsets.resolvePolicySet(p),null);
}
d=structuredClone(good);
console.log('PERSISTENT_NATIVE_FILE_POLICY_PROJECTION_PASS');
console.log('C13_NATIVE_READINESS_PASS pin, heartbeat age, native session, explicit native-local boundary only, policy+proof exactness, owner/device/client/resource/scope/expiry, configuration/process projections');

