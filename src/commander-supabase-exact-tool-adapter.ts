import type {SupabaseClient} from '@supabase/supabase-js';
import fs from 'node:fs';
import {projectHistoricalReceipt} from './commander-exact-public-tools.js';
import {createHash} from 'node:crypto';
import {nativeOutcomeTerminal,type NativeDispatchOutcome} from './commander-native-receipt.js';
import type {LinuxNativeProfile} from './commander-remote-tool-policy-preflight.mjs';
import {isClientMetadataUrl} from './commander-oauth-client.js';
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
type P={ownerId:string;sessionId:string;clientId:string;deviceId:string;grantId:string;resource:string;scopes:string[];expiresAt:number};
type ExactRow={name:string;policyDigest:string;schemaDigest:string;effect:string;guard:string};
type ConfirmedNative={policyDigest:string;schemaDigest:string;guard:string;linuxProfile?:LinuxNativeProfile};
type Readiness={
 // Trusted backend must provide current, device-bound runtime evidence from native.
 // Never accept caller-supplied metadata or a hardcoded true as implementation proof.
 nativeProof:(p:P,row:ExactRow)=>Promise<ConfirmedNative|null>;
 projectResult:(p:P,row:ExactRow,value:unknown)=>Promise<unknown|null>;
};
const hex=/^[0-9a-f]{64}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
function canonical(x:any):string {if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
const definitions=new Map<string,{schemaDigest:string;effect:string;guard:string}>(manifest.tools.filter((t:any)=>t.policy.remotePotential).map((t:any)=>[t.name,{schemaDigest:hash(canonical(t.inputSchema)),effect:t.policy.effect,guard:t.policy.guard}]));
const rowMatches=(r:any):r is ExactRow=>{if(!r||typeof r.name!=='string'||!hex.test(r.policyDigest)||!hex.test(r.schemaDigest))return false;const def=definitions.get(r.name);return !!def&&def.schemaDigest===r.schemaDigest&&def.effect===r.effect&&def.guard===r.guard};
const permitted=(p:P)=>p.resource==='https://mcp.centralldark.com/api/mcp'&&isClientMetadataUrl(p.clientId)&&p.scopes.length===1&&p.scopes[0]==='mcp.tools'&&Number.isSafeInteger(p.expiresAt)&&p.expiresAt>Date.now();
export function createSupabaseExactToolAdapter(admin:Pick<SupabaseClient,'rpc'>,readiness?:Readiness){
 // No readiness means no new catalogue or result. Existing legacy adapter is separate.
 async function exactAuthority(token:string,p:P,tool:string){
  if(!readiness||!permitted(p)||!definitions.has(tool))return null;
  const r=await admin.rpc('mcp_commander_tool_list',{p_access_digest:hash(token)});
  if(r.error||!Array.isArray(r.data)||r.data.length>31)return null;
  const matches=r.data.filter((x:any)=>x?.name===tool);
  if(matches.length!==1||!rowMatches(matches[0]))return null;
  const row:ExactRow=matches[0];
  const proof=await readiness.nativeProof(p,row);
  if(!proof||proof.policyDigest!==row.policyDigest||proof.schemaDigest!==row.schemaDigest||proof.guard!==row.guard)return null;
  return {...p,tool,scope:'mcp.tools',active:true as const,policyDigest:row.policyDigest,schemaDigest:row.schemaDigest,effect:row.effect,guard:row.guard,...(proof.linuxProfile?{linuxProfile:proof.linuxProfile}:{})};
 }
 return {
  exactAuthority,
  // Current bearer is validated again by the existing SQL authority for the
  // original tool/reservation. Device online/readiness is not an execution grant.
  async historicalResult(token:string,p:P,id:string){
   if(!permitted(p)||typeof token!=='string'||!token||!UUID.test(id))return null;
   const canonicalId=id.toLowerCase();
   const r=await admin.rpc('mcp_commander_tool_result',{p_access_digest:hash(token),p_reservation:canonicalId});
   if(r.error||!permitted(p))return null;
   return projectHistoricalReceipt(canonicalId,r.data);
  },
   // Consult only the current OAuth and exact grant metadata; no native
   // readiness or execution path is needed to read historical evidence.
   async libraryResult(token:string,p:P,tool:string|null){
    if(!permitted(p)||typeof token!=='string'||!token||tool!==null&&!/^[a-z][a-z0-9_]{0,63}$/.test(tool))return null;
    const r=await admin.rpc('mcp_commander_tool_library',{p_access_digest:hash(token),p_tool:tool});
    return !r.error&&permitted(p)?r.data:null;
   },
   async reserve(accessDigest:string,tool:string,args:unknown,key:string,deadline:string){
   if(!readiness||!hex.test(accessDigest)||!hex.test(key)||!definitions.has(tool))return null;
   const r=await admin.rpc('mcp_commander_tool_reserve',{p_access_digest:accessDigest,p_tool:tool,p_args:args,p_request_key:key,p_deadline:deadline});
   const d=r.data;
   return !r.error&&d&&UUID.test(d.reservation_id)&&hex.test(d.args_digest)&&['pending','approved','denied','cancelled'].includes(d.decision)&&(d.call_id===null||d.call_id===undefined||d.call_id===d.reservation_id)?{reservation_id:d.reservation_id,decision:d.decision,call_id:d.call_id,args_digest:d.args_digest}:null;
  },
  async inflightResult(grant:P&{tool:string;policyDigest?:string;schemaDigest?:string;effect?:string;guard?:string},id:string,argsDigest:string,deadline:number){
   if(!readiness||!permitted(grant)||!UUID.test(id)||!hex.test(argsDigest)||!Number.isSafeInteger(deadline)||deadline<=Date.now()||deadline>grant.expiresAt)return null;
   const row={name:grant.tool,policyDigest:grant.policyDigest,schemaDigest:grant.schemaDigest,effect:grant.effect,guard:grant.guard};
   if(!rowMatches(row))return null;
   const r=await admin.rpc('mcp_commander_tool_result_inflight',{p_reservation:id,p_user:grant.ownerId,p_session:grant.sessionId,p_device:grant.deviceId,p_grant:grant.grantId,p_client:grant.clientId,p_resource:grant.resource,p_tool:grant.tool});
   const d=r.data;
   const end=Date.parse(d?.deadline);
   if(r.error||!d||d.reservation_id!==id||d.owner_id!==grant.ownerId||d.session_id!==grant.sessionId||d.device_id!==grant.deviceId||d.grant_id!==grant.grantId||d.client_id!==grant.clientId||d.resource!==grant.resource||d.tool!==grant.tool||d.policy_digest!==row.policyDigest||d.args_digest!==argsDigest||!Number.isFinite(end)||end<=Date.now()||end>deadline||end>grant.expiresAt)return null;
   const proof=await readiness.nativeProof(grant,row);
   if(!proof||proof.policyDigest!==row.policyDigest||proof.schemaDigest!==row.schemaDigest||proof.guard!==row.guard||end<=Date.now()||!permitted(grant))return null;
   if(['pending','approved','denied','cancelled'].includes(d.decision)&&!d.call_id)return {reservation_id:id,decision:d.decision};
   if(d.call_id!==id||!['pending','executing','completed','failed','cancelled','timeout','timed_out'].includes(d.status))return null;
   const nativeOutcome=d.native_outcome===null||d.native_outcome===undefined?null:nativeOutcomeTerminal(d.native_outcome)===d.status?d.native_outcome as NativeDispatchOutcome:null;
   return {reservation_id:id,call_id:id,status:d.status,result:d.result,...(nativeOutcome?{native_outcome:nativeOutcome}:{})};
  },
  async cancelInflight(grant:P&{tool:string;policyDigest?:string;schemaDigest?:string;effect?:string;guard?:string},id:string,argsDigest:string){
   if(!readiness||!UUID.test(id)||!hex.test(argsDigest)||!grant.policyDigest||!hex.test(grant.policyDigest))return false;
   const row={name:grant.tool,policyDigest:grant.policyDigest,schemaDigest:grant.schemaDigest,effect:grant.effect,guard:grant.guard};
   if(!rowMatches(row))return false;
   const r=await admin.rpc('mcp_commander_tool_cancel_inflight',{p_reservation:id,p_user:grant.ownerId,p_session:grant.sessionId,p_device:grant.deviceId,p_grant:grant.grantId,p_client:grant.clientId,p_resource:grant.resource,p_tool:grant.tool,p_args_digest:argsDigest,p_policy_digest:grant.policyDigest});
   return !r.error&&r.data?.reservation_id===id&&r.data?.cancelled===true&&r.data?.status==='cancelled';
  },
  async projectResult(grant:P&{tool:string;policyDigest?:string;schemaDigest?:string;effect?:string;guard?:string},value:unknown){
   if(!readiness||!permitted(grant))return null;
   const row={name:grant.tool,policyDigest:grant.policyDigest,schemaDigest:grant.schemaDigest,effect:grant.effect,guard:grant.guard};
   if(!rowMatches(row))return null;
   const proof=await readiness.nativeProof(grant,row);
   if(!proof||proof.policyDigest!==row.policyDigest||proof.schemaDigest!==row.schemaDigest||proof.guard!==row.guard)return null;
   return readiness.projectResult(grant,row,value);
  }
 };
}

