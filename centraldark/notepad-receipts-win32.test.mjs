import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,readFile,mkdir,rm,link,symlink,realpath} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createNotepadReceiptStore} from "./notepad-receipts.mjs";
const id="11111111-2222-4333-8444-555555555555";
const receipt=()=>({version:1,call_id:id,state:"identified",window:{hwnd:"11",pid:201,created_at:"638000000000000001",executable:"C:\\Windows\\System32\\notepad.exe"},shell:{pid:100,created_at:"638000000000000000"},baseline_sha256:"a".repeat(64),window_generation_id:"generation-1",window_created_at:1700000000000,session_id:"session-1"});
async function fixture(fn){
 const canonicalTemp=await realpath(tmpdir());
 console.log("TEMP_ALIAS="+(canonicalTemp.toLowerCase()!==tmpdir().toLowerCase()));
 const dir=await mkdtemp(join(canonicalTemp,"cd-win-receipts-"));
 const sessionFile=join(dir,"session.json");
 try{await writeFile(sessionFile,"SYNTHETIC_SESSION");await fn({dir,sessionFile,store:createNotepadReceiptStore({sessionFile}),target:join(dir,"notepad-receipts",id+".json")});}
 finally{await rm(dir,{recursive:true,force:true})}
}
test("create/read/duplicate and session unchanged",()=>fixture(async f=>{const r=receipt();assert.equal(await f.store.create(r),true);assert.deepEqual(await f.store.load(id),r);assert.equal(await f.store.create(r),false);assert.equal(await readFile(f.sessionFile,"utf8"),"SYNTHETIC_SESSION")}));
test("eight claims one winner and durable transition",()=>fixture(async f=>{const r=receipt();assert.equal(await f.store.create(r),true);const a=await Promise.all(Array.from({length:8},()=>f.store.claimClose(id,r)));assert.equal(a.filter(Boolean).length,1);const fresh=createNotepadReceiptStore({sessionFile:f.sessionFile});assert.equal((await fresh.load(id)).state,"close_requested");assert.equal(await fresh.markClosed(id,r),true);assert.equal(await fresh.markClosed(id,r),false);assert.equal((await fresh.load(id)).state,"closed")}));
test("invalid identity and unknown fields refused",()=>fixture(async f=>{const r=receipt();assert.equal(await f.store.create({...r,unknown:"fixture"}),false);assert.equal(await f.store.create(r),true);assert.equal(await f.store.claimClose(id,{...r,window:{...r.window,pid:202}}),false);assert.equal(await f.store.claimClose("../escape",r),false)}));
test("corrupt existing receipt not overwritten",()=>fixture(async f=>{const r=receipt();await f.store.create(r);await writeFile(f.target,"{broken");assert.equal(await f.store.load(id),null);assert.equal(await f.store.create(r),false);assert.equal(await readFile(f.target,"utf8"),"{broken")}));
test("hardlink to receipt is refused",()=>fixture(async f=>{await f.store.create(receipt());await link(f.target,join(f.dir,"alias"));await assert.rejects(f.store.load(id),/HARDLINK_REFUSED/)}));
test("junction receipt directory refused",()=>fixture(async f=>{const outside=join(f.dir,"outside");await mkdir(outside);await symlink(outside,join(f.dir,"notepad-receipts"),"junction");await assert.rejects(f.store.create(receipt()),/REPARSE_REFUSED|FINAL_PATH_MISMATCH/)}));
test("ancestor junction refused",()=>fixture(async f=>{const outside=join(f.dir,"outside");await mkdir(outside);const alias=join(f.dir,"alias");await symlink(outside,alias,"junction");const s=createNotepadReceiptStore({sessionFile:join(alias,"session.json")});await assert.rejects(s.create(receipt()),/REPARSE_REFUSED|FINAL_PATH_MISMATCH/)}));
test("missing receipt returns null",()=>fixture(async f=>assert.equal(await f.store.load(id),null)));
