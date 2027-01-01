import { test } from "node:test";
import assert from "node:assert/strict";
import { accountDevicePresence, type PresenceDevice } from "../src/lib/account-device-presence.ts";
const casa: PresenceDevice = {device_id:"11111111-1111-4111-8111-111111111111",device_name:"CASA",status:"online"};
const note: PresenceDevice = {device_id:"22222222-2222-4222-8222-222222222222",device_name:"NOTEBOOK",status:"online"};
const counts=(p:ReturnType<typeof accountDevicePresence>)=>[p.total,p.online,p.offline,p.unknown];
test("two independent online bindings",()=>assert.deepEqual(counts(accountDevicePresence([casa,note])),[2,2,0,0]));
test("duplicate UUID counted once, conflicting status unknown",()=>assert.deepEqual(counts(accountDevicePresence([casa,{...casa,status:"offline"},note,note])),[2,1,0,1]));
test("offline and unknown not counted online",()=>assert.deepEqual(counts(accountDevicePresence([casa,{...note,status:"offline"},{device_id:"33333333-3333-4333-8333-333333333333",device_name:"TERCEIRO",status:"unknown"}])),[3,1,1,1]));
test("duplicate names disambiguated; empty counts zero",()=>{
 const other={...note,device_name:"CASA"}, p=accountDevicePresence([casa,other]);
 assert.equal(p.labelFor(casa),"CASA · 11111111"); assert.equal(p.labelFor(other),"CASA · 22222222");
 assert.deepEqual(counts(accountDevicePresence([])),[0,0,0,0]);
});
