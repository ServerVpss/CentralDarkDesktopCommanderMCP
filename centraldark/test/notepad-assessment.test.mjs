import test from 'node:test';
import assert from 'node:assert/strict';
import { assessNotepadCompensation as assess } from '../notepad-assessment.mjs';
const callId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const expectedImage='C:\\Windows\\System32\\notepad.exe';
const old={pid:10,createdAt:500,sessionId:'fixture-session',imagePath:expectedImage};
const launched={pid:20,createdAt:1100,sessionId:'fixture-session',imagePath:expectedImage};
const oldWin={...old,hwnd:'100',windowGenerationId:'old-generation',windowCreatedAt:600};
const testWin={...launched,hwnd:'200',windowGenerationId:'test-generation',windowCreatedAt:1150,windowGenerationVerified:true,pristineTestWindowVerified:true,noOtherDocumentsVerified:true,noModalDialogVerified:true};
const snap=(capturedAt,processes,windows)=>({complete:true,capturedAt,sessionId:'fixture-session',processes:structuredClone(processes),windows:structuredClone(windows)});
function fixture(){return structuredClone({callId,expectedImage,now:1450,before:snap(1000,[old],[oldWin]),launch:{...launched,callId,attribution:'DIRECT_PROCESS_HANDLE',executableVerified:true,ownerVerified:true},after:snap(1200,[old,launched],[oldWin,testWin]),current:snap(1400,[old,launched],[oldWin,testWin])});}
function denies(name,mutate,reason){test(name,()=>{const x=fixture();mutate(x);const r=assess(x);assert.equal(r.eligible,false);assert.equal(r.action,'NONE');assert.equal(r.status,reason);});}
test('instancia nova com prova causal produz somente candidato, sem acao',()=>{const r=assess(fixture());assert.equal(r.eligible,true);assert.equal(r.status,'CANDIDATE_ONLY');assert.equal(r.action,'NONE');assert.equal(r.target.hwnd,'200');});
denies('PID do shell nao comprova lancamento',x=>x.launch.attribution='SHELL_PID','UNPROVEN_LAUNCH');
denies('call_id divergente',x=>x.launch.callId='11111111-1111-1111-1111-111111111111','UNPROVEN_LAUNCH');
denies('dono nao comprovado',x=>x.launch.ownerVerified=false,'UNPROVEN_LAUNCH');
denies('executavel diferente',x=>x.launch.imagePath='C:\\Windows\\System32\\cmd.exe','WRONG_EXECUTABLE');
denies('snapshot parcial',x=>x.current.complete=false,'INCOMPLETE_SNAPSHOT');
denies('observacao vencida',x=>x.now=3000,'STALE_OBSERVATION');
denies('outra sessao',x=>{x.current.sessionId='other';x.current.windows.forEach(w=>w.sessionId='other');x.current.processes.forEach(p=>p.sessionId='other');},'SESSION_CHANGED');
denies('ordem causal invalida',x=>x.launch.createdAt=900,'INVALID_EVENT_ORDER');
denies('processo preexistente ou PID reutilizado',x=>x.before.processes.push({...launched,createdAt:900}),'PREEXISTING_PROCESS_OR_PID_REUSE');
denies('processo criado nao observado',x=>{x.after.processes=[old];x.after.windows=[oldWin];},'LAUNCH_NOT_OBSERVED');
denies('janela nao encontrada',x=>x.after.windows=[oldWin],'WINDOW_AMBIGUOUS_OR_MISSING');
denies('duas janelas candidatas',x=>x.after.windows.push({...testWin,hwnd:'201'}),'WINDOW_AMBIGUOUS_OR_MISSING');
denies('HWND anterior reutilizado',x=>x.before.windows.push({...oldWin,hwnd:'200'}),'PREEXISTING_WINDOW_OR_HWND_REUSE');
denies('PID reutilizado depois',x=>{x.current.processes[1].createdAt=1300;x.current.windows[1].createdAt=1300;x.current.windows[1].windowCreatedAt=1350;},'PROCESS_IDENTITY_CHANGED');
denies('HWND agora pertence a outra janela',x=>x.current.windows[1]={...oldWin,hwnd:'200'},'WINDOW_IDENTITY_CHANGED');
denies('alvo ausente: segunda compensacao nao age',x=>{x.current.processes=[old];x.current.windows=[oldWin];},'TARGET_ABSENT_NO_NEW_ACTION');
denies('alvo parcial',x=>x.current.windows=[oldWin],'INDETERMINATE_TARGET');
denies('outra janela surgiu no mesmo processo',x=>x.current.windows.push({...testWin,hwnd:'201'}),'ADDITIONAL_WINDOW_OBSERVED');
denies('janela anterior desapareceu',x=>x.current.windows=[testWin],'PREVIOUS_WINDOW_CHANGED');
denies('rascunho editado ou desconhecido',x=>x.current.windows[1].pristineTestWindowVerified=false,'DOCUMENT_STATE_UNPROVEN');
denies('outras abas presentes ou desconhecidas',x=>x.current.windows[1].noOtherDocumentsVerified=false,'DOCUMENT_STATE_UNPROVEN');
denies('dialogo modal ou estado desconhecido',x=>delete x.current.windows[1].noModalDialogVerified,'DOCUMENT_STATE_UNPROVEN');
denies('snapshot com HWND repetido',x=>x.current.windows.push(testWin),'INCOMPLETE_SNAPSHOT');
denies('geracao da janela nao comprovada',x=>x.after.windows[1].windowGenerationVerified=false,'WINDOW_GENERATION_UNPROVEN');
denies('HWND reutilizado no mesmo processo',x=>{x.current.windows[1].windowGenerationId='another-generation';x.current.windows[1].windowCreatedAt=1350;},'WINDOW_IDENTITY_CHANGED');

// Ativação empacotada: o processo pode preexistir; exige janela NOVA independente.
function packagedFixture(){
  const x=fixture();
  x.launch={...old,callId:x.callId,attribution:'PACKAGED_APP_ACTIVATION',executableVerified:true,ownerVerified:true,
    aumid:'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App',packageFamilyVerified:true,newWindowProven:true,
    activationAt:1050,activatedPid:old.pid};
  const nova={...old,hwnd:'201',windowGenerationId:'new-generation',windowCreatedAt:1150,
    windowGenerationVerified:true,pristineTestWindowVerified:true,noOtherDocumentsVerified:true,noModalDialogVerified:true};
  x.after.windows.push(structuredClone(nova));x.current.windows.push(structuredClone(nova));
  return x;
}
test('UWP com processo preexistente e janela nova independente produz candidato',()=>{
  const r=assess(packagedFixture());
  assert.equal(r.eligible,true);assert.equal(r.status,'CANDIDATE_ONLY');assert.equal(r.target.hwnd,'201');
});
function deniesPackaged(name,mutate,reason){
  test(name,()=>{const x=packagedFixture();mutate(x);const r=assess(x);assert.equal(r.eligible,false);assert.equal(r.status,reason);});
}
deniesPackaged('AUMID empacotado incorreto',x=>x.launch.aumid='Outro.App!App','UNPROVEN_LAUNCH');
deniesPackaged('família do pacote não comprovada',x=>x.launch.packageFamilyVerified=false,'UNPROVEN_LAUNCH');
deniesPackaged('nova janela não comprovada',x=>x.launch.newWindowProven=false,'UNPROVEN_LAUNCH');
deniesPackaged('janela anterior reutilizada',x=>{x.after.windows=x.after.windows.filter(w=>w.hwnd!=='201');x.current.windows=x.current.windows.filter(w=>w.hwnd!=='201');},'WINDOW_AMBIGUOUS_OR_MISSING');
deniesPackaged('duas janelas novas',x=>{const nova=x.after.windows.find(w=>w.hwnd==='201');x.after.windows.push({...nova,hwnd:'202'});},'WINDOW_AMBIGUOUS_OR_MISSING');
deniesPackaged('evento anterior à ativação',x=>x.launch.activationAt=1200,'WINDOW_GENERATION_UNPROVEN');
deniesPackaged('janela preexistente alterada',x=>{x.current.windows[0].windowGenerationId='changed';},'PREVIOUS_WINDOW_CHANGED');
