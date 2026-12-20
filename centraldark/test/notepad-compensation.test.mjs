import {test} from "node:test";
import assert from "node:assert/strict";
import {correlateNotepadWindow,compensateNotepadWindow,createLocalNotepadCompensationAdapter,prepareNotepadCompensation} from "../notepad-compensation.mjs";
import {mkdtemp,writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {constants} from "node:fs";

const callId="11111111-2222-4333-8444-555555555555";
const exe="C:\\Windows\\System32\\notepad.exe";
const shell={pid:100,created_at:"638000000000000000"};
const old={hwnd:"10",pid:200,created_at:"637000000000000000",executable:exe};
const created={hwnd:"11",pid:201,created_at:"638000000000000001",executable:exe,parent_pid:100,parent_created_at:shell.created_at};
const correlate=(overrides={})=>correlateNotepadWindow({callId,before:[old],
  beforeProcesses:[{pid:old.pid,created_at:old.created_at}],after:[old,created],shell,expectedExecutable:exe,
  windowGenerationId:"generation-1",sessionId:"session-1",windowCreatedAt:1,...overrides});
const receipt=()=>correlate().receipt;
const createdMs=Number(BigInt(created.created_at)/10000n-62135596800000n);
function evidence() {
  const process={pid:created.pid,createdAt:createdMs,sessionId:"session-1",imagePath:exe};
  const window={...process,hwnd:created.hwnd,windowGenerationId:"generation-1",windowCreatedAt:createdMs+1,
    windowGenerationVerified:true,pristineTestWindowVerified:true,noOtherDocumentsVerified:true,noModalDialogVerified:true};
  const snap=(capturedAt,processes,windows)=>({complete:true,capturedAt,sessionId:"session-1",
    processes:structuredClone(processes),windows:structuredClone(windows)});
  const before=snap(createdMs-1,[],[]),after=snap(createdMs+2,[process],[window]),current=snap(createdMs+3,[process],[window]);
  return {callId,before,after,current,launch:{...process,callId,attribution:"DIRECT_PROCESS_HANDLE",
    executableVerified:true,ownerVerified:true},expectedImage:exe,now:createdMs+3};
}
function fixture(initial=receipt()) {
  initial.window_created_at=createdMs+1;
  let saved=structuredClone(initial),current=structuredClone(created),previousOpen=true,posts=0;
  return {
    adapter:{
      load:async()=>structuredClone(saved),
      captureEvidence:async()=>{throw Error("COMPENSATION_MUST_NOT_LAUNCH");},
      observeEvidence:async()=>structuredClone(evidence()),
      inspect:async()=>current && structuredClone(current),
      claimClose:async(_id,r)=>{if(saved.state!=="identified"||saved.window.hwnd!==r.window.hwnd)return false;saved.state="close_requested";return true;},
      postClose:async window=>{assert.equal(window.hwnd,"11");posts++;current=null;return true;},
      markClosed:async()=>{saved.state="closed";return true;}
    },
    get posts(){return posts;},get state(){return saved.state;},get previousOpen(){return previousOpen;},
    change:w=>{current=w;}
  };
}
test("correlaciona somente janela e processo novos ao call_id",()=>{
  const out=correlate();
  assert.equal(out.ok,true);
  assert.equal(out.receipt.call_id,callId);
  assert.deepEqual(out.receipt.window,{hwnd:"11",pid:201,created_at:created.created_at,executable:exe.toLowerCase()});
  assert.match(out.receipt.baseline_sha256,/^[a-f0-9]{64}$/);
});
test("reuso de processo ou janela, múltiplos candidatos e outra origem são indeterminados",()=>{
  assert.equal(correlate({after:[old,{...created,pid:old.pid,created_at:old.created_at}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({after:[old,{...created,hwnd:old.hwnd}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({after:[old,created,{...created,hwnd:"12",pid:202}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({after:[old,{...created,parent_pid:999}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({after:[old,{...created,parent_created_at:"639000000000000000"}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({after:[old,{...created,created_at:"637999999999999999"}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({beforeProcesses:[{pid:created.pid,created_at:created.created_at}]}).status,"JANELA_INDETERMINADA");
});
test("evidência incompleta ou executável diferente não é aprovada",()=>{
  assert.equal(correlate({before:null}).status,"EVIDENCIA_INVALIDA");
  assert.equal(correlate({beforeProcesses:null}).status,"EVIDENCIA_INVALIDA");
  assert.equal(correlate({shell:{pid:100}}).status,"EVIDENCIA_INVALIDA");
  assert.equal(correlate({after:[old,{...created,executable:"C:\\Other\\notepad.exe"}]}).status,"JANELA_INDETERMINADA");
  assert.equal(correlate({callId:"../bad"}).status,"EVIDENCIA_INVALIDA");
});
test("fecha uma única vez a janela correlacionada e não toca na anterior",async()=>{
  const f=fixture();
  assert.deepEqual(await compensateNotepadWindow(callId,f.adapter),{ok:true,status:"FECHADA"});
  assert.deepEqual(await compensateNotepadWindow(callId,f.adapter),{ok:true,status:"JA_COMPENSADA"});
  assert.equal(f.posts,1);assert.equal(f.state,"closed");assert.equal(f.previousOpen,true);
});
test("PID reutilizado, HWND divergente ou janela ausente não são fechados",async()=>{
  for(const changed of [{...created,created_at:"639000000000000000"},{...created,hwnd:"99"},null]){
    const f=fixture();f.change(changed);
    const out=await compensateNotepadWindow(callId,f.adapter);
    assert.equal(out.ok,false);assert.equal(f.posts,0);
  }
});
test("recusa concorrência e não confirma diálogo pendente nem reenvia fechamento",async()=>{
  const f=fixture();let sent=0;
  f.adapter.postClose=async()=>{sent++;return true;};
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"AGUARDANDO_FECHAMENTO");
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"AGUARDANDO_FECHAMENTO");
  assert.equal(sent,1);
  const g=fixture();g.adapter.claimClose=async()=>false;
  assert.equal((await compensateNotepadWindow(callId,g.adapter)).status,"RECIBO_OCUPADO");
  assert.equal(g.posts,0);
});
test("erro ao enviar não provoca reenvio automático",async()=>{
  const f=fixture();let sent=0;
  f.adapter.postClose=async()=>{sent++;throw Error("transport");};
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"OPERACAO_INDETERMINADA");
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"AGUARDANDO_FECHAMENTO");
  assert.equal(sent,1);
});
test("sem adaptador e sem recibo confiável falha fechado",async()=>{
  assert.equal((await compensateNotepadWindow(callId,null)).status,"ADAPTADOR_INDISPONIVEL");
  const f=fixture({...receipt(),call_id:"22222222-2222-4222-8222-222222222222"});
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"RECIBO_INVALIDO");
  assert.equal(f.posts,0);
});
test("sem geração verificada ou janela sem rascunhos comprovada não envia fechamento",async()=>{
  const f=fixture();f.adapter.observeEvidence=async()=>{const x=evidence();x.current.windows[0].pristineTestWindowVerified=false;return x;};
  assert.equal((await compensateNotepadWindow(callId,f.adapter)).status,"DOCUMENT_STATE_UNPROVEN");
  assert.equal(f.posts,0);
  const g=fixture();g.adapter.observeEvidence=async()=>{const x=evidence();x.current.windows[0].windowGenerationId="reused";return x;};
  assert.equal((await compensateNotepadWindow(callId,g.adapter)).status,"WINDOW_IDENTITY_CHANGED");
  assert.equal(g.posts,0);
});
test("candidato usa recibo em disco sem duplicar fechamento ou alterar sessão",
  {skip:!constants.O_NOFOLLOW && "O_NOFOLLOW indisponível"},async()=>{
  const dir=await mkdtemp(join(tmpdir(),"cd-notepad-e2e-")),sessionFile=join(dir,"session.json");
  await writeFile(sessionFile,"existing-session");
  let current=structuredClone(created),posts=0;
  const windows={captureEvidence:async()=>{throw Error("COMPENSATION_MUST_NOT_LAUNCH");},
    observeEvidence:async()=>structuredClone(evidence()),
    inspect:async()=>current && structuredClone(current),
    postClose:async window=>{assert.equal(window.hwnd,"11");posts++;current=null;return true;}};
  const adapter=createLocalNotepadCompensationAdapter({sessionFile,windows});
  const r=receipt();r.window_created_at=createdMs+1;
  assert.equal(await adapter.create(r),true);
  assert.equal((await compensateNotepadWindow(callId,adapter)).status,"FECHADA");
  assert.equal((await compensateNotepadWindow(callId,adapter)).status,"JA_COMPENSADA");
  assert.equal(posts,1);
  assert.equal((await adapter.load(callId)).state,"closed");
  assert.equal(await readFile(sessionFile,"utf8"),"existing-session");
});
test("correlação recusa recibo sem geração, sessão ou criação da janela",()=>{
  for(const overrides of [{windowGenerationId:undefined},{sessionId:undefined},{windowCreatedAt:undefined}]){
    assert.equal(correlate(overrides).status,"EVIDENCIA_INVALIDA");
  }
});
test("prepara recibo tipado no CAS e faz readback pelo mesmo call_id sem fechar a janela",
  {skip:!constants.O_NOFOLLOW && "O_NOFOLLOW indisponível"},async()=>{
  const dir=await mkdtemp(join(tmpdir(),"cd-notepad-prepare-")),sessionFile=join(dir,"session.json");
  await writeFile(sessionFile,"existing-session");
  let posts=0;
  const adapter=createLocalNotepadCompensationAdapter({sessionFile,windows:{
    captureEvidence:async()=>structuredClone(evidence()),
    inspect:async()=>structuredClone(created),
    postClose:async()=>{posts++;return true;},
  }});
  const out=await prepareNotepadCompensation(callId,adapter);
  assert.equal(out.ok,true);
  assert.equal(out.status,"RECIBO_PERSISTIDO");
  const stored=await adapter.load(callId);
  assert.equal(stored.window_generation_id,"generation-1");
  assert.equal(stored.session_id,"session-1");
  assert.equal(stored.window_created_at,createdMs+1);
  assert.equal(posts,0);
  assert.equal(await readFile(sessionFile,"utf8"),"existing-session");
});


test("compensacao sem observador atual nunca relanca nem fecha",async()=>{
  const f=fixture();delete f.adapter.observeEvidence;let launches=0;
  f.adapter.captureEvidence=async()=>{launches++;return evidence();};
  assert.deepEqual(await compensateNotepadWindow(callId,f.adapter),{ok:false,status:"OBSERVACAO_ATUAL_INDISPONIVEL"});
  assert.equal(launches,0);assert.equal(f.posts,0);assert.equal(f.state,"identified");
});
