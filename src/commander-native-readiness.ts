import type {SupabaseClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {crc32,inflateSync} from 'node:zlib';
import {projectProcesses} from './mcp-public-transport.js';
import {linuxNativeProfileSchema,type LinuxNativeProfile,type LinuxPersistentScope} from './commander-remote-tool-policy-preflight.mjs';
import {isClientMetadataUrl} from './commander-oauth-client.js';

const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const RESOURCE='https://mcp.centralldark.com/api/mcp';
function object(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x);}
function canonical(x:any):string {if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
const hash=(x:string)=>createHash('sha256').update(x).digest('hex');
const manifest=JSON.parse(readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
const defs=new Map<string,{schemaDigest:string;guard:string;effect:string}>(manifest.tools.filter((t:any)=>t.policy.remotePotential).map((t:any)=>[t.name,{schemaDigest:hash(canonical(t.inputSchema)),guard:t.policy.guard,effect:t.policy.effect}]));
const visualTools=new Set(['list_monitors','list_windows','get_window_state','capture_window']);
const visualEffects=new Set(['set_halo_state','move_agent_cursor','interact_with_window']);
// A new consent may carry continuous file capabilities, never an old grant upgrade.
const persistentFileTools=new Set(['create_directory','write_file','edit_block','move_file']);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const windowReference=(v:unknown):v is string=>typeof v==='string'&&v.length<=2048&&/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(v);
/** Parent re-encodes only decoded pixels. Require that exact PNG envelope:
 * bounded dimensions, CRC-verified IHDR/IDAT/IEND only, no metadata or trailing bytes. */
function validNativePng(raw:Buffer,width:number,height:number):boolean{
 const channels:Record<number,number>={0:1,2:3,4:2,6:4};
 if(raw.length<45||raw[24]!==8||!channels[raw[25]]||raw[26]!==0||raw[27]!==0||raw[28]!==0)return false;
 const chunks:Buffer[]=[];let offset=8,seenHeader=false,seenEnd=false;
 while(offset+12<=raw.length){
  const size=raw.readUInt32BE(offset),end=offset+12+size;
  if(end>raw.length)return false;
  const type=raw.toString('ascii',offset+4,offset+8);
  if(crc32(raw.subarray(offset+4,end-4))!==raw.readUInt32BE(end-4))return false;
  if(type==='IHDR'){if(seenHeader||offset!==8||size!==13)return false;seenHeader=true;}
  else if(type==='IDAT'){if(!seenHeader||seenEnd||size===0)return false;chunks.push(raw.subarray(offset+8,end-4));}
  else if(type==='IEND'){if(!seenHeader||chunks.length===0||size!==0||end!==raw.length)return false;seenEnd=true;}
  else return false;
  offset=end;if(seenEnd)break;
 }
 if(!seenEnd||offset!==raw.length)return false;
 const stride=width*channels[raw[25]]+1,expected=stride*height;
 try{const decoded=inflateSync(Buffer.concat(chunks),{maxOutputLength:expected});if(decoded.length!==expected)return false;for(let o=0;o<expected;o+=stride)if(decoded[o]>4)return false;return true;}catch{return false;}
}

type Context={ownerId:string;deviceId:string;sessionId:string};
type Principal=Context&{grantId:string;clientId:string;resource:string;scopes:string[];expiresAt:number};
type Row={name:string;policyDigest:string;schemaDigest:string;guard:string;effect:string};
type Policy={tool:string;authorized_roots:string[];constraints:Record<string,unknown>;linuxProfile?:LinuxNativeProfile;persistentScope?:LinuxPersistentScope};
type Snapshot={policies:Map<string,Policy>;proofs:unknown[]};
const linuxTools = new Set(['read_file','list_processes','start_process']);
const linuxV2Tools = new Set(['read_file','write_file','edit_block','list_processes','start_process']);
const scopedFileEffects=new Set(['write_file','edit_block']);
const exactKeys=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const confinedRoot=(v:unknown):v is string=>typeof v==='string'&&v.length>1&&v.length<=1024&&v[0]==='/'&&
 !/[\\<>|?*\x00-\x1f\x7f]/.test(v)&&v.slice(1).split('/').every(s=>s!==''&&s!=='.'&&s!=='..');
function persistentScope(tool:string,v:unknown,baseDigest:string):LinuxPersistentScope|null {
 if(!object(v)||!exactKeys(v,['authorized_roots','constraints'])||!Array.isArray(v.authorized_roots)||!object(v.constraints)||
  !exactKeys(v.constraints,['access_boundary','native_policy_digest','confirmation_mode','scope_digest']))return null;
 const c=v.constraints,roots=v.authorized_roots;
 if(c.confirmation_mode!=='persistent_scoped_effect_v1'||typeof c.native_policy_digest!=='string'||!HEX.test(c.native_policy_digest)||c.native_policy_digest===baseDigest||
   typeof c.scope_digest!=='string'||!HEX.test(c.scope_digest))return null;
 if(scopedFileEffects.has(tool)){
  if(c.access_boundary!=='confined_roots'||roots.length<1||roots.length>8||!roots.every(confinedRoot)||new Set(roots).size!==roots.length)return null;
 }else if(tool==='start_process'){
  if(c.access_boundary!=='native_local_machine'||roots.length!==0)return null;
 }else return null;
 return {authorized_roots:[...roots],constraints:{access_boundary:c.access_boundary as LinuxPersistentScope['constraints']['access_boundary'],
 native_policy_digest:c.native_policy_digest,confirmation_mode:'persistent_scoped_effect_v1',scope_digest:c.scope_digest}};
}

export function linuxHeadlessSnapshot(caps:unknown, sessionId:string, releasePin?:string):Snapshot|null {
 if(!releasePin||!HEX.test(releasePin)||!UUID.test(sessionId)||!object(caps)||
  caps.runtime!=='node-linux-headless'||caps.motor_handshake_verified!==true||
  caps.tools_list_verified!==true||caps.queue_consumer_ready!==true) return null;
 const native=caps.exact_native;
 if(!object(native)||native.protocol!=='centraldark-native-tools-v1'||native.channel_verified!==true||
    native.motor_manifest_sha256!==releasePin||native.native_session_id!==sessionId||
    typeof native.motor_incarnation!=='string'||!UUID.test(native.motor_incarnation)||
    !Array.isArray(native.policies)||!Array.isArray(native.proofs)) return null;
 const profile:LinuxNativeProfile=native.policy_profile===undefined?'linux-native-v1':native.policy_profile==='linux-native-v3'?'linux-native-v3':'linux-native-v2';
 if(native.policy_profile!==undefined&&native.policy_profile!=='linux-native-v2'&&native.policy_profile!=='linux-native-v3')return null;
 const allowed=profile==='linux-native-v1'?linuxTools:linuxV2Tools;
 if(profile==='linux-native-v1'?native.policies.length!==allowed.size||native.proofs.length>24:
  native.policies.length<1||native.policies.length>allowed.size||native.proofs.length>40)return null;
 const policies=new Map<string,Policy>();
 for(const p of native.policies){
  if(!object(p)||typeof p.tool!=='string'||!allowed.has(p.tool)||!linuxNativeProfileSchema(p.tool,profile)||policies.has(p.tool)||
    !Array.isArray(p.authorized_roots)||p.authorized_roots.length!==0||!object(p.constraints)||
    Object.keys(p.constraints).length!==2||p.constraints.access_boundary!=='native_local_machine'||
    typeof p.constraints.native_policy_digest!=='string'||!HEX.test(p.constraints.native_policy_digest)) return null;
  const def=defs.get(p.tool);
  if(!def||p.schema_digest!==def.schemaDigest||p.guard!==def.guard)return null;
  const advertised=Object.prototype.hasOwnProperty.call(p,'persistent_scope');
  const scoped=advertised&&profile==='linux-native-v3'?persistentScope(p.tool,p.persistent_scope,p.constraints.native_policy_digest):null;
  if(advertised&&!scoped)return null;
  policies.set(p.tool,{tool:p.tool,authorized_roots:[],linuxProfile:profile,
    constraints:{access_boundary:'native_local_machine',native_policy_digest:p.constraints.native_policy_digest},...(scoped?{persistentScope:scoped}:{})});
 }
 return {policies,proofs:native.proofs};
}

/** One verified installed motor release and one paired native channel. This is
 * not a new policy owner: it reads the existing device heartbeat and exact grant
 * digest. Never enable from the public caller, browser, or a static tool list. */
export function createNativeReadiness(admin:Pick<SupabaseClient,'from'|'rpc'>,releasePin:string,now=Date.now,headlessPin?:string){
 if(!HEX.test(releasePin)&&(!headlessPin||!HEX.test(headlessPin)))return undefined;
 // Approved Windows native-core-v1 release; same exact authorization contract, without optional PDF writing.
 const corePin='8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35';
 const effectPin='90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e';
 const visualPin='f3b90cc1e2a73dd8029c8c4e9322ffca6fa6a404a5c4be1265b3bf4d54ea03ba',legacyPin='bd500c9619d2a0bd032981dbcac2b6efbfb744d177dd75d7edc9fa3dc3e81e2f';
 const approvedWindowsPins=[legacyPin,visualPin,effectPin,corePin];
 const acceptedWindowsPins=approvedWindowsPins.slice(0,approvedWindowsPins.indexOf(releasePin)+1);
 async function snapshot(c:Context):Promise<Snapshot|null>{
  if(!UUID.test(c.ownerId)||!UUID.test(c.deviceId)||!UUID.test(c.sessionId))return null;
  const columns='id,user_id,bound_session_id,status,last_seen,revoked_at,capabilities';
  const r=await admin.from('mcp_devices').select(columns).eq('id',c.deviceId).eq('user_id',c.ownerId).eq('status','online').is('revoked_at',null).maybeSingle();
  const d=r.data;if(r.error||!d||d.id!==c.deviceId||d.user_id!==c.ownerId||d.status!=='online'||d.revoked_at!==null)return null;
  const seen=Date.parse(d.last_seen),caps=d.capabilities;
  if(!Number.isFinite(seen)||seen>now()||now()-seen>=90000||!object(caps))return null;
  if(headlessPin){
   const executor=await admin.rpc('mcp_commander_device_executor_kind',{p_user:c.ownerId,p_device:c.deviceId});
   if(executor.error)return null;
   if(executor.data==='linux-headless')return linuxHeadlessSnapshot(caps,d.bound_session_id,headlessPin);
  }
  if(caps.runtime!=='tauri-rust'||caps.motor_handshake_verified!==true||caps.tools_list_verified!==true||caps.queue_consumer_ready!==true)return null;
  const native=caps.exact_native;
  if(!object(native)||native.protocol!=='centraldark-native-tools-v1'||(typeof native.motor_manifest_sha256!=='string'||!acceptedWindowsPins.includes(native.motor_manifest_sha256))||native.channel_verified!==true||typeof native.motor_incarnation!=='string'||!UUID.test(native.motor_incarnation)||native.native_session_id!==d.bound_session_id||!Array.isArray(native.policies)||native.policies.length<1||native.policies.length>(native.motor_manifest_sha256===corePin?30:native.motor_manifest_sha256===effectPin?31:native.motor_manifest_sha256===visualPin?28:24)||!Array.isArray(native.proofs)||native.proofs.length>(native.motor_manifest_sha256===corePin?240:native.motor_manifest_sha256===effectPin?248:native.motor_manifest_sha256===visualPin?224:192))return null;
  const policies=new Map<string,Policy>();
  for(const p of native.policies){if(!object(p)||typeof p.tool!=='string'||policies.has(p.tool)||!Array.isArray(p.authorized_roots)||!object(p.constraints))return null;
   if(native.motor_manifest_sha256===corePin&&p.tool==='write_pdf')return null;
   if(visualTools.has(p.tool)&&![visualPin,effectPin,corePin].includes(native.motor_manifest_sha256))return null;
   if(visualEffects.has(p.tool)&&![effectPin,corePin].includes(native.motor_manifest_sha256))return null;
   const def=defs.get(p.tool);if(!def||p.schema_digest!==def.schemaDigest||p.guard!==def.guard)return null;
   // At present only the explicit native-machine boundary is proved. No claim of
   // a filesystem sandbox. Native config/policy hash must be validated again locally.
   const signal=p.tool==='set_halo_state'||p.tool==='move_agent_cursor';
   const keys=signal?['access_boundary','native_policy_digest','confirmation_mode']:['access_boundary','native_policy_digest'];
   if(p.authorized_roots.length!==0||p.constraints.access_boundary!=='native_local_machine'||typeof p.constraints.native_policy_digest!=='string'||!HEX.test(p.constraints.native_policy_digest)||Object.keys(p.constraints).some(k=>!keys.includes(k))||(signal&&p.constraints.confirmation_mode!=='persistent_signal_v1'))return null;
   const fileMode=p.persistent_file_mode;
   if(fileMode!==undefined&&(fileMode!=='persistent_native_file_v1'||native.motor_manifest_sha256!==corePin||!persistentFileTools.has(p.tool)||def.effect!=='write'||signal))return null;
   policies.set(p.tool,{tool:p.tool,authorized_roots:[],constraints:{access_boundary:'native_local_machine',native_policy_digest:p.constraints.native_policy_digest,...(signal?{confirmation_mode:'persistent_signal_v1'}:fileMode?{confirmation_mode:'persistent_native_file_v1'}:{})}});
  }
  return {policies,proofs:native.proofs};
 }
 async function nativeProof(p:Principal,row:Row){
  if(!isClientMetadataUrl(p.clientId)||p.resource!==RESOURCE||!Array.isArray(p.scopes)||p.scopes.length!==1||p.scopes[0]!=='mcp.tools'||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now()||!UUID.test(p.grantId))return null;
  const snap=await snapshot(p);if(!snap||!snap.policies.has(row.name)||!HEX.test(row.policyDigest))return null;
  const def=defs.get(row.name);if(!def||def.schemaDigest!==row.schemaDigest||def.guard!==row.guard||def.effect!==row.effect)return null;
  const current=snap.policies.get(row.name)!;
  const matches=snap.proofs.filter(x=>object(x)&&x.grant_id===p.grantId&&x.tool===row.name&&x.policy_digest===row.policyDigest&&x.schema_digest===row.schemaDigest&&x.guard===row.guard&&
   (x.native_policy_digest===current.constraints.native_policy_digest||(current.linuxProfile==='linux-native-v3'&&current.persistentScope!==undefined&&x.native_policy_digest===current.persistentScope.constraints.native_policy_digest)));
  const linuxProfile=current.linuxProfile;
  return matches.length===1?{policyDigest:row.policyDigest,schemaDigest:row.schemaDigest,guard:row.guard,...(linuxProfile?{linuxProfile}:{})}:null;
 }
 return {exactToolsets:{async resolvePolicySet(c:Context){const s=await snapshot(c);return s?[...s.policies.values()]:null;}},exactReadiness:{nativeProof,async projectResult(p:Principal,row:Row,value:unknown){
  if(!await nativeProof(p,row)||!object(value)||value.isError===true)return null;
  if(row.name==='list_processes')return projectProcesses(value);
  if(row.name==='capture_window'){
   if(!Array.isArray(value.content)||value.content.length!==1)return null;
   const item=value.content[0];
   if(!object(item)||Object.keys(item).length!==3||item.type!=='image'||item.mimeType!=='image/png'||typeof item.data!=='string'||item.data.length<1||item.data.length>510000)return null;
   try{const raw=Buffer.from(item.data,'base64');if(raw.toString('base64')!==item.data||raw.length<33||raw.length>382500||!raw.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||raw.readUInt32BE(8)!==13||raw.toString('ascii',12,16)!=='IHDR')return null;
    const width=raw.readUInt32BE(16),height=raw.readUInt32BE(20);if(!integer(width,1,960)||!integer(height,1,960)||!validNativePng(raw,width,height))return null;
    // This internal projection is consumed by the exact public transport,
    // which publishes only a typed MCP image block and a separate safe receipt.
    return {image:{type:'image',mimeType:'image/png',data:item.data},result:{mime_type:'image/png',width,height,bytes:raw.length}};
   }catch{return null;}
  }

  if(!Array.isArray(value.content)||value.content.length<1||value.content.length>16)return null;
  const content:Array<{type:'text';text:string}>=[];let bytes=0;
  for(const item of value.content){if(!object(item)||item.type!=='text'||typeof item.text!=='string'||(bytes+=Buffer.byteLength(item.text))>524288)return null;content.push({type:'text',text:item.text});}
  if(row.name==='get_config'){try{if(content.length!==1)return null;const safe:unknown=JSON.parse(content[0].text);if(!object(safe)||Object.entries(safe).some(([k,v])=>!['fileReadLineLimit','fileWriteLineLimit'].includes(k)||typeof v!=='number'||!Number.isSafeInteger(v)||v<=0))return null;return safe;}catch{return null;}}
  if(row.name==='list_monitors'){try{
   if(content.length!==1)return null;const safe:unknown=JSON.parse(content[0].text);
   if(!object(safe)||Object.keys(safe).length!==1||!Array.isArray(safe.monitors)||safe.monitors.length<1||safe.monitors.length>99)return null;
   const ids=new Set<number>();let primary=0;const monitors=[];
   const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
   for(const m of safe.monitors){if(!object(m)||Object.keys(m).length!==6||!integer(m.display_id,1,99)||ids.has(m.display_id)||typeof m.primary!=='boolean'||!integer(m.x,-2147483648,2147483647)||!integer(m.y,-2147483648,2147483647)||!integer(m.width,1,4294967295)||!integer(m.height,1,4294967295))return null;
    ids.add(m.display_id);if(m.primary)primary++;monitors.push({display_id:m.display_id,primary:m.primary,x:m.x,y:m.y,width:m.width,height:m.height});}
   if(primary!==1)return null;return {monitors:monitors.sort((a,b)=>a.display_id-b.display_id)};
  }catch{return null;}}
  if(row.name==='list_windows'){try{
   if(content.length!==1)return null;const safe:unknown=JSON.parse(content[0].text);
   if(!object(safe)||Object.keys(safe).length!==1||!Array.isArray(safe.windows)||safe.windows.length>256)return null;
   const ids=new Set<string>(),windows=[];
   for(const w of safe.windows){if(!object(w)||Object.keys(w).length!==9||!integer(w.display_id,1,99)||!integer(w.pid,1,4294967295)||typeof w.hwnd!=='string'||!/^([1-9][0-9]{0,19})$/.test(w.hwnd)||BigInt(w.hwnd)>18446744073709551615n||typeof w.foreground!=='boolean'||!integer(w.x,-2147483648,2147483647)||!integer(w.y,-2147483648,2147483647)||!integer(w.width,1,4294967295)||!integer(w.height,1,4294967295)||!windowReference(w.window_token))return null;
    const id=w.pid+':'+w.hwnd;if(ids.has(id))return null;ids.add(id);
    windows.push({display_id:w.display_id,pid:w.pid,hwnd:w.hwnd,foreground:w.foreground,x:w.x,y:w.y,width:w.width,height:w.height,window_token:w.window_token});}
   return {windows};
  }catch{return null;}}
  if(row.name==='get_window_state'){try{
   if(content.length!==1)return null;const safe:unknown=JSON.parse(content[0].text);
   if(!object(safe)||Object.keys(safe).length!==4||typeof safe.snapshot_id!=='string'||safe.snapshot_id.length<1||safe.snapshot_id.length>512||typeof safe.elements_complete!=='boolean'||!integer(safe.total_element_count,0,1000000)||!Array.isArray(safe.elements)||safe.elements.length>128||safe.total_element_count<safe.elements.length)return null;
   const indices=new Set<number>(),elements=[];
   for(const e of safe.elements){if(!object(e)||Object.keys(e).some(k=>!['element_index','role','label','enabled','element_token','frame'].includes(k))||!integer(e.element_index,0,1000000)||indices.has(e.element_index)||typeof e.role!=='string'||e.role.length<1||e.role.length>128||typeof e.label!=='string'||e.label.length>1024||typeof e.enabled!=='boolean')return null;
    if(e.role.toLowerCase().includes('password')&&(e.label!==''||e.element_token!==undefined||e.frame!==undefined))return null;
    const element:Record<string,unknown>={element_index:e.element_index,role:e.role,label:e.label,enabled:e.enabled};indices.add(e.element_index);
    if(e.element_token!==undefined){if(typeof e.element_token!=='string'||e.element_token.length<1||e.element_token.length>4096)return null;element.element_token=e.element_token;}
    if(e.frame!==undefined){const frame=e.frame;if(!object(frame)||Object.keys(frame).length!==4||!['x','y','w','h'].every(k=>{const n=frame[k];return typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=100000;}))return null;element.frame={x:frame.x,y:frame.y,w:frame.w,h:frame.h};}
    elements.push(element);}
   return {snapshot_id:safe.snapshot_id,elements_complete:safe.elements_complete,total_element_count:safe.total_element_count,elements};
  }catch{return null;}}

  if(visualEffects.has(row.name)){try{
   if(content.length!==1||!object(value.content[0])||Object.keys(value.content[0]).length!==2)return null;
   const safe:unknown=JSON.parse(content[0].text);
   if(!object(safe)||Object.keys(safe).length!==2||typeof safe.verified!=='boolean'||typeof safe.state!=='string')return null;
   if(safe.verified===false)return safe.state==='unverifiable'?{verified:false,state:'unverifiable'}:null;
   const allowed=row.name==='set_halo_state'?['working','idle']:row.name==='move_agent_cursor'?['positioned']:['clicked','value_set'];
   if(!allowed.includes(safe.state))return null;
   return {verified:true,state:safe.state};
  }catch{return null;}}
  // Data is the explicitly authorized operation's projected text, never an
  // unbounded/raw response envelope, process diagnostic, or server credential.
  return {content};
 }}};
}
