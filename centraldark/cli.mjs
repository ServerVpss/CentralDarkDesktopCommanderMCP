#!/usr/bin/env node
import { SERVER_ORIGIN, SUPABASE_ORIGIN, checkRemoteConfig } from "./remote-config.mjs";
import { runPairingTest } from "./pairing-test.mjs";
import { connectDevice } from "./device-session.mjs";

const help = `CentralDark Desktop Commander MCP

Uso:
  desktop-commander remote --check   Verificar configuração remota
  desktop-commander remote --pair-test  Confirmar pareamento e revogar sessão de teste
  desktop-commander remote --enroll  Autorizar um dispositivo Linux no terminal e confirmar a sessão
  desktop-commander remote --resume  Reusar uma sessão Linux existente em segundo plano
  desktop-commander remote --notepad-inventory  Observar janelas locais sem alterá-las
  desktop-commander remote --notepad-policy allow|deny  Gravar política local do Notepad uma vez (cliente parado)
  desktop-commander remote --help    Exibir esta ajuda
  desktop-commander remote           Conectar este dispositivo (pareamento + heartbeat)

Domínio: ${SERVER_ORIGIN}
Supabase: ${SUPABASE_ORIGIN}

O primeiro uso pede a confirmação do dono no navegador. Depois, a sessão local
do dispositivo é reutilizada e o heartbeat mantém o dispositivo ONLINE.
Ctrl+C encerra a conexão. Ao conectar, o motor local é iniciado e uma leitura
(list_processes) é executada neste dispositivo como prova.`;

const args = process.argv.slice(2);
if (!args.length || args.length === 1 && ["--help", "-h"].includes(args[0]) ||
    args[0] === "remote" && args.length === 2 && ["--help", "-h"].includes(args[1])) {
  console.log(help);
} else if (args.length === 2 && args[0] === "remote" && args[1] === "--notepad-inventory") {
  const { observeNotepadWindows } = await import("./notepad-windows.mjs");
  const result = await observeNotepadWindows();
  if (!result.ok) { console.error("PENDENTE: " + result.status); process.exitCode = 1; }
  else {
    console.log("Notepad local: " + result.processes.length + " processo(s), " + result.windows.length + " janela(s) visível(is).");
    console.log("Observação parcial: não comprova geração de janela nem segurança de fechamento.");
  }
} else if (args.length === 3 && args[0] === "remote" && args[1] === "--notepad-policy" && ["allow","deny"].includes(args[2])) {
  if (process.platform !== "win32") { console.error("Política Notepad disponível somente no Windows."); process.exitCode = 1; }
  else {
    try { await connectDevice({ notepadPolicy: args[2] === "allow", maxHeartbeats: 1, runEngineOnce: false }); console.log("Política local do Notepad gravada; remote reutiliza a decisão. A quarentena do Gateway permanece independente."); }
    catch (error) { console.error("PENDENTE: " + (error instanceof Error ? error.message : "Não foi possível confirmar a política local.")); process.exitCode = 1; }
  }
} else if (args.length === 2 && args[0] === "remote" && args[1] === "--pair-test") {
  try { await runPairingTest(); }
  catch (error) {
    const msg=error instanceof Error && !["TypeError","SyntaxError","TimeoutError","AbortError"].includes(error.name) ? error.message : "Comunicação interrompida. Uma sessão de teste emitida expira em até cinco minutos.";
    console.error("PENDENTE: "+msg);process.exitCode=1;
  }
} else if (args[0] === "remote" && (args.length === 1 ||
    (process.platform === "linux" && args.length === 2 && ["--enroll","--resume"].includes(args[1])))) {
  // Reutiliza a rotação e o mascaramento upstream, sem interceptar mensagens
  // de pareamento (que podem conter código ou endereço de consentimento).
  let deviceLog;
  let stopTimestamps = () => {};
  let timestampsActive = false;
  try {
    const { DeviceLog } = await import("../dist/remote-device/diagnostics/device-log.js");
    deviceLog = new DeviceLog();
  } catch {
    console.error("Aviso: log persistente indisponível; eventos continuam no terminal.");
  }
  try {
    const { startTerminalTimestamps } = await import("../dist/utils/terminal-timestamps.js");
    stopTimestamps = startTerminalTimestamps();
    timestampsActive = true;
  } catch {
    console.error("Aviso: horário original indisponível; usando horário simplificado.");
  }
  const event = (message) => {
    const color = process.stdout.isTTY && !process.env.NO_COLOR
      ? (/falha|recusada|indisponível|não confirmada/i.test(message) ? "\x1b[33m"
        : /confirmou|conectad[oa]/i.test(message) ? "\x1b[32m" : "\x1b[36m") : "";
    const reset = color ? "\x1b[0m" : "";
    console.log(color + (timestampsActive ? "" : "[" + new Date().toISOString() + "] ") + message + reset);
    deviceLog?.record([message]);
  };
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const enroll = args[1] === "--enroll";
    await connectDevice({ signal: controller.signal, runEngineOnce:!enroll, event, headless:process.platform === "linux",
      ...(enroll ? {maxHeartbeats:1} : {}), allowPairing:args[1] !== "--resume" });
  } catch (error) {
    if (!controller.signal.aborted) {
      const msg = error instanceof Error && !["TypeError","SyntaxError","TimeoutError","AbortError"].includes(error.name) ? error.message : "Não foi possível conectar o dispositivo.";
      console.error("PENDENTE: " + msg);
      process.exitCode = error?.code === "PAIRING_REQUIRED" ? 78 : 1;
    }
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    stopTimestamps();
  }
} else if (args[0] === "remote" && args.length === 2 && args[1] === "--check") {
  try {
    console.log("CentralDark: verificando " + SERVER_ORIGIN);
    const info = await checkRemoteConfig(undefined, process.platform === "linux" ? {mode:"headless"} : undefined);
    console.log("Configuração confirmada: " + info.supabaseUrl);
    console.log("Execute remote para conectar este dispositivo com heartbeat.");
  } catch (error) {
    // Do not print response bodies, tokens or sensitive network error details.
    console.error("PENDENTE: " + (error instanceof Error && !["TypeError", "SyntaxError", "TimeoutError", "AbortError"].includes(error.name) ? error.message : "Não foi possível consultar a configuração remota."));
    process.exitCode = 1;
  }
} else {
  console.error("Comando indisponível nesta versão. Consulte remote --help.");
  process.exitCode = 1;
}
