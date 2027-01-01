import test from 'node:test';
import assert from 'node:assert/strict';
import {parseUsage,usageMonthLabel,usageMonthLongLabel,usageBarHeight,usageDailyAverage,referenceUsage,formatCurrencyMicros,parseSimulation,parseReferenceCalls,parseRateMicros,microsInput,createUsageLoader,parseAdminSimulation,saveSimulationOnce} from '../src/lib/account-usage.ts';
function snapshot(calls=9,completed=7,limit='unlimited'){
  return {ok:true,scope:'remote_tool_calls',history_basis:'retained_records',timezone:'America/Bahia',as_of:'2027-01-01T04:30:00Z',current_month:'2027-01',monthly_calls:calls,monthly_completed:completed,quota:{mode:limit,limit:null},comparison:{scope:'confirmed_returned_results',coverage:'confirmed_subset',timezone:'UTC',current_month:'2027-01',monthly_calls:57,monthly_unclassified_failed:0,history:[{month:'2026-08',calls:0,unclassified_failed:0},{month:'2026-09',calls:0,unclassified_failed:0},{month:'2026-10',calls:0,unclassified_failed:0},{month:'2026-11',calls:0,unclassified_failed:0},{month:'2026-12',calls:49,unclassified_failed:3},{month:'2027-01',calls:57,unclassified_failed:0}]},simulation:{enabled:true,reference_calls:10000,reference_rate_micros:2000,currency:'USD',updated_at:'2027-01-01T04:00:00Z',version:1},history:[
    {month:'2026-08',calls:0,completed:0},{month:'2026-09',calls:0,completed:0},{month:'2026-10',calls:2,completed:1},{month:'2026-11',calls:4,completed:4},{month:'2026-12',calls:156,completed:140},{month:'2027-01',calls,completed}]};
}
test('exact six Bahia months, confirmed zeros, counts and quota distinct',()=>{
 const data=parseUsage(snapshot());assert.equal(data.monthly_calls,9);assert.equal(data.history[4].calls,156);assert.equal(data.history[0].calls,0);assert.equal(data.quota.mode,'unlimited');
 assert.equal(parseUsage(snapshot(0,0,'unknown')).quota.mode,'unknown');assert.equal(usageMonthLabel('2027-01'),'jan./27');assert.match(usageMonthLongLabel('2027-01'),/janeiro.*2027/);assert.equal(usageBarHeight(0,0),0);assert.equal(usageBarHeight(156,156),100);
});
test('Bahia boundary does not turn Jan UTC into Jan local',()=>{
 const raw=snapshot(156,140);raw.as_of='2027-01-01T00:30:00Z';raw.current_month='2026-12';raw.history=[{month:'2026-07',calls:0,completed:0},...raw.history.slice(0,5)];
 const data=parseUsage(raw);assert.equal(data.current_month,'2026-12');assert.equal(usageDailyAverage(data),156/31);
 assert.throws(()=>parseUsage({...snapshot(),as_of:'2027-01-01T00:30:00Z'}),/INVALID_USAGE_RESPONSE/);
});
test('reject malformed aggregate and fake quota without guessing zero',()=>{
 for(const value of [{...snapshot(),timezone:'UTC'},{...snapshot(),scope:'all_calls'},{...snapshot(),history_basis:'lifetime'},{...snapshot(),monthly_calls:10},{...snapshot(),monthly_completed:11},{...snapshot(),quota:{mode:'limited',limit:1000}},{...snapshot(),quota:{mode:['unlimited'],limit:null}},{...snapshot(),quota:{mode:'unlimited',limit:1000}},{...snapshot(),history:snapshot().history.slice(1)},{...snapshot(),history:snapshot().history.map((r,i)=>i===3?{...r,month:'2026-10'}:r)},{...snapshot(),monthly_calls:NaN}])assert.throws(()=>parseUsage(value),/INVALID_USAGE_RESPONSE/);
});
test('runtime-only USD simulation, integer micros and unclamped percent text',()=>{
 const config=parseUsage(snapshot()).simulation!;
 assert.equal(referenceUsage(9,null),null);const r=referenceUsage(9,config)!;assert.equal(r.micros,18000n);assert.equal(r.percentText,'0,09%');assert.equal(r.barPercent,0.09);assert.equal(formatCurrencyMicros('USD',r.micros),'US$ 0,018');
 assert.equal(referenceUsage(10000,config)!.percentText,'100%');assert.equal(formatCurrencyMicros('USD',referenceUsage(10000,config)!.micros),'US$ 20,000');
 assert.equal(referenceUsage(15001,config)!.percentText,'150,01%');assert.equal(referenceUsage(15001,config)!.barPercent,100);assert.equal(formatCurrencyMicros('USD',referenceUsage(0,config)!.micros),'US$ 0,000');
 const different={...config,reference_calls:500,reference_rate_micros:123456};assert.equal(referenceUsage(9,different)!.percentText,'1,80%');assert.equal(referenceUsage(9,different)!.micros,1111104n);assert.equal(formatCurrencyMicros('USD',1111104n),'US$ 1,111104');
 assert.equal(referenceUsage(9,{...config,enabled:false}),null);assert.equal(parseUsage({...snapshot(),simulation:undefined}).simulation,null);assert.equal(parseUsage({...snapshot(),simulation:{...config,currency:'BRL'}}).monthly_calls,9);assert.equal(parseUsage({...snapshot(),simulation:{...config,currency:'EUR'}}).simulation,null);assert.equal(formatCurrencyMicros('BRL',18000n),'R$ 0,018');
});
test('admin inputs parse exact decimals and reject malformed fields',()=>{
 assert.equal(parseReferenceCalls('10000'),10000);for(const v of ['0','-1','1.000','1e4','1,5','10000001',''])assert.equal(parseReferenceCalls(v),null);
 assert.equal(parseRateMicros('0,002'),2000);assert.equal(parseRateMicros('0.000001'),1);assert.equal(parseRateMicros('2'),2000000);assert.equal(microsInput(2000),'0,002');assert.equal(microsInput(1),'0,000001');
 for(const v of ['-1','0,0000001','1e-3','1,23.4','1000.000001','','NaN'])assert.equal(parseRateMicros(v),null);
});
test('same owner coalesces refresh and failure clears previous data to UNKNOWN',async()=>{
 let now=1000,resolve!,reject!,calls=0;const states:any[]=[];
 const loader=createUsageLoader(()=>{calls++;return new Promise((res,rej)=>{resolve=res;reject=rej;});},s=>states.push(s),()=>now);
 loader.setOwner('owner-a');const p=loader.refresh(true);assert.equal(loader.refresh(true),p);await Promise.resolve();assert.equal(calls,1);
 resolve(snapshot());await p;assert.equal(loader.getState().phase,'ready');assert.equal(loader.getState().data?.monthly_calls,9);await loader.refresh();assert.equal(calls,1);
 now+=5000;const next=loader.refresh();await Promise.resolve();assert.equal(loader.getState().phase,'refreshing');assert.equal(loader.getState().data?.monthly_calls,9);reject(Error('HTTP_503'));await next;assert.equal(loader.getState().phase,'error');assert.equal(loader.getState().data,null);assert.equal(calls,2);
});
test('owner swap aborts old GET and discards late response; logout/unmount invalidation',async()=>{
 const pending=new Map<string,{signal:AbortSignal,resolve:(x:unknown)=>void}>();const states:any[]=[];
 const loader=createUsageLoader((owner,signal)=>new Promise(res=>pending.set(owner,{signal,resolve:res})),s=>states.push(s));
 loader.setOwner('A');const a=loader.refresh(true);await Promise.resolve();loader.setOwner('B');const b=loader.refresh(true);await Promise.resolve();assert.equal(pending.get('A')?.signal.aborted,true);
 pending.get('A')?.resolve(snapshot());await a;assert.equal(loader.getState().owner,'B');assert.equal(loader.getState().data,null);
 pending.get('B')?.resolve(snapshot(2,1,'unknown'));await b;assert.equal(loader.getState().data?.monthly_calls,2);
 const c=loader.refresh(true);await Promise.resolve();loader.invalidate();assert.equal(pending.get('B')?.signal.aborted,true);const n=states.length;pending.get('B')?.resolve(snapshot(999,10));await c;assert.equal(states.length,n);assert.equal(loader.getState().data,null);
});

test('admin initial absent, exactly one write then verified readback, failed/conflict no repeat',async()=>{
 assert.equal(parseAdminSimulation({ok:true,simulation:null}),null);assert.throws(()=>parseAdminSimulation({ok:true}),/INVALID_SIMULATION_RESPONSE/);
 const body={expected_version:0,enabled:true,reference_calls:10000,reference_rate_micros:2000,currency:'USD' as const};
 const config={...body,version:1,updated_at:'2027-01-01T04:00:00Z'};let writes=0,reads=0;
 const actual=await saveSimulationOnce(body,async input=>{writes++;assert.deepEqual(input,body);return {ok:true,simulation:config};},async()=>{reads++;return {ok:true,simulation:config};});
 assert.equal(actual.version,1);assert.equal(writes,1);assert.equal(reads,1);
 await assert.rejects(saveSimulationOnce(body,async()=>{writes++;throw Error('HTTP_409');},async()=>{reads++;return {ok:true,simulation:config};}),/HTTP_409/);
 assert.equal(writes,2);assert.equal(reads,1);
 await assert.rejects(saveSimulationOnce(body,async()=>{writes++;return {ok:true,simulation:config};},async()=>{reads++;return {ok:true,simulation:{...config,reference_calls:123}};}),/UNVERIFIED_SIMULATION_SAVE/);
 assert.equal(writes,3);assert.equal(reads,2);
});
test('verified admin mutation invalidates an older in-flight usage read',async()=>{
 const pending:{signal:AbortSignal,resolve:(x:unknown)=>void}[]=[];
 const loader=createUsageLoader((_owner,signal)=>new Promise(res=>pending.push({signal,resolve:res})),()=>{});
 loader.setOwner('A');const old=loader.refresh(true);await Promise.resolve();const fresh=loader.refreshAfterMutation();await Promise.resolve();
 assert.equal(pending.length,2);assert.equal(pending[0].signal.aborted,true);
 pending[0].resolve(snapshot(1,1));await old;assert.equal(loader.getState().data,null);
 pending[1].resolve(snapshot(9,7));await fresh;assert.equal(loader.getState().data?.monthly_calls,9);
});

test('UTC confirmed subset is separate from Bahia raw counts and never inferred when absent/malformed',()=>{
 const data=parseUsage(snapshot());assert.equal(data.monthly_calls,9);assert.equal(data.comparison?.monthly_calls,57);assert.equal(data.comparison?.history[4].calls,49);assert.equal(data.comparison?.history[4].unclassified_failed,3);
 assert.equal(referenceUsage(data.comparison?.monthly_calls,data.simulation)?.micros,114000n);
 const missing=parseUsage({...snapshot(),comparison:null});assert.equal(missing.monthly_calls,9);assert.equal(missing.comparison,null);assert.equal(referenceUsage(missing.comparison?.monthly_calls,missing.simulation),null);
 const bad=parseUsage({...snapshot(),comparison:{...snapshot().comparison,timezone:'America/Bahia'}});assert.equal(bad.monthly_calls,9);assert.equal(bad.comparison,null);
 const boundary=snapshot(156,140);boundary.as_of='2027-01-01T00:30:00Z';boundary.current_month='2026-12';boundary.history=[{month:'2026-07',calls:0,completed:0},...boundary.history.slice(0,5)];const x=parseUsage(boundary);assert.equal(x.current_month,'2026-12');assert.equal(x.comparison?.current_month,'2027-01');
});
