import test from "node:test";
import assert from "node:assert/strict";
import { readCatalog,toolStatus,toolStatusReason,receiptLabel,type CatalogTool } from "../src/lib/commander-catalog.ts";
const expected=Array.from({length:31},(_,i)=>({name:"tool_"+i,effect:"read",guard:"fixture"}));
const at="2027-01-01T01:00:00.000Z",earlier="2027-01-01T00:00:00.000Z";
const make=(extra:Partial<CatalogTool>={}):CatalogTool=>({...expected[0],schema_digest:"a".repeat(64),availability:"unknown",verification:"untested",receipt_at:null,last_success_at:null,last_status:null,failure_class:"none",...extra});
const payload=()=>({ok:true,as_of:at,devices:[{device_id:"fixture",device_name:"Fixture",presence:"online",tools:expected.map(t=>({...make(),...t}))}]});
test("catalog retains exact 31 names, strips unrelated owner/result fields",()=>{
  const raw=payload() as any;raw.user_id="private";raw.devices[0].tools[0].result="private";
  const validated=readCatalog(raw,expected);assert.equal(validated.devices[0].tools.length,31);assert.equal("user_id" in validated,false);assert.equal("result" in validated.devices[0].tools[0],false);
});
test("empty owner-device set valid",()=>{assert.deepEqual(readCatalog({...payload(),devices:[]},expected).devices,[]);});
test("reject partial, duplicate, wrong effect or guard, malformed digest",()=>{
  for(const mutate of [(v:any)=>v.devices[0].tools.pop(),(v:any)=>v.devices[0].tools[1].name=v.devices[0].tools[0].name,(v:any)=>v.devices[0].tools[0].effect="write",(v:any)=>v.devices[0].tools[0].guard="bad",(v:any)=>v.devices[0].tools[0].schema_digest="bad"]) {const v=payload();mutate(v);assert.throws(()=>readCatalog(v,expected));}
});
test("reject duplicate devices and unknown enum",()=>{
  const p=payload();p.devices.push(p.devices[0]);assert.throws(()=>readCatalog(p,expected));const q=payload() as any;q.devices[0].tools[0].availability="maybe";assert.throws(()=>readCatalog(q,expected));
});
test("ON requires exact ready + confirmed + online",()=>{
  const c=make({availability:"ready",verification:"confirmed",last_status:"completed",receipt_at:earlier});
  assert.equal(toolStatus(c,"online"),"ON");assert.equal(toolStatus(c,"offline"),"OFF");assert.equal(toolStatus(c,"unknown"),"PENDENTE");assert.equal(toolStatus({...c,availability:"unknown"},"online"),"PENDENTE");
});
test("grant denial wins offline, offline distinct from not ready",()=>{
  assert.equal(toolStatus(make({availability:"not_granted"}),"offline"),"BLOQUEADO");assert.equal(toolStatusReason(make({availability:"not_granted"}),"offline"),"Sem autorização vigente");
  assert.equal(toolStatus(make(),"offline"),"OFF");assert.equal(toolStatusReason(make(),"offline"),"Dispositivo offline");assert.equal(toolStatusReason(make({availability:"not_ready"}),"online"),"Disponibilidade não pronta");
});
test("generic failed, timeout, completed unknown never become ON or QUEBRADO",()=>{
  for(const t of [make({availability:"ready",verification:"failed",last_status:"failed",receipt_at:earlier}),make({availability:"ready",last_status:"timed_out",failure_class:"timeout",receipt_at:earlier}),make({availability:"ready",verification:"unknown",last_status:"completed",receipt_at:earlier,last_success_at:earlier})])assert.equal(toolStatus(t,"online"),"PENDENTE");
  assert.match(receiptLabel(make({last_status:"failed"})),/causa não comprovada/);assert.match(receiptLabel(make({last_status:"completed"})),/verificação pendente/);assert.match(receiptLabel(make({last_status:"timed_out"})),/Tempo limite/);
});
test("reject falsely confirmed missing proof and future receipt timestamp",()=>{
  const raw=payload() as any;raw.devices[0].tools[0].verification="confirmed";assert.throws(()=>readCatalog(raw,expected));raw.devices[0].tools[0]={...make({receipt_at:"2027-01-02T00:00:00Z"})};assert.throws(()=>readCatalog(raw,expected));
});
