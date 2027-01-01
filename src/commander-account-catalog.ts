import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { nativeOutcomeTerminal } from './commander-native-receipt.js';

type Owner = { sub: string; session_id: string };
type RecordValue = Record<string, unknown>;
const object = (value:unknown):value is RecordValue => !!value && typeof value==='object' && !Array.isArray(value);
const keys = (row:RecordValue,expected:readonly string[]) => Object.keys(row).length===expected.length && expected.every(key=>Object.prototype.hasOwnProperty.call(row,key));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const isDate=(value:unknown):value is string=>typeof value==='string'&&timestamp.test(value)&&Number.isFinite(Date.parse(value));
const member=<T extends string>(accepted:readonly T[],value:unknown):value is T=>typeof value==='string'&&accepted.includes(value as T);
function canonical(value:unknown):string {
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 const row=value as RecordValue;
 return '{'+Object.keys(row).sort().map(key=>JSON.stringify(key)+':'+canonical(row[key])).join(',')+'}';
}
// Same owner and definition digest as the existing exact native adapter. The
// portal projection is not an execution policy or an additional grant.
const manifest=JSON.parse(readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8')) as {
 tools:Array<{name:string;inputSchema:unknown;policy:{remotePotential:boolean;effect:string;guard:string}}>
};
const definitions=new Map(manifest.tools.filter(tool=>tool.policy.remotePotential).map(tool=>[
 tool.name,{effect:tool.policy.effect,guard:tool.policy.guard,
 schema_digest:createHash('sha256').update(canonical(tool.inputSchema)).digest('hex')}
]));
const presences=['online','offline','unknown'] as const;
const availability=['ready','not_granted','not_ready','unknown'] as const;
const verifications=['confirmed','failed','unknown','untested'] as const;
const statuses=['pending','executing','completed','failed','cancelled','timed_out','denied'] as const;
const failureClasses=['none','timeout','authorization','cancelled','unknown'] as const;
const rowKeys=['name','effect','guard','schema_digest','availability','verification','receipt_at','last_success_at','last_status','failure_class'] as const;
const deviceKeys=['device_id','device_name','presence','tools'] as const;
function projectTool(row:unknown,presence:string,asOf:number,includeTyped:boolean){
 if(!object(row)||(!keys(row,rowKeys)&&!keys(row,[...rowKeys,'last_outcome']))||typeof row.name!=='string')return null;
 const lastOutcome=Object.prototype.hasOwnProperty.call(row,'last_outcome')?row.last_outcome:null;
 if(lastOutcome!==null){const terminal=nativeOutcomeTerminal(lastOutcome);if(terminal===null||terminal!==row.last_status)return null;}
 if(lastOutcome==='unverified_result'&&row.verification==='confirmed')return null;
 const def=definitions.get(row.name);
 if(!def||row.effect!==def.effect||row.guard!==def.guard||row.schema_digest!==def.schema_digest||
    !member(availability,row.availability)||!member(verifications,row.verification)||
    !member(failureClasses,row.failure_class)||!(row.last_status===null||member(statuses,row.last_status)))return null;
 const validAt=(value:unknown)=>value===null||isDate(value)&&Date.parse(value)<=asOf;
 if(!validAt(row.receipt_at)||!validAt(row.last_success_at))return null;
 if(row.last_status!==null&&row.receipt_at===null)return null;
 if(row.availability==='ready'&&presence!=='online')return null;
 if(row.verification==='confirmed'&&(row.last_status!=='completed'||row.last_success_at===null||row.receipt_at!==row.last_success_at||row.failure_class!=='none'))return null;
 if(row.verification==='untested'&&(row.receipt_at!==null||row.last_success_at!==null||row.last_status!==null||row.failure_class!=='none'))return null;
 if(row.verification==='failed'&&row.last_status!=='failed')return null;
 if(row.last_status==='failed'&&row.failure_class!==(lastOutcome==='authorization_rejected'?'authorization':'unknown'))return null;
 if(row.last_status==='denied'&&(row.failure_class!=='authorization'||row.verification!=='unknown'))return null;
 if(row.last_status==='cancelled'&&row.failure_class!=='cancelled')return null;
 if(row.last_status==='timed_out'&&(row.failure_class!=='timeout'||row.verification==='confirmed'||row.verification==='failed'))return null;
 return {name:row.name,...def,availability:row.availability,verification:row.verification,
   receipt_at:row.receipt_at,last_success_at:row.last_success_at,last_status:row.last_status,failure_class:!includeTyped&&row.last_status==='failed'&&lastOutcome==='authorization_rejected'?'unknown':row.failure_class,
   ...(includeTyped?{last_outcome:lastOutcome}:{})};
}
/** Reject malformed/foreign/partial snapshots; no raw result, arguments,
 * grant IDs, session identifiers, policy payload or native data enters output. */
export function projectAccountCatalog(value:unknown,owner:Owner,includeTyped=false){
 if(!object(value)||!keys(value,['ok','user_id','session_id','as_of','devices'])||value.ok!==true||
    value.user_id!==owner.sub||value.session_id!==owner.session_id||!isDate(value.as_of)||
    !Array.isArray(value.devices)||value.devices.length>200||definitions.size!==31)return null;
 const asOf=Date.parse(value.as_of);
 const devices=[];
 const seen=new Set<string>();
 for(const device of value.devices){
  if(!object(device)||!keys(device,deviceKeys)||typeof device.device_id!=='string'||!uuid.test(device.device_id)||
     seen.has(device.device_id.toLowerCase())||typeof device.device_name!=='string'||device.device_name.length>160||
     !member(presences,device.presence)||!Array.isArray(device.tools)||device.tools.length!==definitions.size)return null;
  const rows=new Map<string,NonNullable<ReturnType<typeof projectTool>>>();
  for(const raw of device.tools){
   const row=projectTool(raw,device.presence,asOf,includeTyped);
   if(!row||rows.has(row.name))return null;
   rows.set(row.name,row);
  }
  seen.add(device.device_id.toLowerCase());
  devices.push({device_id:device.device_id,device_name:device.device_name,presence:device.presence,
   tools:[...definitions.keys()].map(name=>rows.get(name)!)});
 }
 return {ok:true,as_of:new Date(asOf).toISOString(),devices};
}
