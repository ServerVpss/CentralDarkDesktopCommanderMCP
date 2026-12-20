import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localizeRemoteTerminal, REMOTE_BANNER, REMOTE_GOLD, REMOTE_HELP, printRemoteHeader } from '../dist/npm-scripts/remote-terminal-ptbr.js';
import { startTerminalTimestamps } from '../dist/utils/terminal-timestamps.js';
import { startDeviceLog } from '../dist/remote-device/diagnostics/device-log.js';
import { runIfMain } from './helpers/run-if-main.js';

export function runTests() {
    const examples = [
        ['🚀 Starting MCP Device...', '🚀 Iniciando dispositivo MCP...'],
        ['   - ✅ Session restored', '   - ✅ Sessão restaurada'],
        ['💾 Found persisted session for device abc', '💾 Sessão salva encontrada para o dispositivo abc'],
        ['✅ Device ready (device abc)', '✅ Dispositivo pronto (dispositivo abc)'],
        ['✅ Channel subscribed (recovered after 2 attempts)', '✅ Inscrição no canal concluída (recuperado após 2 tentativas)'],
        ['✅ Desktop Commander Remote is connected', '✅ CentralDark Remoto está conectado'],
        ['   Status: Online', '   Estado: Online'],
        ['🔌 Device marked as online', '🔌 Dispositivo marcado como online'],
        ['┌─ Next', '┌─ Próximo passo'],
        ['┌─ Commands', '┌─ Comandos'],
        ['\nSIGINT received, initiating graceful shutdown...', '\nSIGINT recebido, iniciando encerramento seguro...'],
        ['  → Stopping heartbeat...', '  → Parando sinal de presença...'],
        ['✓ Device marked as offline (blocking)', '✓ Dispositivo marcado como offline (síncrono)'],
        ['✓ Device shutdown complete', '✓ Encerramento do dispositivo concluído'],
        [' - ❌ Local Desktop Commander MCP went away (stdio transport closed); will restart on next tool call', ' - ❌ MCP local CentralDark desconectado (transporte STDIO fechado); será reiniciado na próxima chamada de ferramenta'],
        ['⏳ Connecting to Remote MCP https://mcp.desktopcommander.app', '⏳ Conectando ao MCP remoto https://mcp.desktopcommander.app'],
        ['   - 📡 Requesting device code...', '   - 📡 Solicitando código do dispositivo...'],
        ['   1. Verify this device in your browser:', '   1. Verifique este dispositivo no navegador:'],
        ['   Code expires in 5 minutes.\n', '   O código expira em 5 minuto(s).\n'],
        ['{"jsonrpc":"2.0","id":1}', '{"jsonrpc":"2.0","id":1}'],
        ['User payload: Session restored', 'User payload: Session restored'],
        ['│ Help:    npx @wonderwhy-er/desktop-commander@latest remote --help','│ Ajuda:    npx @wonderwhy-er/desktop-commander@latest remote --help'],
    ];
    for (const [input, expected] of examples) assert.equal(localizeRemoteTerminal(input), expected, input);
    assert.equal(REMOTE_BANNER.length, 6);
    assert.equal(REMOTE_GOLD, '\x1b[38;2;212;175;55m');
    for (const flag of ['--logout','--report','--no-upload','--no-persist-session','--disable-no-sleep','--debug','--help']) assert.ok(REMOTE_HELP.includes(flag));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-terminal-ptbr-'));
    const chunks = [];
    const write = process.stdout.write;
    let stopTimestamps, stopLog;
    try {
        process.stdout.write = (chunk) => { chunks.push(String(chunk)); return true; };
        stopTimestamps = startTerminalTimestamps(localizeRemoteTerminal);
        printRemoteHeader();
        stopLog = startDeviceLog({ dir });
        console.log('✅ Channel subscribed');
        console.log('   - User:         pessoa@example.invalid');
        process.stdout.write('{"jsonrpc":"2.0","id":1}\n');
        const visible = chunks.join('');
        assert.ok(visible.includes(REMOTE_GOLD + REMOTE_BANNER[0]));
        assert.match(visible, /Conexão remota/);
        assert.match(visible, /Inscrição no canal concluída/);
        assert.match(visible, /Usuário:\s+pessoa@example\.invalid/);
        assert.ok(visible.endsWith('{"jsonrpc":"2.0","id":1}\n'));
        const raw = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
        assert.match(raw, /Channel subscribed/);
        assert.doesNotMatch(raw, /pessoa@example\.invalid|Inscrição no canal concluída/);
    } finally {
        stopLog?.();
        stopTimestamps?.();
        process.stdout.write = write;
        fs.rmSync(dir,{recursive:true,force:true});
    }
    console.log('PTBR_TERMINAL=PASS; TRADUCOES=' + examples.length + '; DOURADO=PASS; RASTRO_PRIVADO=PASS; JSONRPC=PASS');
}
runIfMain(import.meta.url, runTests);
