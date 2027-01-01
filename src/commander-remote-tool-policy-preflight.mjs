import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
const require=createRequire(import.meta.url);
const Ajv=require('ajv');
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
const ajv=new Ajv({strictSchema:true,strictTypes:false,strictNumbers:true,ownProperties:true,coerceTypes:false,useDefaults:false,removeAdditional:false});
ajv.addFormat('date-time', {type:'string', validate:s=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s))});
const catalogue=new Map(manifest.tools.map(t=>[t.name,{policy:t.policy,validate:ajv.compile(t.inputSchema)}]));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,160}$/.test(x);
const httpsClientId=x=>{try{const u=new URL(x);return typeof x==='string'&&x.length<=512&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&u.href===x;}catch{return false;}};
const deny=code=>({allowed:false,code});
// HTTP parser must independently enforce a bounded request body before JSON parsing.
const MAX_DEPTH=16, MAX_NODES=2048, MAX_STRING_CHARS=65536, MAX_BYTES=131072;
function canonical(x,depth=0,budget={nodes:0,bytes:0}){
 if(depth>MAX_DEPTH||++budget.nodes>MAX_NODES)throw new Error('ARG_LIMIT');
 if(typeof x==='string'){if(x.length>MAX_STRING_CHARS)throw new Error('ARG_LIMIT');budget.bytes+=Buffer.byteLength(x);if(budget.bytes>MAX_BYTES)throw new Error('ARG_LIMIT');}
 if(x===null||typeof x==='boolean'||typeof x==='string'||(typeof x==='number'&&Number.isFinite(x))) return JSON.stringify(x);
 if(Array.isArray(x)){if(x.length>MAX_NODES)throw new Error('ARG_LIMIT');return '['+x.map(v=>canonical(v,depth+1,budget)).join(',')+']';}
 if(!object(x)) throw new Error('INVALID_JSON');
 const keys=Object.keys(x); if(keys.length>MAX_NODES)throw new Error('ARG_LIMIT'); keys.sort();
 for(const k of keys){if(k.length>256)throw new Error('ARG_LIMIT'); budget.bytes+=Buffer.byteLength(k);if(budget.bytes>MAX_BYTES)throw new Error('ARG_LIMIT');}
 if(keys.some(k=>['__proto__','constructor','prototype','_meta','origin'].includes(k))) throw new Error('UNTRUSTED_AUTHORITY_FIELD');
 return '{'+keys.map(k=>JSON.stringify(k)+':'+canonical(x[k],depth+1,budget)).join(',')+'}';
}
const digest=x=>{const c=canonical(x);if(Buffer.byteLength(c)>MAX_BYTES)throw new Error('ARG_LIMIT');return createHash('sha256').update(c).digest('hex');};
const bindingFields=['actorId','clientId','deviceId','sessionId','callId','tool','argsHash','catalogueHash'];
const catalogueHash=createHash('sha256').update(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url))).digest('hex');
const matches=(p,b,now)=>object(p)&&bindingFields.every(k=>p[k]===b[k])&&Number.isFinite(p.expiresAt)&&p.expiresAt>now;
function extraValidation(tool,a){
 if('pid' in a&&(!Number.isSafeInteger(a.pid)||a.pid<=0))return false;
 if(tool==='edit_block'){
  const text=typeof a.old_string==='string'&&a.old_string.length>0&&typeof a.new_string==='string';
  const range=typeof a.range==='string'&&a.range.length>0&&a.content!==undefined&&a.content!==null&&a.content!=='';
  if(text===range)return false; // exactly one edit mode
 }
 if(tool==='write_pdf'&&typeof a.content==='string'&&a.content.trim().startsWith('['))return false; // use explicit validated operation array
 for(const n of ['timeout_ms','length','depth','maxResults','contextLines','expected_replacements'])if(n in a&&(!Number.isSafeInteger(a[n])||a[n]<0))return false;
 return true;
}
/**
 * TESTED GATE, NOT AN EXECUTOR. The authenticated identity and every verifier
 * must be supplied exclusively by the server, never deserialized from requests.
 * verifyConstraints must validate the named guard on the authoritative device
 * (canonical paths, DNS/SSRF, owned sessions/PIDs/searches, native command
 * policy, redaction, etc.). No such backend/device implementation is assumed.
 * reserveCall must atomic-CAS a durable call/approval reservation, binding all
 * fields, and return a fresh reservation; callback absence/failure denies.
 * Re-validate policy at agent claim/execution; this module is not that agent.
 */
export function createRemoteToolGate({verifyGrant,verifyConstraints,verifyApproval,reserveCall,allowedClientIds=[],clock=Date.now}={}){
 const trustedClients=new Set(Array.isArray(allowedClientIds)?allowedClientIds.filter(httpsClientId):[]);
 return async function evaluate(request,identity){
  try{
   if(!object(request)||Object.keys(request).some(k=>!['callId','tool','arguments'].includes(k))||!id(request.callId)||typeof request.tool!=='string'||!object(request.arguments))return deny('INVALID_REQUEST');
   if(!object(identity)||identity.authenticated!==true||['actorId','deviceId','sessionId'].some(k=>!id(identity[k]))||!trustedClients.has(identity.clientId))return deny('UNAUTHENTICATED');
   const entry=catalogue.get(request.tool);
   if(!entry)return deny('UNKNOWN_TOOL');
   const p=entry.policy;
   if(!p.remotePotential)return deny('REMOTE_TOOL_FORBIDDEN');
   const args=request.arguments;
   const argsHash=digest(args); // rejects client authority fields recursively
   if(!entry.validate(args)||!extraValidation(request.tool,args))return deny('INVALID_ARGUMENTS');
   const b=Object.freeze({actorId:identity.actorId,clientId:identity.clientId,deviceId:identity.deviceId,sessionId:identity.sessionId,callId:request.callId,tool:request.tool,argsHash,catalogueHash});
   const now=clock();
   if(!Number.isFinite(now)||typeof verifyGrant!=='function')return deny('GRANT_REQUIRED');
   const grant=await verifyGrant(b,p.capability);
   if(!matches(grant,b,now)||grant.granted!==true||grant.capability!==p.capability)return deny('GRANT_REQUIRED');
   if(typeof verifyConstraints!=='function')return deny('CONSTRAINTS_REQUIRED');
   const constraints=await verifyConstraints(b,p.guard,structuredClone(args));
   if(!matches(constraints,b,now)||constraints.verified!==true||constraints.guard!==p.guard)return deny('CONSTRAINTS_REQUIRED');
   let approvalId=null;
   if(p.effect!=='read'||p.approval==='approval'){
    if(typeof verifyApproval!=='function')return deny('APPROVAL_REQUIRED');
    const approval=await verifyApproval(b);
    if(!matches(approval,b,now)||approval.approved!==true||!id(approval.approvalId))return deny('APPROVAL_REQUIRED');
    approvalId=approval.approvalId;
   }
   if(typeof reserveCall!=='function')return deny('RESERVATION_REQUIRED');
   const reservation=await reserveCall(b,approvalId);
   if(!matches(reservation,b,clock())||reservation.status!=='reserved' || reservation.approvalId!==approvalId || !id(reservation.reservationId))return deny('REPLAY_OR_RESERVATION_DENIED');
   return {allowed:true,code:'POLICY_VERIFIED',binding:b,reservationId:reservation.reservationId};
  }catch{return deny('POLICY_VALIDATION_FAILED');}
 };
}


// Validation only: not a grant or dispatch decision. Exact reserve precedes native approval.
export function validateRemoteToolArgs(tool,args){
 try{
  const e=catalogue.get(tool);
  if(!e||!e.policy.remotePotential||!object(args))return false;
  digest(args);
  if(tool==='interact_with_window'&&((args.action==='click'&&Object.hasOwn(args,'value'))||(args.action==='set_value'&&typeof args.value!=='string')))return false;
  return e.validate(args)&&extraValidation(tool,args);
 }catch{return false;}
}


// Linux's exact native profiles are a subset of the canonical motor schema.
// They never replace the canonical schema digest, local guard or exact grant.
const linuxObject=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const safeInteger=(minimum=Number.MIN_SAFE_INTEGER,maximum=Number.MAX_SAFE_INTEGER)=>({type:'integer',minimum,maximum});
const localPath={type:'string',minLength:1,maxLength:65536,pattern:'^/[^\\u0000]*$'};
const text={type:'string',maxLength:65536};
const nonempty={...text,minLength:1};
const legacyLinux={
 read_file:linuxObject({path:{const:'/etc/hostname'},isUrl:{const:false},offset:{const:0},length:{const:1}},['path']),
 list_processes:linuxObject({}),
 start_process:linuxObject({command:{enum:['hostname','/usr/bin/hostname']},timeout_ms:safeInteger(1000,10000)},['command','timeout_ms']),
};
const nativeLinux={
 read_file:linuxObject({path:localPath,isUrl:{const:false},offset:safeInteger(),length:safeInteger(0)},['path']),
 write_file:linuxObject({path:localPath,content:text,mode:{enum:['rewrite','append']}},['path','content']),
 edit_block:linuxObject({file_path:localPath,old_string:nonempty,new_string:text,expected_replacements:safeInteger(1)},['file_path','old_string','new_string']),
 list_processes:linuxObject({}),
 start_process:linuxObject({command:nonempty,timeout_ms:safeInteger(1,30000),shell:nonempty,verbose_timing:{type:'boolean'}},['command','timeout_ms']),
};
const linuxProfiles=new Map([['linux-native-v1',legacyLinux],['linux-native-v2',nativeLinux],['linux-native-v3',nativeLinux]]);
const linuxValidators=new Map([...linuxProfiles].map(([profile,tools])=>[profile,new Map(Object.entries(tools).map(([tool,schema])=>[tool,ajv.compile(schema)]))]));
export function linuxNativeProfileSchema(tool,profile){
 const schemas=linuxProfiles.get(profile);
 return schemas&&Object.prototype.hasOwnProperty.call(schemas,tool)?structuredClone(schemas[tool]):null;
}
export function validateLinuxNativeToolArgs(tool,args,profile){
 try{
  const validate=linuxValidators.get(profile)?.get(tool);
  return !!validate&&validateRemoteToolArgs(tool,args)&&validate(args)&&
   !(profile!=='linux-native-v1'&&tool==='start_process'&&(args.shell==='node:local'||!args.command.trim()||args.command.includes('\u0000')||args.shell!==undefined&&(!args.shell.trim()||args.shell.includes('\u0000'))));
 }catch{return false;}
}
