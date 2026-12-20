import {test} from "node:test";
import assert from "node:assert/strict";
import {observeNotepadWindows, createWindowsNotepadAdapter} from "../notepad-windows.mjs";
import {assessNotepadCompensation} from "../notepad-assessment.mjs";
// #OBSERVACOES# @owner: cliente manual | @doc_ref: centraldark/README.md
// @last_updated: 2026-12-19T04:05:00Z | @implementado: contraprovas sintéticas do adaptador Win32.
// @pendente: execução física na bancada Windows.

const env={SystemRoot:"C:\\Windows"};
const data={capturedAt:2000,sessionId:"1",processes:[
  {pid:7,createdAt:1000,sessionId:"1",imagePath:"C:\\Windows\\System32\\notepad.exe"}
],windows:[{hwnd:"42",pid:7}]};
test("inventário local usa PowerShell fixo sem shell e retorna observação parcial",async()=>{
  let command,args,options;
  const out=await observeNotepadWindows({platform:"win32",env,run:async(c,a,o)=>{
    command=c;args=a;options=o;return {stdout:JSON.stringify(data)};
  }});
  assert.equal(command,"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
  assert.ok(args.includes("-EncodedCommand"));assert.equal(options.windowsHide,true);
  assert.equal(out.ok,true);assert.equal(out.complete,false);
  assert.equal(out.windows[0].hwnd,"42");
  assert.equal(assessNotepadCompensation({callId:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",before:out}).status,"INCOMPLETE_SNAPSHOT");
});
test("recusa outras plataformas e raiz do Windows insegura",async()=>{
  let calls=0;const run=async()=>{calls++;return {stdout:"{}"};};
  assert.equal((await observeNotepadWindows({platform:"linux",env,run})).status,"WINDOWS_REQUIRED");
  for(const root of ["relative","\\\\server\\share","C:\\Windows\\..\\x","C:\\Windows&calc"])
    assert.equal((await observeNotepadWindows({platform:"win32",env:{SystemRoot:root},run})).status,"WINDOWS_ROOT_INVALID");
  assert.equal(calls,0);
});
test("nega dados inconsistentes ou duplicados",async()=>{
  for(const value of [
    {...data,windows:[{hwnd:"42",pid:999}]},
    {...data,windows:[...data.windows,...data.windows]},
    {...data,processes:[{...data.processes[0],imagePath:"C:\\Windows\\System32\\cmd.exe"}]},
    {...data,processes:[{...data.processes[0],sessionId:"2"}]},
  ]) {
    const r=await observeNotepadWindows({platform:"win32",env,run:async()=>({stdout:JSON.stringify(value)})});
    assert.equal(r.status,"WINDOWS_INVENTORY_INVALID");
  }
});
test("nega erro de execução ou JSON inválido sem expor erro",async()=>{
  for(const run of [async()=>{throw Error("credential fixture");},async()=>({stdout:"not json"})]){
    const r=await observeNotepadWindows({platform:"win32",env,run});
    assert.deepEqual(r,{ok:false,status:"WINDOWS_INVENTORY_UNAVAILABLE"});
  }
});

// ── Adaptador de evidência/inspeção/fechamento ──────────────────────────────
const callId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const image="C:\\Windows\\System32\\notepad.exe";
const liveProcess={pid:7,createdAt:1000,sessionId:"1",imagePath:image};
const liveWindow={hwnd:"42",pid:7,createdAt:1000,sessionId:"1",imagePath:image,
  windowGenerationId:"gen-1",windowCreatedAt:1100,windowGenerationVerified:true,
  pristineTestWindowVerified:true,noOtherDocumentsVerified:true,noModalDialogVerified:true};
const evidence=()=>({callId,
  before:{complete:true,capturedAt:900,sessionId:"1",processes:[],windows:[]},
  launch:{callId,attribution:"DIRECT_PROCESS_HANDLE",executableVerified:true,ownerVerified:true,
    pid:7,createdAt:1000,sessionId:"1",imagePath:image},
  after:{complete:true,capturedAt:1200,sessionId:"1",processes:[liveProcess],
    windows:[{...liveWindow,pristineTestWindowVerified:false,noOtherDocumentsVerified:false,noModalDialogVerified:false}]},
  current:{complete:true,capturedAt:1300,sessionId:"1",processes:[liveProcess],windows:[liveWindow]},
  expectedImage:image,now:1300});
const powershell="C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";

test("captura válida gera somente candidato e usa PowerShell fixo com entradas por ambiente",async()=>{
  let command,args,options,script;
  const adapter=createWindowsNotepadAdapter({platform:"win32",env,run:async(c,a,o,s)=>{
    command=c;args=a;options=o;script=s;return {stdout:JSON.stringify(evidence())};
  }});
  const captured=await adapter.captureEvidence(callId);
  assert.equal(command,powershell);
  assert.ok(args.includes("-Command"));
  assert.ok(!args.includes("-EncodedCommand"));
  assert.ok(args.join(" ").length<512);
  assert.match(args.at(-1),/Console\]::In\.ReadToEnd/);
  assert.ok(Buffer.from(script,"utf16le").toString("base64").length>32767);
  assert.match(script,/CDNotepadNative/);
  assert.ok(!args.join(" ").includes("CDNotepadNative"));
  assert.ok(!args.join(" ").includes(callId));
  assert.equal(options.env.CD_CALL_ID,callId);
  assert.equal(options.windowsHide,true);
  const assessment=assessNotepadCompensation(captured);
  assert.equal(assessment.eligible,true);
  assert.equal(assessment.status,"CANDIDATE_ONLY");
  assert.equal(assessment.action,"NONE");
});

test("captura empacotada exige AUMID, família comprovada e ativação válida",async()=>{
  const base=evidence();
  const packaged={...base,launch:{...base.launch,attribution:"PACKAGED_APP_ACTIVATION",
    aumid:"Microsoft.WindowsNotepad_8wekyb3d8bbwe!App",packageFamilyVerified:true,newWindowProven:true,
    activationAt:950,activatedPid:7}};
  const run=async()=>({stdout:JSON.stringify(packaged)});
  assert.equal((await createWindowsNotepadAdapter({platform:"win32",env,run}).captureEvidence(callId)).launch.attribution,
    "PACKAGED_APP_ACTIVATION");
  for(const bad of [
    {...packaged,launch:{...packaged.launch,aumid:"Outro.App!App"}},
    {...packaged,launch:{...packaged.launch,packageFamilyVerified:false}},
    {...packaged,launch:{...packaged.launch,newWindowProven:false}},
    {...packaged,launch:{...packaged.launch,activationAt:800}},
  ]) await assert.rejects(()=>createWindowsNotepadAdapter({platform:"win32",env,
    run:async()=>({stdout:JSON.stringify(bad)})}).captureEvidence(callId),/WINDOWS_EVIDENCE_INVALID/);
});
test("contrato nativo não aceita primeiro evento global e exige filtro causal",async()=>{
  let script;
  const base=evidence();
  const packaged={...base,launch:{...base.launch,attribution:"PACKAGED_APP_ACTIVATION",
    aumid:"Microsoft.WindowsNotepad_8wekyb3d8bbwe!App",packageFamilyVerified:true,newWindowProven:true,
    activationAt:950,activatedPid:7}};
  await createWindowsNotepadAdapter({platform:"win32",env,run:async(_c,_a,_o,s)=>{
    script=s;return {stdout:JSON.stringify(packaged)};
  }}).captureEvidence(callId);
  assert.match(script,/item\[1\] < activationAt/);
  assert.match(script,/pid != activated/);
  assert.match(script,/IsWindowVisible\(h\)/);
  assert.match(script,/PackageFamily\(\(int\)pid\)/);
  assert.match(script,/observations\[item\[0\]\] >= 2/);
});
test("captura recusa evidência incompleta, fora de ordem ou de outro call_id",async()=>{
  const variants=[
    {...evidence(),callId:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"},
    {...evidence(),after:{...evidence().after,capturedAt:800}},
    {...evidence(),current:{...evidence().current,complete:false}},
    {...evidence(),expectedImage:"C:\\Windows\\System32\\cmd.exe"},
    {...evidence(),launch:{...evidence().launch,attribution:"SHELL_PID"}},
  ];
  for(const value of variants){
    const adapter=createWindowsNotepadAdapter({platform:"win32",env,run:async()=>({stdout:JSON.stringify(value)})});
    await assert.rejects(()=>adapter.captureEvidence(callId),/WINDOWS_EVIDENCE_INVALID/);
  }
  const adapter=createWindowsNotepadAdapter({platform:"win32",env,run:async()=>({stdout:"not json"})});
  await assert.rejects(()=>adapter.captureEvidence(callId),/WINDOWS_EVIDENCE_INVALID/);
});

test("inspeção exige identidade Notepad e distingue janela ausente",async()=>{
  const adapter=run=>createWindowsNotepadAdapter({platform:"win32",env,run});
  assert.deepEqual(await adapter(async()=>({stdout:"7|638000000000000000|"+image})).inspect("42"),
    {hwnd:"42",pid:7,created_at:"638000000000000000",executable:image});
  assert.equal(await adapter(async()=>({stdout:"MISSING"})).inspect("42"),null);
  for(const stdout of ["7|638000000000000000|C:\\Windows\\System32\\cmd.exe","garbage"])
    await assert.rejects(()=>adapter(async()=>({stdout})).inspect("42"),/WINDOWS_INSPECT_INVALID/);
  let calls=0;
  await assert.rejects(()=>adapter(async()=>{calls++;return {stdout:"MISSING"};}).inspect("../x"),/HWND_INVALID/);
  assert.equal(calls,0);
});

test("fechamento revalida identidade antes de enviar e não trata recusa como sucesso",async()=>{
  const window={hwnd:"42",pid:7,created_at:"638000000000000000",executable:image};
  let options;
  const accepted=createWindowsNotepadAdapter({platform:"win32",env,run:async(_c,_a,o)=>{
    options=o;return {stdout:"CLOSED_REQUESTED"};
  }});
  assert.equal(await accepted.postClose(window),true);
  assert.equal(options.env.CD_HWND,"42");
  assert.equal(options.env.CD_PID,"7");
  assert.equal(options.env.CD_TICKS,"638000000000000000");
  const refused=createWindowsNotepadAdapter({platform:"win32",env,run:async()=>({stdout:"REFUSED"})});
  assert.equal(await refused.postClose(window),false);
  let calls=0;
  for(const invalid of [{...window,pid:0},{...window,executable:"C:\\Windows\\System32\\cmd.exe"},
    {...window,hwnd:"../42"}]){
    const adapter=createWindowsNotepadAdapter({platform:"win32",env,run:async()=>{calls++;return {stdout:"CLOSED_REQUESTED"};}});
    await assert.rejects(()=>adapter.postClose(invalid),/WINDOW_IDENTITY_INVALID/);
  }
  assert.equal(calls,0);
});

test("adaptador recusa plataforma não Windows e raiz insegura",async()=>{
  assert.throws(()=>createWindowsNotepadAdapter({platform:"linux",env}),/WINDOWS_REQUIRED/);
  const adapter=createWindowsNotepadAdapter({platform:"win32",env:{SystemRoot:"C:\\Windows&calc"},run:async()=>({stdout:"MISSING"})});
  await assert.rejects(()=>adapter.inspect("42"),/WINDOWS_ROOT_INVALID/);
});
