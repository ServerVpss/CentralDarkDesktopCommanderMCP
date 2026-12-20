// Persistente e somente no dispositivo: pareamento aprovado pelo dono,
 // token guardado em arquivo local restrito e heartbeat no Gateway existente.
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, win32 } from "node:path";
import { SERVER_ORIGIN, checkRemoteConfig } from "./remote-config.mjs";
import { validateConsentLocation } from "./pairing-test.mjs";

// #OBSERVACOES# @owner: cliente manual | @doc_ref: centraldark/README.md
// @last_updated: 2026-12-18T21:16:02Z | @implementado: proteção e anúncio local restrito do Notepad.
// @pendente: dispatcher auditado e prova em dispositivo físico; @next_cursor: validar consentimento local.
const CLIENT = "centraldark.remote-bridge";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const opaque = /^[A-Za-z0-9_-]{32,128}$/;
const codePattern = /^[A-F0-9]{4}-[A-F0-9]{4}$/;

// O opt-in já documentado para escrita na Casa não autoriza shell arbitrário.
// A aplicação é escolhida no próprio Windows; nenhum caminho vem da chamada.
export function localNotepadArguments(args, {platform=process.platform, env=process.env, consent}={}) {
  const legacy = env.CENTRALDARK_CASA_WRITE_ENABLED;
  const permitted = consent === true && (legacy === undefined || legacy === "true");
  if(platform!=="win32" || !permitted ||
     typeof env.SystemRoot!=="string" || !/^[A-Za-z]:\\/.test(env.SystemRoot) ||
     !win32.isAbsolute(env.SystemRoot) || env.SystemRoot.split(/[\\/]/).includes("..")) return null;
  if(!args || typeof args!=="object" || Array.isArray(args) ||
     Object.keys(args).some(k=>k!=="command" && k!=="timeout_ms") ||
     args.command!=="notepad.exe" || !Number.isInteger(args.timeout_ms) ||
     args.timeout_ms<1000 || args.timeout_ms>30000) return null;
  const executable=win32.join(env.SystemRoot,"System32","notepad.exe");
  if(/["\r\n%&|<>^()!]/.test(executable)) return null;
  return {command:'"'+executable+'"',timeout_ms:args.timeout_ms};
}

export function defaultSessionFile() {
  if (process.env.CENTRALDARK_DEVICE_SESSION_FILE) return process.env.CENTRALDARK_DEVICE_SESSION_FILE;
  const base = process.platform === "win32" && process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "CentralDark")
    : join(homedir(), ".centraldark");
  return join(base, "desktop-commander-device.json");
}

// Um escritor local por sessao: trava do SO, liberada inclusive na queda do processo.
async function acquireSessionWriter(file) {
  const full = resolve(file);
  mkdirSync(dirname(full), {recursive:true,mode:0o700});
  let key = join(realpathSync(dirname(full)),basename(full));
  if (process.platform === "win32") key = key.toLowerCase();
  const name = "centraldark-device-" + createHash("sha256").update(key).digest("hex").slice(0,32);
  const slash=String.fromCharCode(92);
  const address = process.platform === "win32" ? slash+slash+"."+slash+"pipe"+slash+name : String.fromCharCode(0)+name;
  if (process.platform !== "win32" && process.platform !== "linux") throw new Error("Trava local indisponivel nesta plataforma.");
  const server = createServer(socket => socket.destroy());
  try {
    await new Promise((ok,fail)=>{server.once("error",fail);server.listen({path:address,exclusive:true},()=>{server.removeListener("error",fail);ok();});});
  } catch(error) {
    if(error?.code === "EADDRINUSE") throw new Error("Sessao local em uso; encerre o outro cliente.");
    throw new Error("Nao foi possivel reservar o escritor da sessao local.");
  }
  return async()=>{await new Promise(ok=>server.close(()=>ok()));};
}

export function fileStorage(file = defaultSessionFile()) {
  return {
    acquire: () => acquireSessionWriter(file),
    load() {
      try {
        if (!existsSync(file)) return null;
        const data = JSON.parse(readFileSync(file, "utf8"));
        return data && typeof data === "object" && uuid.test(data.device_id || "") && opaque.test(data.token || "") ? data : null;
      } catch { return null; }
    },
    save(data) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      const tmp = file + ".tmp";
      writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
      try { chmodSync(tmp, 0o600); } catch {}
      renameSync(tmp, file);
      try { chmodSync(file, 0o600); } catch {}
    },
  };
}

async function post(fetchImpl, path, body, token) {
  return fetchImpl(new URL(path, SERVER_ORIGIN), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body),
  });
}

async function json(response, label) {
  if (!response.ok) throw new Error(label + " (HTTP " + response.status + ").");
  try { return await response.json(); } catch { throw new Error(label + ": resposta inválida."); }
}

// Motor existente do pacote (dist/index.js): conexão MCP persistente por
// stdio, reutilizada pela prova inicial e pelas chamadas do Gateway.
async function createLocalEngineSession() {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const { fileURLToPath } = await import("node:url");
  const enginePath = fileURLToPath(new URL("../dist/index.js", import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath, args: [enginePath],
    env: { ...process.env, DC_REMOTE_DEVICE: "true" }, stderr: "pipe",
  });
  const client = new Client({ name: "centraldark-remote", version: "0.3.6" }, { capabilities: {} });
  await client.connect(transport);
  return {
    callTool: (name, args) => client.callTool({ name, arguments: args || {} }, undefined, { timeout: 30000 }),
    close: async () => { await client.close().catch(() => {}); },
  };
}

export async function connectDevice(options={}) {
  const storage=options.storage ?? fileStorage();
  const release=typeof storage.acquire === "function" ? await storage.acquire() : async()=>{};
  try { return await connectDeviceSession({...options,storage}); }
  finally { await release(); }
}

async function connectDeviceSession({
  fetchImpl = globalThis.fetch,
  openBrowser = async (url) => { const { default: open } = await import("open"); await open(url, { wait: false }); },
  notify = console.log,
  event = () => {},
  delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  monotonicNow = () => performance.now(),
  deviceName = process.env.CENTRALDARK_DEVICE_NAME || (process.platform === "win32" ? process.env.COMPUTERNAME : "") || "SEGREDO",
  storage = fileStorage(),
  heartbeatMs = 20000,
  maxWaitMs = 180000,
  maxHeartbeats = Infinity,
  runEngineOnce = false,
  engineRunner = null,
  engineSessionFactory = null,
  dispatchPollMs = 3000,
  maxDispatchPolls = Infinity,
  notepadPolicy,
  signal,
} = {}) {
  if (notepadPolicy !== undefined && typeof notepadPolicy !== "boolean") throw new Error("Política local inválida.");
  const aborted = () => signal?.aborted === true;
  event("Inicializando cliente remoto e configuração.");
  await checkRemoteConfig(fetchImpl);
  let session = storage.load();
  if (session) event("Sessão local encontrada; verificando conexão.");
  // A decisão local acompanha somente a sessão pareada; uma nova identidade não a herda.
  const localConsent = () => notepadPolicy !== false && session?.notepad_start_optin === true;
  const capabilities = { runtime: "node", remote_execution: "not_verified", notepad_start_optin: false };

  // "ok" | "auth" (sessão rejeitada; renovar/parear) | "unavailable" (Gateway fora; aguardar e repetir)
  async function heartbeatAttempt() {
    capabilities.notepad_start_optin = Boolean(localNotepadArguments({command:"notepad.exe",timeout_ms:5000},{consent:localConsent()}));
    let response;
    try { response = await post(fetchImpl, "/device/heartbeat", { capabilities }, session.token); }
    catch { return "unavailable"; }
    const body = await response.json().catch(() => null);
    if (response.ok && body?.ok === true && body.device_id === session.device_id) return "ok";
    if (response.status === 401 && session.refresh_token) {
      let refreshed;
      try { refreshed = await post(fetchImpl, "/device/token/refresh", {}, session.refresh_token); }
      catch { return "unavailable"; }
      const data = await refreshed.json().catch(() => null);
      if (!refreshed.ok || data?.ok !== true || data.device_id !== session.device_id || !opaque.test(data.token || "")) return "auth";
      session = { ...session, token: data.token, token_expires_at: data.token_expires_at || session.token_expires_at };
      storage.save(session);
      try {
        const retry = await post(fetchImpl, "/device/heartbeat", { capabilities }, session.token);
        const retryBody = await retry.json().catch(() => null);
        return retry.ok && retryBody?.ok === true && retryBody.device_id === session.device_id ? "ok" : "auth";
      } catch { return "unavailable"; }
    }
    return response.status >= 500 ? "unavailable" : "auth";
  }

  // Reinício do Gateway não encerra o cliente: a mesma sessão é reutilizada
  // com espera crescente (backoff) até o Gateway responder ou a sessão ser rejeitada.
  async function heartbeatWithRetry() {
    let attempt = 0;
    while (!aborted()) {
      const result = await heartbeatAttempt();
      if (result === "ok") return true;
      if (result === "auth") return false;
      attempt++;
      const wait = Math.min(1000 * 2 ** attempt, 30000);
      event("Gateway indisponível; reconexão em " + Math.round(wait / 1000) + "s.");
      notify("Gateway indisponível; tentando reconectar em " + Math.round(wait / 1000) + "s (sessão do dispositivo preservada).");
      await delay(wait);
    }
    return false;
  }

  if (!session || !(await heartbeatWithRetry())) {
    if (notepadPolicy !== undefined) throw new Error("Sessão local não confirmada; política não alterada.");
    if (aborted()) return { connected: false, device_id: session?.device_id || null, heartbeats: 0 };
    const pair = await json(await post(fetchImpl, "/device/pair/start", {
      device_name: String(deviceName).slice(0, 160), executor: "remote-bridge", surface: "tauri-windows-tray",
    }), "Não foi possível iniciar o pareamento");
    if (pair?.ok !== true || !uuid.test(pair.pair_id || "") || !opaque.test(pair.pair_secret || "") ||
        !codePattern.test(pair.code || "") || !Number.isFinite(Date.parse(pair.expires_at))) {
      throw new Error("Solicitação de pareamento inválida.");
    }
    const authorize = new URL("/authorize", SERVER_ORIGIN);
    authorize.searchParams.set("client_id", CLIENT);
    authorize.searchParams.set("pair_id", pair.pair_id);
    const page = await fetchImpl(authorize, { redirect: "manual", signal: AbortSignal.timeout(10000), headers: { "x-centraldark-pairing-route": "mcp-v1" } });
    if (page.status !== 302) throw new Error("Página de autorização indisponível (HTTP " + page.status + ").");
    const url = validateConsentLocation(page.headers.get("Location"), pair.pair_id);
    const browserUrl = new URL(url);
    browserUrl.hash = "pair_code=" + pair.code;
    notify("Entre na sua conta CentralDark, confira o código do terminal e clique em Confirmar.");
    notify("Código de pareamento: " + pair.code);
    try { await openBrowser(browserUrl.href); } catch { notify("Não foi possível abrir o navegador automaticamente. Reinicie o pareamento neste dispositivo."); }

    const deadline = monotonicNow() + maxWaitMs;
    let approved = null;
    while (!aborted() && monotonicNow() < deadline) {
      await delay(2000);
      if (aborted() || monotonicNow() >= deadline) break;
      const result = await json(await post(fetchImpl, "/device/pair/status", { id: pair.pair_id, secret: pair.pair_secret }), "Falha na consulta de pareamento");
      if (result?.status === "pending") continue;
      if (result?.status === "expired") throw new Error("Código expirado. Inicie novamente.");
      if (result?.status !== "approved" || !uuid.test(result.device_id || "") || !opaque.test(result.token || "") || !opaque.test(result.refresh_token || "")) {
        throw new Error("Não foi possível concluir o pareamento.");
      }
      approved = result;
      break;
    }
    if (!approved) throw new Error("Tempo de pareamento encerrado.");
    session = {
      device_id: approved.device_id, token: approved.token, refresh_token: approved.refresh_token,
      token_expires_at: approved.token_expires_at || null, device_name: String(deviceName).slice(0, 160),
    };
    storage.save(session);
    if (!(await heartbeatWithRetry())) throw new Error("O servidor não confirmou o heartbeat do dispositivo.");
  }

  if (notepadPolicy !== undefined) {
    if (aborted()) throw new Error("Política local não alterada: operação interrompida.");
    if (session.notepad_start_optin !== notepadPolicy) {
      const updated = { ...session, notepad_start_optin: notepadPolicy };
      storage.save(updated);
      session = updated;
    }
    if (!(await heartbeatWithRetry())) throw new Error("Política local salva; atualização do Gateway não confirmada.");
  }

  notify("Dispositivo ONLINE: " + (session.device_name || deviceName) + " (" + session.device_id + "). Heartbeat a cada " + Math.round(heartbeatMs / 1000) + "s. Ctrl+C encerra.");
  event("Sessão conectada; heartbeat confirmado a cada " + Math.round(heartbeatMs / 1000) + "s.");
  let engine = null;
  const ensureEngine = async () => {
    if (!engine) {
      event("Inicializando motor MCP local.");
      engine = engineSessionFactory ? await engineSessionFactory() : await createLocalEngineSession();
      event("Motor MCP local conectado.");
    }
    return engine;
  };
  if (runEngineOnce && !aborted()) {
    try {
      if (engineRunner) {
        const summary = await engineRunner();
        if (summary) notify("Motor local: " + summary);
      } else {
        const e = await ensureEngine();
        const result = await e.callTool("list_processes", {});
        const text = (result?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
        if (result?.isError) throw new Error(text.slice(0, 200) || "list_processes falhou");
        notify("Motor local: list_processes executou neste dispositivo (" + text.split(/\r?\n/).filter(Boolean).length + " processos).");
      }
    } catch {
      notify("Motor local indisponível. Confira a instalação local.");
      event("Motor MCP local indisponível.");
    }
  }
  // A mesma execução e claim são usados em cada tentativa de entrega. Um 409
  // após perda de resposta é indeterminado: não repetir a execução nem afirmar falha.
  async function deliver(call, payload, name) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      let response;
      try { response = await post(fetchImpl, `/device/calls/${call.id}/result`, payload, session.token); }
      catch {
        event("Entrega não confirmada: falha de comunicação; tentativa " + attempt + "/3, call_id=" + call.id + ".");
        if (attempt < 3 && !dispatchAborted()) { await delay(1000 * attempt); continue; }
        return false;
      }
      const body = await response.json().catch(() => null);
      if (response.ok && body?.ok === true && body.call?.id === call.id && body.call?.status === payload.status) {
        event("Gateway confirmou resultado " + payload.status + ": " + name + ", call_id=" + call.id + ".");
        return true;
      }
      event("Entrega não confirmada: HTTP " + response.status + ", call_id=" + call.id + (response.status === 409 ? "; estado da entrega indeterminado." : "."));
      if (response.status >= 500 && attempt < 3 && !dispatchAborted()) { await delay(1000 * attempt); continue; }
      return false;
    }
    return false;
  }
  const dispatchAbort = new AbortController();
  // Mesmo princípio do rememberCallId upstream, além do claim persistido no Gateway.
  const seenCallIds = new Set();
  signal?.addEventListener?.("abort", () => dispatchAbort.abort(), { once: true });
  const dispatchAborted = () => aborted() || dispatchAbort.signal.aborted;
  const dispatchPromise = (async () => {
    if (!runEngineOnce) return;
    let polls = 0;
    while (!dispatchAborted()) {
      try {
        const response = await fetchImpl(new URL("/device/calls/pending", SERVER_ORIGIN), {
          method: "GET", redirect: "error", signal: AbortSignal.timeout(10000),
          headers: { Authorization: "Bearer " + session.token, Accept: "application/json" },
        });
        if (response.status === 401) event("Busca de chamadas recusada: HTTP 401; aguardando renovação do heartbeat.");
        else if (response.ok) {
          const data = await response.json().catch(() => null);
          for (const call of Array.isArray(data?.calls) ? data.calls : []) {
            if (!uuid.test(call.id || "") || typeof call.claim_id !== "string" ||
                !/^[a-z_]{3,64}$/.test(call.tool_name || "")) {
              event("Chamada recebida inválida; execução recusada.");
              continue;
            }
            if (seenCallIds.has(call.id)) {
              event("Chamada duplicada ignorada: call_id=" + call.id + ".");
              continue;
            }
            seenCallIds.add(call.id);
            if (seenCallIds.size > 1000) seenCallIds.delete(seenCallIds.values().next().value);
            const name = call.tool_name;
            const started = monotonicNow();
            event("Chamada recebida: " + name + ", call_id=" + call.id + ".");
            let payload;
            try {
              const args = name === "start_process" ? localNotepadArguments(call.tool_args,{consent:localConsent()}) : (call.tool_args || {});
              if (!args) {
                payload = { status: "failed", error_message: "Execução local não autorizada pelo opt-in ou fora do escopo Notepad.", claim_id: call.claim_id };
                event("Execução local recusada por proteção: " + name + ", call_id=" + call.id + ".");
                await deliver(call, payload, name);
                continue;
              }
              const e = await ensureEngine();
              event("Executando ferramenta: " + name + ", call_id=" + call.id + ".");
              const result = await e.callTool(name, args);
              if (result?.isError) {
                payload = { status: "failed", result, error_message: "A ferramenta local retornou erro; consulte o resultado.", claim_id: call.claim_id };
                event("Ferramenta local retornou erro: " + name + ", call_id=" + call.id + ".");
              } else {
                payload = { status: "completed", result, claim_id: call.claim_id };
                event("Execução local concluída: " + name + ", call_id=" + call.id + ", duração=" + Math.max(0, Math.round(monotonicNow() - started)) + "ms; aguardando confirmação.");
              }
            } catch (error) {
              if (engine) await engine.close().catch(() => {});
              engine = null; // A próxima chamada cria outra sessão; esta não é reexecutada.
              const code = /^(?:[A-Za-z0-9_]{1,48}|-[0-9]{1,47})$/.test(error?.code || "") ? error.code : "ERRO_LOCAL";
              payload = { status: "failed", error_message: "Falha na execução local: " + code, claim_id: call.claim_id };
              event("Falha na execução local (" + code + "): " + name + ", call_id=" + call.id + ".");
            }
            await deliver(call, payload, name);
          }
        } else event("Busca de chamadas falhou: HTTP " + response.status + ".");
      } catch { event("Busca de chamadas indisponível; próxima tentativa reutiliza a sessão."); }
      polls++;
      if (polls >= maxDispatchPolls) return;
      await delay(dispatchPollMs);
    }
  })();
  let beats = 1;
  try {
  while (!aborted() && beats < maxHeartbeats) {
    await delay(heartbeatMs);
    if (aborted()) break;
    let result = await heartbeatAttempt();
    if (result === "auth") throw new Error("Sessão do dispositivo expirada ou revogada; inicie novamente para parear.");
    let attempt = 0;
    while (result === "unavailable" && !aborted()) {
      attempt++;
      const wait = Math.min(1000 * 2 ** attempt, 30000);
      event("Gateway indisponível; reconexão em " + Math.round(wait / 1000) + "s.");
      notify("Gateway indisponível; tentando reconectar em " + Math.round(wait / 1000) + "s (sessão do dispositivo preservada).");
      await delay(wait);
      result = await heartbeatAttempt();
      if (result === "auth") throw new Error("Sessão do dispositivo expirada ou revogada; inicie novamente para parear.");
    }
    if (aborted()) break;
    beats++;
    event("Heartbeat confirmado pelo Gateway.");
  }
  } finally {
    dispatchAbort.abort();
    await Promise.allSettled([dispatchPromise]);
    if (engine) await engine.close().catch(() => {});
    event("Cliente remoto encerrado; motor local desconectado.");
  }
  return { connected: true, device_id: session.device_id, heartbeats: beats };
}
