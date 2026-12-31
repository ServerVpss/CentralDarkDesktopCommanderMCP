import type {SupabaseClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectProcesses} from './mcp-public-transport.js';

const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const RESOURCE='https://mcp.centralldark.com/api/mcp';
const CLIENT='https://chatgpt.com/oauth/client.json';
function object(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x);}
function canonical(x:any):string {if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
const hash=(x:string)=>createHash('sha256').update(x).digest('hex');
const manifest=JSON.parse(readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
const defs=new Map<string,{schemaDigest:string;guard:string;effect:string}>(manifest.tools.filter((t:any)=>t.policy.remotePotential).map((t:any)=>[t.name,{schemaDigest:hash(canonical(t.inputSchema)),guard:t.policy.guard,effect:t.policy.effect}]));
type Context={ownerId:string;deviceId:string;sessionId:string};
type Principal=Context&{grantId:string;clientId:string;resource:string;scopes:string[];expiresAt:number};
type Row={name:string;policyDigest:string;schemaDigest:string;guard:string;effect:string};
type Policy={tool:string;authorized_roots:string[];constraints:Record<string,unknown>};
type Snapshot={policies:Map<string,Policy>;proofs:unknown[]};

/** One verified installed motor release and one paired native channel. This is
 * not a new policy owner: it reads the existing device heartbeat and exact grant
 * digest. Never enable from the public caller, browser, or a static tool list. */
export function createNativeReadiness(admin:Pick<SupabaseClient,'from'>,releasePin:string,now=Date.now){
 if(!HEX.test(releasePin))return undefined;
 async function snapshot(c:Context):Promise<Snapshot|null>{
  if(!UUID.test(c.ownerId)||!UUID.test(c.deviceId)||!UUID.test(c.sessionId))return null;
  const r=await admin.from('mcp_devices').select('id,user_id,bound_session_id,status,last_seen,revoked_at,capabilities').eq('id',c.deviceId).eq('user_id',c.ownerId).eq('status','online').is('revoked_at',null).maybeSingle();
  const d=r.data;if(r.error||!d||d.id!==c.deviceId||d.user_id!==c.ownerId||d.status!=='online'||d.revoked_at!==null)return null;
  const seen=Date.parse(d.last_seen),caps=d.capabilities;
  if(!Number.isFinite(seen)||seen>now()||now()-seen>=90000||!object(caps)||caps.runtime!=='tauri-rust'||caps.motor_handshake_verified!==true||caps.tools_list_verified!==true||caps.queue_consumer_ready!==true)return null;
  const native=caps.exact_native;
  if(!object(native)||native.protocol!=='centraldark-native-tools-v1'||native.motor_manifest_sha256!==releasePin||native.channel_verified!==true||typeof native.motor_incarnation!=='string'||!UUID.test(native.motor_incarnation)||native.native_session_id!==d.bound_session_id||!Array.isArray(native.policies)||native.policies.length<1||native.policies.length>24||!Array.isArray(native.proofs)||native.proofs.length>192)return null;
  const policies=new Map<string,Policy>();
  for(const p of native.policies){if(!object(p)||typeof p.tool!=='string'||policies.has(p.tool)||!Array.isArray(p.authorized_roots)||!object(p.constraints))return null;
   const def=defs.get(p.tool);if(!def||p.schema_digest!==def.schemaDigest||p.guard!==def.guard)return null;
   // At present only the explicit native-machine boundary is proved. No claim of
   // a filesystem sandbox. Native config/policy hash must be validated again locally.
   if(p.authorized_roots.length!==0||p.constraints.access_boundary!=='native_local_machine'||typeof p.constraints.native_policy_digest!=='string'||!HEX.test(p.constraints.native_policy_digest)||Object.keys(p.constraints).some(k=>!['access_boundary','native_policy_digest'].includes(k)))return null;
   policies.set(p.tool,{tool:p.tool,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:p.constraints.native_policy_digest}});
  }
  return {policies,proofs:native.proofs};
 }
 async function nativeProof(p:Principal,row:Row){
  if(p.clientId!==CLIENT||p.resource!==RESOURCE||!Array.isArray(p.scopes)||p.scopes.length!==1||p.scopes[0]!=='mcp.tools'||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now()||!UUID.test(p.grantId))return null;
  const snap=await snapshot(p);if(!snap||!snap.policies.has(row.name)||!HEX.test(row.policyDigest))return null;
  const def=defs.get(row.name);if(!def||def.schemaDigest!==row.schemaDigest||def.guard!==row.guard||def.effect!==row.effect)return null;
  const matches=snap.proofs.filter(x=>object(x)&&x.grant_id===p.grantId&&x.tool===row.name&&x.policy_digest===row.policyDigest&&x.schema_digest===row.schemaDigest&&x.guard===row.guard&&x.native_policy_digest===snap.policies.get(row.name)!.constraints.native_policy_digest);
  return matches.length===1?{policyDigest:row.policyDigest,schemaDigest:row.schemaDigest,guard:row.guard}:null;
 }
 return {exactToolsets:{async resolvePolicySet(c:Context){const s=await snapshot(c);return s?[...s.policies.values()]:null;}},exactReadiness:{nativeProof,async projectResult(p:Principal,row:Row,value:unknown){
  if(!await nativeProof(p,row)||!object(value)||value.isError===true)return null;
  if(row.name==='list_processes')return projectProcesses(value);
  if(!Array.isArray(value.content)||value.content.length<1||value.content.length>16)return null;
  const content:Array<{type:'text';text:string}>=[];let bytes=0;
  for(const item of value.content){if(!object(item)||item.type!=='text'||typeof item.text!=='string'||(bytes+=Buffer.byteLength(item.text))>524288)return null;content.push({type:'text',text:item.text});}
  if(row.name==='get_config'){try{if(content.length!==1)return null;const safe:unknown=JSON.parse(content[0].text);if(!object(safe)||Object.entries(safe).some(([k,v])=>!['fileReadLineLimit','fileWriteLineLimit'].includes(k)||typeof v!=='number'||!Number.isSafeInteger(v)||v<=0))return null;return safe;}catch{return null;}}
  // Data is the explicitly authorized operation's projected text, never an
  // unbounded/raw response envelope, process diagnostic, or server credential.
  return {content};
 }}};
}
