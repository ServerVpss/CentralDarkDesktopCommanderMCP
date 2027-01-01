import type {SupabaseClient} from '@supabase/supabase-js';
import fs from 'node:fs';
import {isClientMetadataUrl,isRedirectUri} from './commander-oauth-client.js';
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
const names=new Set<string>(manifest.tools.filter((t:any)=>t.policy.remotePotential).map((t:any)=>t.name));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX=/^[0-9a-f]{64}$/,CH=/^[A-Za-z0-9_-]{43}$/;
type VerifiedConsent={ownerId:string;sessionId:string;upstreamClientId:string;deviceId:string;bindingMode:'lease'|'persistent';clientId:string;resource:string;scope:string;redirect:string};
type Policy={tool:string;authorized_roots:string[];constraints:Record<string,unknown>};
type Selected={duration:'lease'|'persistent';tools:string[]};
type Pending={consent_id:string;set_digest:string;decision:'pending'|'approved'|'denied';grant_id:string|null};
const validContext=(c:VerifiedConsent)=>[c.ownerId,c.sessionId,c.upstreamClientId,c.deviceId].every(v=>UUID.test(v))&&isClientMetadataUrl(c.clientId)&&isRedirectUri(c.redirect)&&c.resource==='https://mcp.centralldark.com/api/mcp'&&c.scope==='mcp.tools';
const object=(x:unknown)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
/** Server-side candidate only. Verify OAuth ticket/origin/cookie/CSRF + owner explicit choice before calling.
 * resolvePolicy must be authoritative, device-specific server policy (not browser-supplied roots/constraints).
 * Native toolset_preflight + toolset_confirm are separate, and never callable from the public broker.
 */
export function createToolsetConsentAdapter(admin:Pick<SupabaseClient,'rpc'>,resolvePolicy?:(c:VerifiedConsent,tool:string)=>Promise<Policy|null>){
 return {
  async prepare(c:VerifiedConsent,selection:Selected,consentId:string,codeDigest:string,challenge:string):Promise<Pending|null>{
   if(!validContext(c)||!resolvePolicy||!UUID.test(consentId)||!HEX.test(codeDigest)||!CH.test(challenge)||!['lease','persistent'].includes(selection.duration)||(selection.duration==='persistent'&&c.bindingMode!=='persistent')||!Array.isArray(selection.tools)||selection.tools.length<1||selection.tools.length>31||new Set(selection.tools).size!==selection.tools.length||selection.tools.some(n=>!names.has(n)))return null;
   // Only the selected capability names are supplied by browser. No extra fields.
   if(Object.keys(selection).some(k=>!['duration','tools'].includes(k)))return null;
   const policies:Policy[]=[];
   for(const name of [...selection.tools].sort()){
    const policy=await resolvePolicy(c,name);
    if(!policy||policy.tool!==name||!Array.isArray(policy.authorized_roots)||policy.authorized_roots.some(v=>typeof v!=='string')||!object(policy.constraints)||Object.keys(policy.constraints).length===0)return null;
    policies.push({tool:name,authorized_roots:[...policy.authorized_roots],constraints:structuredClone(policy.constraints)});
   }
   const r=await admin.rpc('mcp_commander_toolset_prepare',{p_user:c.ownerId,p_session:c.sessionId,p_upstream_client:c.upstreamClientId,p_device:c.deviceId,p_id:consentId,p_client:c.clientId,p_resource:c.resource,p_redirect:c.redirect,p_duration:selection.duration,p_code_digest:codeDigest,p_challenge:challenge,p_policies:policies});
   const d=r.data;
   if(r.error||!d||d.consent_id!==consentId||!HEX.test(d.set_digest)||!['pending','approved','denied'].includes(d.decision)||(d.decision==='approved'?d.grant_id!==consentId:d.grant_id!==null))return null;
   return {consent_id:consentId,set_digest:d.set_digest,decision:d.decision,grant_id:d.grant_id};
  },
  async status(c:VerifiedConsent,pending:Pending){
   if(!validContext(c)||!UUID.test(pending.consent_id)||!HEX.test(pending.set_digest))return null;
   const r=await admin.rpc('mcp_commander_toolset_status',{p_user:c.ownerId,p_session:c.sessionId,p_upstream_client:c.upstreamClientId,p_id:pending.consent_id,p_set_digest:pending.set_digest});
   const d=r.data;
   if(r.error||!d||!['pending','denied','expired','approved'].includes(d.decision))return null;
   if(d.decision!=='approved')return {decision:d.decision};
   // Broker may return its ORIGINAL authorization code only after fresh status approves this same grant.
   if(d.grant_id!==pending.consent_id||!Number.isFinite(Date.parse(d.code_expires_at))||Date.parse(d.code_expires_at)<=Date.now())return null;
   return {decision:'approved',grant_id:d.grant_id,code_expires_at:d.code_expires_at};
  }
 };
}

