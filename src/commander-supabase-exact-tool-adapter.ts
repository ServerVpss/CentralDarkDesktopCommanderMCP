import type {SupabaseClient} from '@supabase/supabase-js';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
type P={ownerId:string;sessionId:string;clientId:string;deviceId:string;grantId:string;resource:string;scopes:string[];expiresAt:number};
type ExactRow={name:string;policyDigest:string;schemaDigest:string;effect:string;guard:string};
type ConfirmedNative={policyDigest:string;schemaDigest:string;guard:string};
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
const permitted=(p:P)=>p.resource==='https://mcp.centralldark.com/api/mcp'&&p.clientId==='https://chatgpt.com/oauth/client.json'&&p.scopes.length===1&&p.scopes[0]==='mcp.tools'&&Number.isSafeInteger(p.expiresAt)&&p.expiresAt>Date.now();
export function createSupabaseExactToolAdapter(admin:Pick<SupabaseClient,'rpc'>,readiness?:Readiness){
 // No readiness means no new catalogue or result. Existing legacy adapter is separate.
 async function exactAuthority(token:string,p:P,tool:string){
  if(!readiness||!permitted(p)||!definitions.has(tool))return null;
  const r=await admin.rpc('mcp_commander_tool_list',{p_access_digest:hash(token)});
  if(r.error||!Array.isArray(r.data)||r.data.length>24)return null;
  const matches=r.data.filter((x:any)=>x?.name===tool);
  if(matches.length!==1||!rowMatches(matches[0]))return null;
  const row:ExactRow=matches[0];
  const proof=await readiness.nativeProof(p,row);
  if(!proof||proof.policyDigest!==row.policyDigest||proof.schemaDigest!==row.schemaDigest||proof.guard!==row.guard)return null;
  return {...p,tool,scope:'mcp.tools',active:true as const,policyDigest:row.policyDigest,schemaDigest:row.schemaDigest,effect:row.effect,guard:row.guard};
 }
 return {
  exactAuthority,
  async reserve(accessDigest:string,tool:string,args:unknown,key:string,deadline:string){
   if(!readiness||!hex.test(accessDigest)||!hex.test(key)||!definitions.has(tool))return null;
   const r=await admin.rpc('mcp_commander_tool_reserve',{p_access_digest:accessDigest,p_tool:tool,p_args:args,p_request_key:key,p_deadline:deadline});
   const d=r.data;
   return !r.error&&d&&UUID.test(d.reservation_id)&&hex.test(d.args_digest)&&['pending','approved','denied'].includes(d.decision)&&(d.call_id===null||d.call_id===undefined||d.call_id===d.reservation_id)?{reservation_id:d.reservation_id,decision:d.decision,call_id:d.call_id}:null;
  },
  async result(accessDigest:string,id:string){
   if(!readiness||!hex.test(accessDigest)||!UUID.test(id))return null;
   const r=await admin.rpc('mcp_commander_tool_result',{p_access_digest:accessDigest,p_reservation:id});
   const d=r.data;
   if(r.error||!d||d.reservation_id!==id)return null;
   if(['pending','approved','denied'].includes(d.decision)&&!d.call_id)return {reservation_id:id,decision:d.decision};
   if(d.call_id!==id||!['pending','executing','completed','failed','cancelled','timeout'].includes(d.status))return null;
   return {reservation_id:id,call_id:id,status:d.status,result:d.result};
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

