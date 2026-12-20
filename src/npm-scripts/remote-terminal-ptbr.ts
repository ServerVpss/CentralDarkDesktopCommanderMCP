// Apresentação PT-BR do cliente remoto CentralDark.
// Mensagens originais intactas para os diagnósticos e seus filtros de privacidade.
export const REMOTE_GOLD = '\x1b[38;2;212;175;55m';
const RESET = '\x1b[0m';
export const REMOTE_BANNER = [
    " ██████╗ ███████╗ ███╗   ██╗ ████████╗ ██████╗   █████╗  ██╗      ██████╗   █████╗  ██████╗  ██╗  ██╗",
    "██╔════╝ ██╔════╝ ████╗  ██║ ╚══██╔══╝ ██╔══██╗ ██╔══██╗ ██║      ██╔══██╗ ██╔══██╗ ██╔══██╗ ██║ ██╔╝",
    "██║      █████╗   ██╔██╗ ██║    ██║    ██████╔╝ ███████║ ██║      ██║  ██║ ███████║ ██████╔╝ █████╔╝",
    "██║      ██╔══╝   ██║╚██╗██║    ██║    ██╔══██╗ ██╔══██║ ██║      ██║  ██║ ██╔══██║ ██╔══██╗ ██╔═██╗",
    "╚██████╗ ███████╗ ██║ ╚████║    ██║    ██║  ██║ ██║  ██║ ███████╗ ██████╔╝ ██║  ██║ ██║  ██║ ██║  ██╗",
    " ╚═════╝ ╚══════╝ ╚═╝  ╚═══╝    ╚═╝    ╚═╝  ╚═╝ ╚═╝  ╚═╝ ╚══════╝ ╚═════╝  ╚═╝  ╚═╝ ╚═╝  ╚═╝ ╚═╝  ╚═╝"
] as const;
export const REMOTE_HELP = "Dispositivo MCP CentralDark Remoto\n\nUso:\n  desktop-commander remote [opções]\n\nOpções:\n  --logout              Revoga este dispositivo e remove as credenciais salvas\n  --report              Salva um ZIP de diagnóstico para o suporte, envia e sai\n                        (o dispositivo não inicia e nenhuma sessão é aberta)\n  --no-upload           Com --report: apenas salva o ZIP, sem enviar\n  --no-persist-session  Não reutiliza nem salva a autenticação nesta execução\n  --disable-no-sleep    Não impede a suspensão durante a execução remota\n  --debug               Ativa os registros detalhados de depuração\n  -h, --help            Mostra esta ajuda\n\nExemplos:\n  npx @wonderwhy-er/desktop-commander@latest remote\n  npx @wonderwhy-er/desktop-commander@latest remote --debug\n  npx @wonderwhy-er/desktop-commander@latest remote --logout\n  npx @wonderwhy-er/desktop-commander@latest remote --report\n\nNota:\n  --logout exige que o servidor confirme a revogação do dispositivo e do certificado MQTT.\n  As credenciais salvas são preservadas em caso de falha, para permitir nova tentativa.\n  Após sair com sucesso, será necessário parear este computador novamente.";

export function printRemoteHeader(): void {
    console.log();
    for (const line of REMOTE_BANNER) console.log(REMOTE_GOLD + line + RESET);
    console.log();
    console.log(REMOTE_GOLD + '🌐 Conexão remota' + RESET);
    console.log();
}

const TEXT: ReadonlyArray<readonly [string, string]> = [
    ["Connecting to Local Desktop Commander MCP using:","Conectando ao MCP local CentralDark usando:"],
    ["Connected to Desktop Commander MCP","Conectado ao MCP CentralDark"],
    ["Local Desktop Commander MCP error:","Erro no MCP local CentralDark:"],
    ["Failed to start Desktop Commander MCP:","Falha ao iniciar o MCP CentralDark:"],
    ["Local Desktop Commander MCP is not running; restarting it...","MCP local CentralDark não está em execução; reiniciando..."],
    ["Local Desktop Commander MCP restarted; device is online again","MCP local CentralDark reiniciado; dispositivo online novamente"],
    ["Could not restart local Desktop Commander MCP:","Não foi possível reiniciar o MCP local CentralDark:"],
    ["Starting MCP Device...","Iniciando dispositivo MCP..."],
    ["Connecting to Remote MCP ","Conectando ao MCP remoto "],
    ["Connected to Remote MCP","Conectado ao MCP remoto"],
    ["Found persisted session for device ","Sessão salva encontrada para o dispositivo "],
    ["Persisted session invalid:","Sessão salva inválida:"],
    ["Session restored","Sessão restaurada"],
    ["Authenticating with Remote MCP server...","Autenticando no servidor MCP remoto..."],
    ["Device ID assigned:","ID do dispositivo atribuído:"],
    ["Device ID changed:","ID do dispositivo alterado:"],
    ["Device ID authenticated:","ID do dispositivo autenticado:"],
    ["Device registered, but NOT reachable — no command can arrive yet:","Dispositivo registrado, mas INACESSÍVEL — ainda não pode receber comandos:"],
    ["Device ready (device ","Dispositivo pronto (dispositivo "],
    ["Device ready:","Dispositivo pronto:"],
    ["Retrying in the background; commands start working once you see \"✅ Device ready\".","Tentando novamente em segundo plano; os comandos funcionarão ao aparecer \"✅ Dispositivo pronto\"."],
    ["Desktop Commander Remote is connected","CentralDark Remoto está conectado"],
    ["Device: ","Dispositivo: "],
    ["Status: Online","Estado: Online"],
    ["Status: Offline","Estado: Offline"],
    ["Return to ChatGPT or Claude and continue your conversation.","Volte ao ChatGPT ou Claude e continue sua conversa."],
    ["Keep this Terminal running. You can minimize it.","Mantenha este terminal aberto. Você pode minimizá-lo."],
    ["Press Ctrl+C to disconnect.","Pressione Ctrl+C para desconectar."],
    ["Help:    ","Ajuda:    "],
    ["Log out: ","Sair:     "],
    ["Run these in a new Terminal, or after disconnecting.","Execute em outro terminal ou após desconectar."],
    ["Realtime channel is not open:","O canal em tempo real não está aberto:"],
    ["Device startup failed:","Falha ao iniciar o dispositivo:"],
    ["Stack trace:","Rastro do erro:"],
    ["Saved Remote MCP session belongs to another or unknown backend; re-authorization required","A sessão MCP remota salva pertence a outro servidor ou a um servidor desconhecido; nova autorização necessária"],
    ["Failed to load config:","Falha ao carregar a configuração:"],
    ["Failed to clear stale config:","Falha ao limpar a configuração antiga:"],
    ["Refusing to persist a session before validating the remote backend","Sessão não será salva antes da validação do servidor remoto"],
    ["Failed to release the device.json lock:","Falha ao liberar o bloqueio de device.json:"],
    ["Failed to save config:","Falha ao salvar a configuração:"],
    ["Failed to mark device offline:","Falha ao marcar o dispositivo como offline:"],
    ["Shutting down device...","Encerrando dispositivo..."],
    ["Stopping heartbeat...","Parando sinal de presença..."],
    ["Heartbeat stopped","Sinal de presença parado"],
    ["Unsubscribing from channel...","Cancelando inscrição no canal..."],
    ["Marking device offline...","Marcando dispositivo como offline..."],
    ["Shutting down desktop integration...","Encerrando integração com o computador..."],
    ["Desktop integration shut down","Integração com o computador encerrada"],
    ["Device shutdown complete","Encerramento do dispositivo concluído"],
    ["Graceful shutdown timed out, forcing exit...","Tempo de encerramento normal excedido; forçando saída..."],
    ["Error during shutdown:","Erro durante o encerramento:"],
    ["Fatal error during shutdown:","Erro fatal durante o encerramento:"],
    ["Shutdown error:","Erro no encerramento:"],
    ["Remote shutdown requested. Exiting...","Encerramento remoto solicitado. Saindo..."],
    ["Session persistence disabled — re-authorization required on every start","Persistência da sessão desativada — nova autorização necessária a cada início"],
    ["Channel subscribed","Inscrição no canal concluída"],
    ["Channel closed — ","Canal fechado — "],
    ["Channel error:","Erro no canal:"],
    ["Channel subscription timed out, Reconnecting...","Tempo de inscrição no canal excedido; reconectando..."],
    ["Channel joined but the device row could not be updated — not ready","Canal inscrito, mas o registro do dispositivo não pôde ser atualizado — não está pronto"],
    ["Presence tracked (device ","Presença registrada (dispositivo "],
    ["Device marked as ","Dispositivo marcado como "],
    ["Unsubscribed from tool call channel","Inscrição no canal de chamadas de ferramentas cancelada"],
    ["Channel self-healed during backoff — skipping recreate — ","Canal recuperado durante a espera — recriação dispensada — "],
    ["Cannot recreate channel - missing parameters","Não foi possível recriar o canal — parâmetros ausentes"],
    ["Recreating channel... (attempt ","Recriando canal... (tentativa "],
    ["Remote session restored after a transient sign-out","Sessão remota restaurada após uma desconexão temporária"],
    ["Remote session expired and could not be renewed.","Sessão remota expirada e não pôde ser renovada."],
    ["This device is now offline for remote calls; local tools still work.","O dispositivo está offline para chamadas remotas; as ferramentas locais continuam funcionando."],
    ["Restart the terminal running Desktop Commander to reconnect.","Reinicie o terminal do CentralDark para reconectar."],
    ["Failed to set session:","Falha ao definir a sessão:"],
    ["No user returned:","Nenhum usuário retornado:"],
    ["No valid session for offline update","Nenhuma sessão válida para atualizar o estado offline"],
    ["Missing Supabase configuration","Configuração do Supabase ausente"],
    ["Device offline update timed out","Tempo de atualização do estado offline excedido"],
    ["Failed to spawn update process:","Falha ao iniciar o processo de atualização:"],
    ["Error in blocking offline update:","Erro na atualização síncrona do estado offline:"],
    ["Failed to update device status:","Falha ao atualizar o estado do dispositivo:"],
    ["Closing MCP client...","Encerrando cliente MCP..."],
    ["MCP client closed","Cliente MCP encerrado"],
    ["MCP client close timeout or error:","Tempo excedido ou erro ao encerrar o cliente MCP:"],
    ["Closing MCP transport...","Encerrando transporte MCP..."],
    ["MCP transport closed","Transporte MCP encerrado"],
    ["MCP transport close timeout or error:","Tempo excedido ou erro ao encerrar o transporte MCP:"],
    ["Connecting this computer...","Conectando este computador..."],
    ["Device verified","Dispositivo verificado"],
    ["Requesting device code...","Solicitando código do dispositivo..."],
    ["Device code received","Código do dispositivo recebido"],
    ["Please complete authentication:","Conclua a autenticação:"],
    ["1. Verify this device in your browser:","1. Verifique este dispositivo no navegador:"],
    ["2. Make sure the code matches:","2. Confirme se o código corresponde:"],
    ["Could not open browser automatically.","Não foi possível abrir o navegador automaticamente."],
    ["Please visit:","Acesse:"],
    ["Waiting for authorization...","Aguardando autorização..."],
    ["Logged out. Saved device and MQTT credentials were removed.","Sessão encerrada. As credenciais salvas do dispositivo e MQTT foram removidas."],
    ["Start remote again to pair this computer from scratch.","Inicie o modo remoto novamente para parear este computador."],
    ["Logout did not complete:","Não foi possível encerrar a sessão:"],
    ["Verbose mode:","Modo detalhado:"],
    ["Platform:","Plataforma:"],
    ["DEBUG_MODE","MODO_DEPURAÇÃO"],
    ["No sleep mode enabled","Modo sem suspensão ativado"],
    ["Failed to start caffeinate:","Falha ao iniciar caffeinate:"],
    ["Start caffeinate","Iniciando caffeinate"],
    ["Next","Próximo passo"],
    ["Commands","Comandos"],
    ["User:         ","Usuário:             "],
    ["Device ID:    ","ID do dispositivo:   "],
    ["Device Name:  ","Nome do dispositivo: "],
    ["Version:      ","Versão:              "],
    ["Server URL:   ","URL do servidor:     "],
];

// Apenas a mensagem humana original (primeiro argumento do console).
// IDs, URLs, protocolo e argumentos/resultados de ferramentas não mudam.
const LEADING = /^(?:\s|\[DEBUG\]|\[ERROR\]|\[MQTT\]|[-→✓✗│┌└─]|\p{Extended_Pictographic}|\uFE0F|\u200D)*/u;

export function localizeRemoteTerminal(message: string): string {
    const prefix = message.match(LEADING)?.[0] ?? '';
    const body = message.slice(prefix.length);
    const translatedPrefix = prefix.replace('[DEBUG]', '[DEPURAÇÃO]').replace('[ERROR]', '[ERRO]');
    const signal = /^(SIGINT|SIGTERM) received, (initiating graceful shutdown\.\.\.|but already shutting down\.\.\.)$/.exec(body);
    if (signal) return translatedPrefix + signal[1] + (signal[2].startsWith('initiating')
        ? ' recebido, iniciando encerramento seguro...' : ' recebido, mas o encerramento já está em andamento...');
    const gone = /^Local Desktop Commander MCP went away \(([^\r\n]*)\); will restart on next tool call$/.exec(body);
    if (gone) {
        const reason = gone[1] === 'stdio transport closed' ? 'transporte STDIO fechado' : gone[1];
        return translatedPrefix + 'MCP local CentralDark desconectado (' + reason + '); será reiniciado na próxima chamada de ferramenta';
    }
    const code = /^Code expires in (\d+) minutes\.(\s*)$/.exec(body);
    if (code) return translatedPrefix + 'O código expira em ' + code[1] + ' minuto(s).' + code[2];
    for (const [en, pt] of TEXT) {
        if (!body.startsWith(en)) continue;
        if ((en === 'Next' || en === 'Commands') && body !== en) continue;
        let tail = body.slice(en.length);
        if (en === 'Channel subscribed') tail = tail.replace(/^ \(recovered after (\d+) attempts?\)/, (_m, count) =>
            ' (recuperado após ' + count + (count === '1' ? ' tentativa)' : ' tentativas)'));
        if (en === 'Device marked as ') tail = tail.replace(/^offline \(blocking\)/, 'offline (síncrono)');
        return translatedPrefix + pt + tail;
    }
    return message;
}
