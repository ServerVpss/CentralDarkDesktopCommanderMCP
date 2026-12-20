// Candidato para o cliente manual. Não expõe rota nem remove a quarentena.
// #OBSERVACOES# @owner: cliente manual | @doc_ref: centraldark/README.md
// @last_updated: 2026-12-19T04:50:02Z | @implementado: recibo tipado, preparação e fluxo único.
// @pendente: homologação física Windows | @next_cursor: executar na Casa.
import { createHash } from "node:crypto";
import { win32 } from "node:path";
import { assessNotepadCompensation } from "./notepad-assessment.mjs";
import { createNotepadReceiptStore } from "./notepad-receipts.mjs";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ticks = /^[0-9]{10,24}$/;
const hwnd = /^[1-9][0-9]{0,19}$/;
const pid = x => Number.isSafeInteger(x) && x > 0;
const invalid = status => ({ ok:false, status });
const normalizedPath = value => typeof value === "string" && /^[A-Za-z]:\\/.test(value)
  && !value.split(/[\\/]/).includes("..") ? win32.normalize(value).toLowerCase() : "";
function identity(w) {
  const path = normalizedPath(w?.executable);
  if (!hwnd.test(w?.hwnd || "") || !pid(w?.pid) || !ticks.test(w?.created_at || "") ||
      !path || win32.basename(path) !== "notepad.exe") return null;
  return { hwnd:w.hwnd, pid:w.pid, created_at:w.created_at, executable:path };
}
function sameWindow(a,b) {
  const x=identity(a),y=identity(b);
  return Boolean(x && y && x.hwnd===y.hwnd && x.pid===y.pid &&
    x.created_at===y.created_at && x.executable===y.executable);
}
function validSnapshot(snapshot) {
  return Array.isArray(snapshot) && snapshot.every(w=>identity(w)!==null);
}
const token = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.keys(value).sort().reduce((out, key) => (out[key] = canonical(value[key]), out), {});
  return value;
};
const msToTicks = ms => String((BigInt(ms) + 62135596800000n) * 10000n);
function baselineOf(before) {
  return {
    windows: before.windows.map(identity).sort((a, b) => a.hwnd.localeCompare(b.hwnd)),
    processes: before.processes.map(p => ({ pid: p.pid, created_at: p.created_at }))
      .sort((a, b) => a.pid - b.pid || a.created_at.localeCompare(b.created_at)),
  };
}
// Monta o recibo tipado a partir da avaliação local; nenhum texto de documento
// entra no recibo, apenas identidade e hashes de metadados.
export function buildNotepadReceipt({ callId, evidence, target }) {
  const image = normalizedPath(target?.imagePath);
  if (!uuid.test(callId || "") || !evidence?.before || !Array.isArray(evidence.before.windows) ||
      !Array.isArray(evidence.before.processes) || !hwnd.test(target?.hwnd || "") ||
      !pid(target?.pid) || !Number.isSafeInteger(target?.createdAt) || target.createdAt <= 0 ||
      !image || !token(target?.windowGenerationId) ||
      !Number.isSafeInteger(target?.windowCreatedAt) || target.windowCreatedAt <= 0 ||
      !token(target?.sessionId)) return null;
  const created = msToTicks(target.createdAt);
  return {
    version: 1,
    call_id: callId,
    state: "identified",
    window: { hwnd: target.hwnd, pid: target.pid, created_at: created, executable: image },
    shell: { pid: target.pid, created_at: created },
    baseline_sha256: createHash("sha256").update(JSON.stringify(baselineOf(evidence.before))).digest("hex"),
    window_generation_id: target.windowGenerationId,
    window_created_at: target.windowCreatedAt,
    session_id: target.sessionId,
  };
}
// Liga evidência → avaliação → recibo no CAS → readback, sem fechar a janela.
export async function prepareNotepadCompensation(callId, adapter) {
  if (!uuid.test(callId || "") || !adapter || typeof adapter.load !== "function" ||
      typeof adapter.create !== "function" || typeof adapter.captureEvidence !== "function")
    return invalid("ADAPTADOR_INDISPONIVEL");
  try {
    const evidence = await adapter.captureEvidence(callId);
    const assessment = assessNotepadCompensation(evidence);
    if (!assessment.eligible || assessment.callId !== callId)
      return invalid(assessment.status || "EVIDENCIA_INVALIDA");
    const receipt = buildNotepadReceipt({ callId, evidence, target: assessment.target });
    if (!receipt) return invalid("RECIBO_INVALIDO");
    if (!await adapter.create(receipt)) return invalid("RECIBO_NAO_PERSISTIDO");
    const readback = await adapter.load(callId);
    if (!readback || JSON.stringify(canonical(readback)) !== JSON.stringify(canonical(receipt)))
      return invalid("RECIBO_NAO_CONFIRMADO");
    return { ok: true, status: "RECIBO_PERSISTIDO", receipt: readback };
  } catch {
    return invalid("OPERACAO_INDETERMINADA");
  }
}
// Fluxo único: prepara o recibo, se ainda não existir, e tenta a compensação.
export async function runNotepadCompensation(callId, adapter) {
  if (!adapter || typeof adapter.load !== "function") return invalid("ADAPTADOR_INDISPONIVEL");
  try {
    if (!await adapter.load(callId)) {
      const prepared = await prepareNotepadCompensation(callId, adapter);
      if (!prepared.ok) return prepared;
    }
  } catch { return invalid("OPERACAO_INDETERMINADA"); }
  return compensateNotepadWindow(callId, adapter);
}
// Composição local apenas; não cria rota nem admite evidência do chamador MCP.
export function createLocalNotepadCompensationAdapter({sessionFile,windows}={}) {
  if(!windows || ["captureEvidence","inspect","postClose"].some(k=>typeof windows[k]!=="function"))
    throw new Error("WINDOWS_ADAPTER_REQUIRED");
  const receipts=createNotepadReceiptStore({sessionFile});
  return {
    ...receipts,
    captureEvidence:callId=>windows.captureEvidence(callId),
    // Reobservacao e leitura, nunca a captura inicial que abre o Notepad.
    observeEvidence:typeof windows.observeEvidence==="function" ? (callId,receipt)=>windows.observeEvidence(callId,receipt) : undefined,
    inspect:handle=>windows.inspect(handle),
    postClose:identity=>windows.postClose(identity),
  };
}

// shell deve ser identificado pelo adaptador local por PID E hora de criação;
// o PID retornado pelo motor sozinho não identifica o Notepad.
export function correlateNotepadWindow({callId,before,beforeProcesses,after,shell,expectedExecutable,
  windowGenerationId,sessionId,windowCreatedAt}) {
  const expected=normalizedPath(expectedExecutable);
  if (!uuid.test(callId || "") || !validSnapshot(before) || !validSnapshot(after) ||
      !Array.isArray(beforeProcesses) || !beforeProcesses.every(p=>pid(p?.pid) && ticks.test(p?.created_at || "")) ||
      !pid(shell?.pid) || !ticks.test(shell?.created_at || "") ||
      !expected || win32.basename(expected)!=="notepad.exe" ||
      !token(windowGenerationId) || !token(sessionId) ||
      !Number.isSafeInteger(windowCreatedAt) || windowCreatedAt<=0)
    return invalid("EVIDENCIA_INVALIDA");
  const candidates=after.filter(w=>{
    const id=identity(w);
    return id.executable===expected && BigInt(id.created_at)>BigInt(shell.created_at) && w.parent_pid===shell.pid &&
      w.parent_created_at===shell.created_at &&
      !before.some(old=>old.hwnd===id.hwnd) &&
      !beforeProcesses.some(old=>old.pid===id.pid && old.created_at===id.created_at);
  });
  if(candidates.length!==1) return invalid("JANELA_INDETERMINADA");
  const baseline={
    windows:before.map(identity).sort((a,b)=>a.hwnd.localeCompare(b.hwnd)),
    processes:beforeProcesses.map(p=>({pid:p.pid,created_at:p.created_at}))
      .sort((a,b)=>a.pid-b.pid || a.created_at.localeCompare(b.created_at))
  };
  return {ok:true,receipt:{
    version:1,call_id:callId,state:"identified",window:identity(candidates[0]),
    shell:{pid:shell.pid,created_at:shell.created_at},
    baseline_sha256:createHash("sha256").update(JSON.stringify(baseline)).digest("hex"),
    window_generation_id:windowGenerationId,window_created_at:windowCreatedAt,session_id:sessionId
  }};
}

// Somente adaptador local confiável pode fornecer snapshot, armazenamento CAS e
// envio de WM_CLOSE. postClose deve revalidar a identidade no ato do envio.
// Nunca matar processo nem aceitar HWND recebido da rede.
export async function compensateNotepadWindow(callId, adapter) {
  if(!uuid.test(callId || "") || !adapter || typeof adapter.load!=="function" ||
     typeof adapter.inspect!=="function" || typeof adapter.claimClose!=="function" ||
     typeof adapter.postClose!=="function" || typeof adapter.markClosed!=="function")
    return invalid("ADAPTADOR_INDISPONIVEL");
  try {
  const receipt=await adapter.load(callId);
  if(!receipt || receipt.version!==1 || receipt.call_id!==callId || !identity(receipt.window) ||
     !pid(receipt.shell?.pid) || !ticks.test(receipt.shell?.created_at || "") ||
     !/^[a-f0-9]{64}$/.test(receipt.baseline_sha256 || ""))
    return invalid("RECIBO_INVALIDO");
  if(receipt.state==="closed") return {ok:true,status:"JA_COMPENSADA"};
  if(receipt.state!=="identified" && receipt.state!=="close_requested")
    return invalid("ESTADO_INDETERMINADO");
  if(receipt.state==="identified") {
    // O avaliador não autoriza por si só: exige observação local completa e
    // recente, com geração da janela, identidade e estado dos documentos.
    // Sem observacao atual independente, preservar a janela e nao relancar.
    if(typeof adapter.observeEvidence!=="function")return invalid("OBSERVACAO_ATUAL_INDISPONIVEL");
    const evidence=await adapter.observeEvidence(callId,receipt);
    const assessment=assessNotepadCompensation(evidence);
    if(!assessment.eligible || assessment.callId!==callId)
      return invalid(assessment.status || "EVIDENCIA_INVALIDA");
    const target=assessment.target;
    const createdMs=Number(BigInt(receipt.window.created_at)/10000n-62135596800000n);
    if(target.hwnd!==receipt.window.hwnd || target.pid!==receipt.window.pid ||
       target.createdAt!==createdMs ||
       normalizedPath(target.imagePath)!==normalizedPath(receipt.window.executable) ||
       target.windowGenerationId!==receipt.window_generation_id ||
       target.windowCreatedAt!==receipt.window_created_at || target.sessionId!==receipt.session_id)
      return invalid("IDENTIDADE_DIVERGENTE");
  }
  const observed=await adapter.inspect(receipt.window.hwnd);
  if(observed===null) {
    if(receipt.state!=="close_requested") return invalid("JANELA_NAO_IDENTIFICAVEL");
    if(!await adapter.markClosed(callId,receipt)) return invalid("RECIBO_NAO_CONFIRMADO");
    return {ok:true,status:"FECHADA"};
  }
  if(!sameWindow(receipt.window,observed)) return invalid("IDENTIDADE_DIVERGENTE");
  if(receipt.state==="close_requested") return invalid("AGUARDANDO_FECHAMENTO");
  // CAS deve persistir antes do envio; uma segunda tentativa não reenvia WM_CLOSE.
  if(!await adapter.claimClose(callId,receipt)) return invalid("RECIBO_OCUPADO");
  const result=await adapter.postClose(receipt.window);
  if(result!==true) return invalid("FECHAMENTO_NAO_CONFIRMADO");
  const after=await adapter.inspect(receipt.window.hwnd);
  if(after!==null) return invalid("AGUARDANDO_FECHAMENTO");
  if(!await adapter.markClosed(callId,receipt)) return invalid("RECIBO_NAO_CONFIRMADO");
  return {ok:true,status:"FECHADA"};
  } catch {
    // O pedido pode ter chegado ao Windows. Não reenviar nem alegar sucesso.
    return invalid("OPERACAO_INDETERMINADA");
  }
}
