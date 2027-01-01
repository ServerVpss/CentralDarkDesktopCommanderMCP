#!/usr/bin/env node
import { SERVER_ORIGIN, SUPABASE_ORIGIN, checkRemoteConfig } from "./remote-config.mjs";
import { runPairingTest } from "./pairing-test.mjs";
import { connectDevice, defaultSessionFile, fileStorage } from "./device-session.mjs";

const help = `CentralDark Desktop Commander MCP

Uso:
  desktop-commander remote --check   Verificar configuração remota
  desktop-commander remote --pair-test  Confirmar pareamento e revogar sessão de teste
  desktop-commander remote --enroll  Autorizar um dispositivo Linux no terminal e confirmar a sessão
  desktop-commander remote --resume  Reusar uma sessão Linux existente em segundo plano
  desktop-commander remote --continuous-access  Escolher acesso contínuo local
  desktop-commander remote --continuous-status  Ver o acesso contínuo local
  desktop-commander remote --continuous-disable  Desativar acesso contínuo sem desvincular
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
} else if (args.length===2&&args[0]==="remote"&&["--continuous-access","--continuous-status","--continuous-disable"].includes(args[1])) {
  try {
    const { readContinuousScope, prepareContinuousScope, saveContinuousScope, revokeContinuousScope }=await import("./linux-continuous-scope.mjs");
    const { inheritedLinuxIdentity }=await import("./linux-native-policy-v2.mjs");
    if(process.platform!=="linux")throw Error("Acesso contínuo disponível somente no Linux.");
    const file=defaultSessionFile(),session=fileStorage(file).load(),identity=inheritedLinuxIdentity();
    if(!session||session.binding_mode!=="persistent")throw Error("Vincule o dispositivo primeiro.");
    const state=readContinuousScope(file,session,identity);
    if(args[1]==="--continuous-status"){
      console.log("Acesso contínuo: "+(state?"Configuração local confirmada; a conexão deve selecionar estas permissões":"Desligado ou não confirmado"));
      if(state){console.log("Pastas: "+state.roots.length+"; comandos: "+state.commands.length);if(process.stdin.isTTY&&process.stdout.isTTY){console.log(JSON.stringify(state.roots.map(x=>x.path)));console.log(JSON.stringify(state.commands.map(x=>x.command)));}}
    }else{
      if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error("Abra o menu em um terminal local interativo como o usuário do serviço.");
      const {createInterface}=await import("node:readline/promises");
      const input=createInterface({input:process.stdin,output:process.stdout});
      try{
        if(args[1]==="--continuous-disable"){
          if(await input.question("Desativar acesso contínuo sem remover o vínculo? [s/N] ")==="s"){revokeContinuousScope(file);console.log("Acesso contínuo local desativado.");}
          else console.log("Nenhuma alteração.");
        }else{
          console.log("Acesso contínuo. Executando como "+(identity.uid===0?"Administrador":"Usuário comum")+".");
          console.log("Escolha pastas de projeto específicas e comandos exatos. Fora destas escolhas, a operação será recusada ou exigirá autorização pontual em uma conexão apropriada.");
          console.log("Dentro dos limites escolhidos não será preciso confirmar cada ação. As regras do computador continuam valendo.");
          const roots=[],commands=[];
          for(let i=0;i<8;i++){const value=await input.question("Pasta permitida absoluta (Enter para terminar): ");if(!value)break;roots.push(value);}
          console.log("Use executáveis reais e argumentos literais, por exemplo /usr/bin/id -u. Scripts, shell composto e comandos de administração exigem revisão pontual.");
          for(let i=0;i<8;i++){const value=await input.question("Comando permitido exato (Enter para terminar): ");if(!value)break;commands.push(value);}
          const record=prepareContinuousScope(file,session,identity,roots,commands);
          console.log("Pastas: "+JSON.stringify(record.roots.map(x=>x.path)));
          console.log("Comandos: "+JSON.stringify(record.commands.map(x=>x.command)));
          if(await input.question("Confirmar acesso contínuo? [s/N] ")==="s"){saveContinuousScope(file,session,identity,record);console.log("Acesso local registrado. Selecione estas permissões na conexão do dispositivo.");}
          else console.log("Nenhuma alteração.");
        }
      }finally{input.close();}
    }
  }catch(error){console.error("PENDENTE: "+(error instanceof Error?error.message:"Acesso contínuo não confirmado."));process.exitCode=1;}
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
