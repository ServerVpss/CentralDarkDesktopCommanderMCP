import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,symlink,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {constants} from "node:fs";
import {createNotepadReceiptStore} from "../notepad-receipts.mjs";
import {createLocalNotepadCompensationAdapter} from "../notepad-compensation.mjs";

const id="11111111-2222-4333-8444-555555555555";
const testStore=(name,fn)=>test(name,{skip:!constants.O_NOFOLLOW && "O_NOFOLLOW indisponível"},fn);
const receipt=()=>({version:1,call_id:id,state:"identified",window:{hwnd:"11",pid:201,
  created_at:"638000000000000001",executable:"C:\\Windows\\System32\\notepad.exe"},
  shell:{pid:100,created_at:"638000000000000000"},baseline_sha256:"a".repeat(64),
  window_generation_id:"generation-1",window_created_at:1700000000000,session_id:"session-1"});
async function fixture() {
  const dir=await mkdtemp(join(tmpdir(),"cd-notepad-receipt-"));
  const sessionFile=join(dir,"session.json");
  await writeFile(sessionFile,"existing-session-do-not-change");
  return {dir,sessionFile,store:createNotepadReceiptStore({sessionFile})};
}
testStore("persiste recibo e preserva bytes da sessão",async()=>{
  const f=await fixture();const r=receipt();
  assert.equal(await f.store.create(r),true);
  assert.deepEqual(await f.store.load(id),r);
  assert.equal(await readFile(f.sessionFile,"utf8"),"existing-session-do-not-change");
  assert.equal(await f.store.create(r),false);
});
testStore("CAS permite uma única reivindicação concorrente e transição idempotente",async()=>{
  const f=await fixture();const r=receipt();await f.store.create(r);
  const claims=await Promise.all(Array.from({length:8},()=>f.store.claimClose(id,r)));
  assert.equal(claims.filter(Boolean).length,1);
  assert.equal((await f.store.load(id)).state,"close_requested");
  assert.equal(await f.store.claimClose(id,r),false);
  assert.equal(await f.store.markClosed(id,r),true);
  assert.equal((await f.store.load(id)).state,"closed");
  assert.equal(await f.store.markClosed(id,r),false);
});
testStore("identidade alterada, estado inválido e campos inesperados falham fechados",async()=>{
  const f=await fixture();const r=receipt();
  assert.equal(await f.store.create({...r,secret:"never-store"}),false);
  assert.equal(await f.store.create({...r,state:"closed"}),false);
  assert.equal(await f.store.create(r),true);
  assert.equal(await f.store.claimClose(id,{...r,window:{...r.window,pid:202}}),false);
  assert.equal((await f.store.load(id)).state,"identified");
  assert.equal(await f.store.claimClose("../invalid",r),false);
});
testStore("recibo corrompido não é sobrescrito",async()=>{
  const f=await fixture();const r=receipt();await f.store.create(r);
  await writeFile(join(f.dir,"notepad-receipts",id+".json"),"{broken");
  assert.equal(await f.store.load(id),null);
  assert.equal(await f.store.create(r),false);
  assert.equal(await f.store.claimClose(id,r),false);
});
testStore("diretório de recibos simbólico é recusado",async(t)=>{
  const f=await fixture();const target=await mkdtemp(join(tmpdir(),"cd-notepad-link-"));
  try { await symlink(target,join(f.dir,"notepad-receipts"),"dir"); }
  catch(e) { if(e.code==="EPERM"||e.code==="EACCES") return t.skip("symlink indisponível"); throw e; }
  await assert.rejects(f.store.create(receipt()),/RECEIPT_DIR_INVALID/);
});
testStore("recibo simbólico não é lido nem substituído",async(t)=>{
  const f=await fixture();await mkdir(join(f.dir,"notepad-receipts"));
  try { await symlink(f.sessionFile,join(f.dir,"notepad-receipts",id+".json")); }
  catch(e) { if(e.code==="EPERM"||e.code==="EACCES") return t.skip("symlink indisponível"); throw e; }
  assert.equal(await f.store.load(id),null);
  assert.equal(await f.store.create(receipt()),false);
  assert.equal(await readFile(f.sessionFile,"utf8"),"existing-session-do-not-change");
});
testStore("composição exige adaptador Windows e mantém sessão intacta",async()=>{
  const f=await fixture();
  assert.throws(()=>createLocalNotepadCompensationAdapter({sessionFile:f.sessionFile}),/WINDOWS_ADAPTER_REQUIRED/);
  const windows={captureEvidence:async()=>null,inspect:async()=>null,postClose:async()=>false};
  const adapter=createLocalNotepadCompensationAdapter({sessionFile:f.sessionFile,windows});
  assert.equal(await adapter.create(receipt()),true);
  assert.equal((await adapter.load(id)).state,"identified");
  assert.equal(await readFile(f.sessionFile,"utf8"),"existing-session-do-not-change");
});
// Win32 usa o helper nativo; a recusa abaixo pertence apenas ao fallback POSIX.
// A cobertura Windows permanece em centraldark/notepad-receipts-win32.test.mjs.
test("fallback não Windows sem no-follow recusa armazenamento",{skip:process.platform==="win32" || Boolean(constants.O_NOFOLLOW)},async()=>{
  const f=await fixture();
  await assert.rejects(f.store.create(receipt()),/RECEIPT_NOFOLLOW_UNAVAILABLE/);
});
