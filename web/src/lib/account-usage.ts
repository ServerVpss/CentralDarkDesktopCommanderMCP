// Account-scoped display contract. No quota enforcement, billing, or raw call reads.
export const USAGE_PATH = '/device/account/usage';
export const METERING_PATH='/admin/commander/metering';
export const USAGE_TIMEZONE = 'America/Bahia';
export type MonthlyUsage = {month:string; calls:number; completed:number};
export type SimulationReference = {enabled:boolean;reference_calls:number;reference_rate_micros:number;currency:'USD'|'BRL';updated_at:string;version:number};
export type ComparisonMonth={month:string;calls:number;unclassified_failed:number};
export type UsageComparison={scope:'confirmed_returned_results';coverage:'confirmed_subset';timezone:'UTC';current_month:string;monthly_calls:number;monthly_unclassified_failed:number;history:ComparisonMonth[]};
export type UsageSnapshot = {
  ok:true; scope:'remote_tool_calls'; history_basis:'retained_records'; timezone:typeof USAGE_TIMEZONE;
  as_of:string; current_month:string; monthly_calls:number; monthly_completed:number;
  quota:{mode:'unlimited'|'unknown';limit:null}; history:MonthlyUsage[]; simulation:SimulationReference|null; comparison:UsageComparison|null;
};
export type UsageState = {
  owner:string|null; phase:'idle'|'loading'|'refreshing'|'ready'|'error'; data:UsageSnapshot|null;
};
const count = (v:unknown):v is number => Number.isSafeInteger(v) && (v as number)>=0;
const month = (v:unknown):v is string => typeof v==='string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(v) && !v.startsWith('0000');
const object = (v:unknown):v is Record<string,unknown> => v!==null && typeof v==='object' && !Array.isArray(v);
export function parseSimulation(raw:unknown):SimulationReference|null {
  if(!object(raw)||typeof raw.enabled!=='boolean'||!count(raw.reference_calls)||raw.reference_calls===0||raw.reference_calls>10000000||
    !count(raw.reference_rate_micros)||raw.reference_rate_micros>1000000000||(raw.currency!=='USD'&&raw.currency!=='BRL')||typeof raw.updated_at!=='string'||
    !Number.isFinite(Date.parse(raw.updated_at))||!count(raw.version)||raw.version===0||raw.version>2147483647)return null;
  return {enabled:raw.enabled,reference_calls:raw.reference_calls,reference_rate_micros:raw.reference_rate_micros,currency:raw.currency,updated_at:raw.updated_at,version:raw.version};
}
export type SimulationWrite={expected_version:number;enabled:boolean;reference_calls:number;reference_rate_micros:number;currency:'USD'|'BRL'};
export function parseAdminSimulation(raw:unknown):SimulationReference|null {
  if(!object(raw)||raw.ok!==true||!Object.hasOwn(raw,'simulation'))throw Error('INVALID_SIMULATION_RESPONSE');
  if(raw.simulation===null)return null;
  const config=parseSimulation(raw.simulation);
  if(!config)throw Error('INVALID_SIMULATION_RESPONSE');
  return config;
}
export function simulationMatches(config:SimulationReference|null,body:SimulationWrite){
  return !!config&&config.version===body.expected_version+1&&config.enabled===body.enabled&&config.reference_calls===body.reference_calls&&config.reference_rate_micros===body.reference_rate_micros&&config.currency===body.currency;
}
export async function saveSimulationOnce(body:SimulationWrite,write:(body:SimulationWrite)=>Promise<unknown>,read:()=>Promise<unknown>){
  const receipt=parseAdminSimulation(await write(body));
  if(!simulationMatches(receipt,body))throw Error('UNVERIFIED_SIMULATION_SAVE');
  const verified=parseAdminSimulation(await read());
  if(!simulationMatches(verified,body))throw Error('UNVERIFIED_SIMULATION_SAVE');
  return verified!;
}
function calendarParts(date:Date) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:USAGE_TIMEZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(p=>[p.type,p.value]));
}
export function parseComparison(raw:unknown,asOf:string):UsageComparison|null {
  if(!object(raw)||raw.scope!=='confirmed_returned_results'||raw.coverage!=='confirmed_subset'||raw.timezone!=='UTC'||
    !month(raw.current_month)||raw.current_month!==new Date(asOf).toISOString().slice(0,7)||
    !count(raw.monthly_calls)||!count(raw.monthly_unclassified_failed)||!Array.isArray(raw.history)||raw.history.length!==6)return null;
  const [year,m]=raw.current_month.split('-').map(Number);
  const end=year*12+m-1;const history:ComparisonMonth[]=[];
  for(let i=0;i<6;i++){
    const row=raw.history[i],n=end-5+i;
    const expected=String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0');
    if(!object(row)||row.month!==expected||!count(row.calls)||!count(row.unclassified_failed))return null;
    history.push({month:expected,calls:row.calls,unclassified_failed:row.unclassified_failed});
  }
  if(history[5].calls!==raw.monthly_calls||history[5].unclassified_failed!==raw.monthly_unclassified_failed)return null;
  return {scope:'confirmed_returned_results',coverage:'confirmed_subset',timezone:'UTC',current_month:raw.current_month,monthly_calls:raw.monthly_calls,monthly_unclassified_failed:raw.monthly_unclassified_failed,history};
}
export function parseUsage(raw:unknown):UsageSnapshot {
  const fail=()=>{throw new Error('INVALID_USAGE_RESPONSE');};
  if(!object(raw)||raw.ok!==true||raw.scope!=='remote_tool_calls'||raw.history_basis!=='retained_records'||raw.timezone!==USAGE_TIMEZONE||
    typeof raw.as_of!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw.as_of)||
    !Number.isFinite(Date.parse(raw.as_of))||!month(raw.current_month)||!count(raw.monthly_calls)||!count(raw.monthly_completed)||
    raw.monthly_completed>raw.monthly_calls||!object(raw.quota)||(raw.quota.mode!=='unlimited'&&raw.quota.mode!=='unknown')||raw.quota.limit!==null||
    !Array.isArray(raw.history)||raw.history.length!==6) return fail();
  const calendar=calendarParts(new Date(raw.as_of));
  if(raw.current_month!==calendar.year.padStart(4,'0')+'-'+calendar.month) return fail();
  const [year,m]=raw.current_month.split('-').map(Number);
  const end=year*12+m-1;
  const history:MonthlyUsage[]=[];
  for(let i=0;i<6;i++){
    const row=raw.history[i];
    const n=end-5+i;
    const expected=String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0');
    if(!object(row)||row.month!==expected||!count(row.calls)||!count(row.completed)||row.completed>row.calls)return fail();
    history.push({month:expected,calls:row.calls,completed:row.completed});
  }
  if(history[5].calls!==raw.monthly_calls||history[5].completed!==raw.monthly_completed)return fail();
  return {ok:true,scope:'remote_tool_calls',history_basis:'retained_records',timezone:USAGE_TIMEZONE,as_of:raw.as_of,current_month:raw.current_month,
    monthly_calls:raw.monthly_calls,monthly_completed:raw.monthly_completed,quota:{mode:raw.quota.mode as 'unlimited'|'unknown',limit:null},history,simulation:parseSimulation(raw.simulation),comparison:parseComparison(raw.comparison,raw.as_of)};
}
const names=['jan.','fev.','mar.','abr.','mai.','jun.','jul.','ago.','set.','out.','nov.','dez.'];
export function usageMonthLabel(key:string){if(!month(key))return '—';const [y,m]=key.split('-');return names[Number(m)-1]+'/'+y.slice(-2);}
export function usageMonthLongLabel(key:string){if(!month(key))return 'Mês desconhecido';const [y,m]=key.split('-');return new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-15T00:00:00Z'));}
export function usageBarHeight(calls:number,maximum:number){return count(calls)&&count(maximum)&&maximum>0&&calls<=maximum?100*calls/maximum:0;}
export function usageDailyAverage(snapshot:UsageSnapshot){const parts=calendarParts(new Date(snapshot.as_of));return snapshot.monthly_calls/Number(parts.day);}
// Runtime setting only. Missing/disabled config never creates a default.
export function referenceUsage(calls:unknown,config:SimulationReference|null){
  if(!count(calls)||!config?.enabled)return null;
  const numerator=BigInt(calls)*10000n, denominator=BigInt(config.reference_calls);
  const basis=(numerator+denominator/2n)/denominator;
  const percentText=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(basis/100n)+(basis%100n?','+String(basis%100n).padStart(2,'0'):'')+'%';
  return {micros:BigInt(calls)*BigInt(config.reference_rate_micros),percentText,barPercent:Math.min(100,100*(calls/config.reference_calls))};
}
export function formatCurrencyMicros(currency:'USD'|'BRL',micros:bigint|null){
  if(micros===null||micros<0n)return '—';
  const fraction=String(micros%1000000n).padStart(6,'0').replace(/0+$/,'').padEnd(3,'0');
  return (currency==='USD'?'US$ ':'R$ ')+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(micros/1000000n)+','+fraction;
}
export function parseReferenceCalls(input:string):number|null {
  if(!/^\d+$/.test(input.trim()))return null;
  const value=Number(input.trim());return count(value)&&value>0&&value<=10000000?value:null;
}
// Localized decimal input, integer micros; never floats or scientific notation.
export function parseRateMicros(input:string):number|null {
  const match=input.trim().match(/^(\d+)(?:[.,](\d{1,6}))?$/);
  if(!match)return null;
  const value=BigInt(match[1])*1000000n+BigInt((match[2]??'').padEnd(6,'0'));
  return value<=1000000000n?Number(value):null;
}
export function microsInput(value:number):string {
  if(!count(value))return '';
  return String(Math.floor(value/1000000))+','+String(value%1000000).padStart(6,'0').replace(/0+$/,'').padEnd(3,'0');
}
export const emptyUsageState=(owner:string|null):UsageState=>({owner,phase:owner?'loading':'idle',data:null});
type ReadUsage=(owner:string,signal:AbortSignal)=>Promise<unknown>;
// One owner/generation and at most one GET in flight for sidebar + Usage.
export function createUsageLoader(read:ReadUsage,publish:(state:UsageState)=>void,now=Date.now) {
  let owner:string|null=null,generation=0,state=emptyUsageState(null),lastStarted=-Infinity;
  let pending:{owner:string;generation:number;controller:AbortController;promise:Promise<void>}|null=null;
  function update(next:UsageState){state=next;publish(state);}
  function invalidate(){generation++;pending?.controller.abort();pending=null;owner=null;lastStarted=-Infinity;state=emptyUsageState(null);}
  function setOwner(next:string|null){
    if(next===owner)return;
    invalidate();owner=next;update(emptyUsageState(owner));
  }
  function refresh(force=false):Promise<void>{
    if(!owner)return Promise.resolve();
    if(pending?.owner===owner)return pending.promise;
    if(!force&&now()-lastStarted<3000)return Promise.resolve();
    const target=owner,epoch=++generation,controller=new AbortController();
    lastStarted=now();
    update({owner:target,phase:state.data?'refreshing':'loading',data:state.data});
    const promise=Promise.resolve().then(()=>{
      if(controller.signal.aborted)throw new Error('ABORTED');
      return read(target,controller.signal);
    }).then(raw=>{
      const data=parseUsage(raw);
      if(!controller.signal.aborted&&owner===target&&generation===epoch)update({owner:target,phase:'ready',data});
    }).catch(()=>{
      if(!controller.signal.aborted&&owner===target&&generation===epoch)update({owner:target,phase:'error',data:null});
    }).finally(()=>{if(pending?.generation===epoch)pending=null;});
    pending={owner:target,generation:epoch,controller,promise};
    return promise;
  }
  function refreshAfterMutation(){if(pending){generation++;pending.controller.abort();pending=null;}return refresh(true);}
  return {setOwner,refresh,refreshAfterMutation,invalidate,getState:()=>state};
}
