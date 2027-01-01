# Pacote CentralDark em preparação

## Produção incremental em tempo real

<!-- CD-PRODUCTION-INCREMENTAL-20270101 -->
**Decisão do CHEFE — 01/01/2027.** Colocou no ar, é produção. O site e todos os componentes próprios deste produto evoluem continuamente sobre a instalação real em uso. A cada melhoria autorizada, aplicar o menor delta, validar de forma proporcional, publicar e implantar imediatamente pelo mecanismo oficial, conferir o funcionamento real e registrar no [checkpoint único](../checkpoint/README.md#direção-vigente-do-chefe--produção-incremental-em-tempo-real-01012027). Não exigir ambiente separado permanente, pausa de homologação ou confirmação repetida entre etapas elegíveis.

- Versionamento: sequência numérica crescente, incrementando o último número nas atualizações normais. Próxima publicação numérica proposta após o histórico `0.3.8-alpha.4`: `0.3.9`, seguida de `0.3.10`, `0.3.11`. Sem sufixos alpha/beta/RC nem prerelease nas novas publicações de produção. Preservar tags, assinaturas e artefatos históricos.
- Implantação: atualizar a instalação ativa, não criar outra. Reinício do componente afetado e indisponibilidade breve são aceitáveis durante esta fase de uso pelo CHEFE. Restaurar funcionamento e conferir; reavaliar a tolerância quando houver clientes ou dependências externas relevantes.
- Segurança: manter validações e gates obrigatórios, assinatura, integridade, reversão, identidade, permissões, dados e escritor único. Testar não é criar um canal de pré-lançamento. Não ampliar autoridade nem ignorar falha material.
- Aplicação técnica: a política entra em vigor como decisão documental; a adequação dos scripts de versão, publicação, distribuição e atualização fica registrada no checkpoint. As receitas e relatos anteriores permanecem histórico, não exigências de pausa ou nomenclatura para novas entregas.

<!-- /CD-PRODUCTION-INCREMENTAL-20270101 -->

## Estado após sincronização upstream — 2026-12-20

- Base oficial: `wonderwhy-er/DesktopCommanderMCP` em `f39c8a1d5811364c051012a83ccafd72d775c9dd`.
- O motor, `src/`, `scripts/`, `docs/`, `README.md`, `package.json`, `package-lock.json` e os demais arquivos fora das pastas CentralDark passam a seguir a versão upstream.
- A implementação própria permanece em `centraldark/` e `web/`. A pasta `.github/` combina os workflows upstream com os workflows CentralDark. A pasta `test/` volta à suíte upstream atual; os testes específicos da integração permanecem em `centraldark/test/`.
- A extensão anterior `src/tools/windows-notepad.ts` e seu teste `test/test-notepad-context.js` não foram mantidos: pertenciam a código fora das pastas preservadas e não existem no upstream. Os experimentos locais em `centraldark/` continuam separados e não são promovidos automaticamente ao catálogo MCP.
- O `docker-compose.yml` da raiz era exclusivo do fork e foi removido. O Dockerfile continua sendo o original upstream, que inicia o motor MCP por STDIO. Este repositório não deve ser implantado como um servidor HTTP por esse Compose antigo.
- O pacote raiz volta ao contrato upstream. Até a integração de distribuição própria, executar a CLI CentralDark diretamente com `node centraldark/cli.mjs`.
- Esta sincronização não executa deploy nem altera contêineres ativos.

As seções históricas abaixo registram etapas anteriores. Quando houver diferença, este estado pós-sincronização e os arquivos atuais são a referência.

---

## Identidade do produto — CD-PRODUCT-BOUNDARY-20261219

O DesktopCommanderMCP CentralDark é um produto comercial independente de acesso a dispositivos autorizados. Este fork é o owner de seu motor, cliente/instalador, site, contas, pareamento, catálogo de ferramentas do produto e administração de dispositivos próprios. A inteligência de coordenação e administração interna da CentralDark não faz parte do catálogo vendido. Cada cliente conserva seus próprios limites de acesso e dados. Infraestrutura compartilhada não concede acesso administrativo interno. Preservar os testes, controles de autorização e publicação do próprio produto; não importar o catálogo ou juiz administrativo de outro produto. Esta declaração define a finalidade e a fronteira do produto; não afirma que a integração técnica, a distribuição ou o isolamento em produção já estejam concluídos.

### Continuidade comercial — corte de owner (20/12/2026)

**Regra vigente:** [CD-PRODUCT-BOUNDARY-20261219](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/ARQUITETURA/CENTRALDARK-REMOTE-MCP-GATEWAY.md#cd-product-boundary-20261219). Este repositório é o único owner da implementação, testes, release e operação do DesktopCommanderMCP comercial. O MCP geral pertence ao Core/Hermes; a [PR Core #2236](https://github.com/ServerVpss/CentralDark/pull/2236) não recebe novos deltas comerciais. Seus recibos anteriores são histórico, não destino de escrita. A [PR do fork #1](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/1) já foi integrada; conservar seu histórico e usar a [PR #3 de continuidade deste fork](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3).

**API do produto:** `https://mcp.centralldark.com/api/mcp` é o endpoint público pretendido. Não encaminhar credenciais nem chamadas comerciais a `api.centralldark.com` ou ao Gateway interno do Core. Reutilizar somente infraestrutura autorizada com isolamento de identidade, dados e permissões. O portal e o Supabase compartilhado não tornam os produtos um só.

**Checkpoint único do produto:** [checkpoint/README.md](../checkpoint/README.md). Este é o registro ativo exclusivo de roadmap, checklist, descobertas, último PASS e NEXT_CURSOR. Os recibos C07/C08 foram preservados por referência; não manter um cursor concorrente neste README. A prova histórica anterior de 502/405 foi superada pelo [último C08 registrado na PR #3](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891609117). Consulte o checkpoint antes de retomar; após a integração desta PR, o próximo PR comercial aplicável mantém o mesmo arquivo.

As propostas anteriores de absorção integral do MCP geral (incluindo o inventário de 164 ferramentas) foram superadas pela decisão de 19/12. Preservar os recibos como histórico; não utilizá-los como roteiro ativo de migração ou autorização.

O motor upstream e os scripts de desenvolvimento originais continuam no repositório. O pacote raiz tem nome próprio, está privado e seu binário é a CLI CentralDark. Não há publicação NPM, release ou transferência de sessões do Desktop Commander original nesta etapa.

O contrato de descoberta usa GET https://mcp.centralldark.com/api/mcp-info: protocol = centraldark-device-v1, supabaseUrl = projeto CentralDark e supabasePublishableKey = chave pública. A CLI verifica exclusivamente a origem fixa e não envia tokens nem segue redirecionamentos. Por segurança, o comando remote não inicia o motor até existir a implementação validada de sessões de dispositivo segregadas; --check verifica somente descoberta, nunca prova pareamento ou conectividade.

Antes de liberar o motor: adaptar device/start, device/poll, device/revoke, regras RLS por sessão de dispositivo e canais Realtime privados; testar revogação, replay, usuário cruzado, expiração, concorrência e chamada de teste. Não reutilizar sessão administrativa nem conceder ao dispositivo a identidade completa do administrador. Adaptar os instaladores, diagnóstico, telemetria, diretório de dados e pipeline de publicação upstream antes de publicar.

O Supabase Auth da aplicação web permanece no projeto existente. Não há credenciais privadas no código.


<!-- CD-SINGLE-ACTIVE-INSTALLATION-20270101 -->
## Instalação ativa única e atualização

O CentralDark Commander MCP adota a [regra canônica de instalação ativa única e faxina](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/RULES.md#-lei-oficial-baixar-só-o-necessário-testar-o-que-alterou-limpar-após-recibo) e o [contrato de atualização do Agente Remoto](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/apps/modulos/segredo-agente-remoto/docs/RELEASE.md#instalação-ativa-única-e-atualização). Manter uma única instalação funcional por dispositivo e perfil autorizado, com identidade e destino canônicos estáveis; atualizar a base efetivamente em uso em convergência com o motor/API oficial. Os rótulos C13.x, V2/V3 e candidatos de compilação são proveniência técnica, não instalações comerciais concorrentes. As versões publicadas e instaladas são distintas e devem vir de manifestos/metadados verificáveis, com versão, commit e hash do artefato. Reutilizar o instalador, serviço e atualização existentes; preparar candidatos/rollback isolados apenas quando necessários. Antes de substituir, verificar integridade, compatibilidade, chamadas pendentes e autorização; depois comprovar inicialização, pareamento, execução remota autorizada e contraprova. Se falhar, recuperar o último estado funcional. Após validação, inventariar cópias obsoletas, verificar ausência de consumidores, preservar histórico e recuperação necessária e obter aprovação humana registrada dos alvos exatos antes de excluir. Reler e registrar no [checkpoint existente](../checkpoint/README.md). Não apagar fontes, releases, dados, sessões ou recibos; não misturar DEV/PROD autorizados, máquinas ou contas. Nenhuma nova autorização ou mudança automática de runtime decorre desta regra.

Fonte da decisão: [commit canônico](https://github.com/ServerVpss/CentralDark/commit/f668366f4ef144cc44e7ed5a917eb6a0fea4a18b).
<!-- /CD-SINGLE-ACTIVE-INSTALLATION-20270101 -->

## Prova de pareamento

### Pareamento headless Linux em bancada

O cliente existente usa o nome do host e exibe o link de consentimento e o código no terminal. A conta CentralDark é autenticada no navegador. A aprovação reaproveita as funções de vínculo do Supabase e só o processo que mantém o código secreto de dispositivo pode recolher a credencial. O fluxo está atrás de CENTRALDARK_HEADLESS_PAIRING_ENABLED e a descoberta anuncia headlessPairing somente quando o recurso está habilitado.

- node centraldark/cli.mjs remote --check verifica a descoberta de produção no Linux.
- node centraldark/cli.mjs remote --enroll faz a autorização assistida e sai após confirmar o heartbeat.
- node centraldark/cli.mjs remote --resume usa a sessão já salva. Se for necessário parear novamente, retorna 78 sem gerar outro link. Esse será o modo do serviço persistente.

Os quatro POSTs sob `/device/headless/` são `code`, `inspect`, `approve` e `token`. Encaminhe apenas esses caminhos no proxy existente, junto do consentimento em `/mcp-autorizar`. O vínculo inicial conserva as permissões do pareamento nativo. O servidor só anuncia prontidão de execução Linux para uma credencial marcada pelo pareamento, com a sessão do dispositivo e a impressão SHA-256 de `dist/commander-tool-manifest.json` configurada em `CENTRALDARK_HEADLESS_MOTOR_MANIFEST_SHA256`. O opt-in `CENTRALDARK_HEADLESS_PAIRING_ENABLED` fica desligado por padrão.

- A prova piloto usa `list_processes`, a primeira linha de `/etc/hostname` e `start_process` com o comando fixo `hostname`. O dono concede o conjunto exato e confirma localmente na VPS, como o usuário do serviço, com o comando registrado pelo agente. Cada execução de `hostname` exige autorização local vinculada à reserva e de uso único.
- O empacotador `scripts/remote/build-centraldark-linux-release.sh` exige uma versão e as chaves PEM de distribuição já aprovadas. Ele assina o manifesto SHA-256 e gera `install.sh` com a chave pública embutida. O instalador verifica a assinatura e o pacote antes de instalar as dependências pelo lockfile.
- O instalador pressupõe Node.js 22.12+ e npm disponíveis. O padrão é serviço systemd do usuário. `--user-systemd` registra no systemd do sistema com autorização administrativa, mas executa sob o usuário atual. `--root` executa como root e exige escolha explícita. O instalador só habilita serviço com vínculo persistente confirmado.
- A publicação de `/install.sh` e a retirada do acesso anterior dependem dos três recibos reais na Contabo pelo Commander próprio. Os testes de bancada não substituem essa etapa.

Backend proposto no PR https://github.com/ServerVpss/CentralDark/pull/2191. Após deploy coordenado e feature flag habilitada, use `npm run start:centraldark -- remote --pair-test`. A CLI abre somente a tela do domínio MCP, preenche o código exibido no terminal para conferência e clique explícito do administrador autenticado no Supabase, recebe uma sessão opaca exclusiva de cinco minutos, confirma via API e revoga. Não salva credenciais e não marca o dispositivo online. Não há chamadas de ferramenta. Falha na revogação é reportada como pendência. CI usa fixtures, não prova o login real.

## Cliente manual — confirmação de resultado

`@code_ref` `centraldark/device-session.mjs`, `centraldark/cli.mjs` ·
`@last_updated` 2026-12-18T21:01:52Z. O cliente distingue execução local de
confirmação do Gateway, verifica HTTP e resposta da mesma chamada e repete até
três vezes somente a entrega transitória com o mesmo claim, sem reexecutar a
ferramenta. HTTP 409 após falha de comunicação é indeterminado, não confirmação.
IDs repetidos no mesmo processo são ignorados; depois de erro do motor, uma
chamada posterior cria nova sessão, sem executar novamente a chamada anterior.
O terminal informa horário, ferramenta, call_id e duração sem argumentos ou
resultado. Eventos seguros usam o `DeviceLog` já existente do fork 0.3.6;
no arquivo, a proteção original mascara UUIDs, enquanto o terminal mostra o
call_id. Pareamento não é encaminhado ao logger persistente. A validação no
dispositivo físico e a compilação integral permanecem dependentes do ambiente.

Atualização `@code_ref` `centraldark/device-session.mjs` · `@last_updated`
2026-12-18T21:12:29Z: a preparação local de `start_process` é restrita ao
Notepad do diretório de sistema do Windows e exige o opt-in de escrita
`CENTRALDARK_CASA_WRITE_ENABLED=true` no processo local. Argumentos extras e
outros comandos são recusados. O Gateway ainda bloqueia a ferramenta: essa
preparação não é autorização nem prova de execução remota.

Atualização `@code_ref` `centraldark/device-session.mjs` · `@last_updated`
2026-12-18T21:16:02Z: o heartbeat anuncia um booleano de aptidão do Notepad
quando o teste local de Windows, opt-in e caminho passa. O dispatcher continua
sujeito ao manifesto de destrutivas; o anúncio não prova execução.

## Candidato de compensação do Notepad

`@code_ref` `centraldark/notepad-compensation.mjs` · `@last_updated`
2026-12-18T22:12:59Z. O candidato correlaciona snapshots por `call_id`, HWND,
PID, criação do processo e identidade do shell; recusa reutilização ou múltiplos
candidatos, inclusive processos anteriores sem janelas visíveis. Para compensar, exige adaptador local confiável, recibo com troca
atômica de estado e fechamento normal com revalidação da identidade; jamais
envia um segundo fechamento enquanto o primeiro está pendente. Um diálogo de
salvamento não é confirmado nem descartado automaticamente.

Atualização `@code_ref` `centraldark/notepad-assessment.mjs`,
`centraldark/notepad-compensation.mjs` · `@last_updated` 2026-12-18T22:20:47Z:
a avaliação recebida exige vínculo causal por handle direto, geração observada
da janela e prova local de que não há edição, outras abas ou diálogo modal.
Ela retorna apenas `CANDIDATE_ONLY`/`NONE`; o núcleo de compensação só consulta
o adaptador após essa avaliação e revalida o alvo contra o recibo. Entradas
devem vir do adaptador local, nunca do cliente MCP remoto.

**Limite:** apenas o núcleo de decisão foi testado com estados simulados. Ainda
não existe adaptador Win32 de geração/`WM_CLOSE` ligado à compensação, nem
teste físico de preservação de rascunhos. O
candidato não é chamado pelo dispatcher e a quarentena permanece ativa.

Atualização `@code_ref` `centraldark/notepad-windows.mjs`, `centraldark/cli.mjs`
· `@last_updated` 2026-12-18T22:41:14Z: `remote --notepad-inventory` usa
`EnumWindows` e `GetWindowThreadProcessId` na sessão Windows local e exibe
somente contagens. É observação parcial, sem títulos ou conteúdo dos documentos;
não comprova geração de HWND, rascunhos ou fechamento e não habilita a ação.
O inventário ainda depende de teste físico e continua `complete:false`.

Atualização `@code_ref` `centraldark/notepad-receipts.mjs`,
`centraldark/notepad-compensation.mjs` · `@last_updated` 2026-12-18T22:46:48Z:
o candidato pode usar recibos locais ao lado da sessão, sem alterar a sessão.
O arquivo é sincronizado antes da troca de estado e uma trava exclusiva limita
a transição a um escritor. O fechamento continua indisponível sem um adaptador
Win32 confiável. Durabilidade após falha e permissões ACL no Windows ainda
exigem teste físico; o código não promove esses gates. Se a plataforma não
oferecer `O_NOFOLLOW`, o armazenamento recusa acesso até existir uma
implementação nativa comprovada.

## Histórico — consolidação do motor MCP (proposta superada em 19/12/2026)

> Não executar esta antiga proposta de absorção do MCP geral. A fronteira vigente e o próximo cursor constam na seção de identidade acima. Os dados seguintes são evidências históricas.

Owner de destino único: este fork. Core conserva governança, memória e domínios; MCP atual permanece ativo até paridade integral comprovada. [Inventário de migração medido](mcp-migration-baseline.json): 164 ferramentas/27 famílias, 163 nomes ausentes no registro do fork, coincidência read_file ainda não equivalente (VPS versus filesystem local). O JSON é snapshot de trabalho, não segundo catálogo executável. O registro real continua em src/server.ts. A matriz deve cobrir também contratos OAuth, dispositivo/conta, recursos, rotas, eventos, stores, política, auditoria e consumidores.

### Setor Windows — primeira capacidade candidata

`notepad_search_context`: consulta literal local de TabState, somente leitura, sem abrir janela. Opt-in por processo local Windows (CENTRALDARK_NOTEPAD_CONTEXT_LOCAL=1); excluído do child DC_REMOTE_DEVICE=true e recusado para calls com metadata remote. Usa validatePath/allowedDirectories, verifica identidade/tamanho/mtime, não segue links, limita arquivos/bytes/resultados, deduplica por ID; não afirma que a aba está ativa ou nunca salva. O caminho deriva do LOCALAPPDATA do próprio usuário; nenhuma opção de caminho arbitrário. Por padrão não retorna texto bruto e não grava args/resultado no histórico genérico. O comportamento completo de privacidade/telemetria e a leitura autorizada de trechos exigem provas adicionais.

Atualização `@code_ref` `src/tools/windows-notepad.ts`, `src/server.ts` ·
`@last_updated` 2026-12-18T23:11:08Z: `include_snippets: true` solicita
trechos limitados em volta da consulta literal; a opção padrão continua sem
texto. Trechos podem conter informação privada e são heurísticos: o formato
binário não foi reconstruído nem validado com notas reais. As restrições de
acesso local e a exclusão remota permanecem. A leitura de dados reais e a
privacidade em todos os transportes seguem pendentes de prova.

Atualização `@code_ref` `test/test-notepad-context.js` · `@last_updated`
2026-12-18T23:14:11Z: fixtures sintéticas cobrem UTF-16LE nos alinhamentos
par e ímpar, pesquisa com acentos e maiúsculas, trechos opcionais e recusa
por arquivo. Não são arquivos TabState reais nem prova de leitura no Windows.

Leitor em [src/tools/windows-notepad.ts](../src/tools/windows-notepad.ts) e teste [test/test-notepad-context.js](../test/test-notepad-context.js). Compilação TypeScript isolada e 6/6 testes sintéticos aprovados; blobs testados 4f92d590d02fb671204262ab5212aee22d76ca1d / ba49236cd977e14cfd5b7b296d15c766bed098d4. Registro integrado no source em 90bd39949d844390ea87902bf01881e7f9e52e1b. Rodar npm run build e node --test test/test-notepad-context.js no fork completo. Build integral, list/call autenticados no runtime, empacotamento e exposição remota ainda não provados. Não habilitar o recurso remotamente antes da prova do isolamento e autorização por conta/dispositivo.

Rastro: [CentralDark #2172](https://github.com/ServerVpss/CentralDark/pull/2172) · [HUD #1977](https://github.com/ServerVpss/CentralDark/pull/1977) · [fork #1](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/1). Sem novo serviço, novo catálogo autoritativo ou corte de produção.

## Compatibilidade de build — 2026-12-06T04:35:20.648Z

O codigo de schemas e o conversor `zod-to-json-schema@3.x` exigem Zod 3. A dependencia direta foi reconciliada para `zod@^3.24.1` (lock `3.25.76`) sem alterar as APIs ou autorizacoes remotas. Contraprova no DEV Contabo, Node 22.23.5, em contêiner temporario: build PASS, 3 testes de isolamento DEV/PROD, 6 testes de contexto Windows e 8 testes da CLI/pareamento (17/17 PASS). Nao comprova deploy, conta real, transporte de ferramentas ou pareamento remoto produtivo. Proximo passo: consumir o artefato no DEV e validar a sessao de ferramenta autorizada; preservar o MCP e o Agente Remoto existentes.


## Candidato Win32 de armazenamento de recibos — 18/12/2026

Preserva `createNotepadReceiptStore`, `load`, `create`, `claimClose` e `markClosed`. Backend local `notepad-receipts-win32.cs`, compilado para `notepad-receipts-win32.exe` ao lado do módulo. Não é uma ferramenta MCP adicional, não abre ou fecha janelas, não muda o manifesto de ações, não instala serviço nem altera a sessão. Linux permanece no caminho existente. O helper não deve aceitar caminhos de argumentos MCP: a base vem exclusivamente da configuração local confiável do cliente.

Bancada física autorizada SEGREDO, Node 26.5.1 win32 e PowerShell 5.1, dados sintéticos. Na raiz `centraldark`, em cópia isolada:

```powershell
Add-Type -TypeDefinition (Get-Content -Raw .\notepad-receipts-win32.cs) -Language CSharp -OutputAssembly .\notepad-receipts-win32.exe -OutputType ConsoleApplication -ErrorAction Stop
node --test .\notepad-receipts-win32.test.mjs
```

Resultado observado: compilação C# PASS, 8/8 testes, exit 0, limpeza confirmada. Primeira integração encontrou proprietário Administradores em arquivos criados por token elevado; correção usa descritor explícito com usuário e SYSTEM. A fixture usa `realpath(tmpdir())` porque a pasta temporária tinha alias; a guarda de caminhos do runtime permanece. Hashes dos arquivos ensaiados: C# `ee884508f0e43f546ac94b6bf86478cdfdc048989e8c4118cff02b4bf8ffc013`, módulo `6e690c1cc4465965c75ad1cc1aef0211e97371cf631359f1c6fcf23bdef2ff4b`, teste `3627ee0b158db34e1cf75b0e9602525d0369c8327cee50ff62674815ae2ded29`.

RASTRO: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/1#issuecomment-7856294904 . Fonte e falhas anteriores: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/1#issuecomment-7856282687 .

Pendências antes de ativação: integrar compilação e artefato ao build Windows existente, verificar pacote, regressão Linux e testes em usuário não elevado, recuperação após interrupção e durabilidade, prova de adaptador físico e chamada autenticada pelo MCP próprio. Não garantir proteção contra processo malicioso do mesmo usuário/administrador. Preservar a quarentena, o builder e o Agente Remoto. Cliente manual primeiro. FIXED_POINT: PENDENTE.

Atualização `@code_ref` `centraldark/build-notepad-receipts.mjs`, `package.json`
· `@last_updated` 2026-12-18T23:32:39Z: o build e o prepack do cliente
compilam o helper no Windows usando PowerShell local e `Add-Type`; erro de
compilação bloqueia o comando. Em outras plataformas a etapa não compila o
executável. O helper gerado é ignorado pelo Git e incluído no pacote Windows.
O `prepack` exige Windows para não produzir silenciosamente um pacote sem helper.

## Adaptador Win32 de janela e fechamento normal

`notepad-windows.mjs` agora expõe `createWindowsNotepadAdapter` com
`captureEvidence`, `inspect` e `postClose`, reutilizando o mesmo PowerShell
fixo e as mesmas guardas de `SystemRoot`. A captura inicia o Notepad por handle
direto de processo (sem shell), instala um hook de criação de janela antes do
lançamento e exige que a janela observada pertença ao processo criado. O estado
dos documentos é marcado como comprovado somente quando a automação nativa
confirma uma única aba/documento, texto vazio e ausência de diálogo modal;
qualquer dúvida mantém os campos falsos e a compensação recusa a ação.
`postClose` revalida HWND, PID e criação do processo antes de enviar
`WM_CLOSE`; nunca encerra o processo à força.

Os identificadores e o conteúdo privado nunca são impressos; entradas chegam
por variáveis de ambiente ao script fixo. Testes sintéticos cobrem captura
válida apenas como candidata, evidência incompleta, identidade divergente,
recusa de fechamento e plataforma errada. **A compilação do bloco C# embutido e
a execução contra um Notepad real ainda não foram comprovadas nesta sessão
Linux**; a bancada Windows segue obrigatória antes de qualquer homologação.

Atualização `@code_ref` `notepad-windows.mjs`, `notepad-assessment.mjs`,
`notepad-compensation.mjs` · `@last_updated` 2026-12-19T04:50:02Z: no Windows 11
o lançamento padrão usa a ativação oficial do aplicativo empacotado
(`Microsoft.WindowsNotepad_8wekyb3d8bbwe!App`) por
`IApplicationActivationManager`. A janela é escolhida por evento real de
criação posterior à ativação, pertencente à família de pacote do Notepad e
ausente do snapshot anterior; o processo pode preexistir, mas a janela precisa
ser nova e independente. Reutilizar a janela antiga, não criar janela, criar
mais de uma ou ver o HWND/PID mudar bloqueia. O fluxo
`prepareNotepadCompensation` liga evidência → avaliação → recibo tipado no CAS
→ readback pelo mesmo `call_id`; `runNotepadCompensation` só então tenta
`WM_CLOSE` revalidado. `correlateNotepadWindow` agora exige geração, sessão e
criação da janela, alinhando o recibo ao contrato do CAS. Continua limitado ao
cliente manual autorizado e à quarentena do manifesto.


Essa ligação de build ainda precisa ser executada e verificada no Windows;
os oito testes físicos anteriores são do candidato, não do pacote final.

## Contraprova do build e pacote Windows — 18/12/2026

`#OBSERVACOES#` · `@owner`: cliente manual · `@code_ref`:
`centraldark/test/notepad-receipts.test.mjs` · `@last_updated`:
2026-12-18T23:55:15Z · missão `MCP-REMOTE-PARITY-20261218`.

Build completo executado no SEGREDO, Windows 10.0.26200, Node 26.5.1 e npm
11.17.0, usando o owner da MAIN `58c0ae20d20dde8665895046883e38e4eaed1806`:
exit 0. Oito testes físicos de recibos passaram; os três testes de integração
do build são simulados. A regressão do cliente passou com 66 PASS, 9 SKIP e
zero falhas após corrigir a expectativa legada: a recusa por ausência de
`O_NOFOLLOW` pertence ao fallback não Windows. O backend Win32 continua coberto
pela suíte física; nenhuma guarda do runtime foi relaxada.

`npm pack` produziu `centraldark-desktop-commander-0.3.6.tgz`, 331 arquivos e
1.836.464 bytes. SHA256:
`8a5fe54c2d10dfa673489767d21c151157e939227d5dc5d0a1082ed3ec5d20bc`.
O helper extraído desse pacote passou os mesmos oito casos físicos, e a CLI
empacotada respondeu a `remote --help` com exit 0. O teste foi repetido por
Shell.Application, mas o token observado permaneceu elevado; isso não é
prova de sessão não elevada.

Esses resultados comprovam build, pacote e armazenamento local. Adaptador
físico de janela, composição de recibos na execução remota e compensação
continuam pendentes. A atualização do cliente e o readback pelo MCP próprio
devem conservar seus recibos no
[PR #1 histórica, já integrada](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/1); novos deltas comerciais na [PR #3](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3).
Cliente manual primeiro; FIXED_POINT geral: PENDENTE.

Atualização `@code_ref` `test/test-notepad-context.js` · `@last_updated`
2026-12-18T23:59:02Z: a fixture de contexto também precisava expandir
o alias 8.3 de TEMP antes de criar seu diretório. A recusa
`LOCALSTATE_PATH_NOT_ALLOWED` foi reproduzida no Windows; somente a fixture
foi corrigida com `realpath(os.tmpdir())`. Reteste: 7 PASS, 1 SKIP de symlink,
zero falhas. O runtime e suas validações por arquivo permanecem iguais.
Esses casos usam conteúdo sintético, não os rascunhos pessoais.

O cliente manual da Casa recebeu 22 arquivos de fonte e o dist compilado,
preservou os bytes da sessão durante a atualização e recuperou o dispositivo
`6260b886-7226-4770-aa78-1707f864af38` sem novo pareamento. O MCP próprio
concluiu `list_processes`, call_id `9a1142d4-b8ca-49be-ac1b-ed9c81750417`,
com 364 processos. O log local confirmou o mesmo call_id e o ACK completed.
O inventário parcial local observou um processo e uma janela Notepad.

A tentativa autenticada de `centraldark_device_start_notepad` retornou
`TOOL_NAO_ENCONTRADA`, classe CATALOGO. Esse retorno medido prevalece
sobre a expectativa de quarentena derivada apenas da fonte: o catálogo
publicado não comprovou a disponibilidade dessa ferramenta. Não houve
abertura ou fechamento de Notepad nesta contraprova. Próximo delta:
reconciliar a disponibilidade no Gateway e implementar/provar o adaptador
físico no cliente manual antes de integrar ao Agente Remoto.


## Política local persistente do Notepad

remote --notepad-policy allow ou deny grava a decisão explícita no vínculo local já autenticado, com o cliente parado; depois, o comando normal remote reutiliza essa decisão sem variável manual, novo login ou pareamento. O vínculo novo não herda a permissão. A variável legada não concede permissão a um vínculo sem consentimento persistido; uma negativa explícita prevalece. O escopo continua somente Notepad do sistema, sem argumentos adicionais, e a quarentena e o dispatcher auditado do Gateway permanecem independentes. O comando de política não abre programas.

A sessao persistente usa trava exclusiva do sistema operacional no Windows/Linux durante conexao ou alteracao da politica. Outra instancia e recusada antes de consultar o Gateway; o encerramento libera a trava. O opt-in legado nao concede permissao sem decisao positiva vinculada ao dispositivo atual.


### Prova focal da abertura e compensacao no Windows — 19/12/2026

A prova local reproduziu ENAMETOOLONG antes de iniciar o Notepad: o bloco PowerShell codificado ultrapassa o limite de argumentos do Windows. O candidato passa o script fixo por stdin, com bootstrap curto, mesmo executavel, entradas validadas e timeout existente. Teste focal 1/1 PASS. No reteste fisico, o transporte chegou ao adaptador e retornou NEW_WINDOW_INDETERMINATE=0; o inventario registrou dois processos e nenhuma janela visivel. Nenhum recibo persistido, nenhum fechamento, nenhuma chamada remota em quarentena. A compensacao agora exige observador independente e nao usa a funcao de lancamento; na ausencia dele retorna OBSERVACAO_ATUAL_INDISPONIVEL. Tres testes focais PASS. Observador nativo e prova fisica de abertura/fechamento permanecem pendentes. Candidato local, sem alteracao de politica ou deploy.
