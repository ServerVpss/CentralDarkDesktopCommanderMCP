// Persistente e somente no dispositivo: pareamento aprovado pelo dono,
 // token guardado em arquivo local restrito e heartbeat no Gateway existente.
import { chmodSync, closeSync, constants, existsSync, fstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { homedir, hostname } from "node:os";
import { basename, dirname, join, resolve, win32 } from "node:path";
import { SERVER_ORIGIN, checkRemoteConfig } from "./remote-config.mjs";
import { validateConsentLocation } from "./pairing-test.mjs";
import { createLinuxExactExecutor } from "./linux-exact-executor.mjs";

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
        let content;
        if (process.platform === "linux") {
          const fd = openSync(file,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
          try {
            const stat = fstatSync(fd);
            if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1 ||
                (stat.mode & 0o777) !== 0o600 || stat.size > 524288) return null;
            content = readFileSync(fd,"utf8");
          } finally { closeSync(fd); }
        } else content = readFileSync(file,"utf8");
        const data = JSON.parse(content);
        return data && typeof data === "object" && uuid.test(data.device_id || "") && opaque.test(data.token || "") ? data : null;
      } catch { return null; }
    },
    save(data) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      const tmp = file + "." + randomUUID() + ".tmp";
      writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", {encoding:"utf8",mode:0o600,flag:"wx"});
      try {
        chmodSync(tmp,0o600);
        renameSync(tmp,file);
      } finally {
        if (existsSync(tmp)) try { unlinkSync(tmp); } catch {}
      }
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

export async function pairHeadless({ fetchImpl, notify, delay, monotonicNow, deviceName, aborted }) {
  const pair = await json(await post(fetchImpl, "/device/headless/code", { device_name: deviceName }), "Não foi possível iniciar o pareamento Linux");
  const consent = new URL(pair.verification_uri);
  if (!uuid.test(pair.pair_id || "") || !opaque.test(pair.device_code || "") ||
      !codePattern.test(pair.user_code || "") || !Number.isInteger(pair.interval) || pair.interval < 2 ||
      !Number.isInteger(pair.expires_in) || pair.expires_in < 1 || pair.expires_in > 180 ||
      consent.origin !== SERVER_ORIGIN || consent.pathname !== "/mcp-autorizar" ||
      consent.username || consent.password || consent.hash ||
      consent.search !== "?headless_pair=" + pair.pair_id) {
    throw new Error("Solicitação de pareamento Linux inválida.");
  }
  notify("Abra em qualquer navegador: " + consent.href);
  notify("Código de pareamento: " + pair.user_code);
  const deadline = monotonicNow() + pair.expires_in * 1000;
  let interval = pair.interval * 1000;
  while (!aborted() && monotonicNow() < deadline) {
    await delay(interval);
    if (aborted() || monotonicNow() >= deadline) break;
    const response = await post(fetchImpl, "/device/headless/token", { pair_id:pair.pair_id, device_code:pair.device_code })
      .catch(() => null);
    if (!response || response.status >= 500) continue;
    const grant = await response.json();
    if (grant.error === "authorization_pending") continue;
    if (grant.error === "slow_down") { interval += 5000; continue; }
    if (!response.ok || grant.token_type !== "Bearer" || !uuid.test(grant.device_id || "") ||
        !uuid.test(grant.owner_user_id || "") || !opaque.test(grant.access_token || "") ||
        !opaque.test(grant.refresh_token || "") || !["lease", "persistent"].includes(grant.binding_mode) ||
        !Number.isFinite(Date.parse(grant.token_expires_at))) {
      throw new Error("O servidor não confirmou a autorização do dispositivo Linux.");
    }
    return {device_id:grant.device_id,owner_user_id:grant.owner_user_id,token:grant.access_token,
      refresh_token:grant.refresh_token,token_expires_at:grant.token_expires_at,
      binding_mode:grant.binding_mode,device_name:deviceName};
  }
  if (aborted()) return null;
  throw new Error("Tempo de pareamento Linux encerrado.");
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
    listTools: () => client.listTools(),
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
  deviceName = process.env.CENTRALDARK_DEVICE_NAME || (process.platform === "win32" ? process.env.COMPUTERNAME : hostname()) || "SEGREDO",
  storage = fileStorage(),
  heartbeatMs = 20000,
  maxWaitMs = 180000,
  maxHeartbeats = Infinity,
  runEngineOnce = false,
  engineRunner = null,
  engineSessionFactory = null,
  dispatchPollMs = 3000,
  maxDispatchPolls = Infinity,
  headless = false,
  headlessExecutorFactory = process.platform === "linux" ? createLinuxExactExecutor : null,
  allowPairing = true,
  notepadPolicy,
  signal,
} = {}) {
  if (notepadPolicy !== undefined && typeof notepadPolicy !== "boolean") throw new Error("Política local inválida.");
  const aborted = () => signal?.aborted === true;
  event("Inicializando cliente remoto e configuração.");
  await checkRemoteConfig(fetchImpl, headless ? { mode:"headless" } : undefined);
  let session = storage.load();
  if (headless && session && !uuid.test(session.owner_user_id || ""))
    throw new Error("A sessão armazenada precisa ser migrada pelo dono antes de usar o agente headless.");
  if (session) event("Sessão local encontrada; verificando conexão.");
  // A decisão local acompanha somente a sessão pareada; uma nova identidade não a herda.
  const localConsent = () => notepadPolicy !== false && session?.notepad_start_optin === true;
  const capabilities = { runtime: "node", remote_execution: "not_verified", notepad_start_optin: false };
  let engine = null;
  const ensureEngine = async () => {
    if (!engine) {
      event("Inicializando motor MCP local.");
      engine = engineSessionFactory ? await engineSessionFactory() : await createLocalEngineSession();
      event("Motor MCP local conectado.");
    }
    return engine;
  };
  async function closeEngine() {
    const current = engine;
    engine = null;
    if (current) await current.close().catch(() => {});
  }
  let linuxExecutor = null;
  if (headless && runEngineOnce && !engineRunner && headlessExecutorFactory) {
    try {
      linuxExecutor = headlessExecutorFactory({fetchImpl,event,sessionFile:defaultSessionFile(),getSession:()=>session,
        getEngine:ensureEngine,closeEngine,saveSession:delta=>{
          const next = {...session,...delta};
          storage.save(next);
          session = next;
        }});
    } catch { event("Executor Linux indisponível: manifesto local ausente ou inválido."); }
  }
  const deviceIdentity = () => headless ? {expected_owner_user_id:session.owner_user_id,device_id:session.device_id} : {};
  const heartbeatBody = () => ({...deviceIdentity(),capabilities:linuxExecutor?.capabilities() ?? capabilities});
  function acceptHeartbeat(body) {
    if (body?.ok !== true || body.device_id !== session.device_id) return false;
    linuxExecutor?.heartbeat(body);
    return true;
  }
  function pairingRequired() {
    const error = new Error("Sessão do dispositivo indisponível. Execute remote --enroll no terminal para autorizar.");
    error.code = "PAIRING_REQUIRED";
    return error;
  }

  // "ok" | "auth" (sessão rejeitada; renovar/parear) | "unavailable" (Gateway fora; aguardar e repetir)
  async function heartbeatAttempt() {
    capabilities.notepad_start_optin = Boolean(localNotepadArguments({command:"notepad.exe",timeout_ms:5000},{consent:localConsent()}));
    let response;
    try { response = await post(fetchImpl, "/device/heartbeat", heartbeatBody(), session.token); }
    catch { linuxExecutor?.suspend(); return "unavailable"; }
    const body = await response.json().catch(() => null);
    if (response.ok && acceptHeartbeat(body)) return "ok";
    linuxExecutor?.suspend();
    if (response.status === 401 && session.refresh_token) {
      let refreshed;
      try { refreshed = await post(fetchImpl, "/device/token/refresh", deviceIdentity(), session.refresh_token); }
      catch { return "unavailable"; }
      const data = await refreshed.json().catch(() => null);
      if (headless && [429,500,502,503,504].includes(refreshed.status)) return "unavailable";
      if (!refreshed.ok || data?.ok !== true || data.device_id !== session.device_id || !opaque.test(data.token || "")) return "auth";
      if (headless && !opaque.test(data.refresh_token || "")) return "auth";
      session = { ...session, token: data.token, token_expires_at: data.token_expires_at || session.token_expires_at,
        ...(headless ? {refresh_token:data.refresh_token} : {}) };
      storage.save(session);
      try {
        const retry = await post(fetchImpl, "/device/heartbeat", heartbeatBody(), session.token);
        const retryBody = await retry.json().catch(() => null);
        if (retry.ok && acceptHeartbeat(retryBody)) return "ok";
        return headless && (retry.status >= 500 || retry.status === 429) ? "unavailable" : "auth";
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
    if (!allowPairing) throw pairingRequired();
    if (headless) {
      session = await pairHeadless({fetchImpl,notify,delay,monotonicNow,deviceName,aborted});
      if (!session) return {connected:false,device_id:null,heartbeats:0};
    } else {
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
    }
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

  if (headless) {
    notify("Presença confirmada: " + (session.device_name || deviceName) + " (" + session.device_id + "). Vínculo: " + session.binding_mode + ".");
  } else {
    notify("Dispositivo ONLINE: " + (session.device_name || deviceName) + " (" + session.device_id + "). Heartbeat a cada " + Math.round(heartbeatMs / 1000) + "s. Ctrl+C encerra.");
  }
  event("Sessão conectada; heartbeat confirmado a cada " + Math.round(heartbeatMs / 1000) + "s.");
  if (runEngineOnce && !aborted()) {
    try {
      if (linuxExecutor) {
        await linuxExecutor.probe();
        if (linuxExecutor.capabilities().queue_consumer_ready) await heartbeatAttempt();
      } else if (engineRunner) {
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
    if (!runEngineOnce || (headless && !linuxExecutor)) return;
    let polls = 0;
    while (!dispatchAborted()) {
      if (linuxExecutor) {
        try { await linuxExecutor.poll(dispatchAbort.signal); }
        catch { event("Fila autorizada Linux indisponível; próxima tentativa reutiliza a sessão."); }
        polls++;
        if (polls >= maxDispatchPolls) return;
        await delay(dispatchPollMs);
        continue;
      }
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
    await linuxExecutor?.probe();
    let result = await heartbeatAttempt();
    if (result === "auth") throw headless && !allowPairing ? pairingRequired() :
      new Error("Sessão do dispositivo expirada ou revogada; inicie novamente para parear.");
    let attempt = 0;
    while (result === "unavailable" && !aborted()) {
      attempt++;
      const wait = Math.min(1000 * 2 ** attempt, 30000);
      event("Gateway indisponível; reconexão em " + Math.round(wait / 1000) + "s.");
      notify("Gateway indisponível; tentando reconectar em " + Math.round(wait / 1000) + "s (sessão do dispositivo preservada).");
      await delay(wait);
      result = await heartbeatAttempt();
      if (result === "auth") throw headless && !allowPairing ? pairingRequired() :
        new Error("Sessão do dispositivo expirada ou revogada; inicie novamente para parear.");
    }
    if (aborted()) break;
    beats++;
    event("Heartbeat confirmado pelo Gateway.");
  }
  } finally {
    dispatchAbort.abort();
    await Promise.allSettled([dispatchPromise]);
    await closeEngine();
    event("Cliente remoto encerrado; motor local desconectado.");
  }
  return { connected: true, device_id: session.device_id, heartbeats: beats };
}
