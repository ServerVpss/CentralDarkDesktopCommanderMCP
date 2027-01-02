# Checkpoint único — DesktopCommanderMCP comercial

> Owner: ServerVpss/CentralDarkDesktopCommanderMCP. Este é o único checkpoint ativo do produto, na raiz do seu repositório Git: `checkpoint/README.md`. O [checkpoint MCP do Core](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/apps/modulos/checkpoint/mcp.md) permanece no lugar e continua responsável pelo MCP interno. Não copiá-lo integralmente nem manter outro checklist ativo do produto.

## Direção vigente do CHEFE — produção incremental em tempo real (01/01/2027)

<!-- CD-PRODUCTION-INCREMENTAL-20270101 -->
Esta decisão é o contexto operacional vigente do produto CentralDarkDesktopCommanderMCP / Segredo Agente Remoto. A regra do produto está no [README CentralDark](../centraldark/README.md#produção-incremental-em-tempo-real). Os rastros anteriores continuam históricos: não renomear releases, tags ou artefatos assinados.

- O produto real em uso é a referência. Evoluir site, API, MCP, backend, agente, instalador e demais componentes na mesma instalação ativa. Não exigir outra instalação, homologação permanente, janela de manutenção ou espera artificial entre validação e produção.
- Cada melhoria autorizada segue diretamente: recuperar último estado comprovado, aplicar menor delta, validar proporcionalmente, publicar e implantar imediatamente no alvo real, conferir efeito e registrar neste mesmo checkpoint. Respeitar escritor único, dependências, assinatura, dados, permissões e gates obrigatórios.
- Publicações de produção usam uma sequência numérica incremental, sem sufixos de pré-lançamento nem marcação de prerelease. Exemplo de transição: `0.3.8-alpha.4` (histórico) → `0.3.9` → `0.3.10` → `0.3.11`. Testes são validação interna, não nome ou canal do produto.
- Reiniciar apenas os serviços afetados quando necessário. A indisponibilidade breve de alguns minutos é aceitável nesta fase de uso pelo CHEFE; recuperar o serviço e conferir o MCP/site real. Reavaliar essa tolerância quando houver clientes ou dependências externas relevantes.
- Manter uma instalação funcional e a reversão verificável; não multiplicar executores, permissões ou serviços. Não confundir autorização de implantação com autorização de acesso a dados ou alteração de proteção.

**Último estado comprovado herdado:** [produção assinada v0.3.8-alpha.4](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.4), [CI 153 aprovados, 0 falhas, 3 ignorados](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53135870037), e [recibo de implantação, instalador público e MCP](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/1a03a4e3f5bd6b50d09e1cb15317dcab60bf5fa0). As pendências de outras capacidades e clientes OAuth mantêm seus próprios critérios.

**NEXT_CURSOR desta decisão:** reconciliar o gerador e sincronizador de versão, publicador, workflows, instalador/atualizador e consumidores pertinentes para a próxima versão numérica de produção, preservando o fluxo assinado. Registro documental não implementa o novo versionamento, não publica nova release e não reinicia serviços.

#OBSERVACOES#: owner CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md e README CentralDark; data 2027-01-01; escopo decisão de versionamento e implantação incremental; base 1a03a4e3f5bd6b50d09e1cb15317dcab60bf5fa0; efeito esperado leitura inicial dos agentes; aceite documental: preservar conteúdo anterior e conferir o mesmo delta na MAIN; execução de runtime não solicitada neste registro.
**Correção do número da próxima versão — 01/01/2027:** `scripts/release-version.cjs` passa a somar 1 ao último número mesmo quando a versão anterior tem sufixo histórico. `scripts/sync-version.js` já usa esse cálculo e sincroniza os cinco arquivos de versão. A entrada antiga que criava versões com sufixo agora recusa antes de escrever; os publicadores upstream ficam restritos ao repositório original para não capturarem as tags numéricas assinadas da CentralDark. Prova local com Node 22: 15 verificações aprovadas, incluindo 0.3.8-alpha.4 → 0.3.9 → 0.3.10 → 0.3.11, sincronização dos cinco arquivos e tentativa antiga recusada sem alteração de arquivos. Base `2b6d1145922dd86a34807f02feb97e94b98d2c39`; cálculo testado blob `4ae9ececd4cd8b7d35a1a6af018b93307e810ca6`; sincronizador preservado blob `1ecb49252ae80b6044065541682443235afaa05a`. Teste existente atualizado e incorporado à verificação do pacote. Próximo passo: na próxima publicação autorizada, gerar a versão 0.3.9 e usar o mesmo empacotador, assinatura, instalação e conferência real. A versão instalada, a release assinada anterior, o banco, as permissões e os serviços não são alterados por esta correção do cálculo.

<!-- /CD-PRODUCTION-INCREMENTAL-20270101 -->

## Pareamento Linux — 01/01/2027

- Owner: cliente `centraldark/cli.mjs`, API `src/remote-http-backend.ts`, portal `web/src/routes/mcp-autorizar-headless.tsx`. Base `6d6c3a6cc7ee46910a8cc6b83e988dc693fe9669`; trabalho de bancada, sem deploy.
- Contraprova da Contabo `vmi3790535`: RDC 1802827, Linux, `remote --check` retornou saída 1. Descoberta real `pairingOnly:false`; CLI antiga exige `true`. Serviço de acesso anterior ativo.
- Delta: descoberta headless explícita, link e código no terminal, consentimento autenticado no portal, emissão de sessão de dispositivo pelo vínculo Supabase existente, heartbeat e retomada sem novo pareamento no modo de serviço. Cobertura local HTTP com pendência, código inválido, posse, aprovação, revogação e expiração.
- Pendente: integrar o executor Linux à prontidão e ao catálogo autorizados, publicar pacote próprio verificável e instalador com systemd, testar na Contabo os três efeitos reais via MCP próprio. O opt-in de bancada não habilita execução Linux em produção. Acesso anterior fica ativo. FIXED_POINT=PENDENTE.

- 2027-01-01 · integração Linux · SOL coordena, integrador guarda o único checkpoint. MAIN de produção conferida em `f850fa4a89a9996291477944ff4579a670727f05`. O avanço da MAIN afeta apenas documentação, estilo e cartão de uso no portal.
- Backend candidato: marcador Linux persistido na credencial privada do dispositivo dentro da mesma transação do pareamento. Fila exata só aceita o runtime Linux com sessão correspondente, manifesto fixado e políticas de `list_processes`, `read_file` e `start_process`. Dispositivo Linux não usa a fila legada nem a prontidão Windows. Compilação, HTTP headless, prontidão Windows e fixture PostgreSQL isolada aprovados. Fixture cobre recusa de código errado, segregação de titulares, renovação e concessão inicial intacta.
- Contabo `vmi3790535`: ambiente Linux e RDC ativo confirmados. Recibo administrativo `ff6848d1-a141-41be-bbc7-644bbdbe8c7b` prova apenas `sudo` não interativo disponível pelo RDC, GitHub CLI e gerenciador systemd do usuário indisponíveis, checkout protegido. `ssh contabo` da Casa aceita a chave pública e pede a frase secreta local. Os três efeitos pelo MCP próprio continuam pendentes.

- Executor Linux integrado em bancada: pré-verificação, aprovação local do conjunto, reserva, execução e recibo usam a fila exata existente. Fixtures das três operações aprovadas. Contraprovas rejeitam dono divergente, reserva alterada, caminho fora de `/etc/hostname`, shell/argumentos livres e permissão ausente ou reaproveitada. O helper imprime o arquivo de sessão real do serviço. Recibo do executor: 30 testes aprovados, um POSIX ignorado nesta bancada Windows. Sem efeito na VPS.

- Instalador integrado como candidato: manifesto assinado com chaves PEM externas, verificação antes de extrair, sessão persistente exigida, systemd do usuário ou unidade de sistema com usuário comum ou root explícitos, reversão de atualização e preservação do RDC. Verificação Node do instalador aprovada. A CI Linux deverá validar sintaxe Bash e pacote/assinatura com chave descartável de teste. O cliente ainda exige Node/npm no host. Sem chave de release aprovada, artefato ou rota publicados.
- `ssh contabo` repetido após o desbloqueio informado pelo CHEFE: servidor aceita a chave pública, mas OpenSSH do ambiente de trabalho recebe `Permission denied` no agente de chaves Windows. Sem sessão administrativa reaproveitável no ambiente. Nenhum deploy ou migração em produção. O domínio ainda não anuncia `headlessPairing` e não houve recibos de arquivos, processos ou terminal pelo MCP próprio na Contabo.

- Contraprova de rota da Casa: a chamada `start_process` para consultar `hostname` via `ssh contabo` retornou `confirmation_deadline`, reserva `36ad7d73-6fe2-473f-ad6a-2777307d5019`. Histórico filtrado não confirmou a operação. Não houve repetição da reserva. MAIN de integração atualizada para `bbb7b241ba82cc2d6abbe30d6a98851f2683be37`, que acrescentou o RASTRO do cartão de consumo ao mesmo checkpoint.

- MVP na Contabo `vmi3790535`, candidato `88bf06820fad994d8c32106ee40df6a060609e72`, [PR #7](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/7): compilado na bancada `/tmp/centraldark-linux-mvp.tE5pt0`; quatro testes Linux passaram, inclusive arquivo POSIX de autorização (RDC PID 1948077). CI do pacote Linux, portal de pareamento e Codespell verdes. Prova do motor real em stdio local: leitura de `/etc/hostname` passou, 461 processos retornados, `/usr/bin/hostname` devolveu `vmi3790535` (RDC PID 1956151, PID da operação 1956359). Ainda faltam os três recibos do MCP próprio; RDC ativo.

- Convergência entre missões: catálogo na MAIN `43b3bc65d5d652e6d76fac5fe716bbc1a001f15c` e Linux na PR #7. Sete dos oito arquivos de catálogo preservados byte a byte, com as duas entradas de API reunidas em `src/remote-http-backend.ts`. Migrações distintas `20270101063841` (catálogo) e `20270101064500` (identidade Linux), sem mudança no SQL do catálogo nesta integração.
- Produção, antes da pausa de convergência: recibo `fc970c46-c836-4db4-be85-0e99d63392a3`, PID 1996189, confirmou a migração Linux, imagem `centraldark/commandermcp:linux-mvp-88bf068` 1/1, checkout web `88bf0682` e RDC ativo. As quatro rotas headless no Worker foram preservadas. Esta integração é de fonte na PR #7, sem nova troca de imagem, checkout do site ou alteração de permissões.
- Escritor único do backend: a SOL não recebeu liberação direta da frente do catálogo. A publicação fica sob coordenação do DOT, em espera até confirmação do escritor. As três provas reais via MCP próprio ainda dependem do vínculo do dispositivo na Contabo.

- Verificação conjunta no HEAD de código `77837dc740071ee11a96c4ae5943098e0d09974d`: build e TypeScript web aprovados, 23 testes web aprovados, 8 testes conjuntos de backend aprovados e um teste POSIX ignorado no Windows. A fixture de catálogo conferiu 34 estados HTTP, 31 ferramentas, escopo por dono e operações somente leitura. Sem novo deploy.

## PRIORIDADE URGENTE - memória operacional SQL e continuidade do MCP

**Ordem do CHEFE — 31/12/2026, 22h04 Bahia (01/01/2027, 01:04 UTC):** iniciar/retomar preferencialmente por esta frente antes de ampliar capacidades dependentes. Transformar o Supabase PostgreSQL da VPS em memória operacional persistente do Segredo Agente Remoto, completando a biblioteca de ferramentas, contratos JSON, receitas, identidades, chamadas, eventos e último estado comprovado. Preservar C13.5 e todo o trabalho candidato C13.7/C13.8. Esta ordem prioriza a missão existente; não é autorização irrestrita para deploy, desligamento, migração destrutiva, novos grants ou acesso a dados de terceiros.

### Estado comprovado e limites

- Origem oficial configurada no aplicativo: [RemoteAgentLogin.tsx](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/apps/modulos/segredo-agente-remoto/src/components/RemoteAgentLogin.tsx#L13), `https://supabase.centralldark.com`. O Cloud comercial existe, mas a consulta anterior não encontrou os recibos recentes; não usar o Cloud como prova do banco efetivo. Confirmar configuração efetiva do backend e schema vivo da VPS por rota autorizada, sem ler/expor segredos. Acesso Docker na rota consultada foi negado; não contornar.
- Manifesto da MAIN e seed da migração [20261231113000](../supabase/migrations/20261231113000_commander_exact_tool_authorization.sql) correspondem 24/24 nomes. Conector MCP próprio expunha 24 ferramentas; C13.7 candidato 28; C13.8 candidato 31 remotas de 33 definições. `notepad_search_context` e `give_feedback_to_desktop_commander` continuam exclusivamente locais. Inventário não equivale a grant nem efeito.
- Na Casa, candidato `cd-c13-5-upstream-reference/source-delta/visual-effects-next`, migração `20261231234000_commander_native_visual_package.sql`: acrescenta sete políticas e eleva limite de toolsets a 31. Backend candidato altera limites correspondentes; arquivos e testes existem, sem publicação comprovada. Migração não encontrada na MAIN na conferência anterior. Revalidar diferenças e escritor; não montar outra bancada.
- Testes focais na Casa: painel de diagnósticos 2/2 e contrato comercial C13.8 8/8, zero falhas; executados pelo RDC como contraprova isolada. Não equivalem a 31/31 efeitos remotos. O erro real no MCP próprio `start_process` foi "Recibo indisponível." O histórico local indicou sucesso da chamada, sem sessão ativa posterior; não comprovou sua saída nem seu efeito completo.
- Causa de perda de correlação reproduzida em fixture: [commander-exact-public-tools.ts](../src/commander-exact-public-tools.ts) recebe reserva válida, mas retorna texto genérico quando `inflightResult` falha, descartando o identificador. Correção em memória (sem gravação) preservou reservation_id/status em JSON, uma reserva, uma consulta e uma tentativa de cancelamento, sem execução adicional. Tentativa subsequente de editar o candidato por MCP próprio retornou `confirmation_deadline` com reservation_id; readback do efeito ainda pendente. **Antes de repetir qualquer escrita, conferir o arquivo e reconciliar a chamada original.** Causa específica da indisponibilidade em produção ainda UNKNOWN.
- [commander-native-readiness.ts](../src/commander-native-readiness.ts#L24) exige dispositivo online, heartbeat fresco (<90 s) e prova do motor; a recuperação de resultados em trânsito depende dessa prontidão. [RPC de recibos em trânsito](../supabase/migrations/20261231113300_commander_exact_reservation_cancel.sql#L100) também limita a consulta à reserva e ao prazo originais. Isso protege execução, mas não substitui histórico autorizado de recibos terminais quando a Casa está offline. Não afrouxar esses guards; separar as duas finalidades.

### Diagrama vivo SQL — FigJam (prioridade CHEFE)

- [Abrir o diagrama editável do esquema SQL](https://www.figma.com/board/GxW5cg2xVu7E1aOhQ2Y0Wz) — quadro único do produto, fileKey `GxW5cg2xVu7E1aOhQ2Y0Wz`. Diagrama: **01 — SQL Commander: relações existentes (C13.5; C13.8 candidato)**. Criação e inclusão do ERD confirmadas pelo Figma oficial em 2027-01-01 UTC (31/12/2026 Bahia); leitura independente posterior bloqueada pelo limite Starter. MC-ADMIN figma_status retornou UNAVAILABLE/configured=false; não usar rota alternativa para contornar limite. Não afirmar readback ou sincronização automática.
- Fonte normativa: este checkpoint, bloco Mermaid abaixo, migrações SQL e manifesto versionados na MAIN comercial; schema vivo autorizado determina implantação real. O FigJam é projeção editável, não fonte de grants nem autorização de migração. Separar estruturas comprovadas, candidatas e propostas. Não publicar dados de clientes, resultados privados ou credenciais no quadro.
- **Regra de continuidade solicitada pelo CHEFE:** antes de alterar schema, campos, FKs, políticas, contratos, catálogo, recibos, estados, eventos ou receitas que afetem o diagrama, recuperar este checkpoint e abrir o mesmo quadro pelo fileKey; conferir último estado comprovado e delta. Atualizar o Mermaid e o mesmo diagrama/nós existentes (sem criar novo quadro), preservar elementos não afetados e registrar revisão SQL/Git, IDs dos nós quando recuperados, UTC, delta e recibo da alteração. Conferir FigJam por leitura de volta e comparar com a fonte. Sem acesso ou com limite, marcar FIGMA_SYNC=PENDENTE no mesmo checkpoint, preservar link e próximo cursor; não declarar paridade. Sem delta visual, reutilizar prova existente. Um escritor por escopo; sem novo cron, serviço, fila ou checkpoint. A regra é operacional, não sincronização automática implantada.
- Próximo cursor: recuperar árvore do quadro e IDs dos nós, conferir ERD contra migrações, acrescentar representação claramente proposta da continuidade offline/eventos e vínculos de missão, se necessário, no mesmo quadro. Não regenerar por rotina. 
- #OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo documentação SQL/FigJam; efeito criação do quadro e geração ERD confirmadas; teste retorno generate_diagram; contraprova get_figjam bloqueada por rate limit Starter; FIGMA_SYNC=PENDENTE_READBACK; FIXED_POINT=PENDENTE. Nenhuma alteração de runtime ou banco.

### Projeção independente — Mermaid como fonte textual (decisão do CHEFE, 31/12/2026 Bahia)

**Prioridade:** persistir informação e relacionamentos primeiro; desenhar sob demanda. O Figma não é requisito de execução, publicação SQL ou continuidade. O quadro e seu link permanecem preservados como projeção complementar, com FIGMA_SYNC=PENDENTE_READBACK enquanto faltar acesso. Não criar outro desenhador, fila, banco, relógio, catálogo normativo ou checkpoint. A fonte do diagrama é texto Mermaid no próprio checkpoint, referenciado à revisão das migrações, manifesto e evidências. O aplicativo, ChatGPT, Obsidian e projetor existente da Casa podem renderizar a mesma fonte conforme suas capacidades reais; não dependem de imagem pré-gerada nem de licença Figma.

```mermaid
flowchart TD
    SQL["Supabase VPS - PostgreSQL existente"]
    LIB["Biblioteca e contratos - 24 ativos, alvo 31"]
    AUTH["Dispositivos, grants e reservas existentes"]
    CALL["Chamadas, resultados e recibos persistidos"]
    EVENTS["Eventos e ultimo estado comprovado - reconciliar estruturas"]
    RECIPES["Receitas e referencias de missao - reconciliar estruturas"]
    META["Projecao versionada - identidade, fonte Mermaid, revisao e hash"]
    API["API MCP propria - consulta autorizada e execucao separadas"]
    CP["Checkpoint e migracoes na MAIN - fonte normativa"]
    CHAT["Chat - projecao sob demanda"]
    CASA["Casa - projetor existente a confirmar"]
    OBS["Obsidian - consumidor existente, sincronizacao a provar"]
    FIG["FigJam - complemento, nao bloqueante"]
    SQL --> LIB
    SQL --> AUTH
    SQL --> CALL
    SQL --> EVENTS
    SQL --> RECIPES
    SQL -.-> META
    CP --> META
    LIB --> API
    AUTH --> API
    CALL --> API
    EVENTS --> API
    RECIPES --> API
    META --> API
    API --> CHAT
    API --> CASA
    API --> OBS
    API -.-> FIG
```

O ERD da seção seguinte continua sendo o modelo relacional de referência. As caixas de eventos, receitas e projeção indicam objetivos de integração, não novas tabelas já aprovadas. O banco operacional deve persistir catálogo/contratos, autorizações, chamadas/recibos, estados, eventos, referências de receitas, missão e projeção recuperável por identidade estável; reutilizar estruturas existentes ou propor extensão mínima após auditoria do schema real. Para projeção, conservar fonte Mermaid ou referência imutável verificável, identificador lógico, revisão Git/SQL, hash, horário e estado de validação. Uma cópia de fonte no SQL, se necessária para leitura offline do Git, é snapshot/projeção derivada da revisão oficial, não segunda autoridade. Não registrar payloads privados, comandos brutos ou credenciais no diagrama. Consultar registros autorizados mesmo com Casa offline; somente execução nova depende de prontidão e grant válidos. Preservar separação entre recibo local, ACK servidor, processo encerrado e efeito comprovado.

**Reuso encontrado:** BOOT da MAIN declara mermaid-skill e pretty-mermaid; seus SKILL.md retornaram 404 nos caminhos consultados, portanto execução não provada. O [README do Grafo Vivo](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/apps/modulos/obsidian-plugin-grafo-vivo/README.md) referencia [Diagramas CentralDark](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/BRAIN/03-DOCUMENTACAO/03-GUIAS/DIAGRAMAS-CENTRALDARK.md). MC-ADMIN confirmou contrato do Obsidian, mas vault não configurado/acessível nesse runtime e sincronização bidirecional não provada. Resolver projetor/owner instalado da Casa antes de adicionar capacidade MCP; a capacidade proposta é ler/projetar a fonte existente, não criar motor de desenho. Não afirmar integração só por gerar Mermaid.

**Delegação solicitada:** Codex da Casa, Terra com raciocínio médio se o modelo/nível estiver efetivamente disponível, pelo método existente recuperado; coordenação SOL e escritor técnico único. Recuperar checkpoint e candidato C13.8; verificar escritor ativo; primeira entrega é inventário somente leitura do Supabase VPS real e readback da edição incerta. Segundo lote: correlação/recibos offline, catálogo/contratos 31, logs e receita/diagrama, testes isolados e contraprova. Preparar e revisar migrações incrementais sem aplicar produção, ampliar grants, re-parear ou repetir operação incerta. Validar a fonte Mermaid e renderizar no consumidor existente após confirmar seu owner; publicar somente pelo fluxo autorizado. Não criar segundo executor. A delegação é PENDENTE até recibo real do Codex; não confundir este registro com despacho.

**Aceite adicional:** mesma identidade/revisão de projeção recuperada pela API sem acesso ao Figma; representação coerente com schema verificado; leitura autorizada do histórico com Casa offline; nenhuma duplicação de fonte normativa; zero regressão da base 24. A integração integral do SQL permanece prioridade e não espera FigJam.

#OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; data Bahia 31/12/2026; escopo delta documental da arquitetura e projeção; efeito Mermaid registrado, decisão do CHEFE preservada, Figma não bloqueante; teste/readback do documento a conferir; integração DB e handoff Codex ainda PENDENTES; FIXED_POINT=PENDENTE.

### Retorno Codex da Casa — Terra médio, inventário focal

- Execução real em SEGREDO pelo Codex CLI 0.179.0, sessão `01a2ced2-4588-7cf1-906e-f7a9dbfcd42c`, PID de sessão 31776, início 2027-01-01 01:17 UTC, exit 0, duração 70,74 s. Solicitado modelo `gpt-6.1-terra` e reasoning `medium` pelo CLI; modelo servido não foi verificado separadamente. Frente somente leitura, ACK e relatório recebidos. Primeira tentativa ficou aguardando EOF do stdin e foi encerrada (PID próprio 40716, exit 1), sem início de turno; segunda usou stdin finito. Não reusar sessão bloqueada para contornar aprovação. Os MCPs CentralDark/Supabase do Codex falharam na inicialização; isso não prova falha do banco. Writer técnico ativo ainda UNKNOWN.
- Codex confirmou checkpoint de07e0ee/blob 05753c5a, BOOT/LEIA blobs 240374de/63aa1df0; readback no candidato `source-delta/visual-commercial-next/commander-exact-public-tools.ts:124`: ramo inflightResult indisponível continua retornando “Recibo indisponível.” sem reservation_id. A edição incerta não foi repetida. `confirmation_deadline` já conserva ID. Candidato de migração `source-delta/visual-effects-next/commercial/supabase/migrations/20261231234000_commander_native_visual_package.sql` existe; aplicação não provada. Projetor da Casa não comprovado; Mermaid textual preservado no checkpoint. Banco vivo não inventariado por ausência de rota comprovadamente autorizada; recusa Docker anterior respeitada.
- NEXT_CURSOR: resolver writer e a reserva original; obter leitura autorizada do schema VPS; preparar lote incremental de recuperação de recibos offline, catálogo/contratos, eventos/receitas e projeção com testes/contraprovas; nenhuma migração de produção ou ampliação de grants neste turno. Preservar base 24, Figma opcional, não criar nova fila. FIXED_POINT=PENDENTE. O handoff de investigação está comprovado; integração SQL não.
- #OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo Codex/continuidade documental; efeito relatório de leitura focal recebido; contraprova retorno de processo exit 0 e leitura do checkpoint; bloqueios writer/rota banco/projetor; próximo cursor acima.

### Contraprova SQL real pela Casa — Contabo

- Correção do CHEFE: utilizar SSH nativo da Casa SEGREDO, alias `contabo`, conforme [05-SSH-VPS](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/CONSCIENCIA/05-SSH-VPS.md) blob e7dbf36c. Rota real autenticou em vmi3790535/root por BatchMode e inventariou Docker. O serviço `centraldark_commandermcp` e o contêiner `supabase-db` estavam em execução. Não ler credenciais, não alterar binding SSH. O primeiro inventário falhou por aspas (exit SSH 127), não por indisponibilidade; corrigido na mesma rota, exit 0.
- Em 2027-01-01 UTC (31/12 Bahia), consultas `BEGIN TRANSACTION READ ONLY` ao PostgreSQL 17.6 no contêiner supabase-db, database postgres, retornaram read_only=on e SQL_SSH_EXIT=0 (sessões RDC 21044 e 28208). A identidade funcional do banco foi comprovada por dois recibos conhecidos: get_config fe8a3b0a-af53-434e-ab26-ef41a2902376 e list_processes 12f907c7-1bb9-4b1d-9c53-ee6dd7d224a9, ambos completed. Isto substitui a incerteza de banco efetivo, não a proteção de execução.
- Esquema vivo: centraldark_private contém commander_device_credentials, commander_mcp_grants, commander_pairings, commander_tool_grants, commander_tool_policy, commander_tool_reservations, commander_toolsets. Public contém mcp_devices, mcp_remote_calls, agent_events, hub_missions, hub_mission_events e notification_events (13 tabelas retornadas no recorte, RLS habilitada nas 13; políticas/isolamento ainda a auditar). 40 linhas de funções RPC mcp_commander_* encontradas. Catálogo confirmado 24 políticas; constraint commander_toolsets_tool_names_check ainda limita 1..24. C13.8 com 31 não está aplicado no banco.
- Reserva edit_block b307868f-7a0e-4221-b601-539149c96c05: cancelled, call_id NULL. Em conjunto com readback local do Codex, não houve execução registrada nem gravação daquela tentativa. Única reserva start_process no mesmo dispositivo entre 00:40 e 00:57 UTC: b85b7bc0-2ea2-4d5c-a396-ea65324d8e63, criada 00:45:06 UTC, cancelled, call_id NULL. Compatível com a chamada sem recibo anterior; não afirmar vínculo exato sem ID original no retorno. Causa do não aceite/timeout de confirmação ainda a verificar. O erro genérico que perdeu a identidade da reserva continua no candidato.
- Reuso SQL: agent_events possui id/ts/agent/area/acao/alvo/status/metadata; hub_mission_events possui id/mission_id/type/status/message/created_at; hub_missions possui id/creator/agent/target/state/authorization/branch_sha/capability/writer_scope/claimed_by/claimed_at/finished_at/execution_status, entre outros. São candidatos existentes à vinculação de missão/evento, não autorização para misturar o produto comercial ao MCP interno. Verificar owner, escopo de usuários, FKs e RLS antes de reutilizar. No recorte nominal de tabelas não apareceu estrutura dedicada a diagramas/receitas/checkpoint; não concluir ausência total de armazenamento sem conferir demais owners. Preservar Mermaid canônico no Git e projetar por referência/hash ou snapshot derivado somente se necessário. 
- NEXT_CURSOR atualizado: etapa 1 (identificação do banco, inventário focal e reconciliação da edição) comprovada; completar auditoria de owners/isolamento, resolver escritor existente e seguir etapa 2 (correlação/consulta de recibos e teste offline), depois C13.8 31/31 e integração de eventos/receitas/projeções. Encaminhar delta ao mesmo Codex da Casa, sem repetir inventário. Nenhuma migração, mutação SQL, novo grant ou deploy realizado. FIXED_POINT=PENDENTE.
- #OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo inventário SQL read-only; efeito consulta real 24/24 políticas, 40 RPCs, dois recibos e reserva cancelada; teste exit 0, read_only on, contraprova IDs conhecidos; próximo cursor acima.

### Retomada da caneta por escopo — correção focal de recibo C13.8

**Decisão do CHEFE, 31/12/2026 Bahia:** escritor é quem estiver efetivamente trabalhando no escopo, não um cargo ou nome fixo. Se houver escritor ativo, preservar e coordenar; se o escopo estiver livre, retomar pelo mesmo checkpoint e assumir a caneta explicitamente para o próximo delta. Manter visibilidade dos agentes coordenados, seus escopos, recibos e pendências, sem criar escritores concorrentes ou interromper trabalhos alheios. A falta de registro de escritor não prova ausência global de atividade.

- Conferência anterior ao lote: zero PRs abertos no repositório comercial; consulta read-only de hub_missions sem registros correspondentes ao recorte Commander/C13.8; dois processos Codex e OpenBot presentes na Casa, sem prova de escrita concorrente no arquivo-alvo. Escrita reservada somente ao lote focal `source-delta/visual-commercial-next/commander-exact-public-tools.ts` e espelhos/teste existentes; ChatGPT coordenação e registro; Codex da mesma sessão `01a2ced2-4588-7cf1-906e-f7a9dbfcd42c` escritor técnico do lote. Outros agentes não foram encerrados, reiniciados ou designados por inferência; estado individual de suas missões não comprovado.
- Codex retomado na Casa com solicitação `gpt-6.1-terra` / reasoning medium, sandbox workspace-write normal, sem desativar aprovações; modelo servido não verificado separadamente. Primeira tentativa rejeitada por flag --no-subagents incompatível com resume (PID 14976); segunda mesma sessão iniciou turno em 2027-01-01T01:23:33Z (PID 52272) e completou exit 0, runtime 96,61 s. MCPs CentralDark/Supabase do Codex ainda falharam na inicialização; Cloudflare pediu autenticação, sem impacto neste teste local. Erro de caminho relativo Node e TS5112 de compilação focal corrigidos sem mudar guards nem instalar dependências.
- RED: teste existente `local-build/visual-contract-c138.test.mjs` ganhou dois casos (recibo null e ID divergente); 8/10 passaram, 2 falharam por texto não JSON. GREEN: corrigido exclusivamente o ramo de recibo ausente/divergente na fonte linha 124 e seu espelho, retornando `isError:true` + content text JSON com `reservation_id` ORIGINAL autorizado, `status:"receipt_unavailable"` e orientação segura de conferir a reserva antes de repetir. ID divergente não é divulgado; uma reserva, uma consulta, um cancelamento, nenhuma projeção/execução nova nos casos testados. Compilação focal exit 0; Node v26.5.1 / TypeScript 6.0.3. 10/10 passaram, exit 0, incluindo os 8 anteriores.
- Prova independente do coordenador: leitura da linha alterada pela Casa, repetição da suíte em PID 17680, TEST_EXIT=0, 10/10, duração 569,9581 ms da suíte. SHA-256 TS fonte e espelho antes a4de3153ecae312214ca4ad70235958fd1dce083276908124adb85bd05ff8da1; depois b86347709f6ccdb89db4ebd7396cd382b06c1c84a59bd0b47881f4016ea5c96b. Teste fb28054ddc763bde2ef2c5e4f443889a69b099ade745b33561b0163503713728. JS local-build/dist bfd3edddf80727e3e948f8fec5ca4476c7fecb1b563ad69d791ca429d980ad09.
- Contraprova encontrou JS derivado na raiz da bancada ainda antigo. Após encerramento do Codex, ChatGPT assumiu somente a sincronização desse artefato gerado: recompilação em memória da fonte anterior reproduziu byte a byte o JS antigo (00fa595a804a8f9126fa52b6ceecc3f3e3f9c5f82a0372fca5fdea033ccf613c); fonte corrigida reproduziu byte a byte o JS dist testado (bfd3edddf80727e3e948f8fec5ca4476c7fecb1b563ad69d791ca429d980ad09). Comparou baseline antes da gravação e conferiu readback. PID 51104: GENERATED_JS_SYNC_PASS, SYNC_EXIT=0. Sem rebuild geral ou mudança de runtime.
- Aceite focal de bancada APROVADO: ramo específico preserva correlação e base anterior. Não confundir com todos os erros pós-reserva, consulta offline, autorização nativa, produção ou 31/31 efeitos. NEXT_CURSOR: verificar os outros ramos pós-reserva, preparar consulta de histórico autorizado independente da prontidão online e testes de queda/reconciliação; usar SQL vivo pela rota SSH Casa já comprovada para auditoria somente leitura. Reconciliar migração C13.8 e catálogo depois, sem aplicar produção até gates e autorizações vigentes. Antes de novo lote, verificar escritor por escopo e recuperar agentes/fio existente. Escrita focal Codex concluída e sincronização ChatGPT concluída; nenhum lock ou writer permanente criado. FIXED_POINT=PENDENTE.

#OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo bancada visual-commercial-next, ramo receipt_unavailable; efeito JSON correlacionado, espelhos e JS gerado sincronizados; teste RED 8/10, GREEN 10/10, contraprova 10/10, readback/hash e exit 0; recibos de sessão Codex 52272/RDC 17680/51104; produção e histórico offline pendentes; próximo cursor acima.

### Frente exclusiva SQL — inventário integral e entrega ao integrador

**Decisão CHEFE — 31/12/2026 Bahia:** um especialista Codex de banco deve inventariar toda a estrutura, reconciliar owners, preparar e testar o pacote SQL integral do Commander antes de entregar ao integrador. O integrador consome o contrato pronto e integra API/MCP/app/logger; a verificação independente testa o efeito. Não transferir criação de tabelas faltantes ao integrador nem reconstruir o que funciona. Uma caneta por escopo, coordenador mantém continuidade de todos os agentes. Não promover mudanças em outros produtos só porque compartilham a instância PostgreSQL.

- Inventário estrutural real da VPS coletado pela Casa, transação REPEATABLE READ READ ONLY, PostgreSQL 17.6, 2027-01-01T01:29:04.078002Z: 19 schemas, 300 tabelas, 24 views, 339 relações incluindo sequências, 3751 colunas, 848 constraints, 643 índices, 235 policies, 123 triggers, 188 rotinas não pertencentes a extensões, 8 extensões, 24 políticas de ferramentas. Artefato privado `source-delta/visual-commercial-next/sql-fixture/schema-inventory-vps.json` na bancada existente `C:\Users\Administrador\cd-c13-5-upstream-reference`, 909290 bytes, SHA-256 2f413831e5adaca8a1703827e72bec89eaf70981210ce1227a4232dc2de492bb (RDC 40920/41412). Coleta não contém linhas de clientes ou valores de credenciais, nem corpos de funções ou todos os defaults; não é dump integral restaurável. Primeiro cálculo de hash usou método .NET indisponível; corrigido com SHA256.Create e leitura real do arquivo, sem recolher inventário.
- Complemento DDL real somente estrutura do produto: `sql-fixture/schema-inventory-commander.sql`, pg_dump --schema-only das sete tabelas commander_* e duas mcp_* específicas, 9 CREATE TABLE, zero COPY, 37084 bytes, SHA-256 622f16cb57211624dcf946c896275871e35e1f283fed32014c4614d0526dd391, RDC 26356 DUMP_EXIT=0. Inclui DDL/constraints/ACL selecionados, não é backup de dados nem restauração isolada completa das dependências externas e rotinas. Preservar privado na Casa; não publicar metadados de produtos alheios. Recuperar definições versionadas das migrações e conferir funções reais antes de implementação.
- Especialista SQL designado: Codex da Casa sessão `01a2cedd-e66f-72c3-bf91-139589c90e0f`, modelo gpt-6.1-terra/medium solicitado (servido não verificado à parte), sandbox workspace-write normal; primeiro turno PID 18516 exit 0, 71,33s, ACK recebido. Mesmo escopo retomado com delta de correção PID 25804 exit 0, 72,59s. Escritor exclusivo dos artefatos SQL/fixture, não TS/API/app, não produção. Integrador já existente `01a2ced2-4588-7cf1-906e-f7a9dbfcd42c` permanece separado e não recebeu liberação de contrato; verificador independente a designar no escopo de teste. Não afirmar que demais agentes receberam ordem ou estão ociosos. Os dois turnos do especialista encerraram; nenhum job futuro é garantido.
- Resultado SQL comprovado: teste existente `verify-migration-c138.mjs` passou em PGlite PostgreSQL 17.5, 24 grants preservados, 31 políticas, 28 negativas visuais, sem auto-grant; contraprova independente RDC 25008 BASELINE_SQL_TEST_EXIT=0. Especialista acrescentou teste de reaplicação: recusa transacional pelo gate de baseline, rollback preservou políticas, grants e definição prepare comparados; suite exit 0. SHA-256 teste 37a99772f567ff85f7440c94025650fd03f7bfdb2b56dc48ed2947b365307e8a. Não enfraquecer gate para obter reaplicação; fail-closed sem mutação é comportamento aceitável.
- Handoff ainda parcial `sql-fixture/HANDOFF-SQL-COMMANDER.md`, SHA-256 fedcb0982cd857ee6193b4964cdd48895dfb9e9a427999cc1216af3da80fed06, leitura de volta confirmada. As sete tabelas privadas Commander têm owner postgres, RLS ativo e ACL restrita; reservas com FKs e unicidade (oauth_grant_id,request_key); autenticação/RLS efetiva não provada pelo stub. Especialista ainda não produziu as migrações adicionais de histórico offline/eventos/receitas/missão/Mermaid. Não liberar ao integrador por mera documentação.
- NEXT_CURSOR SQL: recuperar definições reais de identidade, autoridade e sessão por migrações oficiais e comparação estrutural; usar inventário e DDL novo para completar pacote em PGlite/ambiente descartável, sem repetir inventário. Preservar controle de acesso e separar leitura terminal histórica de autorização de execução. Resolver as lacunas de persistência por owner, completar migrações, contrato, rollback e testes antes de handoff do integrador. RULES/BOOT vigente proíbe agente executar migração em produção; preparar pacote para execução humana, nenhuma mutação SQL real. FIXED_POINT=PENDENTE.

#OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo inventário e frente SQL exclusiva; prova SQL read-only, hashes, pg_dump schema-only, ACK e testes PGlite; pendência implementação completa, identidade/RLS e execução humana PROD; preservar base 24 e prova focal anterior.

### Integração autorizada — recuperação histórica SQL/MCP sem execução na Casa

**Decisão CHEFE — 31/12/2026 Bahia:** autorização expressa para a integração desta missão, mantendo um especialista SQL, um integrador e coordenação/contraprova. Preservar os outros agentes, a base 24 e o produto em operação. Esta autorização não é alteração global do BOOT/RULES, não elimina autorizações nativas nem é prova de implantação. Nenhuma migração de produção foi executada: pacote integral e gates de publicação continuam pendentes.

- SQL real reutilizado: `public.mcp_commander_tool_result(text,uuid)`, ACL postgres/service_role, recebe digest do bearer atual e reserva, verifica grant exato pela autoridade existente, que chama `commander_mcp_grant_identity` e `commander_lock_device(...,false)`. Não exige heartbeat novo; revogação/expiração, conta, sessão, dispositivo e política permanecem verificadas. A RPC já existe no Supabase VPS; não foi criada função nova para esta etapa. O retorno original contém payload bruto e error_message, que não devem ser divulgados na nova projeção.
- Evidência privada de DDL real capturada pela rota SSH Casa/Contabo, somente leitura, no mesmo `source-delta/visual-commercial-next/sql-fixture`: `commander-authority-definitions.json` (10 funções, SHA256 79656fedc60e25ecb65d32004570ca0f48b695e492c6a8f7dbc4af9ee7813d93, RDC 43220), `commander-session-definitions.json` (3 funções, SHA256 4e9d3b34e42dbc4567125c741fcf2176c26c9d9c1d6fb04a526f58d7a46f2684, RDC 30208), `commander-roots-definition.json` (1 função, SHA256 6554b665df5fba493f157f9f6bf070a0e3b4ea69fa251f0df31d666ce6543e0d, RDC 23772). Nenhum valor de credencial ou dado de cliente coletado. Preservar os artefatos localmente, não publicar DDL interno indiscriminadamente.
- Coordenação real: retomados os mesmos Codex SQL `01a2cedd-e66f-72c3-bf91-139589c90e0f` (PID 14976, exit 0, 65,89s) e API `01a2ced2-4588-7cf1-906e-f7a9dbfcd42c` (PID 47220, exit 0, 42,59s), Terra medium solicitado, sem alterar aprovação/sandbox. Ambos entregaram inspeção, não implementação; especialista apontou dependências de triggers, integrador confirmou wiring. Após encerramento dos dois turnos, ChatGPT assumiu explicitamente a caneta dos deltas focais SQL/integração e executou os testes; não atribuir a eles código que não escreveram. Papéis permanecem separados para continuidade; nenhuma sessão adicional criada para contornar limite; outros agentes não interrompidos. MCPs do Codex ainda falharam no startup, mas rota Casa SSH já comprovada.
- Implementação real na bancada C13.8: classe `CommanderExactPublicTools` e `createSupabaseExactToolAdapter` agora expõem `get_tool_result` como capacidade de servidor, separada das 31 ferramentas nativas (não 32 grants nativos). Descriptor disponível ao principal mcp.tools autenticado com adapter, inclusive quando catálogo nativo indisponível. Entrada exata somente reservation_id UUID; principal/escopo/sessão conferidos; consulta pelo bearer atual à RPC existente, validação do ID/status, rechecagem da autorização SQL antes do retorno. Saída estruturada somente reservation_id + decision, ou reservation_id + call_id + status. Não inclui args, result bruto, error_message, credencial ou conteúdo visual; não reserva, enfileira, cancela ou executa novamente. 'completed' é estado registrado, não prova automática de efeito físico ou encerramento do processo. DDL vivo confirma enum 'timed_out'; corrigida a lista de estados da nova consulta. Outros ramos de execução em trânsito não foram alterados por este lote.
- RED/GREEN: suíte existente `visual-contract-c138.test.mjs` preservou 10 anteriores, 4 falhas novas antes da implementação (11/15, RDC 26372); 15/15 após patch (43916). Teste timed_out reproduziu falha (21216) e correção 16/16 (32196). Acrescentado teste do transporte MCP HTTP real em loopback efêmero, com RPC simulada, fila que reprova qualquer chamada e autenticação sintética: initialize/list/call, 17/17, MCP_TEST_EXIT=0 (RDC 12956). Não abriu porta pública. Teste final SHA256 00f5fbcc81ca7392b713009cf073b0563b1fdb8edd678d8e5e84eceb806e864c. Comparação sem emissão do compilador TypeScript 6.0.3: 0 erros baseline, 0 depois, nenhum diagnóstico novo (RDC 35544, TYPECHECK_DELTA_EXIT=0). Não confundir com build integral de distribuição.
- Contraprova SQL integrada: novo `sql-fixture/verify-history-authority.mjs` SHA256 2d597ddcf0f7d7d1a31eeee799c80d42f14e060d850684fb52262c5f63f29b16, usa definições capturadas, sete CREATE TABLE reais e 30 constraints selecionadas no PGlite; auth.users/sessions/user_roles e entrada auth.uid sintéticas, sem triggers/realtime de produção. Executa corpos reais de autoridade com role service_role e adapter API. 13 verificações PASS, SQL_HISTORY_EXIT=0 (RDC 37156): reserva expirada com dispositivo offline, cancelada sem call, timed_out, outra conta/ID/token recusados, API+SQL sem payload bruto, snapshot de reservas/chamadas inalterado, revogação de ferramenta/OAuth/dispositivo, expiração acesso/sessão, anon/authenticated não executam RPC, JWT de usuário não simula service role. Não é restauração completa ou autenticação real de produção.
- Fonte e artefatos sincronizados por hash/compare-and-write após testes: `visual-commercial-next/local-build/src/commander-exact-public-tools.ts` e compartilhado `visual-commercial-next/commander-exact-public-tools.ts` SHA256 1f51945969fa28dcb781537e3ea5a037d7125caaed44fdb06cf80798cfec3c51; JS local-build/dist e compartilhado SHA256 f5f20fa39b0fd85ce64d1d2ab62378e855b4a28463b9fe1f8cada172937ca6cf. Adapter fonte local-build/src e overlay C13.8 `visual-effects-next/commercial/commander-supabase-exact-tool-adapter.ts` SHA256 a03ce2c295217f0048b27631a2453935ba9d8a15eac3aadf17f0b1a673060324; JS dist 996d94cd615263d0511e433e3af8075b1228bdc033cdd7fb09829291792501c7. RDC 18644 CANDIDATE_SOURCE_SYNC_PASS, SYNC_EXIT=0. Manifesto C13.8 local-build/overlay preservado SHA256 cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3 (31 remotas, 33 totais); raiz C13.7 conserva manifesto 28. Handoff SQL existente atualizado com prova SHA256 74f9f07d49a5ce0e18f2be58b88fd3304a0cef935363220440df151ec7f9c891.
- Aceite focal de bancada: APROVADO para recuperação de metadados históricos autorizados. Não declarar consulta pública ativa, retorno de payload completo, efeito remoto das 31 ferramentas, nova migração aplicada ou FIXED_POINT. NEXT_CURSOR: concluir SQL de eventos/receitas/referências Mermaid e missão por owner, fechar integração nativa 31, demais ramos pós-reserva, reunir e publicar candidato conforme gates vigentes, testar contra API/DB/dispositivo reais; integrar ao logger e projeção existente sem segunda fila ou catálogo. Recuperar mesmos agentes/escopos; se entrega parcial, coordenador assume o menor delta após confirmar fim da escrita anterior. Nenhum processo futuro prometido.

#OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2027-01-01; escopo recuperação histórica SQL/API/MCP em bancada; efeito get_tool_result de metadados, sem nova execução; teste 17/17 + 13 verificações SQL, TypeScript 0 novos erros, fontes sincronizadas, recibos acima; status produção PENDENTE; FIXED_POINT=PENDENTE.

### Biblioteca, relacionamentos e responsabilidades

Reutilizar o owner de cada estrutura. Nenhum banco, fila, executor, relógio, catálogo normativo ou ledger concorrente. O manifesto/repositório é a fonte versionada dos contratos e receitas; o banco deve refletir o catálogo publicado com identidade e versão verificáveis, e a API pode consultar/servir projeções autorizadas. Auditar schema e logger existentes antes de propor tabela adicional.

```mermaid
erDiagram
  COMMANDER_TOOL_POLICY ||--o{ COMMANDER_TOOL_GRANTS : tool_name
  MCP_DEVICES ||--o{ COMMANDER_TOOL_GRANTS : device_id
  COMMANDER_MCP_GRANTS ||--o{ COMMANDER_TOOL_GRANTS : oauth_grant_id
  COMMANDER_MCP_GRANTS o|--o| COMMANDER_TOOLSETS : oauth_grant_id
  COMMANDER_TOOL_GRANTS ||--o{ COMMANDER_TOOL_RESERVATIONS : tool_grant_id
  COMMANDER_TOOL_POLICY ||--o{ COMMANDER_TOOL_RESERVATIONS : tool_name
  MCP_DEVICES ||--o{ MCP_REMOTE_CALLS : device_id
  COMMANDER_TOOL_RESERVATIONS o|--o| MCP_REMOTE_CALLS : call_id
  COMMANDER_TOOL_POLICY {
    text tool_name PK
    text schema_digest
    text effect
    text guard
    text_array input_keys
    text_array required_keys
  }
  MCP_DEVICES {
    uuid id PK
    text status
    timestamptz last_seen
    jsonb capabilities
  }
  COMMANDER_TOOL_GRANTS {
    uuid id PK
    uuid oauth_grant_id FK
    uuid device_id FK
    text tool_name FK
    text policy_digest
    timestamptz revoked_at
  }
  COMMANDER_TOOL_RESERVATIONS {
    uuid id PK
    uuid tool_grant_id FK
    text request_key
    text args_digest
    text decision
    timestamptz deadline
    uuid call_id FK
  }
  MCP_REMOTE_CALLS {
    uuid id PK
    uuid device_id FK
    uuid claim_id
    text tool_name
    text status
    jsonb result
    timestamptz completed_at
  }
```

Quatro tabelas de ferramentas e grants OAuth existentes estão em `centraldark_private`; `mcp_devices` e `mcp_remote_calls` em `public`, com controles de acesso. `tool_name` é identidade lógica estável, não inventar UUID substituto; associar schema_digest, policy_digest e release/manifesto para distinguir versões (hash do schema sozinho pode coincidir entre ferramentas). Preservar request_key, reservation_id, call_id, claim_id, device_id, user/session/client/grant e vínculos existentes. Reusar o identificador da missão e correlacionar trace/event ID apenas onde fizer falta. Não registrar tokens, senhas, comandos, conteúdo de arquivos, capturas ou dados privados nos logs de diagnóstico.

**Catálogo remoto alvo 31/31** (24 base + 7 visuais):
- Arquivos (9): read_file, read_multiple_files, write_file, write_pdf, create_directory, list_directory, move_file, get_file_info, edit_block.
- Terminal/processos (7): start_process, read_process_output, interact_with_process, force_terminate, list_sessions, list_processes, kill_process.
- Busca (4): start_search, get_more_search_results, stop_search, list_searches.
- Configuração/auditoria (4): get_config, set_config_value, get_usage_stats, get_recent_tool_calls.
- Visual (7): list_monitors, list_windows, get_window_state, capture_window, set_halo_state, move_agent_cursor, interact_with_window.

**Plano de controle:** avaliar get_tool_result(call_id/reservation_id) e list_remote_tool_calls (nomes reais do RDC de referência; não expostos no MCP próprio observado), reaproveitando RPC/consulta autorizada e distinguindo de get_recent_tool_calls local. Não inflar a contagem de ferramentas executoras; consultas de controle no servidor não precisam executar na Casa. Revisar os demais nomes do RDC original (list_devices, who_am_i, review_device_call, shutdown, search_remote_support, read_remote_support_article, report_remote_support_outcome) por owner/necessidade, sem importar suporte de terceiros nem conceder ações implícitas. Manter as duas ferramentas locais fora do acesso remoto. Expor contratos MCP de entrada/saída, limites, erros, efeito, prova e receita por versão; nomes de eventos não são ferramentas de execução.

### Continuidade, recibos e logger unificado

Agente ↔ API MCP ↔ Supabase VPS ↔ aplicativo Casa (motor nativo + Halo + cursor Ragnarok + CUA). Ao cair a ligação, preservar catálogo, dispositivo, último estado **comprovado** com horário, resultados já persistidos e reservas. Estado atual offline/desconhecido nunca transforma o último verde em presença atual. Consulta do histórico terminal por identidade/escopo autorizados não deve depender de heartbeat novo, mas revogação, isolamento, retenção e minimização continuam obrigatórios. Não reutilizar recibo como permissão de executar. Se efeito ocorreu localmente sem ACK, preservar journal/recibo existente e reconciliar a mesma reserva/claim após reconexão, sem replay de ação. Persistência durável local da saída ainda precisa ser conferida; não prometer recuperação de dados nunca gravados. Distinguir início de processo, saída parcial, processo encerrado, retorno local e ACK da API.

Reaproveitar logger nativo, `remote-bridge-log`, eventos estruturados existentes e histórico SQL autorizado. Se inexistente uma estrutura adequada de eventos/receitas, propor menor extensão no owner, com identidade estável, versão, event_code, horário observado/recebido, sequência, vínculo de chamada/dispositivo/missão, estado e metadados tipados mínimos. Eventos de conexão podem não ter call_id. Não criar segunda fila nem replicar 29 campos em cada linha. O painel e a API devem ler a mesma evidência e traduzir os códigos para PT-BR, com os emojis já definidos:

| Evento real ou semântica a reconciliar | Exibição |
| --- | --- |
| EXACT_CALL_RECEIVED | 🔧 Chamada recebida |
| EXACT_CLAIM_VERIFIED | 🔑 Autorização confirmada |
| EXACT_EXECUTION_STARTED | ▶️ Execução iniciada |
| EXACT_EXECUTION_MS | 📥 Resultado local recebido |
| EXACT_TERMINAL_ACKNOWLEDGED | ✅ Recibo confirmado |
| EXACT_VISUAL_EFFECT_UNVERIFIABLE | ⚠️ Efeito não comprovado |
| EXACT_EXECUTION_FAILED_MS / CHANNEL_ERROR | ❌ Falha de execução / comunicação |
| DEVICE_OFFLINE (derivado de presença/prazo) | 🔴 Dispositivo offline |
| CONNECTING / reconexão real | 🔄 Reconectando |
| SUBSCRIBED após queda | ✅ Canal recuperado |
| DEVICE_ONLINE (presença comprovada) | 🟢 Dispositivo online |
| Presença confirmada | 👋 Presença confirmada |
| MOTOR_LOCAL_READY + prova pertinente | ⚡ Dispositivo pronto |
| TOKEN_REFRESH_DUE / TOKEN_REFRESH_REQUIRED | 🔑 Renovação de credencial |
| HTTP_2XX na renovação confirmada | ✅ Sessão renovada |
| DEVICE_HEARTBEAT_VERIFIED e vínculo preservado | 🔗 Pareamento preservado |

Mapear transições existentes em vez de emitir aliases duplicados; ausência de evidência = PENDENTE, sem falso verde. Manter correlação, tempo de execução e transporte separados. JSON de retorno de erro pós-reserva deve conservar identificador e status seguro, sem segredos. Referências conceituais: [MCP Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), [OpenTelemetry traces](https://opentelemetry.io/docs/concepts/signals/traces/), [Supabase Realtime](https://supabase.com/docs/guides/realtime), [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html). Referências são princípios, não dependências novas.

### Ordem de trabalho prioritária e critérios de aceite

1. Confirmar backend/banco efetivo da VPS e schema vivo por catálogo somente leitura, conferir MAIN/PRs/escritor e readback da edição de recibo incerta. Inventariar tabelas/RPCs/índices/RLS/loggers/retention/receitas existentes; não consultar Cloud como substituto nem despejar payloads.
2. Fechar correlação e recuperação autorizada do recibo original, inclusive offline, separando prontidão de execução e histórico; testar queda entre claim/execução/ACK, expiração, revoke, perda de resposta, isolamento entre contas, resultado tardio e ausência de efeito duplicado. Validar contrato JSON, fila existente, journal e recibos.
3. Reconciliar migração candidata C13.8 e os manifests, schemas/policies, backend, runtime nativo e logger; validar os sete novos efeitos por alvo real/fixture com autorização exata, manter as 24 anteriores, sem auto-grant. Testar Halo/cursor/readback/cleanup e saída do terminal.
4. Expor catálogo/receitas/versionamento e leitura de estados/recibos pelo contrato API próprio, com log visual dos eventos provados. Vincular os 29 campos !MCCC ao checkpoint/RASTRO existente, sem memória paralela.
5. Somente após testes/contraprova e autorização de publicação aplicável, promover o lote no mesmo serviço e banco da VPS, readback e rollback exato. Sem migração destrutiva, sem novo pareamento por rotina e sem substituir renderer ou motor.

| Aceite mensurável | Meta (não resultado observado) |
| --- | --- |
| Registro de ferramentas operacionais / contratos | 31/31 remotas, duas locais segregadas |
| Efeito remoto autorizado por ferramenta | 31/31 com recibo e contraprova aplicável |
| Correlação e JSON validado das chamadas | 100% do lote de teste, inclusive erro pós-reserva |
| Recibos terminais persistidos recuperados com Casa offline | 100% do lote autorizado |
| Efeitos duplicados e perdas de recibos persistidos | 0 |
| Regressões da base anterior e segredos nos logs | 0 |
| Revogação, isolamento, validade e limpeza | negativas e contraprovas aprovadas |

**NEXT_CURSOR prioritário:** etapa 1 → 2, antes de promover as sete ferramentas. Não repetir chamada de efeito incerto. Preservar trabalho dos especialistas e comunicar delta pelo fio existente. FIXED_POINT=PENDENTE.

### RASTRO !MCCC — decisão e delta documental

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-PRIORIDADE-MEMORIA-OPERACIONAL-20261231
FINDING_ID: C13-RECIBO-CORRELACAO-OFFLINE
DATA_ISO: 2026-12-31T22:04:49-03:00
AGENTE: ChatGPT (registro documental)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: f4afa383ecfc908a3e34c6ea2fe239021203667c
HEAD_SHA: f4afa383ecfc908a3e34c6ea2fe239021203667c
BLOB_SHA: 4d828e6159d738c908a7d6b8bad13dfecdca5c9f
ARQUIVO: checkpoint/README.md
LINHA: "seção PRIORIDADE URGENTE inserida antes do Contrato de continuidade"
DESCOBERTA: "24/24 seed e manifesto; C13.8 prevê 31; resposta genérica perde ID; consulta em trânsito exige prontidão"
HIPOTESE: "Separar recuperação autorizada de recibo terminal de prontidão para execução permite continuidade offline sem replay"
CAUSA: "Perda do identificador reproduzida em fixture; causa específica do recibo indisponível em produção UNKNOWN"
BASELINE_T0: "C13.5 ativo, C13.8 candidato, 24 expostas; sem revalidar schema vivo da VPS"
MENOR_DELTA: "Inserir prioridade, mapa SQL, catálogo, log, critérios e cursor neste checkpoint único; nenhum runtime alterado"
TESTE: "Painel 2/2; contrato candidato 8/8; fixture de recibo em memória com uma reserva/consulta/cancelamento"
RESULTADO_T1: "PASS em bancada; gravação anterior do candidato incerta; integração produção PENDENTE"
CONTRAPROVA: "RDC independente no candidato; revalidar MCP próprio, offline, RLS e banco vivo"
EVIDENCIA_SHA256: "dde8dc1a4bc2e6390b23026dfe9da0d24fd82a7eb9fe7568e3dad8e52c22aaa8 (arquivo live-diagnostics.test.mjs observado; hash do stdout não disponível)"
RECIBO: "Testes focais com exit 0; manifesto/migrações e fontes vinculados acima; commit/readback deste delta é prova documental apenas"
STATUS: "URGENTE / PREFERENCIAL / PENDENTE DE IMPLEMENTAÇÃO"
DEPENDENCIAS: "owner e escritor existentes; VPS Supabase; API; motor C13.5/C13.8; autorização por efeito"
ULTIMO_PASS: "2/2 painel + 8/8 contrato C13.8 em bancada; 24 base preservadas no inventário"
NEXT_CURSOR: "Conferir banco efetivo/schema vivo e efeito da edição incerta; depois recuperar recibos de forma autorizada offline"
FIXED_POINT: PENDENTE
```

#OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; data UTC 2027-01-01T01:04:49Z; escopo prioridade de continuidade SQL/MCP; efeito esperado recuperação e entrega sem duplicação; teste e recibo conforme RASTRO; publicação documental não altera produção.

## Contrato de continuidade

- Decisão vigente: [CD-PRODUCT-BOUNDARY-20261219](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/ARQUITETURA/CENTRALDARK-REMOTE-MCP-GATEWAY.md#cd-product-boundary-20261219). Recuperar BOOT → LEIA → owner → este checkpoint → [RASTRO do fork #3](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3). O Core #2236 e o fork #1 já integrado são referências históricas para o produto comercial.
- O produto tem sua própria API, site, cliente, motor, contas, dispositivos, catálogo, testes e publicação. O MCP geral e o catálogo administrativo permanecem no Core/Hermes. Infraestrutura compartilhada exige isolamento de dados, identidade e permissões.
- Usar este mesmo arquivo em todas as sessões: objetivo, roadmap, checklist, descobertas, último PASS, próximo cursor e FIXED_POINT. Atualizar somente o delta material, com os 29 campos do !MCCC no RASTRO da PR comercial correspondente. Preservar recibos, histórico Git, autorização, consentimento, gates e ONE_WRITER_PER_SCOPE. Sem checkpoints por agente/data, sem ledger paralelo, sem repetir provas verdes.
- Reconciliar o HEAD real e o estado local antes de qualquer escrita. MAIN, presença do arquivo, leitura do agente e efeito técnico são provas distintas. Sincronizar somente o cone autorizado; preservar trabalho local e não resetar checkout sujo.

## Missão corrente — C08 → C09

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
CHECKPOINT_ID: checkpoint/README.md
RASTRO: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/5
API_PUBLICA: https://mcp.centralldark.com/api/mcp
MAIN_OBSERVADA_NA_ENTRADA: c1443d2430987ac479a31ff731f2bc0e2992211d
ULTIMO_PASS: CLOUD_OAUTH_ANON_GUARD_5_5; DISCOVERY_PUBLICO_HTTP_200; C08_GATE_AUTH_REVOGADO
NEXT_CURSOR: Provar C09 com identidade humana, pareamento e sessao restrita reais; depois C10 com tools/list e uma tools/call somente leitura do ChatGPT ate a Casa, reutilizando a fila e o motor existentes
FIXED_POINT: PENDENTE
```

**Objetivo:** produto comercial independente, usando seu próprio backend e a infraestrutura existente, sem depender da API/Gateway interno do Core e sem expor o catálogo administrativo.

### Roadmap e checklist cumulativo

| Etapa | Estado | Evidência e limite |
| --- | --- | --- |
| C05 — backend próprio | 🔴 PENDENTE — falhas identificadas | A imagem ativa troca o código OAuth usando o challenge como verifier e decodifica claims de token sem verificar assinatura no caminho de revogação. Testes históricos não cobriam essas fronteiras. [Correção do recibo](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891788606). |
| C06 — OAuth/PKCE | APROVADO na configuração e testes relatados | [Recibo C06](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7889137206): OAuth Supabase e retorno registrados; sessão humana real ainda pendente. |
| C07 — app existente | APROVADO no escopo interno | [Recibo C07](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7889527138): APP 1/1 e descoberta interna HTTP 200; serviço separado do Core. |
| C08 — HTTPS e gate de autenticação | 🔴 PENDENTE — PASS anterior revogado | Discovery responde 200 JSON, porém `/api/mcp` responde 404 e a fronteira de autenticação não foi aprovada. Serviço publica 9100 em `0.0.0.0` e `[::]`; regras DROP IPv4/IPv6 de contenção foram aplicadas em memória a INPUT e DOCKER-USER, com loopback e discovery ainda 200. Persistência após reboot e rollback funcional permanecem não comprovados. [RASTRO 29 campos](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891832061). |
| C08 — divergência entre clientes | 🔴 PENDENTE | CLI personalizada usa `pair/start`, `pair/status` e `heartbeat`; nativo usa `device/start`, `device/poll` e tabelas/Realtime. Rotas personalizadas testadas retornam 404; início nativo sem PKCE retorna 400. Testes locais da CLI: 20/20, com servidor simulado. [Inferência e limites](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891966647). |
| C08 — identidade e permissões | 🔴 PENDENTE | SDK real consultou autoridade HTTP simulada em bancada (1/1); revogação e RPC também simulados. Leitura de catálogo na fixture e produção: RLS forçado, zero políticas nas duas tabelas; `anon` e `authenticated` sem SELECT/UPDATE em `mcp_devices`. Acesso direto do nativo não está demonstrado; não afrouxar controles. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892485121). |
| C08 — RPC e sessão restrita | 🔴 PENDENTE | Fixture PostgreSQL: bind não-admin negado, bind e heartbeat próprios aceitos, revogação cruzada negada, revogação própria aceita e heartbeat pós-revogação negado; transação revertida. Bind e heartbeat exigem sessão admin vinculada, incompatível com entregar ao dispositivo apenas sessão restrita sem outro mecanismo comprovado. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892610335). |
| C08 — escopo OAuth | 🔴 RISCO | A [documentação Supabase](https://supabase.com/docs/guides/auth/oauth-server/token-security) informa que scopes OIDC não restringem acesso ao banco. Catálogo lido: 148 políticas public e 3 realtime, nenhuma menciona `client_id` literalmente; funções auxiliares, grants e outros controles não foram inteiramente auditados. Isso não comprova exploração, mas `scope=email` não prova sessão restrita. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7893006514). |
| C08 — fronteira RPC OAuth | 🔴 RISCO | Catálogo registra 26 funções `SECURITY DEFINER` em public executáveis por `authenticated`, sem menção literal a `client_id` ou `auth.jwt` em seus corpos. Isso não prova exposição pela API nem acesso indevido: auxiliares e demais controles não foram auditados. Isolamento exige avaliar RPCs além de RLS. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7893208828). |
| C08 — RLS Realtime | 🟡 PARCIAL | Fixture com duas identidades sintéticas: broadcast próprio e presença própria permitidos; leitura e presença cruzadas e tópico divergente negados; transação revertida. Definições das três políticas coincidem com produção, mas não foram comparados todos os auxiliares e grants. O tópico é por usuário, não prova isolamento entre dispositivos da mesma conta. WebSocket e sessão real permanecem UNKNOWN. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892697427). |
| C08 — expiração assíncrona | 🟡 BANCADA | Candidato em scratch verifica expiração após autoridade e bind; 2/2 testes com relógio e autoridade simulados passaram e TypeScript estrito compilou. Bind tardio pode deixar registro expirado; limpeza, revogação de sessão e execução real permanecem não comprovadas. Nada promovido. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892793037). |
| C08 — bind tardio | 🟡 BANCADA | Fixture SQL transacional negou bind já expirado e heartbeat expirado e permitiu revogação própria com estado offline; ROLLBACK. Candidato em scratch chama revoke quando bind retorna após prazo; três testes usam RPC simulada. Perda de resposta, corrida real, revogação GoTrue e sessão restrita permanecem UNKNOWN. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892855839). |
| C08 — bind incerto | 🟡 BANCADA | Em testes simulados, o candidato identifica erro de RPC ou perda de resposta como resultado desconhecido e não entrega tokens. Não há prova de reconciliação durável, limpeza ou efeito em banco real; permanece bloqueado para promoção. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892895199). |
| C08 — polling nativo | 🟡 BANCADA | Teste no dist local mostrou que erro de bind incerto 500 seguido de resposta expirada é exibido como `expired_token`. Uma cópia em scratch preserva erros específicos e retry 503; 3/3 simulados passaram. Fonte TS, entrada real e integração não alteradas; não promove o backend. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7893065809). |
| C08 — fonte TS polling | 🟡 OVERLAY | Fonte TS em cópia isolada compilou toda a árvore; 3/3 focais e teste existente passaram. Os testes usam fetch simulado; entrada `remote` real e integração no checkout não foram exercitadas. Fonte original e teste individuais coincidiam com MAIN. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7893142634). |
| C08 — replay do bind | 🟡 FIXTURE | Bind idêntico repetido foi negado, leitura escopada encontrou o vínculo, primeira revogação retornou true e repetição false; ROLLBACK. Retry negado não prova rollback, e leitura ausente não descarta commit posterior. Reconciliação durável e corrida real seguem UNKNOWN. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892923561). |
| C08 — sessão expirada ou ausente | 🟡 FIXTURE | Após bind sintético, heartbeat foi negado tanto com sessão expirada quanto com sessão removida; ROLLBACK. Remoção em fixture não equivale a logout GoTrue, revogação de JWT ou comportamento WebSocket real. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7892968007). |
| C09 — pareamento autorizado | PENDENTE | Aprovação humana explícita, troca OAuth, vínculo de dispositivo, isolamento entre contas e sessão restrita, Realtime/heartbeat e revogação; provar cada resultado no ambiente autorizado. |
| C10 — primeira ferramenta | PENDENTE | Leitura autorizada em dispositivo de teste identificado; comprovar resultado e recibo, negativa de acesso indevido e isolamento. Não importar provas do MCP interno. |
| Publicação e distribuição | PENDENTE | Reconciliar candidato implantado com fonte do fork, gates do próprio produto, instalador, releases e readback. Não considerar deploy ou merge prova de efeito. |

### Descobertas, erros e acertos preservados

- F01 — proposta antiga de absorção integral do MCP geral foi superada pela decisão de 19/12. [Corte documental](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891593411). Não transportar as 164 ferramentas administrativas, quarentenas, catálogo ou roadmap internos do Core.
- F02 — [C08 anterior](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7891461553): APP saudável internamente, origem HTTPS ausente, público 502/405. A porta direta temporária foi removida. Este erro é histórico; o novo recibo abaixo é o último verde, não repetir o diagnóstico sem delta.
- F03 — [C08 atualizado](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891609117): descoberta e negativas superficiais relatadas. **Correção posterior:** timeout externo não prova porta isolada; o listener está publicado em todas as interfaces e o fluxo PKCE não foi completado. O PASS de autenticação foi revogado pelo [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891788606); contenção de rede transitória e seus limites estão no [recibo de 29 campos](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891832061).
- F04 — fonte do backend implantado não encontrada na MAIN observada no ingresso documental anterior; reconciliar somente o candidato próprio e os arquivos comprovadamente afetados. Preservar alterações locais e distinguir imagem ativa de código publicado.
- F05 — checkpoint interno preservado no Core; nesta entrada a MAIN e o HEAD da PR comercial ainda não tinham `checkpoint/README.md` (404). A Casa confirmou o checkout com origin do fork, nenhuma pasta ou caminho de checkpoint rastreado e 65 alterações locais. Criar uma pasta única no owner separado, sem copiar o arquivo interno inteiro ou sobrescrever o checkout.
- F06 — [recibo histórico da Casa](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7878670318) relata SEGREDO online com heartbeat às 02:00:46 UTC de 20/12/2026 pela CLI própria; execução remota não verificada. A CLI local tem o mesmo blob informado no recibo. A divergência atual entre protocolos está comprovada, mas o estado online atual e a causa individual completa permanecem UNKNOWN. [RASTRO](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891966647).

### Delta comercial — 24/12/2026 (UTC) — Supabase Cloud

- Projeto comercial existente: `lyoigsqluyktoclwdaft`, PostgreSQL 17, CLI 3.4.0. Decisão CHEFE: utilizar capacidades nativas do Cloud para o produto comercial, sem mover indiscriminadamente componentes internos do Hermes.
- Inventário: 11 estruturas pertinentes existentes, RLS ativo nas 11, 17 políticas nas estruturas consultadas. `public.mcp_devices` e `public.mcp_remote_calls` conservam RLS forçado e acesso direto restrito. Funções com prefixo `mcp_commander_` não encontradas no Cloud; não criar contratos especulativos nem afrouxar permissões.
- **PASS parcial:** [migração OAuth](../supabase/migrations/20261224043147_commander_oauth_anon_guard.sql), SHA-256 `a551d46dfa42c0c25c2ddc37d11e86ce9091fdd5b3970953b9937fe2517197d9`. Remove exclusivamente a política anônima permissiva e o SELECT de anon em public.oauth_connections. Execução com rollback validada na CLI; aplicação definitiva e leitura independente pelo MCP confirmaram anon bloqueado, privilégios authenticated e service_role preservados, RLS ativo e política removida (5/5 verificações de catálogo).
- Histórico oficial: versão 20261224043147, nome commander_oauth_anon_guard, registrada após execução; 72 → 73 versões, uma entrada para esta versão, conteúdo SQL correspondente ao executado. Não reaplicar nem reparar as outras versões.
- Bancada do backend: importação/discovery/negativa 3/3, PKCE e identidade simulados 6/6, transporte MCP isolado com health 3/3 (12/12). Não comprova pareamento OAuth real, autorização do dispositivo, funcionamento do endpoint público ou integração do transporte no backend.
- **Limites:** somente o delta da correção está versionado no fork; as 72 migrações anteriores do banco compartilhado ainda não foram reconciliadas. Não executar db push/reset indiscriminadamente. Compatibilidade funcional dos consumidores OAuth antigos, isolamento por sessão/dispositivo, revisão de RPCs/views compartilhados, origem 9100 e C09/C10 permanecem pendentes. Sem alteração no código do motor ou deploy.
- #OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; data UTC 2026-12-24; escopo proteção OAuth; efeito nega leitura anônima direta; teste CLI rollback + catálogo 5/5; recibo versão 20261224043147 e SHA-256 acima. RASTRO no commit deste delta; FIXED_POINT global PENDENTE.

### Último PASS e próximo passo

Último PASS técnico atual: discovery público 200 JSON; não representa PASS de autenticação ou MCP. Primeiro corrigir listener, PKCE e validação de identidade com rollback e contraprovas; depois C09 depende de consentimento humano legítimo e prova real de sessão, isolamento, presença, revogação e resultado autorizado. Reconciliar a fonte do candidato e os gates do produto antes de promoção.

**FIXED_POINT=PENDENTE.** Esta migração de continuidade é documental; não altera runtime, credenciais, permissões, DNS, túnel, Worker ou motor. O RASTRO conserva o histórico e os novos recibos no owner comercial; após a conclusão da PR atual, a próxima mudança usa o PR comercial aplicável, sempre referenciando este mesmo checkpoint.

### C08 - Recibo de protecao OAuth - 2026-12-24 UTC

- Owner: ServerVpss/CentralDarkDesktopCommanderMCP.
- Migracao Cloud: 20261224065358.
- Historico confirmado: 74 migracoes.
- Privilegios administrativos comuns: 0/4 por perfil.
- Backend: permissoes preservadas.
- Web em bancada: 18/18 testes, typecheck e prova visual.
- Consentimento real e isolamento funcional: pendentes.
- Nenhum deploy autorizado por este registro.

### Preservacao da fonte implantada C06 - 2026-12-29 UTC

- Owner: ServerVpss/CentralDarkDesktopCommanderMCP. Escopo exclusivo: preservar fonte e receita de build do App comercial, sem deploy ou mudanca no Core.
- Baseline MAIN: `c9c526a7a75d2e8011f3a499bb412f77c922892f`. Commit registrado no EasyPanel (relato da investigacao anterior): `4509a79f01de91fcc682ffb5e0eae97cf75c12ca`.
- Imagem observada: `centraldark/commandermcp:remote-http-c06`, ID `sha256:eafa950cc2f7293e6be0c38f66360acdd1a887c5c965fedce17da3704c157adc`; container `68ebde879ba3`, pacote 0.3.8-alpha.0. Dockerfile/entrada `node dist/index.js remote-http`.
- Comparacao por blob de 646 arquivos selecionados da imagem: 638 iguais a MAIN, quatro deltas recuperados literalmente, quatro atualizacoes posteriores da MAIN conservadas. Nao se trata de copia integral da imagem ou dos dados privados.

| Fonte preservada | SHA-256 dos bytes da imagem |
| --- | --- |
| `Dockerfile` | `c89ee0a56eab59cb1117f035f614e23cf5ad3b482f5bb6a0c75d6f471f192fb9` |
| `src/index.ts` | `1929b518b364aa7ad5447828a0b173da74458683d9e5f170c4bd22efd42444b0` |
| `src/remote-http-backend.ts` | `9535b3c40eef791c41d9e93460bff5dfbf304aede105567d385162f59aaf106c` |
| `web/src/routes/mcp-autorizar.tsx` | `34cc78ed6d28e08fa80f2a4b073e5988bffd4b727a484533dab1beee061ebd2a` |

- Preservadas as versoes MAIN de `centraldark/README.md`, `src/npm-scripts/remote.ts`, `src/utils/terminal-timestamps.ts` e `web/README.md`. Nenhuma reversao de melhorias ja publicadas.
- Testes em bancada descartavel, sem rede ou montagem de producao, com dependencias da imagem: `npm run build` PASS; discovery de fixture HTTP 200; PKCE invalido HTTP 400; revogacao sem credenciais HTTP 401; limite pairing-only (/api/mcp HTTP 404) confirmado. Sintaxe TSX PASS; typecheck web completo e OAuth real nao homologados.
- O backend recuperado e o mesmo snapshot local C06/C08 identificado pelo SHA acima; as pendencias de autenticacao C05/C08 deste checkpoint permanecem abertas. Preservar fonte nao significa aprovar seguranca, pareamento, transporte MCP ou promover release. Nao reproduzir o deploy automaticamente com base neste registro.
- Segredos, envs, volumes, dependencias instaladas, backups privados e configuracoes de runtime nao foram publicados. O container original permaneceu ativo durante a bancada; nenhum reinicio, deploy, DNS ou tunel alterado.
- #OBSERVACOES#: owner ServerVpss/CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; UTC 2026-12-29T01:20:27Z; efeito: fonte do build vivo recuperada sem regressao dos quatro arquivos mais recentes da MAIN; teste: igualdade SHA-256 4/4, build isolado e fixtures 3/3; recibo: este commit e os hashes acima; FIXED_POINT=PENDENTE para C09/C10 e reproducao integral de imagem.
- NEXT_CURSOR: conferir publicacao dos cinco arquivos na MAIN; validar typecheck/CI do fork; resolver pendencias de autenticacao antes de qualquer promocao. Nao tocar no App existente nesta missao.


### Delta util — ChatGPT como cliente MCP do CentralDark Desktop Commander (2026-12-29)

**Intencao do CHEFE:** disponibilizar o Desktop Commander comercial numa conversa comum do ChatGPT, sem depender do Codex como intermediario. O ChatGPT deve descobrir as ferramentas autorizadas do Commander e chama-las pelo protocolo MCP; o dispositivo Casa continua executando localmente sob a identidade e as permissoes aprovadas pelo proprietario.

**Arquitetura-alvo — sem criar outro motor:**

`ChatGPT (conversa comum)` → conector MCP personalizado autorizado para `https://mcp.centralldark.com/api/mcp` → backend comercial do Commander → identidade humana + sessao + aprovacao nativa por chamada → fila/claim existente → dispositivo pareado SEGREDO → motor Desktop Commander existente via STDIO → recibo e resultado devolvidos a mesma chamada MCP e conversa.

O endpoint publico e a API comercial do fork. Esta arquitetura nao usa o MCP geral do Core, MC-ADMIN, Composio, Gateway interno do Hermes ou catalogo administrativo. A disponibilidade do conector personalizado no ChatGPT depende das capacidades e autorizacoes atuais da conta/workspace; isso precisa ser validado no teste real, nao presumido.

**Reuso comprovado na MAIN observada:**

- Base documental: `c1443d2430987ac479a31ff731f2bc0e2992211d`.
- `src/index.ts` SHA `8a43e47b5ac877ab20cd5d44436df7f75787a7b3`: o modo `remote-http` inicia o `RemoteHttpBackend` na porta configurada (padrao 9100).
- `src/remote-http-backend.ts` SHA `f2c2dd3bf2b0bd42c6b762bbc66b982f8bf44c91`: contem descoberta de informacoes e fluxo de pareamento/OAuth; `/api/mcp-info` declara `pairingOnly: true`.
- `centraldark/device-session.mjs` SHA `c845c492d09a9179164f6afcba68138fbfb5b0d5`: reutiliza um cliente MCP local por STDIO, consulta chamadas pendentes e devolve resultados ao servidor. Este e o caminho de reuso do motor local, nao prova de integracao externa completa.
- `README.md` SHA `a2a82eee8bd6a8b09b37f0c1190438213fa5c5dd`: ja documenta ChatGPT/Claude Web com o launcher remoto upstream do Desktop Commander. Essa documentacao generica nao prova que o endpoint comercial CentralDark funcione como conector ChatGPT.

**Lacunas comprovadas no codigo atual — nao declarar integrado:**

1. O backend atual nao implementa `/api/mcp` nem o transporte MCP remoto esperado por um cliente ChatGPT.
2. O backend atual nao apresenta as rotas `/device/calls/pending` e `/device/calls/:id/result` que o cliente `device-session.mjs` consome. Reconciliar o contrato cliente/servidor antes de ligar o fluxo.
3. O backend ainda informa `pairingOnly: true`; C09 (pareamento, identidade e sessao reais) e C10 (primeira ferramenta) continuam PENDENTES.
4. O helper `tokenPayload` apenas decodifica claims do JWT. Nao tratar essa leitura como verificacao criptografica da assinatura. Preservar o gate C05/C08 e usar a validacao de identidade ja aprovada quando comprovada.
5. Nao ha prova de uma chamada real ChatGPT → API comercial → dispositivo SEGREDO → motor local → resposta na mesma conversa. Testes simulados, fixtures, discovery HTTP 200 e README nao substituem essa prova.

**Menor plano de integracao e aceite:**

1. Reconciliar os contratos atuais de pareamento, sessao, fila, claim, resultado, revogacao e transporte; confirmar a origem HTTPS e o bind real sem alterar producao.
2. Na bancada isolada, completar o transporte MCP remoto no backend comercial existente. Reutilizar a fila e o `device-session.mjs`; nao criar outro MCP, executor, motor, fila ou catalogo paralelo.
3. Implementar descoberta dinamica pelo protocolo MCP (`tools/list`) e chamada (`tools/call`) sobre as ferramentas reais do motor local. Nao cadastrar ferramentas uma a uma.
4. Transportar a identidade humana verificavel e a sessao autorizada ate a chamada. Vincular usuario, sessao e dispositivo. Exigir a aprovacao nativa aplicavel a cada operacao; nao usar `allow` geral nem transformar credencial de servico em identidade humana.
5. Primeiro teste ponta a ponta: uma ferramenta somente leitura, em dispositivo de teste identificado, chamada de uma conversa comum do ChatGPT e resultado real devolvido a mesma conversa.
6. Contraprovar chamadas sem sessao, sessao expirada/revogada, outro usuario/dispositivo, ferramenta fora do escopo, aprovacao negada, dispositivo offline, timeout, perda de resposta, repeticao e chamadas concorrentes. Resultado incerto deve ser reconciliado sem executar duas vezes.
7. Manter a origem HTTPS existente e a porta interna protegida; nao abrir porta publica, trocar credenciais, alterar DNS/Worker, reiniciar, fazer deploy ou migrar dados por este registro. Qualquer promocao exige gates e aceite proprios.

**Cristalizacao de habilidade deterministica:** depois de uma chamada real ponta a ponta passar e a mesma operacao ser repetida com recibos equivalentes, transformar somente a sequencia estavel em habilidade deterministica, reutilizando a Skill Mae e a biblioteca operacional unica da CentralDark. Nao criar uma segunda biblioteca no fork nem cristalizar uma receita ainda simulada.

**Status:** `DOCUMENTACAO_ALVO_REGISTRADA`; `CHATGPT_E2E=NAO_COMPROVADO`; `RUNTIME=NAO_ALTERADO`; `FIXED_POINT=PENDENTE`.

**#OBSERVACOES#:** owner `ServerVpss/CentralDarkDesktopCommanderMCP`; doc_ref `checkpoint/README.md`; escopo cliente MCP ChatGPT; base `c1443d2430987ac479a31ff731f2bc0e2992211d`; arquivos consultados: `src/index.ts`, `src/remote-http-backend.ts`, `centraldark/device-session.mjs`, `README.md`; efeito: registra arquitetura-alvo, reuso e lacunas sem alterar runtime; teste: leitura dos quatro arquivos e reconciliacao com C09/C10; recibo: PR comercial deste delta; proximo passo: provar C09 e depois uma chamada C10 real e somente leitura; `FIXED_POINT=PENDENTE`.

### 2026-12-31 — C08 delta incremental de transporte e desafio nativo

- Origem HTTPS oficial por Traefik EasyPanel, APP 1/1; discovery publico HTTP 200 com chave anon do aplicativo, sem chave service role. /pareamento e /mcp HTML 200 (nao significa protocolo MCP operacional).
- Segredo Agente Remoto: motor local integrado 25 ferramentas. Clique real Vincular, erro mcp_pair_start HTTP_404, referencia CD-9011b391faa14cf4be1d2acfce8c2cdc.
- Corrige PKCE: callback recebe codigo e somente poll que prova verifier troca tokens; verifica identidade na autoridade Supabase antes de confiar nos claims, nega replay e revogacao sem identidade valida.
- Corresponde ao contrato Tauri oficial: /device/pair/start desafio verdadeiro, /authorize GET redirecionamento do host oficial, /device/pair/status segredo e expiração verificados. POST de concessao permanece explicitamente 503 scoped_device_grant_not_ready, nao emite token nem autoriza dispositivo.
- Build integral na imagem exata, sem rede nem dados de producao: PASS; teste focal HTTP em fixture: PASS PKCE, identidade, replay, revogacao invalida, desafio, segredo, expiracao, redirecionamento e ausencia de concessao. Source SHA256 053fcc865f01270af45bc788f20399545a66ceecf4c6904bca1e2c0fda5f2158. Nenhum acesso remoto comprovado.
- Proximo: usar RPCs existentes do Supabase para concessao restrita, isolamento de conta/dispositivo, heartbeat, fila e transporte MCP autenticado. Sem conceder JWT amplo, sem duplicar executor, sem usar MCP interno. C09/C10 e FIXED_POINT PENDENTES.
### 2026-12-31 — concessao nativa admin e esquema comercial

CHEFE decidiu confirmar no proprio Segredo Agente Remoto usando sessao Supabase ja autenticada, sem novo login/navegador, no mesmo desafio do container. Prova anterior: POST /device/pair/start 201, status 200, CHALLENGE_CREATED e codigo real exibido. HTTP403 posterior ocorreu na consulta do desafio expirado (06:17:11 UTC, TTL 120s), nao negativa de perfil. Worker existente v1a25e7c5-3fd8-45e0-abb9-93a190b5b134 encaminha rotas restauradas.

Mapa: reutilizar auth.users/auth.sessions, profiles/user_roles, oauth_state/connections/consent_log/providers, mcp_devices (id, user_id, bound_session_id, grant_expires_at, allowed_tools, status/last_seen/revoked_at), mcp_remote_calls (id, FK composta device_id/user_id, request_session_id, tool_name/args, claim_id, status, result, timeout, completed). Nove RPCs anteriores preservados. RLS forcado e grants preservados. Admin verificado por commander_assert_session; cliente nao-admin nao recebe acesso.

Duas tabelas faltavam e foram criadas em transacao no Supabase oficial: centraldark_private.commander_pairings (desafio, owner, sessao, digests, expiry, device FK), commander_device_credentials (device+owner FK, sessao, digests, expiry, rotation). Cinco RPCs nativos somente service_role; anon/authenticated e leitura direta negados. Migracoes deste lote aplicadas e readback confirmado; nenhuma linha existente alterada. Fixture isolada PostgreSQL 17 PASS dono, admin, codigo, replay, escopo list_processes apenas, expiry, rotacao e revogacao. Backend TypeScript estrito e build integral PASS; HTTP fixture admin, mesmo desafio, credencial opaca, replay, heartbeat pendente da prova de execucao, refresh/revoke PASS.

Ainda nao comprovado: deploy deste lote, montagem do segredo Docker commandermcp_service_role_key ja existente no servico correto, aprovacao real no app, heartbeat, escopo MCP ChatGPT, recepcao/execucao/resultado de chamada. Nao entregar JWT admin como credencial do dispositivo. C09/C10 e FIXED_POINT PENDENTES.
### 2026-12-31 — C09 comprovado, C10 fila autenticada, sem falso verde

CHEFE confirmou nativamente na Casa 06:30:55 UTC, sem navegador, POST /device/pair/approve 200 e heartbeat 200. SQL agregados: um vinculo, mesmo dono e sessao, escopo unicamente list_processes, heartbeat confirmado; 0 execution_ready. Grant inicial 10 minutos. Reabertura Tauri confirmou DPAPI, pareamento, HEALTH_VERIFIED no dominio comercial correto, API disponivel e notificacoes/presenca Realtime, sem afirmar execucao remota.

Migracao de idempotencia aplicada no Supabase oficial e conferida: indice parcial no mcp_remote_calls, mcp_commander_enqueue_once e mcp_commander_finish_once somente service_role. Nenhuma fila nova ou chamada real criada. Fixture PostgreSQL 17 isolada PASS replay retorna mesmo UUID, claim unico, retry do mesmo recibo, conflito/owner/escopo negados. Backend: GET pending autentica token opaco, reclama no SQL existente e entrega somente list_processes; result POST valida claim e receipt idempotente; heartbeat distingue prontidao nativa de execucao comprovada; discovery deviceQueue; refresh distingue invalid_refresh_token definitivo de falha transitoria. TypeScript/build integral e fixtures HTTP PASS.

Proximo: publicar/apply o lote (autorizacao CHEFE), incluir apenas pending/result nas rotas do Worker existente, restaurar segredo Docker existente se removido. Aplicativo nativo ja compilou receptor na rotina de status, usa unico managed_readonly_rpc, valida identidade, UUID/claim/prazo, argumentos vazios e repete somente receipt, nunca o comando. A prova de C10 exige OAuth do cliente ChatGPT com resource/audience validada, scope e primeira chamada real. GoTrue metadata issuer https://supabase.centralldark.com/auth/v1, authorize/token nativos, sem registration_endpoint; nao ativar DCR global, nao aceitar JWT amplo nem inventar token. FIXED_POINT PENDENTE.
### C10 OAuth/MCP comercial — lote validado 31/12/2026 03h56 Bahia
- Mesmo backend, mesma API/conta Supabase e mesmo executor nativo; GoTrue v2.199.0 não oferece CIMD nem resource-bound token adequado ao ChatGPT. Reutilizado cliente OAuth público PKCE registrado no Supabase, sem entregar JWT/refresh upstream. Broker do próprio Commander emite credencial opaca vinculada a conta/sessão/cliente/recurso/dispositivo explícito, escopo mcp.read exclusivamente list_processes; primeiro grant até 10min, access até 5min, rotação e revogação. Nenhuma alteração global do Auth.
- SDK MCP 1.32.2, Streamable HTTP; sessão autenticada, enqueue_once/result existentes, tool args vazios, recibo deduplicado e minimização de processos (PID/nome/CPU/memória; sem argv/caminho). Sem gateway/executor/fila novos.
- Gate imagem comercial isolada: FULL_BUILD_PASS, testes C08/C09/fila PASS, OAUTH_HTTP_PASS, PUBLIC_MCP_PROTOCOL PASS; PostgreSQL 17 OAUTH_SQL_PASS 20 assertions, owner/client/audience/PKCE/redirect/replay/refresh/revogação/grants. Fixture PostgreSQL 17: executar apenas em banco descartável, schema sintético test/fixtures/centraldark-commander-oauth-schema.sql, depois migração 20261231064839 e test/fixtures/centraldark-commander-oauth-resource-tests.sql.
- CHEFE autorizou explicitamente publicar e aplicar OAuth/MCP. Migração produção aplicada transação única; RLS habilitada e forçada, acesso direto anon/authenticated/service_role SELECT false, 6 RPCs somente service_role, 0 grants reais antes de consentimento.
- PENDENTE: implantação exata, readback Worker restrito, autorização externa real, novo vínculo Casa e primeiro list_processes ponta a ponta. Não declarar FIXED_POINT por fixtures.

### C10 consentimento web — 31/12/2026 04h19 Bahia
- ChatGPT criou plugin MCP SEGREDO AGENTE REMOTO com endpoint exato. Reproduzido browser real /mcp-autorizar?authorization_id=... mostrando STOP. Pages centraldark-mcp ainda servia Core commit 6c29591, deploy 730868cb-924d-4075-bad7-7dfaa185e0c7, antigo frontend sem auth nativo; web comercial tinha guard !clientId indevido e retorno login que descartava authorization_id. Corrigidos ambos no owner comercial: aceitar o identificador nativo sem código, autorização somente após detalhes oficiais, voltar após login só com identificador válido, sem token/redirect ou mistura com legado; botão Parear. Nenhuma ampliação de acesso.
- Gate isolado: 18 testes PASS, typecheck PASS, build PASS e PUBLIC_CONFIG_PASS; artefato gerado pelo próprio web do Commander. JS SHA256 79c9b7be683ea62b3ce9b744bd65a58cf85fd7dc098565d8558b0a2d12f6de65; CSS 5539b25f63a5217fe7b083ac4a18d0ffa95cd7cdb6eab0e618ace8e3b95cdc3a. CHEFE autorizou publicação direta e atualização do mesmo Pages, retirando telas antigas do Core no domínio MCP apenas. Domínio único mcp.centralldark.com preservado, deploy antigo disponível para reversão, sem mudar Auth, API ou Worker. Próximo: implantação e fluxo real de login/consentimento; primeiro list_processes ainda PENDENTE.

### C10 retorno OAuth — causa real 31/12/2026 04h25 Bahia
- Browser real: web nova reconheceu conta sem novo login, exibiu Parear conta com detalhes oficiais. CHEFE autorizou clicar Parear. GoTrue /oauth/authorizations/consent 200, sessão OAuth criada (admin confirmado, email verificado, 1 dispositivo pronto), porém /oauth/token HTTP500 `HS256 is not supported for ID token signing`; nenhum grant MCP emitido. Fonte oficial GoTrue v2.199.0 handlers.go: ID token só gerado com openid; UserInfo inclui sub e email verificado sob scope email. Corrigida somente solicitação OAuth upstream para scope email, preservando PKCE, identidade UserInfo validada, sessão/cliente/dispositivo e escopo público mcp.read. Diagnósticos sanitizados sem tokens. Nenhuma alteração na assinatura JWT, Auth global ou permissões.
- Candidato FULL_BUILD_PASS + OAUTH_HTTP_PASS com assert scope=email + C08/C09/fila + PUBLIC_MCP_PROTOCOL PASS. Próximo deploy e novo pedido real; FIXED_POINT pendente.

### C10 consentimento final — 31/12/2026 04h29 Bahia
- Apos corrigir openid upstream, browser real chegou ao consentimento do Commander: conta reconhecida, dispositivo SEGREDO selecionado, somente list_processes ate 10min. CHEFE autorizou explicitamente clicar e testar leitura. POST consent retornou 403 invalid_consent, nenhum grant confirmado. Pelo padrão oficial Fetch (append Origin header), Referrer-Policy no-referrer em navegação POST serializa Origin como null; backend exigia origem HTTPS exata. Ajuste único na página HTML de consentimento: strict-origin, sem caminho/query/code no referrer e mantendo Origin exata, cookie HttpOnly/Secure/SameSite, ticket e CSRF. Diagnóstico registra apenas booleans e categoria de origem, nunca tokens, cookie ou código. Fonte https://fetch.spec.whatwg.org/#append-a-request-origin-header .
- Gate integral PASS; fixture HTTP prova referrer strict-origin e recusa Origin null mesmo com ticket/cookie/CSRF válidos; recusa CSRF incorreto; demais OAuth, C08/C09/fila e SDK MCP PASS. Pendência: deploy e contraprova real, chamada e recibo. Não promover nenhum escopo além de leitura.

### C10 callback após consentimento — 31/12/2026 04h34 Bahia
- Consentimento corrigido passou em produção: banco registrou 1 concessão com código emitido (ainda não trocado por token) após o clique autorizado, browser Chrome permaneceu na página anterior. Nenhuma execução, code_used_at nunca preenchido; concessão expirou junto ao vínculo temporário. CSP form-action self pode bloquear 303 externo após POST em Chromium (W3C webappsec-csp issue 8; padrão de mitigação GitHub CSP journey). Candidato preserva CSP em vez de alargá-la: encerra POST com HTML de conclusão sem formulário/scripts, no-referrer e callback EXATO registrado do ChatGPT em meta refresh e link manual, sem exibir token/código. Respostas GET anteriores conservam 303. Nenhuma concessão adicional ou ampliação.
- FULL_BUILD_PASS + OAUTH_HTTP_PASS (HTML, CSP form-action none, no-referrer, callback e iss/estado exatos), C08/C09/fila/SDK PASS; CHEFE autorizou primeira leitura. Próximo: novo vínculo temporário e contraprova real do callback, chamada e recibo. FIXED_POINT pendente.

### C10 primeira leitura real e gerenciamento de sessões — 31/12/2026 Bahia
- 04h39: primeira operação real autorizada list_processes no ChatGPT conectado ao MCP comercial, dispositivo SEGREDO. Recibo TERMINAL_RECEIPT_ACCEPTED; banco 1 completada, 1 claim, 1 resultado, 0 falhas. Sem comandos adicionais. Prova: https://chatgpt.com/c/6b360675-69c4-83e8-9c2e-00acbc0f1676.
- Segunda tentativa do CHEFE retornou session_limit_reached; causa no cap 4/grant sem recuperação de sessões válidas ociosas. Candidato mantém os limites 4/128, recicla somente LRU inicializada ociosa do mesmo owner/session/client/resource/grant/device; nunca sessão ativa, inicialização pendente, outra identidade. Compilação TS strict e suite HTTP isolada PASS: >4 inicializações, quatro chamadas concorrentes preservadas, isolamento, TTL e replay idempotente. Nenhuma ampliação de ferramentas/permissões.
- Próximo: deploy exato, nova verificação de sessão autorizada, persistência e catálogo completo do motor v0.3.3. 25 locais; 24 potenciais remotas, notepad_search_context local-only por contrato. FIXED_POINT pendente.
### C11 catálogo e painel próprio — 31/12/2026 Bahia
- Correção de sessão publicada 2d3828b5; runtime SHA256 exato 5e19f5b9..., 1/1, segredo nativo existente remontado sem ler valor, discovery 200, MCP anônimo 401, workflows Codespell e pacote remoto PASS. Nova chamada real pendente de vínculo vigente.
- Catálogo reconciliado diretamente do motor local @centraldark/desktop-commander 0.3.3: 26 definições estáticas; 25 padrão observadas (client centraldark-halo, feedback incluído); notepad_search_context opt-in exclusivamente local e excluído do padrão; feedback depende de consentimento local; 24 candidatas remotas, nenhuma concessão implícita. Manifesto gera os schemas reais e requisitos de política, não autoriza execução. Hash f8d48ee4c708987751b9112f77af06b1ea2896e89baf178521b65fd187e72a8f, testes PASS. A única ferramenta comprovada remotamente segue list_processes; não confundir inventário com catálogo MCP liberado.
- Painel web próprio /conta#visao-geral: identidade visual, circuito clientes/Commander/Supabase/Casa, presença real consultada na conta, catálogo completo expansível, estados não confirmados explícitos. Preserva as rotas e ações de conta, OAuth e pareamento. 18 testes web PASS, TypeScript e build PASS, configuração pública validada. Publicação Pages e verificação visual pendentes. Próximo: integração por contrato e grant, validação de argumentos e recibos no backend e motor, autorização de capacidade; não liberar execução arbitrária nem alterar o controle de acesso.
### C12 persistência do pareamento — 31/12/2026 Bahia
- C11 Pages 5d3d0281-0a2d-414e-a043-aa705b169c21 success; interface real autenticada em /conta#visao-geral, desktop e 390px sem overflow, catálogo 25 expansível. Consulta de presença antiga 404 confirmada. 04h55:40 vínculo temporal renovado no app, reconexão pelo mesmo plugin e mesmo SEGREDO, chamada real list_processes retornou, sem session_limit_reached.
- CHEFE determinou vínculo permanente até saída da conta ou revogação, não lease obrigatório de 10 minutos. Nova opção exige consentimento explícito; nenhuma ampliação retroativa. Tokens nativos e OAuth mantêm 5min, refresh rotativo, identidade do titular/cliente/dispositivo/sessão checada, revogação e logout encerram acesso. Permissões atuais continuam apenas list_processes; 24 candidatas não viram concessão automática.
- Migração 20261231110000_commander_persistent_pairing.sql SHA ebf183e231fc82d2f16d41693279282354538af6a582db7046e2dbf46c0fdb0d: PostgreSQL17 isolado PASS >dia simulado, replay, acesso/refresh antigo negado, logout, revoke unitário/todos, sweep e fila idempotente. Aplicada no Supabase principal 05h05 Bahia em transação, readback 7 devices lease, 3 grants lease, zero persistentes criados; RLS forced nos dois; três RPCs novos anon=false authenticated=false service_role=true. Nenhuma alteração em outros serviços.
- Backend integrado: POST native approve aceita binding_mode persistent somente explícito; modo divergente negado, status replay informa mode+expiry; conta GET devices owner-only, POST revoke seleção exata; Worker deverá encaminhar apenas rotas específicas. Public MCP mantém deadline finito de cada chamada/credencial, LRU 4/128. OAuth consent escolhe capacidade e duração, persistente apenas dispositivo expressamente vinculado, refresh 5min. Build integral e HTTP fixture PASS: OAuth >10min simulado, CSRF, PKCE, audience/client, revoke, invalid scope, legacy permanece 10min, C08/C09/fila, account read/revoke, LRU. UI refinada 18 testes, TS e build PASS.
- Native candidato quatro arquivos em bancada, testes Rust isolados 11/11 e contrato UI; compile integral e reinstância ainda pendentes. Não declarar persistência ponta a ponta até vínculo nativo novo+OAuth consentimento+rotacao >10min comprovados. Catálogo 25 e gate de validação são inventário/fixture, não execução remota integral. FIXED_POINT pendente.
### C12 simplificação do fluxo — 05h15 Bahia
- CHEFE removeu escolha adicional de vínculo temporário/permanente; mesmo botão Confirmar vínculo conserva fluxo nativo simples e informa que vínculo continua até logout/revogação. App nativo BridgePanel.jsx SHA c816b0f31303ff0538ee18cdfa2c8e5c14d08734f40f0ed87f40012ee9dd1f6b: checkbox removido, envio explícito de modo persistente pela confirmação, JSX PASS.
- OAuth comercial restaura uma lista de dispositivos e um botão de consentimento. Modo decorre somente do vínculo previamente verificado pelo servidor; não aceita duration/capability/scope forjados, não converte lease antigo, filtra allowedTools exatos e mantém leitura atual. Strict TS + HTTP fixture >10min/lease, PKCE/CIMD/CSRF/replay/revoke PASS.
- C12 implantado: Worker 9916b769-40dd-40cc-a6f3-96882d7139ae, Pages b5e2f505-23dc-4972-add7-243ff7f0da75, API conta/dispositivos e revogação anônima 401, discovery 200, 1/1. Browser real confirmou seis vínculos temporários offline e aba original sem 404; nenhuma revogação real. Aplicativo recompilado com quatro arquivos e conta restaurada; conexão de bancada interrompida, retomada no mesmo perfil. Vínculo persistente real ainda não concedido. 
### 2026-12-31 — C13: native exact toolset
- Previous MAIN: d9c221db8f87a33e19efc83f32056c5fa67aeb44. C12: real persistent ChatGPT connection on SEGREDO; 424 processes returned after 10 minutes, same grant; silent token rotation and 3 completed calls confirmed. Existing `mcp.read` remains compatible.
- Production SQL: migration `20261231113000_commander_exact_tool_authorization.sql` SHA256 `fa0544532a0b4704cc001b64fd46a4d54c8d96b6e519ecf7b3b6cd64db273c43`; activation `20261231113100_commander_tool_service_role_activation.sql` SHA256 `8a06258e488c0def4141f644cbc1c4f4a442e595ca222e804d41c25166161996`. Applied atomically on PG17.6 with no active calls; 24 policy entries, 0 toolsets, 0 tool grants, 0 reservations; 13 RPCs service role only, RLS retained. Existing permanent device online, old grant unchanged. No user access granted by migration.
- Sealed native motor release manifest SHA256 `1edc5982e007aa4242d462010d3eced108e8a8c80d641f51969f92481f333adb`, 21258 verified entries, 21259 files total. Source tag `plugin-v0.1.5` patch `fb7e04dcda721f56fc2b9b70e81dd028ac29acab9f34b8bffe3f5022d82eb0b8`; 15 output files reproduced and 24 remote-class operations exercised on synthetic local fixtures. Native stdio HMAC, non-effect preflight, signed dispatch, denial and replay proven. Feedback and optional Notepad remain local. No external toolset granted yet.
- Full package build and official `node --test centraldark/test/*.test.mjs` gate: 100 passed, 1 platform skip, 0 failures; CLI help passed. Exact toolset uses same API, OAuth session, queue and native motor. One owner consent, exact per-effect confirmation when required, bounded receipt polling, immutable grant and native policy digest, silent refresh. New scope only for verified release and device readiness; old scope continues. No public credentials or payload contents in this checkpoint.
- The following steps must be measured, not inferred: deployed exact commit, current native binary and sealed motor online, owner consent of exact toolset, actual ChatGPT authorized fixture effects and denied/replay checks. Installer packaging (NSIS/7-Zip) remains a separate release verification; no installer claimed here.
### 2026-12-31 — C13.1: existing ChatGPT connection scope upgrade
- C13 MAIN `c109e4c04ba494468c2bee4e8f18da55f359221a` deployed; package, Codespell and pairing web CI succeeded. New Worker version `04c8505d-abcd-4b2a-8c3b-002fc793627a` deployment `b6c26621-0787-45ac-84ec-091afc73c29d`, one selective toolsets route `962e8428c7594833aaee55f19525d94b`; all eight native endpoints return HTTP401 anonymously. Same EasyPanel service, existing Docker secret restored after automatic deployment without reading it.
- Actual C13 device recovered its permanent binding and advertised 24 authenticated native policies, current sealed motor digest and channel verification. Real legacy `list_processes` returned successful result through the existing ChatGPT connector after motor switch; seven of seven historic permanent calls completed. No new exact grant yet. UI runtime refresh bug isolated; final corrected binary `c0fede847d2f1283feec69e70c22a0a04106ae9dcff45fc5c7d80dacb915a9a3` preserves same motor and binding; refresh status now completes and file verification is visible.
- ChatGPT reconnect on the same app requested its cached `mcp.read` scope. Cancelled without new grant, existing read grant remains. Official OpenAI tool-level OAuth contract: https://developers.openai.com/plugins/build/auth#triggering-authentication-ui . C13.1 exposes descriptors of the currently verified set, with OAuth security schemes in both required placements; legacy token cannot reserve or execute any of the 23 extra tools and receives an insufficient-scope tool result to request explicit consent. No token is silently widened. New combined request normalizes to the exact toolset grant. Legacy operation, expiry, denial and replay tests passed. No new plugin or executor.
- Next gate: actual deployed descriptors, refresh same ChatGPT app, explicit owner approval of exact scope, native exact toolset acceptance and real fixture effects. Deployment/approval/effect remain separate evidence.
### 2026-12-31 - C13.2: MCP protocol metadata compatibility
- Owner explicitly approved the same ChatGPT app/device SEGREDO at 06:29 Bahia. Actual production readback: one approved toolset linked to OAuth grant, 24 active per-tool grants, one active session mcp.tools grant, same persistent device online with 24 policies and 24 native proofs. No new pairing. The existing mcp.read grant remains intact.
- Actual connector get_config was denied before queue with INVALID_ARGUMENT (Metadados invalidos). MCP SDK 1.32.2 supports params._meta (e.g. progressToken). Ignore protocol metadata; do not use it for authorization or forward it to the native queue. Preserve strict tool arguments, verified transport auth, owner/device binding, native policies, consent and replay protections. Both legacy and exact requests accept protocol metadata; authorization claims inside it have no effect. Malformed metadata rejected by SDK; forged arguments denied before reservation.
- Candidate source SHA256 cb06606d4b80468446d1d97ace7fd693c1a48ecee866b1083eecf652697a6975. Strict compile, exact HTTP E2E, legacy step-up, MCP/LRU, OAuth persistence and native queue/account regressions passed in isolated existing production image. Existing two regression files extended, not duplicated. Actual post-deployment execution is the remaining gate.
### 2026-12-31 - C13.3: in-flight authorization continuity
- Real production C13.2: package and Codespell passed; compiled transport SHA256 63bf412950725fe640a98ee72902833865dc096d1b018077eacb54bbb512b232. Native snapshot and DB confirmed permanent device, 24 grants, 24 policies/proofs. Eleven real tools completed: get_config, get_file_info, get_recent_tool_calls, get_usage_stats, list_directory, list_processes, list_searches, list_sessions, read_file, read_multiple_files, write_file. Synthetic file write receipt 597e823d-970c-47aa-a945-d6cbd5cb9db6 was independently verified locally after explicit one-time approval. No user data modified.
- OAuth rotation invalidated frozen original bearer during receipt polling, returning permission revoked or receipt unavailable while actual grant remained active. Fix creates no new session or permission: verified initial authorization and reservation are retained; service-only result RPC revalidates active current grant, exact owner/session/client/device/resource/tool, stored arguments/policy digest, native/upstream session, readiness and immutable reservation deadline capped at original access expiration. Old access token still rejects new requests, revocation and expiry deny, replay cannot duplicate effects.
- Migration 20261231113200_commander_inflight_receipt.sql SHA256 6e42dba7fa142d24b881b499ce3b2e197e0a6c1a28822348f82e1079f19a329a; nine published migrations + candidate tested in isolated PostgreSQL17. Applied atomically after confirming zero active exact reservations/calls; ACL anon=false authenticated=false service_role=true, exact grants 24/24 unchanged. No columns/tables added. SQL filter excludes expired pending rows; five expired reservations had no call, no effect. Remaining human-approval deadline and native queue diagnostics handled separately, no unsupported restart/re-pair.
- Root: actual start_process expired before the local confirmation completed (20-second reservation). Fresh create_directory also remained pending with no call while device heartbeat was healthy, so native loop diagnostics/queue isolation are still under validation. Do not claim full remote 24/24 until each real fixture receipt is verified. No new token grant, app, executor, or public endpoint.
### 2026-12-31 - C13.4: exact cancel, usable approval deadline, public schema and native package repair
- C13.3 MAIN 7e7c127da07932fb9209a463ddc3e79e7a79b49c live. New native candidate read_file confirmed real receipt and three green connection indicators; persistent grant and 24/24 active tool grants maintained across restart and refresh. C13.3 package CI failed only EADDRINUSE two test fixtures on 34240; Codespell passed. No weakening. Actual ChatGPT normal get_config added origin LLM from advertised native schema and was correctly denied by strict validator; C13.4 removes internal authority fields in PUBLIC projected schemas for both scopes, retains native schema/digest/guard, forbids forged origin recursively.
- Native human confirmation of actual cmd echo hit original 20s deadline with no completed receipt; read remains 20s, write/execute capped at 45s and original token/grant expiry. SDK signal and HTTP disconnect propagate cancellation for same exact existing reservation; atomic service-role cancellation only before claim, never undo executing effect, no retry or duplicate. Test actual HTTP abort, 21s slow approval, replay, expiry, rotation, revoke, strict schema and readiness. Full package tsc 861 files zero diagnostics and parallel node test 104 pass/1 existing platform skip/0 fail; dynamic fixture ports prevent collision.
- Migration 20261231113300_commander_exact_reservation_cancel.sql SHA256 15442bf5ba4df9bb2c3c89814182acb1f68ae7bc4054dbdeadf16287aa5c468c, isolated PG17 10 published migrations + candidate and three concurrent transactions passed. Applied atomically after 0 active exact reservations/calls, ACL anon=false authenticated=false service_role=true, 24/24 grants unchanged. Adds cancel evidence to existing reservation only; no new database/table, no grant/credential widening. Existing deadline hard cap preserved.
- Actual motor search failed because sealed rg.exe invalid Windows loader; replaced exactly one binary in isolated motor with official Microsoft ripgrep-prebuilt v15.0.0 Windows x64 pinned by @vscode/ripgrep1.17.0, zip SHA 5b7f6a3020739ac4bdf2c32300f14388456361bea054d35270a18a3c9949b932, binary SHA 331303d50b7cb4abe04ee549e57b04f65550ce936da1eeba4d4b05909c96eb29. New manifest SHA 2eb45353e94fb85e13029975e02b81968fb7cc6271e6c9b0ea9cb5eabdd8c441, 21258/21258 full integrity, native signed search/pager/stop/cross-owner denial PASS in managed env, same 24 policies/schemas. Backend switches exact release pin (old no longer accepted). Native build 6e57f41eb6871bde224ce83bfe8b547f5c3a66cea15dd99a9e42280dd5c504de includes preventive device credential rotation and neutral read receipt label. End-to-end effects after coordinated switch pending.
- Owner requested reuse original MIT Desktop Commander 0.3.9 already running in Casa as reference. Source https://github.com/wonderwhy-er/DesktopCommanderMCP ; useful deltas isolated for attribution, UTF8, privacy-safe transport telemetry and recovery. Keep our Supabase, backend, native authority, paid product independence and no external analytics egress. Existing original tool implementations mostly equivalent to C13. Do not bulk copy dependencies or vendor access. Business priorities reviewed in canonical Core owner checkpoint.
### C13.5 - 2026-12-31 08h14 Bahia - pin comercial alinhado ao motor verificado
Core MAIN d8f4171fe2773c5dad7759c3ef9c58d11269243f; C13.5 novo motor 21.258/21.258 hashes, selo bd500c9619d2a0bd032981dbcac2b6efbfb744d177dd75d7edc9fa3dc3e81e2f. Casa iniciou PID17060/filho52044, verificacao real 22605ms, handshake/lista 25 locais, 24 grants ativos, mesmo dispositivo persistente. Renovacao preventiva 11:11:47 UTC HTTP2XX/DPAPI, sem login. Primeira chamada recusada "Permissao exata ausente"; provas/politicas/grant OAuth 24/24 correspondem; causa confirmada src/index.ts hardcode C13.4, createNativeReadiness exige igualdade literal do selo. Correcao uma linha, novo hash exato, nenhuma alteracao de autorizacao, escopo, OAuth, Supabase ou rotas. 
Gate isolado na imagem atual sha256:9cfe1b1316cfcf161040ea73b462d1642f5f803a33472c17d1fb2934cee8323f, sem rede/segredos: npm build PASS; node --test centraldark/test/*.test.mjs 104 PASS, 1 skip, 0 fail; CLI help PASS. src/index.ts SHA bde0ddacaf6b216f2be53117156b721ad3d73424c80853279241a07a2417ffbf, dist/index.js SHA e074cee6319e5701e866d4178d84ed4116384599815753a436e1e91cee7054f6. O shell de bancada terminou com CR residual apos as provas, nao falha de build/teste. Aplicar no mesmo EasyPanel via MAIN e comprovar recibo real; preservar segredo montado existente e verificar pin. Aprendizado: cada release nativa pinada deve sincronizar o pin do backend antes da contraprova remota; manter falha fechada, nunca liberar manifesto arbitrario. Para comercial multi-versao futuro, planejar janela de rollout/rollback com releases verificadas, sem reviver arquitetura. 

## CD-CASA-COMMANDER-20261231 — Etapa 1: matriz comparativa consolidada (31/12/2026, 19h37 Bahia)

**Direção do CHEFE:** construir capacidade própria com o menor delta, investigando antes de incorporar. Cinco especialistas fizeram leitura independente do código; DOT consolidou e o juiz revisou limites. Nenhuma instalação, alteração de motor, deploy, concessão ou teste em desktop pessoal ocorreu nesta etapa. Análise das referências = capacidade documentada em código, NÃO execução na Casa. Estrelas aproximadas observadas em 31/12/2026, não são nota de qualidade. Licenças do código não dispensam inventário das dependências/artefatos e preservação de avisos. Não reproduzir o servidor comercial proprietário do Remote Desktop Commander.

### 1. Fontes, catálogo, encaixe e custo de manutenção

| Referência fixa / licença | Implementação real examinada e catálogo | Reutilização proposta / incompatibilidade |
|---|---|---|
| [DesktopCommanderMCP @ f293ae3f](https://github.com/wonderwhy-er/DesktopCommanderMCP/tree/f293ae3fe2ad17ddee5fa2fdfe0c13caf8834ba4), v0.3.9, MIT, ~10,7 mil estrelas | [process.ts](https://github.com/wonderwhy-er/DesktopCommanderMCP/blob/f293ae3fe2ad17ddee5fa2fdfe0c13caf8834ba4/src/tools/process.ts) blob 9cfe6a5… L56–70 usa execFile/tasklist CSV ou ps aux; [terminal-manager.ts](https://github.com/wonderwhy-er/DesktopCommanderMCP/blob/f293ae3fe2ad17ddee5fa2fdfe0c13caf8834ba4/src/terminal-manager.ts) d798cfb… L594–640,745–766 controla paginação, offset e saída incremental. Node >=22.12 + TS, SDK MCP, Zod, ripgrep etc. | **REUTILIZAR o motor próprio já derivado e testado.** Terminal, arquivos, busca, processos e recibos mantidos; não usar coletor externo de telemetria ou copiar servidor comercial [proprietário](https://github.com/desktop-commander/remote-desktop-commander/blob/main/LICENSE). |
| [Windows-MCP @ ac46422f](https://github.com/CursorTouch/Windows-MCP/tree/ac46422f5803fe13d9f20a05f17b20b6f80f4c86), v0.9.1, MIT, ~13,4 mil | [manifest.json](https://github.com/CursorTouch/Windows-MCP/blob/ac46422f5803fe13d9f20a05f17b20b6f80f4c86/manifest.json); catálogo de 21 ferramentas informado no manifesto da referência; Python >=3.14, comtypes, pywin32, DXCam, Pillow, FastMCP, posthog. [window_capture.py](https://github.com/CursorTouch/Windows-MCP/blob/ac46422f5803fe13d9f20a05f17b20b6f80f4c86/src/windows_mcp/desktop/window_capture.py) 98260a02… L105–172,192–205,247–287: WM_NULL com prazo, DPI e janela minimizada, captura descartável limitada; window_list.py 6e4f2c5a…, control_policy.py 9f8d1171…, control_overlay.py 1b3a0835… L639–676,730. | **ADAPTAR padrões** de alvo, DPI, timeouts, lease/geração do Halo e UX de retomada humana, como testes no CUA atual. Não instalar executor Python, não aceitar fallback para desktop, não copiar bloqueio do mouse físico nem telemetria externa. |
| [PortaMCP @ 8046b2bb](https://github.com/TNLegend/PortaMCP/tree/8046b2bbd76aab63f72d388e2720f271b820ec3c), MIT, 4 estrelas, commit é a versão validada | [process.py](https://github.com/TNLegend/PortaMCP/blob/8046b2bbd76aab63f72d388e2720f271b820ec3c/porta_mcp/tools/process.py) 0975a24d669abe5fd5e1474b7afe21077f3837f9 L13–25: psutil.process_iter pid/name/exe/username/status, filtro e limite 1–2000. [filesystem.py](https://github.com/TNLegend/PortaMCP/blob/8046b2bbd76aab63f72d388e2720f271b820ec3c/porta_mcp/tools/filesystem.py) 52a92e0… L295–341 hash em blocos/cópia; shell.py 43b115a… L52–104,129–155 acumula communicate antes de truncar e lembra cwd. Python >=3.11, psutil/mss/pyautogui/Pillow/Playwright/pywinauto/pywin32. 75 ferramentas/11 grupos: sistema 3, arquivos 13, terminal 4, processos 3, Git 5, telas 4, input 8, UIA Windows 6, AT-SPI Linux 6, navegador gerenciado 13, Chrome existente 10. | **ADAPTAR menor delta** da consulta de executável nativa, hash SHA-256 streaming e cópia regular sem sobrescrever. Não importar Python/runtime/extension/auth, não copiar shell inferior ao terminal atual, não usar hash fraco. Browser fica investigação de valor, não novo serviço. |
| [Cua Driver @ fc188250](https://github.com/trycua/cua/tree/fc188250b4ca8549b8e61f937fdb1fb560770e86), tag cua-driver-rs-v0.28.2, MIT para Driver, ~37,5 mil do repo inteiro | [impl_.rs](https://github.com/trycua/cua/blob/fc188250b4ca8549b8e61f937fdb1fb560770e86/libs/cua-driver/rust/crates/platform-windows/src/tools/impl_.rs) 9d0d4cfc… L393,636,867,1187,2003,3048,4372,5142,5486,5871,6052,7376,7766,7813,7952,8023,8183,8260,10030–10183: apps, janelas, árvore/captura, launch, click/type/keys/set_value/scroll/drag, cursor virtual, permissões. Windows crate/Win32/UIA/GDI/DWM/WGC; Linux X11/XSHM/AT-SPI e opções Wayland/portal. Driver é MIT; Spaces/Bench FSL e extensão de percepção opcional AGPL/terceiros, não empacotar junto. | **REUTILIZAR diretamente o CUA 0.28.2 que já temos**, com target exato, snapshot, sessão, ACK≠efeito, prazo, cleanup e não retry. Candidato C13.7 já aproveita esse contrato. Não expor todo catálogo, não acionar desktop inteiro, não instalar outro modelo/daemon ou copiar pacotes de outra licença. Linux ainda depende de prova de plataforma. |
| [MeshCentral @ a18dbe5e](https://github.com/MeshCentral-org/MeshCentral/tree/a18dbe5e7892afb2256146ebbc86aaab1a86ad5f), v1.3.3 Apache-2.0, ~8 mil | [meshagent.js](https://github.com/MeshCentral-org/MeshCentral/blob/a18dbe5e7892afb2256146ebbc86aaab1a86ad5f/meshagent.js) L56–58,548–586,988–1022: autenticação, nonce/cert, socket duplicado; meshrelay.js L164–203,275–303,703–752: expiração, rights/consent/backpressure; common.js L501–566 fila concorrente. Node >=22.21.1, ws/Express/node-forge, banco/UI/múltiplos agentes próprios. Não MCP; RMM completo. | **REFERÊNCIA** para fencing de reconexão, geração de sessão, fila limitada, backpressure, sem reset de core e sem importar relay/DB. Nosso Supabase/Realtime/OAuth continuam únicos; primeiro demonstrar lacuna/benchmark. |
| [Microsoft UFO @ eae3c0a8](https://github.com/microsoft/UFO/tree/eae3c0a8d168c47cb10df0652e293e092eda1078), MIT, ~10,3 mil | [inspector.py](https://github.com/microsoft/UFO/blob/eae3c0a8d168c47cb10df0652e293e092eda1078/ufo/automator/ui_control/inspector.py) L206–311 UIA FindAllBuildCache bounded 500; screenshot.py L82–133; app_agent_processing_strategy.py L628–705 combina UIA e detecção visual; Galaxy dependências/estados de tarefas. Python/pywinauto/pywin32/Pillow/OpenAI/LangChain; sua árvore de agentes não é catálogo MCP equivalente. | **ADAPTAR** cache UIA e dedupe de alvos após medição; não incorporar modelos/novo agente/infra Galaxy. Fallback para desktop e capability_match por tipo/ANY não satisfazem nosso bind owner/device/capability. |
| [RustDesk Server @ 27dc6db4](https://github.com/rustdesk/rustdesk-server/tree/27dc6db47ff64aa03e8cfafdefcae7bb5ecd2441), v1.1.17, AGPL-3.0, ~11,1 mil | [rendezvous_server.rs](https://github.com/rustdesk/rustdesk-server/blob/27dc6db47ff64aa03e8cfafdefcae7bb5ecd2441/src/rendezvous_server.rs) L50,445–500,680–720,813–822: identidade/presença TTL/rate-limit; [relay_server.rs](https://github.com/rustdesk/rustdesk-server/blob/27dc6db47ff64aa03e8cfafdefcae7bb5ecd2441/src/relay_server.rs) L487–539 expiração de geração própria; L570–609 fluxo/prazo, L667+ testes de escrita travada. Rust hbb_common/tokio/WebSocket/SQLx SQLite, servidores hbbs/hbbr. | **REFERÊNCIA conceitual**, implementar independente apenas se lacuna real. Não copiar AGPL para produto proprietário sem avaliação das obrigações de distribuição/rede, nem instalar relay, NAT punching ou SQLite paralelo. |
| [SSH-MCP @ ee00f916](https://github.com/tufantunc/ssh-mcp/tree/ee00f9167ef29166a07525088c5d78c3ffaebf63), v2.35.0, MIT, ~993 | [connection.ts](https://github.com/tufantunc/ssh-mcp/blob/ee00f9167ef29166a07525088c5d78c3ffaebf63/src/ssh/connection.ts) L437–510 retry apenas antes de início confirmado; session-manager.ts L64–77,184–195 close stale; policy/classifier.ts e reader-grammar.ts validam argumentos, não só primeiro verbo. 16 ferramentas: 5 sessão, 5 comando/sinal, 5 SFTP, reload. TS Node >=20.6 ssh2/Zod/SDK MCP/OpenTelemetry; sessão interativa é POSIX, não PowerShell. | **REFERÊNCIA** para classificação de comandos, terminal/recibos e timeout incerto; não importar outro SSH, chaves, servidor MCP, nem gramática Linux sem adaptação ao PowerShell. |
| [MCP Filesystem @ aeb33c4a](https://github.com/modelcontextprotocol/servers/tree/aeb33c4a7f9761f1428760579209344cbb7cb997/src/filesystem), 93,3 mil do monorepo, não da ferramenta | [lib.ts](https://github.com/modelcontextprotocol/servers/blob/aeb33c4a7f9761f1428760579209344cbb7cb997/src/filesystem/lib.ts) f7d65a7… L1348–1373 copy regular/no-overwrite/create exclusive; server.ts 293f759… L391–412,1394–1450 geração roots; __tests__/copy-file.test.ts e2e587c… cobre troca de symlink, destinos existentes, fora/IO. Package Node>=24, SDK2, Zod4/diff9; licença específica [LICENSE](https://github.com/modelcontextprotocol/servers/blob/aeb33c4a7f9761f1428760579209344cbb7cb997/src/filesystem/LICENSE) 4a939857… transição MIT→Apache-2.0, documentação CC-BY-4.0, revisar trecho por contribuição. | **ADAPTAR** cópia regular no-overwrite, controle de origem/destino/links, race-safe, sem servidor paralelo. Roots do cliente nunca amplia teto da política nativa. Não prometer sandbox: guardrails não equivalem a isolamento OS; TOCTOU/Windows exigem contraprova. |
| [WindowsMCP.NET @ dcb20fb4](https://github.com/pm-jd/WindowsMCP.NET/tree/dcb20fb4ae994c93b17be03ebda527bd1af12025), MIT, 15 estrelas, catálogo 18 | [WindowsMCP.NET.csproj](https://github.com/pm-jd/WindowsMCP.NET/blob/dcb20fb4ae994c93b17be03ebda527bd1af12025/src/WindowsMCP.NET/WindowsMCP.NET.csproj) 891742df… net10 Windows; MCP.AspNetCore/FlaUI.UIA3/FuzzySharp. Services/ActionLook.cs fa30ca12… L43–116 retorno pós-ação, ScreenSettler.cs 9c878dae… L29–35,60–92 amostragem bounded; Tools/PerformTools.cs L81–128 chain/stop. Doc de benchmark 30/12 b9657743… reporta GDI 44ms mediana, captura+PNG 110ms, recodificação adicional 73ms e UIA 572–7806ms na máquina deles, não na Casa. | **REFERÊNCIA** retorno/readback limitado, cancelamento, dedupe visual e teste de latência, não capturar automaticamente após ação não autorizada; método de estabilidade temporal não prova efeito. Não importar exe .NET, HTTP API key/self-signed nem fallback por classe/processo. |
| [Bytebot @ 3d37894c](https://github.com/bytebot-ai/bytebot/tree/3d37894ce07ef8d8b40adc7fd309ad96c2a71313), Apache-2.0 raiz, ~11,1 mil, **arquivado 07/03/2026** | [computer-use.tools.ts](https://github.com/bytebot-ai/bytebot/blob/3d37894ce07ef8d8b40adc7fd309ad96c2a71313/packages/bytebotd/src/mcp/computer-use.tools.ts) 16 funções, L549–576 imagem PNG tipada e limite; main.ts L10–28 CORS curinga, body 50MB, proxy VNC. Ubuntu/Xvfb/nut-js/VNC/NestJS, agente/DB/UI. Licenças dos componentes/manifestos privados precisam revisão. | **HISTÓRICO SOMENTE**, ideia de payload MCP tipado já atendida por C13.7 com 512KiB, nada a incorporar. Arquivado, desktop separado, dependência múltipla, não device-bound. |

Todos os repositórios têm código fonte verificável; versões que não exibem release exata foram fixadas por commit. Testes existentes/documentados não foram executados nesta rodada pelos especialistas. Nenhum projeto comprova ganho no nosso ambiente por estrela, README, teste de terceiros ou benchmark de hardware diferente.

### 2. Catálogo próprio real (não expandido nesta etapa)

C13.4: 24/24 operações remotas comprovadas anteriormente. C13.5: 24 preservadas e get_config/list_processes comprovados de novo, não afirmar 24 novas execuções. C13.7 na bancada 28 potenciais, quatro novas leituras validadas em código/contratos e testes, **0/7 novas ferramentas visuais comprovadas remotamente**. As duas ferramentas locais/não remotas (notepad_search_context, give_feedback_to_desktop_commander) ficam fora do catálogo público.

| Grupo | 24 remotas atuais (nomes exatos) |
|---|---|
| Configuração (2) | get_config, set_config_value |
| Arquivos (9) | read_file, read_multiple_files, write_file, write_pdf, create_directory, list_directory, move_file, get_file_info, edit_block |
| Busca (4) | start_search, get_more_search_results, stop_search, list_searches |
| Processos e terminal (7) | start_process, read_process_output, interact_with_process, force_terminate, list_sessions, list_processes, kill_process |
| Uso (2) | get_usage_stats, get_recent_tool_calls |
| Visual (4 candidatas, **não remotas atuais**) | list_monitors, list_windows, get_window_state, capture_window |
| Visual (3 pendentes de incorporação/autoridade e prova) | set_halo_state, move_agent_cursor, interact_with_window |

### 3. Matriz de capacidades e melhor caminho por necessidade

Legenda: **comprovada** = recibo/efeito anterior na própria CentralDark; **documentada** = fonte ou teste de referência, sem prova própria; **parcial** = subset próprio ou teste de bancada; **ausente** = não exposta/no catálogo; **pendente** = benefício/compatibilidade ainda não medidos.

| Capacidade | Estado próprio | Melhor referência / decisão de menor delta (não implementação) |
|---|---|---|
| Arquivos leitura/escrita/edição/metadados | Comprovada | manter DC próprio; Filesystem roots/no-overwrite como teste. |
| Busca paginada | Comprovada | preservar ripgrep/identidade de busca e limites, sem novo motor. |
| Terminal persistente | Comprovada | DC próprio; SSH-MCP confirma antes de retry e fencing de sessão. |
| Processos PID/nome/CPU/memória | Comprovada | projectProcesses no mcp-public-transport.ts:34–50 redige nomes/argv; manter retorno antigo. |
| Caminho executável/status exatos sem shell | Parcial | PortaMCP como inspiração, owner process list, Windows QueryFullProcessImageNameW/PROCESS_QUERY_LIMITED_INFORMATION do Win32 e Linux /proc/PID/exe quando permitido. Não expor username/cmdline/outros processos por padrão; consultar PID/process start, scope explícito, inacessível null; manter digest/grant legado; novo contrato ou campo opt-in após prova de compatibilidade, não ampliar os 24 grants. |
| Hash SHA-256 e cópia regular segura | Ausente como ferramentas próprias | PortaMCP/Filesystem; Rust sha2 já presente, streaming e filesystem owner; criação exclusiva destino, limites, path/identidade, zero sobrescrita/links, compensação de parcial. |
| Informações do computador | Pendente de investigação | PortaMCP system_info; somente metadata necessária (SO/cpu/mem/armazenamento), sem identificadores sensíveis; não inventar novo serviço. |
| Monitores, janelas | Parcial (C13.7) | CUA/Windows-MCP; token curto de janela, identidade PID/HWND/process start/geometry, negativos/DPI. |
| Captura de janela | Parcial (C13.7) | CUA já instalado, PNG reencodificado de pixels, CRC/dados limitados, outputSchema e imagem MCP nativa; Bytebot só referência redundante. |
| UI Automation e aplicativos | Parcial (C13.7) | CUA get_window_state alvo, UFO cache UIA bounded, Windows-MCP exclusão de own launch chain/hung probe; medir sem ampliar conteúdo ou fallback. |
| Mouse/teclado/interação | Ausente no catálogo remoto | CUA ação exata em fundo, alvo snapshot/elemento/claim, revalidar; primeiro click aprovado em fixture, texto/scroll/drag/keys só efeitos classificados e provados separadamente; nunca entrada genérica/press_enter implícito. |
| Cursor Ragnarok | Parcial local | CUA 0.28.2 cursor/sessão, position:null não confirma posição; prova independente do overlay e preservação do ponteiro físico. |
| Halo/notificações | Parcial local | renderer proprio, Windows-MCP geração/lease; alvo exato, CAS revisão, timeout idle só próprio e readback visual; notificação é efeito distinto, não confundir indicador e prova. |
| Comunicação/presença/pairing | Comprovada anteriormente | Supabase Realtime/auth próprio; session_vault.rs MAIN 3e2d496a… L595,658–667,1035–1056,1423–1505,1627,2118–2125,3044–3144 já valida heartbeat/refresh/claim/ACK/logout. MeshCentral/RustDesk/SSH-MCP dão padrões de fencing/reconexão; não duplicar. |
| Token refresh e reconexão após queda | Parcial, prova específica pendente | verificar timer antigo não apagar conexão nova, perda rede, mudança IP, replay, revogação antes/depois do claim, dois clientes/tenant, 1/10/20 chamadas, p50/p95 e duplicatas=0; usar fluxo proprietário existente, sem outro socket/relay. |
| Gestão de dispositivos/perfis autorizados | Parcial fora catálogo | MeshCentral modelo conceitual; manter user/device/grant/owner e RLS atuais; não importar RMM; teste multi-conta antes de expandir. |
| Navegador | Pendente de investigação | PortaMCP/CUA capacidades documentadas; decidir se integração agregaria valor sem duplicar Browser/CUA já existente. Inicialmente não incorporar browser automation, extensão ou capturas fora do alvo. |
| Telemetria | Parcial | DC próprio logger/recibo monotônico redigido, SSH-MCP lifecycle/rotação; não transmitir dados privados a terceiros; medir execução e transporte separados. |
| Linux/instalador/cliente de IA alternativo | Pendente | CUA Linux AT-SPI/X11 e Wayland têm restrições; reusar testes e API própria, não supor paridade. OAuth alternativo e isolamento multi-conta dependem de prova. |

### 4. Arquitetura consolidada, proposta (um motor, sem novos servidores)

```text
Cliente IA autorizado (ChatGPT hoje; futuros clientes após prova)
   ↓ MCP HTTP existente / OAuth e catálogo por capabilities permitidas
Commander comercial ── Supabase Auth, Realtime, filas, grants, recibos e presença atuais
   ↓ request/reservation exatos + owner/device/session/grant, prazo, dedupe
Segredo Agente Remoto (Tauri/Rust, pareamento permanente)
   ├── motor DesktopCommander próprio existente: arquivos/busca/terminal/processos
   ├── consultas nativas Rust/Node: path/process/hash/copy, só se benefício confirmado
   ├── CUA Driver instalado: percepção/target e efeito visual autorizado
   ├── Halo/Ragnarok nativos: lease, revisão, limpeza e efeito verificável
   └── transporte/telemetria atuais: reforçar fencing/reconexão só se prova justificar
   ↑ resultado tipado bounded + recibo/contraprova; sem novo login ou servidor
```

Ordem de encaixe: reusar capacidade existente → conectar componente instalado → biblioteca realmente útil → adaptar interface → menor delta no owner → desenvolver novo apenas se nenhuma solução adequada. Preservar exatamente autorização, claims, schema digest, policy digest, scopes, RLS, receipts e reversão. Não há solução plug-and-play completa para todos os projetos; o CUA e Commander existentes são os componentes já compatíveis, os demais são referências por capacidade, não aplicativos.

### 5. Classificação de risco por operação, alvo e efeito (proposta, sem mudança de política)

- **R0** leitura mínima e não mutante (PID/nome/CPU/memória habituais, geometria monitor/janela), grant explícito, finalidade contextual, sem pedir confirmação desnecessária por chamada.
- **R1** leitura contextual de conteúdo privado ou publicação de dados (caminho de executável, username quando especificamente necessário, árvore de janela, screenshot, arquivo e destino de exportação). Exigir alvo/escopo/identidade e minimização; nenhum segredo, dado de terceiro, screenshot/raw value em log.
- **E1** efeito local reversível e pontual (Halo lease, cursor próprio, click baseado em snapshot ou edição explícita) usa grant + autorização exata aplicável, preflight sem efeito, revalidação e contraprova/readback/cleanup.
- **E2** efeito externo, destrutivo, privilegiado ou irreversível (envio, upload, delete, kill, shell desconhecido, instalar, alterar permissão, submit/formulário) exige confirmação específica de alvo/efeito/destino, não herda o grant amplo de um botão/clique. Não iniciar por mera leitura ou descrição.
- **D0** negar identidade cruzada, acesso de credenciais/terceiros fora do escopo, janela/PID/snapshot obsoleto, alteração do pedido após consentimento, bypass de controles, replay ou efeito incerto sem confirmação. Não repetir possível efeito.

A classe é derivada pelo servidor do comportamento real com argumentos/target/reservation, não fornecida pelo cliente. Mesmo read-only não é necessariamente dado público. Exemplo: listar processos não é executar script PowerShell e caminho de executável não implica acesso a argumentos, username de terceiros ou shell; snapshot não é autorização para clicar; click em botão enviar não é observação; sequência não herda autorização; move de arquivo verifica origem/destino; caminho/link reciclado exige nova verificação. Classificação de comando por gramática e escopo, nunca apenas primeiro verbo. Preservar current grants 24; candidato novo requer consentimento exato, nenhuma ampliação automática.

### 6. Provas de aceitação, critérios de decisão e próximos passos (não implantação)

1. Etapa de investigação: fonte, commit/blob, licença e dependências, catálogo/contrato, encaixe, manter vs não incorporar, benefício esperado e lacuna verificável. Equipe entregou 11 investigações; benchmark comparativo real NÃO realizado.
2. Após autorização da incorporação: fechar C13.7/C13.8 com o CUA existente (catálogo, autorização por alvo/efeito, Halo CAS, cursor e click de fixture, retorno estruturado, nenhum replay/fallback, prova via MCP próprio, preservar 24/24). O limite de CUA 0.28.2 position:null não é prova de movimento.
3. Próximo lote candidato de consulta/arquivos: path de executável sem shell em Windows e Linux autorizado; comparar baseline, retorno antigo/digest, PID reciclado, acesso negado/null, contagem/paginação, não divulgar path/username de terceiros. SHA256 arquivo vazio/fixture/grande e mutação durante leitura; cópia byte-a-byte, destino existente/link swap/cross-root/same-file/I/O error/zero parcial, nenhuma troca de ACL sem autorização.
4. Reconexão: função de refresh já existe, testar queda de internet entre claim/ACK, timer antigo, troca de IP/manifesto, revoke antes/depois claim, concorrência 1/10/20, isolamento de 2 clientes, p50/p95 execução/transporte separados, zero efeito duplicado, limite de memória. Aplicar somente o delta que o teste reproduzir.
5. Medir Windows/Linux e fixture visual sob mesma carga, DPI, janela minimizada/reutilizada, timeout, troca de sessão e estado incerto. Maturidade (testes/commits) e dependências devem favorecer o mínimo de manutenção; não incorporar alternativa só por mais estrelas.
6. Publicar somente lotes autorizados e validados, rollback exato, nenhuma implantação de produção durante Etapa 1. O Remote pago permanece até prova ponta-a-ponta. Checkpoints existentes são os únicos owners documentais. FIXED_POINT da investigação: comparação de código, licenças, catálogo inicial, matriz de capacidades e recomendações registradas; FIXED_POINT de incorporação/produto permanece pendente.

### 7. Evidências próprias preservadas

Último C13.5 em produção: 24 remoto, leitura real e pareamento preservados. C13.7 candidato: 21.258/21.258 arquivos verificados no selo f3b90cc1..., 28 testes child, 18 visual + 12 política Rust, 5 testes contrato backend e typecheck integral SDK 1.32.2/TS6.0.3; SQL PostgreSQL 17.5 descartável 24 grants originais idênticos, 28 consentimento pending, 16 negativas, zero auto grant. Juiz detectou PNG truncado; correção CRC/IDAT/IEND/inflate bounded e seis negativos retestados. Nenhuma dessas provas de bancada representa ferramenta visual remota publicada. Fonte privada não enviada a VPS; versão candidata permanece local. A etapa 1 de pesquisa NÃO alterou motor. O relógio existente foi reconciliado com a prioridade de investigação somente, sem criar novo agendamento ou modificar a cadência.


---

## Continuidade C13.8 — pacote candidato e prova multicomputador (01/01/2027 UTC)

- **Bancada aprovada, produção pendente.** O motor candidato `90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e` mantém 24 capacidades anteriores e acrescenta 7 potenciais dependentes de consentimento específico. O manifesto `cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3` identifica 31 capacidades remotas nativas candidatas; `get_tool_result` e `get_tool_library` são consultas de servidor, não novos grants. Não modificar concessões antigas automaticamente.
- Migrações incrementais ordenadas: `20261231234000_commander_native_visual_package.sql`, `20270101020047_commander_tool_library.sql`, `20270101021141_commander_native_receipt.sql`. Última prova local: API 28/28, TypeScript de backend sem erros, gates JS originais 10/10, biblioteca e recibo SQL 17/17 cada em banco descartável com identidades sintéticas; 80 testes nativos aprovados, 3 interativos ignorados. A publicação do código não significa aplicação das migrações.
- Novo teste portátil `centraldark/test/commander-c138-multidevice.test.mjs`: 3 grupos PASS em HTTP OAuth/MCP local com identidades sintéticas, compatibilidade legada A24, candidato A24+B31, UUID selecionado explicitamente, token cruzado 404, B offline/online sem afetar A. SHA-256 `30ccac35dbc0bf800dde31e5eb884d969ded37a83cd1087853f556b593fdda15`.
- Contador no painel da conta reutiliza a listagem autenticada, deduplica UUID, discrimina online/offline/desconhecido e nomes homônimos. Gate web combinado 22/22, TypeScript e Vite PASS, três cenários SSR do contador sem HTTP PASS. Vínculos não equivalem à deduplicação física por hardware.
- Antes da promoção: serviço C13.5 1/1, referência existente do segredo legível sem divulgar valor, 24 políticas e 24 grants ativos preservados, webhook automático desligado pelo proprietário. Última leitura MCP da Casa retornou limites 1000/50. Duas chamadas e sete reservas expiradas ainda não terminais; não repetir efeitos, cancelar indevidamente ou apagar histórico. Gate de deploy pendente até reconciliação nativa e ausência comprovada de trabalho em curso. Migrações não aplicadas, produção não promovida.
- Próximo: finalizar e verificar RC NSIS, preservar artefatos anteriores e a instalação atual, selecionar o notebook independente em OAuth, comprovar dois IDs, dois estados, uma leitura real por máquina, reconexão sem duplicidade e contagem autenticada. Modo administrativo persistente, instalação/reboot/rollback reais ainda pendentes de prova. FIXED_POINT não concluído.

---

## RASTRO !MCCC — cartão lateral de consumo e publicação incremental (01/01/2027)

Ajuste visual autorizado pelo CHEFE nesta conversa. Preservados os três significados: chamadas comparáveis em UTC, registros locais na Bahia e referência simulada sem cobrança. Aplicada a hierarquia do Design System existente (separadores, contador legível, barra proporcional, CTA dourado), sem instalar biblioteca. O Caddy na VPS é a origem principal; Cloudflare Pages é o fallback e recebe o mesmo artefato validado. Reutilizado o serviço existente centraldark-commander-web-watch, sem criar escritor, relógio, banco ou executor concorrente.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-WEB-USAGE-CARD-20270101
FINDING_ID: WEB-USAGE-CARD-LAYOUT-AND-DUAL-ORIGIN
DATA_ISO: 2027-01-01T06:24:59.886266+00:00
AGENTE: ChatGPT (integração e verificação técnica; GREG independente não acionado)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: f850fa4a89a9996291477944ff4579a670727f05
HEAD_SHA: f850fa4a89a9996291477944ff4579a670727f05
BLOB_SHA: "account-usage.tsx 6c60d9a2161db449459384d0e324c123e762926a; styles.css 65fe9bed900c1ea508173a2efe7e5be7a35a3f59; web/README.md 2bb0e074decac0ebf98767b967f2737d16fd54d5"
ARQUIVO: "web/src/components/account-usage.tsx; web/src/styles.css; web/README.md"
LINHA: "SidebarUsage, ReferenceDetails compact, seletores cd-account-usage-*; seção Cartão lateral de uso"
DESCOBERTA: "Cartão reunia dados de períodos diferentes e referência financeira em texto corrido; o primeiro candidato quebrou o contador em linhas; Pages estava em revisão anterior. Caddy confirmado como origem principal."
HIPOTESE: "Separar visualmente as informações e promover o mesmo artefato preserva semântica, dados, legibilidade e continuidade entre origens."
CAUSA: "Hierarquia compacta insuficiente; flex-shrink do contador reproduzido no Chrome. Fallback independente estava desatualizado."
BASELINE_T0: "Fonte 6d6c3a6cc7ee46910a8cc6b83e988dc693fe9669; Caddy 3501c345244ccc10059078f2476058459cf00d669d99c3cd6d3fb2f23ba60eae; Pages 86fb7783-ba75-4411-acc3-2bc24859a124."
MENOR_DELTA: "Três arquivos de interface/documentação; mesmos cálculos, fonte de dados, estados e CTA. Ajuste do flex do contador após prova visual; promoção pela MAIN e build-watch existente; Pages recebeu bytes do artefato ativo."
TESTE: "TypeScript e Vite PASS; 52/52 testes existentes em bancada e no publicador; 11/11 cenários Chrome com dados sintéticos: quatro larguras x dois temas, desconhecido, simulação desativada e valores grandes; barra 0,59%, CTA e ausência de overflow conferidos."
RESULTADO_T1: "MAIN f850fa4a; Caddy publicou 86c3078808aa82e1d7353c4a50f1f5bb81ea00afac6b674a6d87003959363fa9; Pages de752ea4-46d2-4818-a87f-319b7c16c985 produção success, ativo, 15/15 assets recuperados iguais. Banco, API, permissões e cobrança não alterados."
CONTRAPROVA: "SSH Casa/Contabo e API Cloudflare: HTML servido diretamente pelo Caddy igual ao artefato; domínio principal 14/15 arquivos byte a byte iguais, mesmos caminhos de JS/CSS; HTML público difere, causa integral não classificada (remoção isolada do beacon não normalizou). Fallback 15/15 iguais. Contraprova HTTP/artefato feita neste fio, sem atribuir autoria independente a GREG. Render autenticado pós-publicação ainda não observado."
EVIDENCIA_SHA256: "377f59c8e172cd0e75bc15c3e3f5ef968b559687b37044af61a595a420bc09b0 (release-parity.json, medição UTC acima)"
RECIBO: "Commit f850fa4a; RDC publicação PID 24016, paridade PID 50120 e conferência HTML PID 38316; Pages de752ea4-46d2-4818-a87f-319b7c16c985; recibo de paridade temporário /tmp/commander-usage-card.ABCXLg/release-parity.json; resumo e hashes essenciais preservados neste checkpoint."
STATUS: "PUBLICADO / ORIGEM E FALLBACK ATIVOS / PARIDADE DOS ASSETS PASS / HTML PÚBLICO E READBACK VISUAL AUTENTICADO PENDENTES"
DEPENDENCIAS: "Caddy, build-watch e Pages existentes; mesma API e configuração pública Supabase; sem alteração de rota/Worker ou autorização. Limite de oito releases do build-watch atingido por esta promoção se nenhuma retenção posterior ocorreu; conferir antes da próxima, não apagar histórico automaticamente."
ULTIMO_PASS: "52/52 testes; 11/11 cenários de bancada; digest ativo nas duas origens; JS/CSS e demais assets confirmados; Pages ativo às 06:23:28 UTC; rollback Caddy previous aponta para 3501c345...; versão anterior Pages preservada."
NEXT_CURSOR: "Conferir render do cartão na sessão autenticada após refresh e classificar diferença residual do HTML público. Na próxima publicação conferir retenção e manter a mesma origem principal/fallback, sem mexer no backend."
FIXED_POINT: "PENDENTE para verificação visual autenticada e classificação HTML público; global do produto permanece pendente."
```

**Recibo técnico:** [commit de interface](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/f850fa4a89a9996291477944ff4579a670727f05); [origem pública](https://mcp.centralldark.com/_centraldark/build-version.json); [fallback](https://de752ea4.centraldark-mcp.pages.dev/_centraldark/build-version.json). SHA-256 do JS servido nas duas origens: `f99358145dcbd7a6d8045b41dfe7083246775635f2c3ad2534133abc7939bdad`; CSS: `bf3f56f94a7927bc42130976975dc57349617989a4085bd70b78368aeb51c04e`; HTML original/fallback: `d5f6d0fb1392e291be99a3b1184e15c8741064a11cc6fec7d1b8648aed4f420e`. HTML público medido às 06:24:06 UTC: `881d94dedadd8ba149aa545ffb97381ffbe48165af3f8f794c7b751cff509fb7`. A diferença não invalida a igualdade dos assets, mas impede declarar igualdade integral da resposta HTML.

**#OBSERVACOES#:** owner Commander Web; doc_ref checkpoint/README.md; UTC 2027-01-01T06:24:59.886266Z; escopo visual SidebarUsage; efeito publicação incremental em Caddy e Pages; testes e recibos acima; sem mutação de API, banco, cobrança, políticas, DNS, Worker ou Caddyfile. Não reclassificar esta prova visual como conclusão de outras frentes C13.8.

---

## RASTRO !MCCC — menu lateral Glass / marcador dourado (01/01/2027)

**Escopo autorizado pelo CHEFE:** ajuste exclusivamente visual da navegação lateral, seguindo a referência do botão Áudio no aplicativo Segredo Agente Remoto; cada equipe permanece no próprio escopo. Preservar a paleta, os ícones, as dimensões, a navegação, as permissões e os dados. Sem biblioteca nova, sem alterações do catálogo, do motor Linux ou do banco. Utilizar `centraldark-find-skills` sob demanda: receita [Frontend Design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter) e [reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion), subordinadas ao [Design System CentralDark](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/CONSCIENCIA/ARQUITETURA/DESIGN-SISTEMA.md) e à receita visual canônica. Não foi instalada habilidade ou dependência.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-WEB-NAV-GLASS-20270101
FINDING_ID: WEB-NAV-ACTIVE-GLASS-GOLD-RAIL
DATA_ISO: 2027-01-01T06:53:34+00:00
AGENTE: ChatGPT (ajuste visual isolado; não representa execução por DOT, SOL ou GREG)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 43b3bc65d5d652e6d76fac5fe716bbc1a001f15c
HEAD_SHA: 88bf06820fad994d8c32106ee40df6a060609e72
BLOB_SHA: "styles.css original 65fe9bed900c1ea508173a2efe7e5be7a35a3f59; candidato local cac3b1b0e9757efd0e0499f03637ddc7a6e61805"
ARQUIVO: web/src/styles.css
LINHA: "150–152 na base; seletores .cd-account-nav a e [aria-current=page]"
DESCOBERTA: "Botão ativo usa dourado e contorno translúcido, sem marcador vertical. Publicador atingiu oito releases e registrou RELEASE_RETENTION_LIMIT. MAIN contém catálogo novo; checkout VPS contém piloto Linux, não a mesma revisão."
HIPOTESE: "Pseudo-elemento de 3x20 px e glass discreto com tokens existentes melhoram a identificação sem alterar layout ou lógica."
CAUSA: "Regra CSS ativa não possui marcador ::before. Retenção do publicador confirmada por log; não alterar limite nem apagar releases."
BASELINE_T0: "Fonte publicada f850fa4a89a9996291477944ff4579a670727f05; Caddy 86c3078808aa82e1d7353c4a50f1f5bb81ea00afac6b674a6d87003959363fa9; previous 3501c345244ccc10059078f2476058459cf00d669d99c3cd6d3fb2f23ba60eae; Pages de752ea4-46d2-4818-a87f-319b7c16c985. CSS original igual nas duas revisões de trabalho."
MENOR_DELTA: "Somente styles.css no candidato isolado da versão publicada; position relative, marcador dourado 3x20 px, gradiente translúcido, blur 8 px e saturate 115%, reduced-motion; patch reproduzível abaixo."
TESTE: "TypeScript PASS; 52/52 testes existentes PASS; Vite build PASS, aviso de tamanho de chunk existente não tratado neste escopo. Verificação visual Chrome ainda não executada por bloqueio da ferramenta."
RESULTADO_T1: "Candidato compilado em /tmp/commander-nav-glass.JBBM6Y/build, CSS index-C9NZJCFP.css, JS index-BwakPzs4.js. Fonte candidata não publicada; checkout e versões de produção preservados."
CONTRAPROVA: "Leitura de MAIN, HEAD, blobs, ponteiros Caddy e Pages e log RELEASE_RETENTION_LIMIT. Teste visual da nova aparência e verificação independente ainda pendentes; não declarar zero regressão visual nem deploy."
EVIDENCIA_SHA256: "PENDENTE: não foi gerado recibo visual SHA-256; os identificadores Git acima são blobs SHA-1, não substituem hash de evidência."
RECIBO: "RDC PID 34988, conclusão SSH_EXIT=0, 52/52, BUILD_PASS e CSS_BLOB=cac3b1b0e9757efd0e0499f03637ddc7a6e61805; PID 42020 log do publicador e checkout; PID 34360 retenção e arquivo de releases. Patch preservado neste checkpoint, sem depender somente da pasta temporária."
STATUS: "CANDIDATO PREPARADO / BUILD E TESTES PASS / VISUAL E PUBLICACAO PENDENTES"
DEPENDENCIAS: "Gate visual e contraprova, owner da integração, reconciliação sem misturar catálogo ou piloto Linux, slot de release mediante arquivamento comprovado de versão não referenciada. Preservar current e previous e histórico; não alterar Caddy/Worker/Supabase."
ULTIMO_PASS: "Produção anterior e fallback ativos; candidato isolado 52/52 e build; CSS original igual na MAIN e no checkout observado."
NEXT_CURSOR: "Integrador existente recebe somente este delta CSS. Confirmar escritor e base de runtime elegível, testar temas claro/escuro, 320/390/800/1440 px, seleção/foco, movimento reduzido, contraste e ausência de overflow. Resolver retenção com owner sem apagar histórico; promover mesmo artefato em Caddy e Pages e conferir readback, sem publicar dependências de outras frentes inadvertidamente."
FIXED_POINT: "PENDENTE para esta melhoria visual; não reclassificar as outras missões."
```

### Receita exata do delta CSS

No arquivo existente `web/src/styles.css`, adicionar `position:relative;` à regra `.cd-account-nav a`. Substituir somente a regra ativa original pela seguinte, preservando os tokens e todos os demais seletores:

```css
/* Active navigation: native CentralDark gold rail and restrained glass, inherited tokens. */
.cd-account-nav a[aria-current="page"] {
  color:var(--gold);
  border-color:color-mix(in oklab,var(--gold) 24%,transparent);
  background:color-mix(in oklab,var(--gold) 8%,transparent);
  background-image:linear-gradient(110deg,color-mix(in oklab,var(--surface-2) 56%,transparent),transparent 85%);
  -webkit-backdrop-filter:blur(8px) saturate(115%);
  backdrop-filter:blur(8px) saturate(115%);
}
.cd-account-nav a[aria-current="page"]::before {
  content:""; position:absolute; inset-inline-start:0; inset-block-start:50%;
  width:3px; height:20px; transform:translateY(-50%); border-radius:var(--radius-md);
  background:var(--gold); pointer-events:none;
}
@media (prefers-reduced-motion:reduce) {
  .cd-account-nav a { transition:none; }
}
```

A escolha de 3x20 px e blur 8 px é um candidato de acabamento, não nova paleta nem medida extraída do aplicativo. O aceite visual ainda é necessário.

**#OBSERVACOES#:** owner Commander Web; doc_ref checkpoint/README.md; UTC 2027-01-01T06:53:34Z (hora consultada neste fio); escopo indicador de navegação ativo; efeito comprovado apenas em compilação/testes existentes. Nenhuma troca de versão ativa, arquivamento, exclusão, mudança de configuração, alteração de catálogo, backend, banco ou autorização efetuada neste lote. O teste visual remoto foi bloqueado pelas configurações de segurança da plataforma; não repetir a operação bloqueada por outra rota. Manter continuidade pelos responsáveis e gates vigentes.

---

## RASTRO !MCCC — liberação de duas vagas de publicação (01/01/2027)

Autorização expressa do CHEFE para excluir exatamente as duas versões mais antigas, preservando a atual e a de reversão. Nenhuma alteração no código, limite de retenção, configuração do Caddy, Pages ou demais frentes.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-WEB-RELEASE-RETENTION-20270101-065935
FINDING_ID: WEB-BUILD-WATCH-RETENTION-8
DATA_ISO: 2027-01-01T06:59:35.000977+00:00
AGENTE: ChatGPT
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 587846b1ac63fc0dad61e7e344feedaef5b42b5f
HEAD_SHA: "88bf06820fad994d8c32106ee40df6a060609e72 (última leitura anterior à limpeza; checkout não alterado)"
BLOB_SHA: "NAO_APLICAVEL: limpeza de artefatos, não edição de código"
ARQUIVO: /srv/centraldark/desktop-commander/web/.deploy/releases/
LINHA: "NAO_APLICAVEL: diretórios de releases"
DESCOBERTA: "8/8 releases, serviço ativo, limite de retenção atingido."
HIPOTESE: "Remover duas releases antigas sem referência libera duas vagas preservando runtime e rollback."
CAUSA: "RELEASE_RETENTION_LIMIT, MAX_RELEASES=8, já medido no publicador."
BASELINE_T0: "8 releases; current 86c3078808aa82e1d7353c4a50f1f5bb81ea00afac6b674a6d87003959363fa9; previous 3501c345244ccc10059078f2476058459cf00d669d99c3cd6d3fb2f23ba60eae."
MENOR_DELTA: "Exclusão autorizada dos dois diretórios mais antigos cdb6d539f9488a467742800c30f7624fb46c67699e79cbe8f639695d4d5fd5f3 e 744d271c95f484762131ae512b507eeb87d6b6cdf0f2895e17c477e8e887828b; protegida pelo lock existente; 32 arquivos, 1255681 bytes lógicos removidos."
TESTE: "Verificação anterior de oito diretórios, digests, ausência de links e referências aos alvos; current e previous intactos; verificação posterior de seis releases."
RESULTADO_T1: "6/8 releases, duas vagas livres; current e previous preservados, watcher ativo."
CONTRAPROVA: "Consulta separada PID 34144 confirmou seis releases, mesmos ponteiros, serviço ativo e digest público 86c3078808aa82e1d7353c4a50f1f5bb81ea00afac6b674a6d87003959363fa9. Sem atribuição fictícia a outro agente."
EVIDENCIA_SHA256: 06b318df610f80ca44354771118adc681ef6dfbae450dd2d5fc5f242e54f6966
RECIBO: "RDC/SSH PID 1188 (inventário), 38660 (exclusão, SSH_EXIT=0), 34144 (conferência, SSH_EXIT=0)."
STATUS: "LIMPEZA AUTORIZADA CONCLUIDA / CAPACIDADE LIBERADA"
DEPENDENCIAS: "Publicador existente; não alterado o limite, configuração, código, arquivos ativos, fallback ou arquivo histórico."
ULTIMO_PASS: "6/8; runtime público inalterado; current e previous válidos."
NEXT_CURSOR: "Responsável pela integração retoma somente o delta visual autorizado após o gate visual e a coordenação das frentes. Não presumir nova publicação em consequência da limpeza."
FIXED_POINT: "SIM para remoção de duas releases e preservação dos ponteiros; PENDENTE para publicação do menu Glass e demais missões."
```

**Recibo original (JSON canônico, SHA-256 acima):**

```json
{"after":6,"before":8,"current":"releases/86c3078808aa82e1d7353c4a50f1f5bb81ea00afac6b674a6d87003959363fa9","deleted":[{"bytes":627569,"digest":"cdb6d539f9488a467742800c30f7624fb46c67699e79cbe8f639695d4d5fd5f3","files":16,"mtime_utc":"2027-01-01T04:39:46.096495+00:00"},{"bytes":628112,"digest":"744d271c95f484762131ae512b507eeb87d6b6cdf0f2895e17c477e8e887828b","files":16,"mtime_utc":"2027-01-01T04:51:20.075093+00:00"}],"host":"vmi3790535","previous":"releases/3501c345244ccc10059078f2476058459cf00d669d99c3cd6d3fb2f23ba60eae","status":"PASS","utc":"2027-01-01T06:59:35.000977+00:00"}
```

**#OBSERVACOES#:** owner Commander Web; doc_ref checkpoint/README.md; UTC 2027-01-01T06:59:35.000977Z; escopo retenção; duas versões removidas conforme ordem explícita. O menu novo ainda não foi publicado.

---

## RASTRO !MCCC — publicação do menu Glass e marcador dourado (01/01/2027)

Continuidade dos deltas C13-WEB-NAV-GLASS-20270101 e C13-WEB-RELEASE-RETENTION-20270101-065935. Integração expressamente autorizada pelo CHEFE, preservando as outras frentes, sem novo executor ou publicador. Este registro conclui a documentação da publicação interrompida no chat; não altera novamente o CSS nem o runtime.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-WEB-NAV-GLASS-PUBLICATION-20270101
FINDING_ID: WEB-NAV-ACTIVE-GLASS-GOLD-RAIL
DATA_ISO: 2027-01-01T07:24:56.488043+00:00
AGENTE: ChatGPT (integracao e conferencia; sem atribuir contraprova a outro agente)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: baf23e5a57b4d5ee2b1d219b2282bc28fcd535d6
HEAD_SHA: baf23e5a57b4d5ee2b1d219b2282bc28fcd535d6
BLOB_SHA: cac3b1b0e9757efd0e0499f03637ddc7a6e61805
ARQUIVO: web/src/styles.css
LINHA: "seletores .cd-account-nav a e [aria-current=page], pseudo-elemento ::before e reduced-motion"
DESCOBERTA: "Candidato previamente compilado e registrado; checkout convergiu com MAIN, uma vaga de release disponível e lock livre antes da integração."
HIPOTESE: "Promover somente o CSS de hash comprovado, usando o publicador existente, conserva as demais mudanças das equipes e acrescenta o marcador dourado/Glass."
CAUSA: "CSS anterior sem marcador lateral; candidato antes isolado; retenção liberada no delta anterior."
BASELINE_T0: "MAIN e VPS 7bcb1374fda327a9b97326d07d5deaa72a2228fe; CSS 65fe9bed900c1ea508173a2efe7e5be7a35a3f59; release ativa 3e1e8bcc1623ed17a7aeab17e30ec80d9853aabe01bc858dc96b2df50dadfcce; sete releases; fallback anterior de752ea4-46d2-4818-a87f-319b7c16c985."
MENOR_DELTA: "Commit baf23e5a altera exclusivamente web/src/styles.css, blob idêntico ao candidato. Publicador build-watch existente promove artefato; Pages recebe os mesmos 16 arquivos, incluindo configuração de cabeçalhos, sem recompilação separada."
TESTE: "61/61 testes do publicador integrado, zero falhas; build e CSS ativo conferidos. O turno de implementação relatou 8/8 cenários visuais em bancada com tema, largura, seleção, foco e movimento reduzido (hash registrado no commit); não equivale a render autenticado."
RESULTADO_T1: "Caddy ativo ed339d728fe1d7d8f2f4fc73f2e2bae4c8463ea0b14314d18f16b6df5696dda1, previous preservado 3e1e8bcc1623ed17a7aeab17e30ec80d9853aabe01bc858dc96b2df50dadfcce. Pages d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4 ativo em produção success. Marcador CSS presente em ambas as origens."
CONTRAPROVA: "Conferência HTTP separada às 07:24:56 UTC: Pages 15/15 arquivos servidos idênticos ao artefato; domínio principal 14/15 idênticos, HTML difere em bytes mas referências locais JS/CSS coincidem. Todos os 30 retornos HTTP 200. JS/CSS e digest iguais nas duas origens. Sem declaração de paridade integral do HTML ou verificação visual autenticada."
EVIDENCIA_SHA256: 12571f303798e0dc8583e43882e07809050ba1b1a7f924191ca1d44667f319a9
RECIBO: "RDC SSH PID 50988 (promoção, 61/61, PUBLICATION_PASS, SSH_EXIT=0), PID 43508 (conferência HTTP, SSH_EXIT=0); API Pages d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4, success em 2027-01-01T07:08:09.892546Z. Hash acima do JSON canônico emitido pelo PID 43508."
STATUS: "PUBLICADO / CADDY E PAGES ATIVOS / ASSETS CONFERIDOS / READBACK VISUAL AUTENTICADO PENDENTE"
DEPENDENCIAS: "Mesmo publicador e rotas existentes; sem alteração de API, banco, permissões, DNS, Worker ou Caddyfile. Retenção novamente 8/8 após as duas publicações; nenhuma limpeza adicional autorizada neste delta."
ULTIMO_PASS: "61/61, commit e blob conferidos, mesmo digest e CSS nas duas origens, watcher active e previous preservado."
NEXT_CURSOR: "Conferir o marcador na sessão autenticada após atualização; preservar a pendência histórica da diferença HTML público. Antes de nova publicação, tratar retenção conforme autorização específica."
FIXED_POINT: "SIM para integração do CSS, publicação dual e preservação da revisão anterior. PENDENTE para aceite visual autenticado e paridade integral de HTML; não declarar FIXED_POINT global."
```

**Provas:** [commit de implementação](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/baf23e5a57b4d5ee2b1d219b2282bc28fcd535d6), [digest público](https://mcp.centralldark.com/_centraldark/build-version.json), [digest fallback](https://d49c61ac.centraldark-mcp.pages.dev/_centraldark/build-version.json). CSS servido `assets/index-Dr6O2f9l.css`, SHA-256 `b86c87c6b4590d2b7609b2038ba60be7a54aed480150cd11c75d60908caee886`; JS `assets/index-DXFoRT3D.js`, SHA-256 `922548b2d8a1d0f81cd052de86c9920881217f202297e11964c899624dec5245`; digest JSON SHA-256 `28c24de58f89fab4939470913ed6605eee6ea3940cf540c06474fc9cef9eec17`. HTML fallback `cd3cec5a83e59d18f825e9101be39eeaf64fb0eac3be1171d00af705f2179efd`; HTML público `ad053d6a431612da5986ddffe669eced71a765100ee64f4124c11be4bfdf9460`. Transferência compactada para Pages SHA-256 `6c97aecb184db5d53ed48cdea2a06e2b8f30d38689f825487136ca2ac8aefa3d`; 15 assets, zero ausentes, configurações especiais preservadas.

**#OBSERVACOES#:** owner Commander Web; doc_ref checkpoint/README.md; UTC 2027-01-01T07:24:56.488043Z; escopo CSS do menu ativo e publicação incremental; código preservado na MAIN, efeito HTTP confirmado e regressão funcional não observada nos 61 testes. Manter os dois deltas anteriores e o histórico integral. Não confundir publicação com aceite visual pelo usuário.



---

## RASTRO !MCCC — OAuth: consentimento, recuperação e publicação Caddy (01/01/2027)

**Estado do primeiro gate (histórico; revisão escura abaixo):** publicação técnica confirmada; **aparência inicial rejeitada pelo CHEFE** (fundo claro/amarelo pálido). A correção do tema escuro permanece pendente e pertence ao responsável de frontend. Não declarar aceite visual, FIXED_POINT global ou sincronização Pages desta revisão.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-AUTH-VISUAL-RECOVERY-20270101
FINDING_ID: OAUTH-EXPIRED-CONTEXT-AND-DESIGN-SYSTEM
DATA_ISO: 2027-01-01T07:42:38Z
AGENTE: Jarvis (integracao temporaria), ci_core e terra_programador (candidatos), terra_desempenho (QA independente), terra_juiz (contraprova SQL)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: f6251dd2a61ce44fca4be7e3a9f6bdb6fef6cbde
HEAD_SHA: e52292580d54340d3a0cdbb94dea5e31df1bdf56
BLOB_SHA: "resource OAuth 17ece81c2e8b76e9db1113c211bf209408fe110a; HTML 407f7c9c556b41a2bf8081fa899a65d08e9bdbc1; backend 6a2683e07d017a01046fd188a6fa49c87efa1605; FE consent d09e5e6d5a9ec447639d1f156e783e6057824b8e"
ARQUIVO: "13 caminhos exatos no commit e5229258; teste estrutural corrigido isoladamente em f6251dd2"
LINHA: "src/commander-resource-oauth.ts, src/commander-oauth-consent-html.ts, src/remote-http-backend.ts, web/src/routes/mcp-autorizar.tsx e superfícies de autenticação; sem modificação web/src/styles.css"
DESCOBERTA: "Worker 38 associações original preservado; discovery público/origem 200 e rotas SPA Caddy 200. Interface anteriormente expunha error.message de getAuthorizationDetails(authorization_id). A condição expirada sintética foi reproduzida, não se inspecionaram identificadores/tokens reais do CHEFE."
HIPOTESE: "Recuperação deve distinguir contexto expirado/consumido, falha transitória e cliente máquina; renderização de consentimento deve reaproveitar Design System com seleção explícita por dispositivo."
CAUSA: "Ciclo de autorização nativo e sessão/identificador condicionam consulta de detalhes; não se comprovou regressão 418/404 de roteamento. Teste CI antigo esperava select/option e foi reconciliado para radio cards; aparência inicial seguiu media query clara e foi rejeitada pelo CHEFE, correção escura pendente."
BASELINE_T0: "Checkout baf23e5a; backend imagem 66d2c3d0fa2a1b5d690a6857840ac2c9bade52a5bfddc4274c9a890d94f81f59; Caddy ed339d728fe1d7d8f2f4fc73f2e2bae4c8463ea0b14314d18f16b6df5696dda1, previous 3e1e8bcc1623ed17a7aeab17e30ec80d9853aabe01bc858dc96b2df50dadfcce; Pages d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4; 24 grants, fila/consentimentos pendentes 0."
MENOR_DELTA: "13 arquivos OAuth/FE/teste; sem phase2 receipts, sem novo serviço/rota, sem ampliar grants ou mover o backend. Imagem empacotada sobre base imutável existente após cache apk indisponível offline; Git archive exato e dist integral compilado. Uma alteração de imagem, mesma especificação. Um release antigo não referenciado movido atomicamente para arquivo, sem excluir bytes nem mudar MAX_RELEASES."
TESTE: "Build TypeScript/Node24 completo, 4/4 testes focais backend (OAuth, PKCE, pairing, catálogo), web typecheck, 62/62 testes e Vite1648 módulos; FE Chrome33/33 e backend4 viewports em bancada; QA independente ZIP13/13, sem bloqueio funcional. CI f6251dd2: 118/119 PASS + 1 skip explícito de plataforma."
RESULTADO_T1: "Backend 1/1 auth-tree-66f040c4, imagem sha256:33a60cc6e5981e2884d2b43672c17241f5187249060543c79edee5c7841c216b, non-image spec SHA256 40b1f2a5ac2ee2c1815704bbe056f668961289fd57d00d346ed4cd8985b8deaf inalterado; Caddy current bfda966623b85d448cd293ac128d98c94fdcd823c1fcefd0f47858f7f947dd47 e previous ed339d728fe1d7d8f2f4fc73f2e2bae4c8463ea0b14314d18f16b6df5696dda1. Pages antigo preservado, sincronização desta revisão suspensa por rejeição visual."
CONTRAPROVA: "Public HTTPS: /auth, /mcp-autorizar, /reset-password, /auth/callback, /conta HTML200 no-store com JS/CSS exatos; marker e assets200/hash igual origem. Callback sintético expirado: humano400 recuperação sem formulário/dados brutos, máquina400 JSON authorization_expired, ambos no-store; não foi iniciada OAuth real. Juiz confirmou serviço1/1, Casa e Contabo online persistentes, 24 grants Casa, Contabo0, fila0, reservas0 aguardando/sem call, toolsets0 pendentes."
EVIDENCIA_SHA256: 0359cfd47b9dbd7bd117ac7b06d37e06ade26f42c57935af66f945def01bede2
RECIBO: "ZIP QA SHA256 ae89075b2b77394ec32892905a955ad2d20ee47963b3b562be179e5cea8d99fb; source-tree 66f040c443e3a0f45bd078fe347e16ace7cba4da; imagem e três JS runtime conferidos; watcher publicou bfda966...; backend e Caddy separados."
STATUS: "TECNICAMENTE PUBLICADO CADDY/BACKEND; APARÊNCIA INICIAL REJEITADA, PAGES DESTA REVISÃO PENDENTE"
DEPENDENCIAS: "Worker2141190d... 38 rotas sem alteração; Linux/headless preservado; Caddy/Traefik e watcher existentes; RDC mantido; nenhuma concessão nova. Snapshot anterior permanece para reversão."
ULTIMO_PASS: "Backend público mcp-info200 pairingOnly=false/deviceQueue=true/headlessPairing=true, descoberta200, catálogo401/OPTIONS204, sem mutação de grants. JS/CSS públicos exatos; validação visual inicial não aceita."
NEXT_CURSOR: "Responsável de frontend corrige somente tema inicial escuro (sem interferir na aparência da conta), valida fixture e prova visual real; integrar uma revisão pelo watcher. Sincronizar Pages com o artefato realmente aceito, não com esta aparência rejeitada. Não reiniciar backend por CSS/test-only."
FIXED_POINT: "PARCIAL: backend, contrato e fonte/runtime Caddy comprovados; aceite visual, fallback atualizado e prova de OAuth integral real permanecem pendentes."
```

**Provas e rollback:** [commit fonte](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/e52292580d54340d3a0cdbb94dea5e31df1bdf56), [teste corrigido](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/f6251dd2a61ce44fca4be7e3a9f6bdb6fef6cbde), [link autenticação](https://mcp.centralldark.com/auth), [marker público](https://mcp.centralldark.com/_centraldark/build-version.json). Hash index `76f4e681de210eff25370eadb1bc8aafecd1522371fa5225a8c4b0c11963e002`; JS `assets/index-gQ-XJQgb.js` SHA256 `d600cdd210e97f460010a9ad747ff7cc333f7d10af10ff21ea05023db13965b8`; CSS `assets/index-C5J7f0IF.css` SHA256 `577ecd7a2dafa69d0453416afbcc3b6541f27ff4cfd8576c620e5ba6e4eb215a`. Imagem anterior preservada; Caddy previous ed339d..., release 3e1e8... também mantida. Versão b79ece69d4cb9d9f734bddd2018918df333a7fd9f5f727680e44f48ced1f0d04 movida de `web/.deploy/releases/` para `web/.deploy/archive/` (mesmo inode 2049:7155750, conteúdo SHA256 `688e59c5c94d2e0ad9fbf953ce69c9a4a8fe6981373e5b58cc7b88c1c08d74ab`); nenhuma exclusão. Somente o serviço do watcher foi reiniciado para limpar a decisão de retenção memorizada. Pages fallback antigo d49c61ac... sem alteração.

**Recibo canônico SHA256** (JSON em uma linha):

```json
{"source":"e52292580d54340d3a0cdbb94dea5e31df1bdf56","testOnly":"f6251dd2a61ce44fca4be7e3a9f6bdb6fef6cbde","tree":"66f040c443e3a0f45bd078fe347e16ace7cba4da","image":"sha256:33a60cc6e5981e2884d2b43672c17241f5187249060543c79edee5c7841c216b","nonImage":"40b1f2a5ac2ee2c1815704bbe056f668961289fd57d00d346ed4cd8985b8deaf","release":"bfda966623b85d448cd293ac128d98c94fdcd823c1fcefd0f47858f7f947dd47","index":"76f4e681de210eff25370eadb1bc8aafecd1522371fa5225a8c4b0c11963e002","js":"d600cdd210e97f460010a9ad747ff7cc333f7d10af10ff21ea05023db13965b8","css":"577ecd7a2dafa69d0453416afbcc3b6541f27ff4cfd8576c620e5ba6e4eb215a","archive":"b79ece69d4cb9d9f734bddd2018918df333a7fd9f5f727680e44f48ced1f0d04","archiveContents":"688e59c5c94d2e0ad9fbf953ce69c9a4a8fe6981373e5b58cc7b88c1c08d74ab","qaZip":"ae89075b2b77394ec32892905a955ad2d20ee47963b3b562be179e5cea8d99fb","fallback":"d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4","appearance":"REJECTED_DARK_PENDING","toolGrants":24,"activeCalls":0}
```

**#OBSERVACOES#:** owner Commander Web e OAuth; registro docs-only; preserva história e separa execução técnica de aprovação estética. Sem deploy adicional neste registro.

---

## RASTRO !MCCC — correção do tema inicial escuro e sincronização do fallback (01/01/2027)

Continuidade direta do RASTRO anterior, sem novo motor, rota, deploy de backend ou alteração de permissões. A revisão de fundo claro rejeitada foi substituída pela paleta escura/dourada solicitada.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-AUTH-DARK-DEFAULT-20270101
FINDING_ID: AUTH-LIGHT-MEDIA-OVERRIDE
DATA_ISO: 2027-01-01T07:52:19Z
AGENTE: Jarvis (integracao temporaria), terra_programador (CSS e fixture), ci_core (contraprova backend), terra_juiz (contraprova SQL)
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: adb4f0095dca2d9052bfd605861cfb9a600edfb4
HEAD_SHA: adb4f0095dca2d9052bfd605861cfb9a600edfb4
BLOB_SHA: 22a302c450a82e99c53cefe1254d459e2aaa5de9
ARQUIVO: web/src/components/auth-panel.css
LINHA: "remoção exclusiva das três linhas @media(prefers-color-scheme:light) que sobrescreviam .cd-auth-shell"
DESCOBERTA: "CHEFE rejeitou aparência inicial clara/amarela, publicador já funcional. O CSS standalone era sobrescrito pelo esquema claro do sistema; backend estático de consentimento já mantinha tema escuro/dourado. Sem mudança no tema selecionável da conta."
HIPOTESE: "Retirar somente override automático da tela inicial mantém os tokens escuros e preserva o funcionamento, sem recompilar/reiniciar o backend."
CAUSA: "@media(prefers-color-scheme:light) no CSS da autenticação, não falha de Caddy, Worker, banco ou compilação."
BASELINE_T0: "Fonte e5229258, CSS1ccae82f71892b9d9c1e84c03ada29ae9008d190, Caddy bfda966623b85d448cd293ac128d98c94fdcd823c1fcefd0f47858f7f947dd47, previous ed339d728fe1d7d8f2f4fc73f2e2bae4c8463ea0b14314d18f16b6df5696dda1, Pages d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4. f6251dd2 contém apenas ajuste de teste, sem efeito runtime."
MENOR_DELTA: "Commit adb4f009 altera somente auth-panel.css (-3 linhas), SHA256 b209052bdf1c6ddd97f20c2952ba0c2c008d41f20ec4086b41bbd31d8cbe1647. Watcher original promove nova revisão. Uma versão antiga não referenciada arquivada atomicamente, sem exclusão, sem alterar limite. Pages direct upload do mesmo artefato público, sem compilação independente."
TESTE: "33/33 cenários Chrome (5 rotas × 3 larguras × temas OS claro/escuro + recuperação e headless), sem overflow ou rede externa; backend estático escuro/dourado 6/6 nos dois esquemas OS e três larguras. HTML e assets públicos conferidos, JS mesmo SHA256 do primeiro release. CI de f625 remoto verde 118/119 +1 skip, workflows aplicáveis conferidos."
RESULTADO_T1: "Caddy current bb05e03857bc5b7b3fd4a3c0dcacfa5f4b0a0cd1af5c9f84e11ed784ac87d153, previous bfda966623b85d448cd293ac128d98c94fdcd823c1fcefd0f47858f7f947dd47; ed339d preservado. Pages canonical produção 56d22609-533d-4d92-93ec-2a13ae766206 success, domínio pages.dev apenas, marcador igual Caddy. Backend auth-tree-66f040c4/33a60cc6 inalterado."
CONTRAPROVA: "Public TLS /auth e /mcp-autorizar HTML200 no-store, JS/CSS refs corretas, marker200 e hashes exatos. Fallback deployment15/15 arquivos byte-idênticos e alias3/3 marker/JS/CSS, total18/18 HTTP200. Root observou tela real escura/dourada e pedido OAuth Contabo para três capacidades às 07:44:57Z, espera de confirmação local exibida; expirou às 07:46:57Z, nenhuma concessão emitida, Casa24 intactas. Usuário foi orientado a solicitar novo fluxo só quando terminal pronto; não registrar IDs/tokens nem declarar execução das três capacidades."
EVIDENCIA_SHA256: 477a885de3f170e92be003eae2b5c5a47a97d89aa8efaaff668576aad7348e7b
RECIBO: "Worker2141190d...38 rotas intocadas; publicação nativa watcher log bb05e038; Pages direct upload BLAKE3 de 15 ativos públicos + _headers, 4 faltantes enviados e todos presentes, 56d22609 success. Arquivo público transferido SHA256 1b229e4f94a2d60e56d28cb9b13da6e5e553a4b57331d6d646fab91585fa4f5d. Biblioteca BLAKE3 apenas ambiente descartável Dot Cloud, não VPS."
STATUS: "CADDY E PAGES SINCRONIZADOS / TEMA ESCURO CORRIGIDO E OBSERVADO / ACEITE HUMANO FINAL E MCP CONTABO PENDENTES"
DEPENDENCIAS: "Mesmo backend, Worker, Caddy e Pages; sem DNS, porta, permissão ou reinício do backend. 24 grants Casa preservadas, Contabo sem grants. RDC mantido até prova real das três capacidades."
ULTIMO_PASS: "Public marker bb05e038 igual fallback; CSS escuro 1ae26d18..., JS d600cdd... idêntico ao release anterior; recuperação OAuth e espera observadas, sem execução/novo grant."
NEXT_CURSOR: "CHEFE confirma visual; retomar fluxo Contabo fresco apenas com terminal pronto e autorização aplicável, mantendo RDC até comprovar arquivos, processos e terminal. Não reexecutar o pedido expirado nem repetir publicação por docs-only."
FIXED_POINT: "SIM para correção técnica CSS, publicação Caddy/Pages e preservação de rollback; PENDENTE para aceite humano final e autorização/execução real das três capacidades Contabo."
```

**Provas:** [commit CSS](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/adb4f0095dca2d9052bfd605861cfb9a600edfb4), [autenticação](https://mcp.centralldark.com/auth), [marker principal](https://mcp.centralldark.com/_centraldark/build-version.json), [fallback](https://56d22609.centraldark-mcp.pages.dev/_centraldark/build-version.json). SHA256 index `e73b167bdcdc35c8d950d2c9592c10ec12a29258a1aa476ebe0acdfd81c52264`; JS `index-2QWH2FqH.js` `d600cdd210e97f460010a9ad747ff7cc333f7d10af10ff21ea05023db13965b8`; CSS `index-Bvg2AIYg.css` `1ae26d18dd2380a9c53f47164fbc5083116c3244eda1afa14eb8e017dc507d11`. Arquivado `040e803da799ece46fd07fc5ffe588b4e9f5c209cf7b14b19c6d17b4564eccb8` de `web/.deploy/releases/` para `web/.deploy/archive/`, inode 2049:7078088, conteúdo SHA256 `e85575e0b37ce12bd81cede348560260328ead4751f8d9eb8c116ccfc1df2a65`; sem exclusão. Rollback Caddy previous bfda966..., Pages d49c61ac..., backend não alterado neste delta.

**Recibo canônico SHA256** (JSON em uma linha):

```json
{"source":"adb4f0095dca2d9052bfd605861cfb9a600edfb4","parent":"f6251dd2a61ce44fca4be7e3a9f6bdb6fef6cbde","cssSource":"b209052bdf1c6ddd97f20c2952ba0c2c008d41f20ec4086b41bbd31d8cbe1647","release":"bb05e03857bc5b7b3fd4a3c0dcacfa5f4b0a0cd1af5c9f84e11ed784ac87d153","index":"e73b167bdcdc35c8d950d2c9592c10ec12a29258a1aa476ebe0acdfd81c52264","js":"d600cdd210e97f460010a9ad747ff7cc333f7d10af10ff21ea05023db13965b8","css":"1ae26d18dd2380a9c53f47164fbc5083116c3244eda1afa14eb8e017dc507d11","archive":"040e803da799ece46fd07fc5ffe588b4e9f5c209cf7b14b19c6d17b4564eccb8","archiveContents":"e85575e0b37ce12bd81cede348560260328ead4751f8d9eb8c116ccfc1df2a65","fallback":"56d22609-533d-4d92-93ec-2a13ae766206","oldFallback":"d49c61ac-d187-4a3d-bea1-fdcf78fdb6d4","backendImage":"sha256:33a60cc6e5981e2884d2b43672c17241f5187249060543c79edee5c7841c216b","qaChrome":"33/33","userVisual":"dark_observed_acceptance_pending","contaboRequest":"2027-01-01T07:44:57Z","expired":"2027-01-01T07:46:57Z","contaboGrantIssued":0,"casaGrants":24,"pagesVerified":18,"caddyMarker":"bb05e03857bc5b7b3fd4a3c0dcacfa5f4b0a0cd1af5c9f84e11ed784ac87d153","pagesDomain":"centraldark-mcp.pages.dev"}
```

**#OBSERVACOES#:** documentação exclusiva do owner; fonte runtime já aplicada, novo commit documental não deve gerar nova promoção nem reiniciar serviços. Prova técnica do site não equivale a autorização real de ferramentas no Contabo.


## 01/01/2027 — Linux: instalador com menu nativo, sem release público

**Estado:** fonte publicada; testes técnicos em ambiente isolado aprovados. A URL pública permanece fechada. Não confundir o menu funcional no teste com uma instalação real assinada.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-LINUX-INSTALLER-MENU-20270101
FINDING_ID: LINUX-NATIVE-MENU-SESSION-PRESERVATION
DATA_ISO: "2027-01-01T08:13:14Z"
AGENTE: Jarvis / integração e QA independente
OWNER: CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 992a9b332240facec585f15e09081d5fdf9fda58
HEAD_SHA: 992a9b332240facec585f15e09081d5fdf9fda58
BLOB_SHA: 96641854ff2771114ea82976939d48ae6a153547
ARQUIVO: scripts/remote/install-centraldark-linux.sh
LINHA: "65–143,144–252,339–383; centraldark/test/linux-installer.test.mjs:8–176"
DESCOBERTA: "O CHEFE pediu um comando único e menu ASCII no terminal, utilizando o serviço nativo e a sessão já existente, sem duplicar produto ou processo."
HIPOTESE: "Resolver caminhos efetivos do usuário atual, verificar instalação e sessão antes de escolher a operação, preservar vínculo e validar a assinatura antes da troca."
CAUSA: "O instalador anterior não oferecia esse menu nem garantia a seleção da instalação e da sessão existentes pelo mesmo contrato; a URL pública ainda não tem release Linux assinado homologado."
BASELINE_T0: "Backend e site ativos permanecem no último estado comprovado. /install.sh HTTP418. O instalador root legado do RDC/macOS não pertence à publicação deste produto."
MENOR_DELTA: "Somente scripts/remote/install-centraldark-linux.sh e centraldark/test/linux-installer.test.mjs. Menu ASCII com terminal nativo, caminho HOME/XDG do usuário atual, caminhos absolutos verificados com realpath e recusa de saída do diretório. Não usar localização fixa de outra máquina; resolver owner relativo e validar caminho antes de agir. Sem novo serviço, conexão, chave ou dependência em produção."
TESTE: "Node22: 123 PASS, 1 skip de plataforma já existente; 10/10 testes reais do instalador em fixture isolada. Inclui assinatura e checksum, instalação limpa, PTY, pipe/no-color, modo sem interação, atualização, preservação de sessão, processo concorrente e caminho com espaços. QA independente aprovada. CI remoto no commit exato: Codespell53111482121 e pacote remoto53111482065, ambos PASS."
RESULTADO_T1: "Fonte publicada via MAIN 992a9b33, exatamente dois arquivos. Instalador SHA256 4053f798679969dd967d9a5ab75c049962715d384e78748c9b0e94130219a46e; teste blob c31ff20b143bfa2c390408c799957ed2646648c1 SHA256 49eb195548698e57362c132a2c498d0ab1ad3d384d6ba6eea72b0b99a44e98e3."
CONTRAPROVA: "Entrada não renderizada permanece bloqueada; chave PEM aprovada e release Linux real ainda não comprovados. Recusa de processo concorrente, sessão legada, caminho fora do owner e assinatura inválida verificada em fixture. URL pública /install.sh ainda HTTP418, ausência de novo release e de mudança em produção."
EVIDENCIA_SHA256: 4b54bfa51db826d3bf2605ac204e7604df739eef0509446ccf85420f638dd3f5
RECIBO: "Commit 992a9b332240facec585f15e09081d5fdf9fda58 e JSON abaixo; testes em ambiente isolado, não são recibos das ferramentas Contabo."
STATUS: "FONTE PUBLICADA / TESTES APROVADOS / RELEASE, ROTA PÚBLICA E HOMOLOGAÇÃO REAL PENDENTES"
DEPENDENCIAS: "Builder de release assinado já existente; falta provar chave PEM aprovada e gerar release imutável assinado. Contabo aguarda confirmação local do primeiro conjunto de capacidades; 0/3 recibos reais. RDC preservado."
ULTIMO_PASS: "Fonte e teste exatos no commit 992a9b33; 10/10 fixture, 123 PASS e um skip conhecido. Nenhum deploy."
NEXT_CURSOR: "Provar a chave aprovada e release assinado pelo builder existente, validar instalação limpa pelo comando único e menu, somente então avaliar publicação /install.sh; retomar confirmação local Contabo quando terminal pronto e obter 3/3 recibos reais. Não publicar script root legado, não usar chave de teste, não modificar o RDC até a prova."
FIXED_POINT: "SIM para fonte e teste do menu; PENDENTE para release assinado, publicação do instalador e execução real no Contabo."
```

**Regra de caminhos reafirmada pelo CHEFE:** recuperar e aplicar `ServerVpss/CentralDark@main:CentralDark-Core/RULES.md` linhas 1297–1326 e 2130–2158, Skill MICHELIN linha 105, APRENDIZADOS linha 49 e LEMBRANCAS/README linha 67 (referências da revisão do owner). Sem caminhos absolutos fixos de outra máquina; resolver o caminho relativo ao owner, obter o absoluto do ambiente atual e validar sua existência e destino por realpath antes de qualquer ação. Usar o mecanismo nativo existente.

**Prova:** [commit do instalador](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/992a9b332240facec585f15e09081d5fdf9fda58). O comando de instalação público não está liberado, não instruir clientes a executar a URL bloqueada.

**Recibo canônico SHA256** (JSON em uma linha):

```json
{"source":"992a9b332240facec585f15e09081d5fdf9fda58","installerBlob":"96641854ff2771114ea82976939d48ae6a153547","installerSha256":"4053f798679969dd967d9a5ab75c049962715d384e78748c9b0e94130219a46e","testBlob":"c31ff20b143bfa2c390408c799957ed2646648c1","testSha256":"49eb195548698e57362c132a2c498d0ab1ad3d384d6ba6eea72b0b99a44e98e3","node22":123,"priorPlatformSkip":1,"installerFixture":"10/10","publicInstallerHttp":418,"signedRelease":false,"approvedPemProven":false,"contaboReceipts":"0/3","rdcPreserved":true,"productionChange":false}
```

**CI remoto:** [Codespell](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53111482121) e [pacote remoto](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53111482065), aprovados no commit 992a9b33. Checkpoint Casa independente confirmado SHA256 `60C3A610B118B5AC95A53CA70ECE0EB14AF64EC2821CFD82E27A5841513B015F`.

**#OBSERVACOES#:** somente documentação, sem deploy e sem alteração de serviços.

---

## RASTRO !MCCC — RDC de terceiros desligado intencionalmente na VPS (01/01/2027)

Ordem explícita do CHEFE: desativar e encerrar o serviço RDC da Contabo pela Casa via SSH. OFFLINE intencional confirmado; não religar automaticamente nem interpretar a decisão humana como regressão do Commander próprio.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-RDC-VPS-INTENTIONAL-OFFLINE-20270101
FINDING_ID: THIRD-PARTY-RDC-VPS-AUTHORIZED-OFFLINE
DATA_ISO: 2027-01-01T08:23:02Z
AGENTE: ChatGPT
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 7f7d41ab583fb505322cfe5f658c6426147600f1
HEAD_SHA: "NAO_REVALIDADO: checkout VPS não alterado nesta ação"
BLOB_SHA: "NAO_APLICAVEL: operação de serviço, sem edição de arquivo-fonte"
ARQUIVO: /etc/systemd/system/desktop-commander-remote.service
LINHA: "NAO_APLICAVEL: unit systemd inteira como alvo operacional"
DESCOBERTA: "RDC de terceiros ativo e enabled, PID 717; comando rdc resolve para /usr/local/bin/rdc-manager.sh."
HIPOTESE: "Encerrar e desabilitar apenas a unit identificada preserva a rota SSH e o serviço próprio."
CAUSA: "Decisão humana de desligamento intencional, não falha espontânea."
BASELINE_T0: "Contabo vmi3790535, desktop-commander-remote.service active/running/enabled, MainPID=717."
MENOR_DELTA: "systemctl disable, pedido de stop e SIGKILL restrito à unit; reset-failed após confirmar PID zero e disabled. Nenhuma remoção de arquivos, alteração de credenciais ou desligamento do RDC da Casa."
TESTE: "Conferência da identidade do host e FragmentPath antes da ação; leitura posterior MainPID=0, original PID 717 ausente, inactive/dead/disabled."
RESULTADO_T1: "RDC VPS OFFLINE intencional; inicialização automática desabilitada; Commander próprio centraldark_commandermcp 1/1 e publicador web active."
CONTRAPROVA: "SSH separado pela Casa, PID 31740, exit 0 às 08:23:02 UTC; estado inactive/dead/disabled, MainPID=0. Disponibilidade de réplicas não comprova execução das ferramentas próprias."
EVIDENCIA_SHA256: 4773c338e297ba8e2c59520ab17436b8851608e10c69a4282a6c48ef106d0613
RECIBO: "RDC Casa/SSH PID 34448: disable e stop, SIGKILL reportou erro de processos auxiliares; PID 37604: MainPID=0, original ausente, failed/result=signal; PID 35268: reset-failed e estado correto, erro residual CR no transporte ao final; PID 31740: consulta independente do estado, SSH_EXIT=0. Hash do recibo canônico derivado das leituras reais, abaixo."
STATUS: "OFFLINE_INTENCIONAL_CONFIRMADO / DESATIVADO"
DEPENDENCIAS: "SSH Casa preservado; Commander próprio 1/1 e publicador ativo; nenhuma nova autorização ou mudança de backend, banco ou Caddy."
ULTIMO_PASS: "MainPID=0, inactive/dead, disabled, SSH_EXIT=0."
NEXT_CURSOR: "Manter RDC de terceiros da VPS desligado até nova autorização do CHEFE. Validar as ferramentas do MCP próprio separadamente, sem confundir réplicas com prova funcional."
FIXED_POINT: "SIM para desligamento autorizado desta unit; não declara conclusão das outras missões."
```

**Recibo canônico (SHA-256 acima):**

```json
{"active":"inactive","commander_replicas":"1/1","host":"vmi3790535","main_pid":0,"original_pid_absent":717,"rdc_unit":"desktop-commander-remote.service","ssh_exit":0,"substate":"dead","unit_file_state":"disabled","utc":"2027-01-01T08:23:02Z","web_watcher":"active"}
```

**#OBSERVACOES#:** owner Commander; doc_ref checkpoint/README.md; UTC 2027-01-01T08:23:02Z; escopo RDC de terceiros na Contabo; desligamento intencional comprovado por SSH; arquivos e configuração do produto próprio preservados. Não reativar a unit por rotina de recuperação.


---
## RASTRO !MCCC — Linux: release assinado, comando público e 3/3 provas reais Contabo (01/01/2027)

Este registro atualiza os estados históricos de espera acima: o CHEFE autorizou a publicação após a prova funcional. O menu foi testado em fixture real; a instalação nova em uma máquina de cliente ainda não foi comprovada. Não reinstalar o agente Contabo que já está operando.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-LINUX-SIGNED-RELEASE-PUBLIC-20270101
FINDING_ID: LINUX-INSTALLER-PUBLIC-SIGNED-3OF3
DATA_ISO: "2027-01-01T08:30:18Z"
AGENTE: Jarvis / integração e QA independente
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: b5341fcf40c3ce4cd416222d6575cefc5496cedf
HEAD_SHA: "Release imutável v0.3.8-alpha.0 aponta para 7f7d41ab583fb505322cfe5f658c6426147600f1; fonte do instalador 992a9b332240facec585f15e09081d5fdf9fda58."
BLOB_SHA: 96641854ff2771114ea82976939d48ae6a153547
ARQUIVO: "scripts/remote/install-centraldark-linux.sh; scripts/remote/build-centraldark-linux-release.sh; /etc/caddy/conf.d/commandermcp-web.Caddyfile; /etc/easypanel/traefik/config/centraldark-commandermcp-web.yaml"
LINHA: "Builder integral e rota exata GET/HEAD /install.sh."
DESCOBERTA: "Faltava a cadeia de assinatura de distribuição e a rota pública, embora a fonte e os testes do instalador estivessem aprovados."
HIPOTESE: "Reutilizar o builder original, chave dedicada autorizada, tag exata e roteamento estático existente, preservando o motor ativo e o vínculo."
CAUSA: "Não existia release Linux assinado nem chave de distribuição comprovada; a rota pública retornava HTTP418."
BASELINE_T0: "MAIN fonte 992a9b33, CI remoto aprovado; v0.3.8-alpha.0 ainda inexistente. Caddy e Traefik anteriores SHA256 6e1eba7654129ed6ac1d974f4f9668ac9d10798e28c2475f1ceee3d7b0b91564 e 5e889fd736079e6d6f8e6f79ea1db9e232bf05ad718daa1d2b3bf8b034dc61af. RDC VPS OFFLINE intencional registrado em b5341fcf."
MENOR_DELTA: "Build isolado do commit 7f7d41ab com lockfile, Node24.23 e npm ci offline; gerar assinatura dedicada RSA3072 autorizada, verificar par DER, distribuir somente quatro arquivos públicos; adicionar /install.sh GET/HEAD no owner Caddy/Traefik existente. Sem mudar Worker, DNS, firewall, backend, banco, conta ou sessão."
TESTE: "npm run build PASS, 10/10 testes do instalador em fixture; CI Node22 anterior 123 PASS e 1 skip. Manifesto Linux compilado igual ao pin ativo cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3. Builder original assinou uma vez, checksum e assinatura Verified OK, bash -n aprovado, sem placeholder ou arquivo privado no pacote."
RESULTADO_T1: "Pré-release v0.3.8-alpha.0 publicado, tag no commit 7f7d41ab. GET público do instalador HTTP200 e SHA256 f39c2773f2919489711566680dc030ccd00e6c96ca6e2be4a152f53ebfda451b, HEAD MIME text/x-shellscript; charset=utf-8 e no-store. GitHub GET anônimo 4/4 com SHA256 idênticos. Apenas o Caddy existente recebeu reload de configuração."
CONTRAPROVA: "Contabo pelo MCP próprio em conversa ChatGPT separada: read_file /etc/hostname 08:22:08.139287→08:22:08.328654Z retornou vmi3790535; list_processes 08:22:58.649738→08:22:58.860529Z retornou 459 registros; start_process hostname 08:24:31.793288→08:24:32.041663Z retornou vmi3790535, confirmação local do owner válida. Juiz independente: 3/3 concluídas, Casa24 e Contabo3 grants, fila0/174, reservas0. Rota privada Caddy wrong host404/POST405, público POST418, Admin302, API200, Commander1/1, RDC PID717 ausente. Readback final exit0."
EVIDENCIA_SHA256: 3b61d7d2196205eb379b396250394bfea09eba580314c32b84e3ecee6d4ab4cb
RECIBO: "Tag, quatro SHA256 públicos, duas configurações e recibos Contabo no JSON abaixo. Chave pública DER SHA256 1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f; chave privada não exportada, não publicada e não registrada. Casa checkpoint SHA256 8D5BCA3620744FEAE87AA1E57FD51B0F61CE421703A4E30300A9DE461FEA1118."
STATUS: "RELEASE ASSINADO E ROTA PÚBLICA APROVADOS / CONTABO 3/3 / RDC VPS OFFLINE INTENCIONAL / INSTALAÇÃO NOVA AINDA NÃO HOMOLOGADA"
DEPENDENCIAS: "HTTPS público existente em Caddy/Traefik, GitHub release imutável e pin nativo do motor existente. Cloudflare Pages conserva o site anterior validado (não distribui /install.sh); não prometer esse fallback para o instalador. Sem nova porta pública, novo serviço ou novo vínculo."
ULTIMO_PASS: "Public SHA exato f39c2773…, 4/4 ativos anônimos, 3/3 ferramentas Contabo concluídas e verificadas, Commander1/1. RDC VPS permanece OFFLINE intencional."
NEXT_CURSOR: "O CHEFE tem o comando único público. Instalação limpa de novo cliente e menu no ambiente real são próximos critérios separados; não instalar novamente no Contabo atual, não repetir as 3 provas aprovadas sem mudança, não reativar RDC."
FIXED_POINT: "SIM para publicação assinada, URL e provas MCP Contabo 3/3; PENDENTE para instalação limpa de cliente novo e validação do menu no host real."
```

**Comando entregue ao CHEFE:**

```bash
curl -fsSL https://mcp.centralldark.com/install.sh | bash
```

**Provas:** [release público](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.0), [instalador público](https://mcp.centralldark.com/install.sh), [conta Contabo pelo MCP próprio](https://chatgpt.com/c/6b37370b-fb1c-83e8-aafb-c7cd4bb48263). Bundle 1.267.538 bytes, checksum 112 bytes, assinatura 384 bytes, instalador 28.617 bytes verificados. A rota aponta para `web/.deploy/installers/current` → `v0.3.8-alpha.0` com somente o script público. Roteador limita Host e GET/HEAD. Caddy SHA256 4be14728d184fcf38067ef647f0326b0b1937f5e80c1c816a9a54d1ee680cfe8; Traefik SHA256 937ddd7cddc90ed31f18a5335b008b4b42b7ec4029214d1330215d737de4f0a7. Reversão: retirar apenas a regra Path(/install.sh) e o bloco @installer adicionados, validar os hashes anteriores registrados em BASELINE_T0 e reload nativo do Caddy; manter release, tag, configuração e histórico preservados. Não alterar roteamento API/OAuth, DNS ou serviço RDC.

**Recibo canônico SHA256**:

```json
{"source":"7f7d41ab583fb505322cfe5f658c6426147600f1","installerSource":"992a9b332240facec585f15e09081d5fdf9fda58","tag":"v0.3.8-alpha.0","prerelease":true,"publicKeyDerSha256":"1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f","linuxManifestSha256":"cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3","bundleSha256":"6395cebbd101ba37d0baca07e5eb5e84862dda63fe78ca5a12f87dd73eff3ff3","checksumSha256":"94d2403d9a655dfbfe106c11701317c0dcfc982b463b3c7423be7fca4283968a","signatureSha256":"f4c3b8ebd9251b589568501d19cbebace55e7c62570a5aeeb593e10f2d24d5a1","installerSha256":"f39c2773f2919489711566680dc030ccd00e6c96ca6e2be4a152f53ebfda451b","publicAssets":"4/4","caddy":"4be14728d184fcf38067ef647f0326b0b1937f5e80c1c816a9a54d1ee680cfe8","traefik":"937ddd7cddc90ed31f18a5335b008b4b42b7ec4029214d1330215d737de4f0a7","publicGetHead":200,"publicPost":418,"admin":302,"api":200,"commanderReplicas":"1/1","contaboReceipts":"3/3","rdcVps":"intentional_offline","newRealInstallProven":false,"workerDnsChanged":false,"pagesInstallerFallback":false,"contaboProofs":[{"tool":"read_file","start":"2027-01-01T08:22:08.139287Z","done":"2027-01-01T08:22:08.328654Z","result":"vmi3790535"},{"tool":"list_processes","start":"2027-01-01T08:22:58.649738Z","done":"2027-01-01T08:22:58.860529Z","count":459},{"tool":"start_process","start":"2027-01-01T08:24:31.793288Z","done":"2027-01-01T08:24:32.041663Z","result":"vmi3790535","ownerApproval":true}],"casaGrants":24,"contaboGrants":3,"casaCheckpoint":"8D5BCA3620744FEAE87AA1E57FD51B0F61CE421703A4E30300A9DE461FEA1118"}
```

**#OBSERVACOES#:** site e release comprovados não equivalem a uma instalação nova ou a autorização adicional; manter a distinção. Este commit documental não muda produção.

**Retorno do CHEFE após a publicação:** execução real do comando sem argumentos como root alcançou o instalador, mas foi recusada pelo modo padrão --user. A versão v0.3.8-alpha.0 continua imutável; a correção do menu e da seleção de modo para root será candidata v0.3.8-alpha.1, com nova validação, assinatura e publicação. Não repetir instalação no Contabo atual nem substituir o tag ou os arquivos publicados. A homologação de instalação nova continua pendente.


<!-- CD-SINGLE-ACTIVE-INSTALLATION-20270101 -->
## Decisão CHEFE — instalação ativa única (01/01/2027)

#OBSERVACOES# owner=CentralDark Commander MCP; doc_ref=[contrato do produto](../centraldark/README.md#instalação-ativa-única-e-atualização); escopo=distribuição e integração Agente Remoto/API; data=2027-01-01 UTC (data da decisão). Regra canônica registrada no [Core](https://github.com/ServerVpss/CentralDark/commit/f668366f4ef144cc44e7ed5a917eb6a0fea4a18b). Uma instalação funcional por dispositivo/perfil, atualização da base existente, candidato/rollback temporário, substituição comprovada e faxina autorizada. Não converter identificadores C13.x em instalações permanentes nem confundir número da versão com hash do artefato. A ocorrência de divergência motor C13.5/API C13.8 demonstrou a necessidade de conferir compatibilidade antes de promover o pacote. Este delta documental não modifica runtime, permissão, banco, distribuição nem último PASS; não declara FIXED_POINT da missão. NEXT_CURSOR: aplicar o contrato no owner da atualização vigente, comprovar funcionamento ponta a ponta e concluir limpeza dos alvos autorizados no mesmo checkpoint/RASTRO.
<!-- /CD-SINGLE-ACTIVE-INSTALLATION-20270101 -->


---
## RASTRO !MCCC — Linux alpha.1: menu root, uma instalação ativa e publicação atômica (01/01/2027)

O comando único mantém a mesma URL. A versão anterior está preservada apenas para reversão limitada enquanto falta a confirmação do CHEFE no menu real. O release assinado anterior permanece imutável no GitHub.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-LINUX-ROOT-MENU-ALPHA1-PUBLIC-20270101
FINDING_ID: LINUX-ROOT-SELECTOR-SINGLE-ACTIVE-INSTALL
DATA_ISO: "2027-01-01T08:44:58Z"
AGENTE: Jarvis / integração e QA independente
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: bb37ac012a65a337c8c1a47ae2fc3088d1c36de0
HEAD_SHA: bb37ac012a65a337c8c1a47ae2fc3088d1c36de0
BLOB_SHA: 38c032a5372174f69f24c68181a7056416bc57e6
ARQUIVO: "scripts/remote/install-centraldark-linux.sh; centraldark/test/linux-installer.test.mjs; package.json; package-lock.json; server.json; src/version.ts"
LINHA: "Menu de escolha nativo, proteção de agente concorrente, versão alinhada; build e assinatura pelo builder original."
DESCOBERTA: "O CHEFE executou como root sem argumentos; alpha.0 alcançou o instalador, mas recusou o modo padrão --user."
HIPOTESE: "Apresentar o menu de escolha mediante terminal real, não presumir root e preservar a instalação já vinculada; publicar nova versão sem alterar o release anterior."
CAUSA: "O modo inicial alpha.0 exigia seleção de usuário incompatível com a entrada sem argumentos como root."
BASELINE_T0: "v0.3.8-alpha.0 ativo no ponteiro estático, SHA256 f39c2773f2919489711566680dc030ccd00e6c96ca6e2be4a152f53ebfda451b. Contabo 3/3 provas anteriores, agente existente funcional; RDC VPS OFFLINE intencional. Regras de uma instalação ativa no Core b577d62."
MENOR_DELTA: "Commit bb37ac01 seis arquivos: menu de escolha root explícito, preservar vínculo e recusar mutações que gerem duplicidade entre usuários, alinhar versão 0.3.8-alpha.1. Build isolado do commit exato com npm ci offline, mesma chave de distribuição e pin Linux. Publicar release imutável e substituir somente o symlink current de alpha.0 para alpha.1, no owner estático existente."
TESTE: "Node22 127 PASS e 1 skip de plataforma anterior; QA independente PASS. Build real Node24.23 com lockfile PASS; 14/14 testes do instalador, incluindo root sem TTY/cancelamento sem download, outro usuário ativo preservado, status/check sem mutação, usuário selecionado e escolha root explícita em fixture. Builder Verified OK, bash -n, arquivo assinado e checksum exatos, pacote sem caminho inseguro."
RESULTADO_T1: "v0.3.8-alpha.1 pré-release publicado, tag exato bb37ac01, quatro ativos públicos verificados anonimamente. URL /install.sh SHA256 523c70f23eca7b39ec6e67f380fadab06a09abc602b0ee9d27912e1d254fb940, 36216 bytes. Mesmo pin Linux cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3 e mesma chave pública DER SHA256 1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f, sem rotacionar ou exportar a chave privada."
CONTRAPROVA: "GET público byte-exato, HEAD200 tipo text/x-shellscript; charset=utf-8/no-store, POST418, Admin302, API200, Commander1/1, RDC OFFLINE. Caddy e Traefik sem mudança de arquivo ou reload; alpha.0 anterior preservado com hash original no mesmo owner de distribuição. Nenhuma instalação real efetuada por esta publicação, nenhum novo grant, processo ou serviço root autorizado automaticamente."
EVIDENCIA_SHA256: 182710990183b145936e1ba6910f6bcef8644549e28a084ac72f2e0b6381b062
RECIBO: "JSON abaixo; fonte bb37ac01, test blob ce2bf9262fa9198e6592a66c795247013a9e388a, instalação alpha.1 assinada e 4/4 downloads anônimos. Regra global [Core b577d62] aplicada ao ponteiro de distribuição."
STATUS: "ALPHA.1 PUBLICADO E VERIFICADO / ACEITE HUMANO DO MENU REAL PENDENTE"
DEPENDENCIAS: "Mesma origem Caddy/Traefik, mesma chave de distribuição e pin, backend e instalação Contabo existentes preservados. Pages permanece fallback do site, não do instalador."
ULTIMO_PASS: "14/14 fixture, 4/4 ativos públicos, hash da URL alpha.1, serviços existentes saudáveis e RDC OFFLINE."
NEXT_CURSOR: "Aguardar o CHEFE testar o comando e confirmar o menu. Preservar somente rollback local alpha.0 enquanto necessário; após prova, fazer limpeza dirigida autorizada do artefato inativo, sem apagar versão GitHub imutável, instalação funcional atual ou arquivos alheios. Não instalar automaticamente no host Contabo, não conceder root ou repetir as 3 provas sem mudança."
FIXED_POINT: "SIM para build, assinatura e publicação atômica; PENDENTE para aceite do menu real e limpeza local do rollback após prova."
```

**Comando entregue ao CHEFE:** `curl -fsSL https://mcp.centralldark.com/install.sh | bash`

**Provas:** [fonte](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/bb37ac012a65a337c8c1a47ae2fc3088d1c36de0), [release alpha.1](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.1), [release alpha.0 preservado](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.0), [instalador público](https://mcp.centralldark.com/install.sh), [regra atômica no Core](https://github.com/ServerVpss/CentralDark/commit/b577d62d7d0a1ff2eaf61fabf11cc0b991f4954d).

Distribuição `web/.deploy/installers/current` → `v0.3.8-alpha.1` por troca atômica no mesmo filesystem. Reversão limitada: retornar o symlink current ao diretório alpha.0 comprovado, somente se necessário, preservando os tags GitHub e sem reiniciar o motor. Manter o operador atual; não usar o diretório de rollback como segunda instalação.

**Recibo canônico SHA256**:

```json
{"source":"bb37ac012a65a337c8c1a47ae2fc3088d1c36de0","installerBlob":"38c032a5372174f69f24c68181a7056416bc57e6","installerSourceSha256":"284831b260a80b83adc2359faaa3a08eb06a6f4aa7ed85f5cdb6d5f692570ed8","testBlob":"ce2bf9262fa9198e6592a66c795247013a9e388a","testSha256":"7526555b577fc3aff060ef12354eac6eac0c82889ec892e352a73b39c419d490","tag":"v0.3.8-alpha.1","node22Passed":127,"platformSkip":1,"installerFixture":14,"publicKeyDerSha256":"1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f","motorPin":"cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3","bundle":"aa3c256e67b799620e9c9dbc5e5f3a82b972c938ab2852a9e5cbc219683fced9","checksum":"5da97af7b6151a55c593d6bfd7271771512261c90c00156648319ad967009d43","signature":"acf7bb33e2b4b1f69f32ca8e2112ef81243e6146b5723792e33ea2d36f4b08b2","installer":"523c70f23eca7b39ec6e67f380fadab06a09abc602b0ee9d27912e1d254fb940","installerBytes":36216,"anonAssets":"4/4","prev":"v0.3.8-alpha.0","prevSha256":"f39c2773f2919489711566680dc030ccd00e6c96ca6e2be4a152f53ebfda451b","publicGetHead":200,"publicPost":418,"admin":302,"api":200,"service":"1/1","rdcVps":"intentional_offline","hostInstall":false,"userMenuAcceptance":"pending","routeReload":false,"law":"b577d62d7d0a1ff2eaf61fabf11cc0b991f4954d"}
```

**#OBSERVACOES#:** este commit documental não altera site, runtime, segurança ou estado de instalações.


---
## RASTRO !MCCC — Linux alpha.2: refinamento do menu visual e publicação atômica (01/01/2027)

O CHEFE confirmou que a alpha.1 reconheceu o usuário ubuntu no terminal root e pediu refinamento visual inspirado no menu Experimento-Aranha/RDC, sem reativar o serviço antigo. O aceite visual da alpha.2 no terminal real ainda está pendente.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-LINUX-VISUAL-MENU-ALPHA2-PUBLIC-20270101
FINDING_ID: LINUX-VISUAL-MENU-KEYBOARD-AND-LOCAL-STATE
DATA_ISO: "2027-01-01T09:05:36Z"
AGENTE: Jarvis / integração e QA independente
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: a9da6a76922fe5736ae0a220ade1349944f834d7
HEAD_SHA: a9da6a76922fe5736ae0a220ade1349944f834d7
BLOB_SHA: 0395e6c64dc9aefe63f59f6a0a47640da1d124b4
ARQUIVO: "scripts/remote/install-centraldark-linux.sh; centraldark/test/linux-installer.test.mjs; package.json; package-lock.json; server.json; src/version.ts"
LINHA: "90–275 visual compartilhado; 353–381 menu root; 551–570 menu do usuário; mesmos comandos e guardas de sessão."
DESCOBERTA: "O menu root alpha.1 funcional tinha aparência mais simples que a referência Experimento-Aranha/RDC e o CHEFE solicitou a mesma linguagem visual e nomes claros."
HIPOTESE: "Reutilizar o desenho e movimento ANSI de referência para apresentação, sem transferir o motor ou as ações do RDC. Navegação por teclas e confirmação explícita."
CAUSA: "A diferença observada era visual e de comunicação, não uma falha do motor, pin, vínculo ou escolha de usuário."
BASELINE_T0: "alpha.1 ativa SHA256 523c70f23eca7b39ec6e67f380fadab06a09abc602b0ee9d27912e1d254fb940; CHEFE viu reconhecimento ubuntu. RDC VPS OFFLINE intencional; 3/3 provas Contabo anteriores válidas."
MENOR_DELTA: "Menu visual compartilhado com molduras douradas, brilho e destaque da opção, atualização ANSI diferencial, setas, números, Enter e Escape; fallback estático seguro sem Python, cor ou terminal adequado. Estado local separado de conexão remota não confirmada. Preservar opções nativas, contrato de autorização, serviço e vínculo; seis arquivos de fonte/teste/metadados 0.3.8-alpha.2."
TESTE: "Node22 build e 130 PASS, 1 skip de plataforma anterior, QA independente PASS. Build isolado Node24.23 npm ci offline e 17/17 testes reais de instalador, incluindo navegação por setas e números, retorno ao estado original do terminal, ação somente na confirmação, Escape, usuário concorrente ativo e fallback sem Python sem executar ação ao sair."
RESULTADO_T1: "Pré-release v0.3.8-alpha.2 imutável, tag exato a9da6a76; quatro ativos públicos verificados anonimamente. Builder original assinatura Verified OK, checksum e bash -n aprovados, pin motor Linux cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3 idêntico ao ativo; mesma chave pública DER SHA256 1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f."
CONTRAPROVA: "URL pública /install.sh GET byte-exato SHA256 a6beec19c8cfa58a98d45871d981a5bec4eaf0441e86b71111c5501cf06b8596, 44737 bytes, HEAD200 tipo text/x-shellscript; charset=utf-8/no-store, POST418, Admin302, API200, Commander1/1 e RDC OFFLINE. Configurações Caddy/Traefik mantidas byte-exatas, apenas ponteiro current trocado atomicamente; alpha.1 retida com hash original. Sem instalação, reload, restart, nova permissão ou mudança de serviço."
EVIDENCIA_SHA256: ff1cb62a3a1e37d8c436e535f7dd24e7532b0bb8127ae6613879b349fb7d9075
RECIBO: "JSON abaixo, release a9da6a76, teste blob 1f55f48ee263b6f2c6a736d44bd3855819af0465 e quatro downloads públicos. Chave privada permaneceu no armazenamento protegido, nunca exportada ou publicada."
STATUS: "ALPHA.2 PUBLICADO E VERIFICADO / ACEITE VISUAL DO MENU REAL PENDENTE"
DEPENDENCIAS: "Mesma origem estática Caddy/Traefik e mesmo motor/pin, sem novo executor. Pages fallback mantém o site, não o instalador. Regra Core b577d62: uma instalação ativa, promoção atômica e reversão temporária."
ULTIMO_PASS: "17/17 fixture, 4/4 ativos públicos, URL alpha.2, alpha.1 funcional anterior comprovada, Commander1/1, RDC OFFLINE."
NEXT_CURSOR: "Aguardar o CHEFE confirmar o menu alpha.2 no terminal real. Após aceite e autorização de escopo, liberar apenas cópias inativas locais comprovadas e avaliar retirada do painel legado; não apagar arquivos ainda, não remover tags ou releases GitHub, não tocar na instalação funcional do Contabo."
FIXED_POINT: "SIM para fonte, build, assinatura, publicação e teste visual em fixture; PENDENTE para aceite humano no terminal real e retirada autorizada do painel antigo/rollback local."
```

**UI de referência e rótulos:** o CHEFE pediu o padrão visual do Experimento-Aranha/RDC e a preservação do produto próprio. No [arquivo do menu](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/scripts/remote/install-centraldark-linux.sh#L139), título CENTRALDARK / DESKTOP COMMANDER MCP, ESTADO LOCAL e AÇÕES em dourado. No [menu root](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/scripts/remote/install-centraldark-linux.sh#L353), agente ativo de outro usuário oferece apenas Estado do agente, Verificar configuração, Ajuda e Sair; caso limpo exige escolha expressa do usuário comum ou administrador. No [menu do usuário](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/scripts/remote/install-centraldark-linux.sh#L551), Estado do agente, Verificar configuração, Vincular dispositivo (se ainda não vinculado), Reconectar, Atualizar Commander, Ajuda e Sair. Não declarar remoto conectado por mero estado local.

**Comando entregue ao CHEFE:** `curl -fsSL https://mcp.centralldark.com/install.sh | bash`.

**Provas:** [commit fonte](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/a9da6a76922fe5736ae0a220ade1349944f834d7), [release alpha.2](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.2), [alpha.1 preservada](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.1), [instalador público](https://mcp.centralldark.com/install.sh). Ponteiro `web/.deploy/installers/current` → `v0.3.8-alpha.2`; reversão local limitada para alpha.1 somente se necessária, sem segundo agente. Caddy SHA256 4be14728d184fcf38067ef647f0326b0b1937f5e80c1c816a9a54d1ee680cfe8 e Traefik SHA256 937ddd7cddc90ed31f18a5335b008b4b42b7ec4029214d1330215d737de4f0a7, ambos inalterados. Nenhuma exclusão realizada.

**Recibo canônico SHA256**:

```json
{"source":"a9da6a76922fe5736ae0a220ade1349944f834d7","installerBlob":"0395e6c64dc9aefe63f59f6a0a47640da1d124b4","installerSourceSha256":"88d480488d160c43281034fa9b18f19edabe5bc894ec742024f5f98c9b57273e","testBlob":"1f55f48ee263b6f2c6a736d44bd3855819af0465","testSha256":"6e75be37d15c3eeae6b767b052e01fe6f535a5675c8ed994474c14f400dc5711","tag":"v0.3.8-alpha.2","node22Passed":130,"priorPlatformSkip":1,"installerFixture":17,"publicKeyDerSha256":"1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f","motorPin":"cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3","bundle":"5ae6e3b9d73b16420c2dd29921e1069dd6a343655124601496f40d1c99ed94a9","checksum":"905d0182d68691c377fa968466cb62f7cc7f93b2daf6683351d68c21fc8ffae4","signature":"e3e37ee2f0aad0fff185c2feae685aa5b78cb86c4db64f62195699d5913d6817","installer":"a6beec19c8cfa58a98d45871d981a5bec4eaf0441e86b71111c5501cf06b8596","installerBytes":44737,"anonAssets":"4/4","previousTag":"v0.3.8-alpha.1","previousSha256":"523c70f23eca7b39ec6e67f380fadab06a09abc602b0ee9d27912e1d254fb940","publicGetHead":200,"publicPost":418,"admin":302,"api":200,"service":"1/1","rdcVps":"intentional_offline","hostInstall":false,"userMenuAcceptance":"pending","routeReload":false}
```

**#OBSERVACOES#:** este registro documental não muda produção; ausência de validação humana não é falha do motor, nem autoriza faxina ou novo vínculo.


---
## RASTRO !MCCC — Herança da identidade efetiva e permissões do Commander MCP (01/01/2027)

Contrato do CHEFE: Mapa técnico — Herança de permissões do Commander MCP, 423 linhas, seis etapas. A identidade do executor e do motor deve corresponder à escolha real no pareamento e na instalação. Se usuário comum, não elevar; se root, somente escolha explícita e vínculo legítimo. Não transformar o root do container backend em permissão do computador remoto. Catálogo, concessão e política local continuam distintos.

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: C13-NATIVE-IDENTITY-AND-PERMISSION-PROGRESS-20270101
FINDING_ID: LINUX-PILOT-CATALOG-AND-IDENTITY-BOUNDARY
DATA_ISO: "2027-01-01T09:17:26Z"
AGENTE: Jarvis / integração e QA independente
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 02fae13a456ea13f259d93b33b0ea861e21ead3b
HEAD_SHA: "Bancada privada exata 02fae13a, delta parcial de dois arquivos do instalador; sem commit de código."
BLOB_SHA: 8c95124cf8bfee043e299c58ca8728351c3071fc
ARQUIVO: "scripts/remote/install-centraldark-linux.sh; centraldark/linux-exact-executor.mjs; centraldark/device-session.mjs; src/commander-native-readiness.ts; src/mcp-public-transport.ts; centraldark/test/linux-installer.test.mjs"
LINHA: "Instalador 744–768; executor15–19 e 51–65; readiness48–73; catálogo público94–106; device-session152–168 e 226–241."
DESCOBERTA: "Casa: prova local app PID2196 e motor PID51772 elevados, TokenIsElevated=1, integridade RID12288 e mesmo usuário, sem mudança de token. Contabo atual: executor ubuntu UID1000, três concessões; backend root no container não eleva o executor. A escrita não chegou ao motor pelo catálogo/política do piloto."
HIPOTESE: "Preservar identidade escolhida e processo filho nativo, anunciar somente capacidades e concessões reais, separar autorização de erro do sistema operacional. Evoluir para cinco ferramentas Linux no executor atual, sem novo motor, SQL ou concessão automática."
CAUSA: "Readiness Linux exige conjunto exato3 e prova limitada a24; executor do piloto aceita apenas list_processes, hostname como comando e /etc/hostname como leitura. Transporte público antigo expõe 31 descritores estáticos pela condição mcp.read, e a autoridade exata posterior recusa os não suportados. Linux user unit não tinha NoNewPrivileges; system/root já tinha. Isso não prova incapacidade do OS para criar ou editar sob a identidade autorizada."
BASELINE_T0: "Release oficial Linux v0.3.8-alpha.2, instalador público SHA a6beec19c8cfa58a98d45871d981a5bec4eaf0441e86b71111c5501cf06b8596, pin cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3. Casa24 e Contabo3 concessões previamente verificadas. RDC VPS OFFLINE intencional. Nenhuma nova instalação ou transição root realizada."
MENOR_DELTA: "Candidato de instalador move NoNewPrivileges=true para [Service] comum, preservando User/Group apenas em unidades system/root/system-user; user manager herda UID normal, sem sudo novo. Teste do instalador verifica unidade limpa, atualização, sessão preservada, root explícito e system-user explícito com sudo simulado. Demais escritores ainda congelam os deltas executor/backend separados."
TESTE: "Instalador isolado Bash syntax, 18/18 Node22, build parcial loopback-only, sem falhas/skip, pin anterior exato. Prova local de processo filho UID1000 com NoNewPrivs1 não equivale a teste real systemd Contabo. Juiz PG17.6: SQL original exact-tool-auth e nova prova sintética 24+3→5, preservação de concessões anteriores, negação owner/device/digest/ferramenta/replay/efeito sem aprovação, sem alteração de banco. Backend candidato build/focal8/8/full135 PASS + 1 skip; ainda não integrado."
RESULTADO_T1: "Dois arquivos instalador/teste congelados, hashes exatos abaixo, aplicados somente na bancada. Causa do piloto identificada e contrato seis etapas registrado. Não houve novo release, deploy, vínculo, concessão, alteração de servidor ou restart."
CONTRAPROVA: "SQL sintético não cria concessão real. Executor Contabo real permanece UID1000; root efetivo, criação e edição reais, execução MCP com novas capacidades, revogação real e reinício autorizado ainda PENDENTES. Casa prova local de token elevado preservada, não ampliar autorização pelo token nem declarar prova remota para Windows sem teste."
EVIDENCIA_SHA256: 6a96286815c2ea58b409372803fb1e816a5b8117860cc4c481a492e5ae79f19c
RECIBO: "Installer candidato blob8c95124cf8bfee043e299c58ca8728351c3071fc SHA958089a2e337541c86e06e269a8a11056685ca0286bab87a3bc8cc4f2da4c152; teste SHA df7d844752af451b4cd33d9278f5b9a7d6bca3cda520ec46f9d810048bf66be2. SQL original fixture SHA bfee60cee570efa51245f57b54e71326b888ee4d67056113c44d2a4e8ff8ffaa; cinco ferramentas fixture SHA e70d4459ab8067258015a05e18973230549c267a4591168fc42953a66d57298f e execução SHA660888fe2d565b3e1d96be73e89ecb8a932d17dfc22afec034b287c0fe0775b0. JSON abaixo."
STATUS: "INVESTIGAÇÃO E INSTALADOR PARCIAL APROVADOS EM BANCADA / INTEGRAÇÃO E HOMOLOGAÇÃO REAL PENDENTES"
DEPENDENCIAS: "Executor e política backend ainda candidatos em escopos próprios, integração única após congelamento; SQL existente suficiente no teste, sem concessão automática. Seleção explícita do owner antes de transição root. Release assinado somente depois do gate integral."
ULTIMO_PASS: "18/18 instalador, build Node22, pin original, SQL original + cinco ferramentas isolados. Alpha.2 oficial permanece ativa."
NEXT_CURSOR: "Integrar os deltas exatos de executor e backend após isolamento, conferir manifesto/pin, rodar gate completo, prova de erro e recibo por operação, comparação Windows e Linux. Só então publicar release assinado e realizar transição existente com escolha humana, preservando conta/dispositivo e uma instalação funcional."
FIXED_POINT: "PENDENTE. Nenhuma prova de root Contabo, escrita/edição MCP real ou transição final está concluída."
```

**Seis etapas do contrato e critério real de aceite** (não marcar etapa completa por inferência):

1. Identidade nativa — UID/GID/token do agente e motor = escolha efetiva; instalação de usuário e root, sem concorrência.
2. Executor Linux — leitura, criação, edição e execução chegando ao motor autorizado.
3. Backend e pareamento — catálogo, capacidades anunciadas, concessões e política local coerentes.
4. Erros e recibos — distinguidos autorização, política local, transporte e falha de sistema operacional.
5. Bancada e contraprova — usuário comum/root, revogação, isolamento de contas Primary/Contabo e regressão Windows.
6. Publicação e transição — release assinado, substituição da bancada pelo fluxo autorizado, uma instalação ativa, efeito real e RASTRO selado.

**Fontes da investigação:** [instalador](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/scripts/remote/install-centraldark-linux.sh#L744), [executor Linux](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/centraldark/linux-exact-executor.mjs), [readiness](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/src/commander-native-readiness.ts#L48), [catálogo público](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/a9da6a76922fe5736ae0a220ade1349944f834d7/src/mcp-public-transport.ts#L94), [systemd.exec NoNewPrivileges](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#NoNewPrivileges=). A diretiva protege o processo e filhos contra novos privilégios via execve, não é isolamento universal de serviços IPC.

**Recibo canônico SHA256:**

```json
{"base":"02fae13a456ea13f259d93b33b0ea861e21ead3b","liveLinuxRelease":"0.3.8-alpha.2","liveInstallerSha":"a6beec19c8cfa58a98d45871d981a5bec4eaf0441e86b71111c5501cf06b8596","contractLines":423,"steps":6,"casaProof":{"appPid":2196,"motorPid":51772,"elevated":1,"integrityRid":12288,"sameUser":true,"grants":24},"contaboProof":{"uid":1000,"user":"ubuntu","grants":3,"rootMigration":false},"installer":{"baseBlob":"0395e6c64dc9aefe63f59f6a0a47640da1d124b4","candidateBlob":"8c95124cf8bfee043e299c58ca8728351c3071fc","candidateSha":"958089a2e337541c86e06e269a8a11056685ca0286bab87a3bc8cc4f2da4c152","testSha":"df7d844752af451b4cd33d9278f5b9a7d6bca3cda520ec46f9d810048bf66be2","isolatedPass":18,"manifest":"cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3"},"sqlOriginalFixtureSha":"bfee60cee570efa51245f57b54e71326b888ee4d67056113c44d2a4e8ff8ffaa","sqlFiveFixtureSha":"e70d4459ab8067258015a05e18973230549c267a4591168fc42953a66d57298f","sqlFiveRunSha":"660888fe2d565b3e1d96be73e89ecb8a932d17dfc22afec034b287c0fe0775b0","sqlIsolatedPG":"17.6","backendCandidate":"focal8/8, full135 pass+1 skip; not integrated","nativeCandidate":"pending frozen artifact","productionMutated":false,"realCreateEditMcp":"pending"}
```

**#OBSERVACOES#:** registro incremental de trabalho ainda em andamento. Nenhuma alteração de produção; prova local e fixture não são recibos de execução MCP.

**Frente de erros e recibos (separada):** Reality Judge confirmou candidato V2 isolado PG17.6 para distinguir somente falhas local_policy_rejected e os_permission_denied, SQL SHA256 187bd3185bcff0a3db0e1692a0d9df3212b47217be5a0258add710917be2be83, sem novas tabelas ou concessões. Esta frente permanece separada até contrato nativo/backend de versão compatível e autorização de alteração no banco. Não está integrada, publicada nem aplicada em produção.


## RASTRO — 2027-01-01 — Alpha.3: publicação e instalação Linux root

```yaml
MISSION_ID: CD-COMMANDER-NATIVE-PERMISSIONS-20270101
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: alpha3-publicacao-root-v2
FINDING_ID: native-policy-five-and-os-outcomes
DATA_ISO: 2027-01-01T09:49:41Z
AGENTE: Jarvis / integração / Reality Judge
OWNER: CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 259a38985e14d4a894815862650ad6ec8fdf621a
HEAD_SHA: 259a38985e14d4a894815862650ad6ec8fdf621a
BLOB_SHA: 41957cd4794e084268af5b95b0dede51857baf0f
ARQUIVO: checkpoint/README.md
LINHA: append after previous native permission progress
DESCOBERTA: Linux podia executar com identidade real, mas o perfil anterior anunciava apenas três ferramentas.
HIPOTESE: contrato compatível permite cinco ferramentas sem ampliar autorização automática.
CAUSA: perfil fixo de três ferramentas, executor restrito e ausência de classificação nativa de falhas.
BASELINE_T0: alpha.2; Contabo Ubuntu UID1000, três permissões; Casa 24 permissões.
MENOR_DELTA: 32 arquivos, instalação existente, identidade real, contrato V2 opcional e catálogo compatível.
TESTE: Node22.23.5; 145 testes aprovados e dois pulados, 63/63 web; duas matrizes reais de bancada root e usuário comum 5/5 cada.
RESULTADO_T1: MAIN, pacote assinado, UI, serviço backend e SQL comprovados; nova instalação root ativa.
CONTRAPROVA: Gate V1/V2, 24 permissões Casa e três antigas Contabo preservadas; nenhuma nova permissão automática.
EVIDENCIA_SHA256: f0b0fdea69cd80857565b5afd55253c3dd9fd411448b451db70fc2778cd89743
RECIBO: release v0.3.8-alpha.3, CI 3/3, executor root, ligação oficial nova, autorização local pendente no instante deste registro.
STATUS: PENDENTE_PROVA_MCP_REAL
DEPENDENCIAS: consentimento do proprietário para as cinco ferramentas e chamadas reais na conexão Contabo selecionada.
ULTIMO_PASS: pacote instalado e execução nativa root comprovada; catálogo anuncia cinco ferramentas.
NEXT_CURSOR: confirmar autorização local e testar via MCP Contabo, sem fallback; comparar resultado, preservar Casa e resolver vínculo antigo apenas após aceite.
FIXED_POINT: false
```

### 01–06 — publicação e estado verificado

- Fonte [MAIN exata](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/259a38985e14d4a894815862650ad6ec8fdf621a), árvore 18291973b8ede3edf168897ef387c7730ea54d0a. Manifesto final SHA256 f0b0fdea69cd80857565b5afd55253c3dd9fd411448b451db70fc2778cd89743; lote de 32 arquivos SHA256 0a7dad03491e739589e32ec4cd3b6b91227867855f98d0a2b861c0eeb9261bb3. 851 objetos conferidos antes da assinatura. Gate Node22: 145 aprovados, dois pulados (matriz executada separadamente e plataforma Windows), duas suítes JS focais, 63/63 web, TypeScript e Vite 1648 módulos. Matriz Linux real isolada root UID/GID0 e comum UID/GID1000 com NoNewPrivileges=1: 5/5 cada; leitura, criação, edição, comando id -u, autorização local, repetição recusada e falha de permissão real isolada. Windows mantém catálogo e pins anteriores.
- CI oficial 3/3 verde: [Codespell](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53119831261), [pacote remoto](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53119831447), [pareamento web](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53119831335). O fluxo estável de publicação externo não é utilizado para este pacote preliminar.
- [Release assinada v0.3.8-alpha.3](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.3) sem substituir tag anterior. SHA256 pacote 9aa952dfba96882aa57d6f296081d696cb51c23b0673161dd24502f98c00544c, checksum 3a12403698a9a2413e026925f1a32088ddef17e1863c4078e53e3a1434790fb5, assinatura afe36d30c26d770042760cc8174bf63d098d4c46bc8464c56ef6d5bc6404bc13, instalador 014709508aa47af38373f5cc46dcb7579320b6745574ccb09929cf6a90c49868. Chave pública de distribuição DER SHA256 1c7c910b508e8d9979841c5c6b5d71f4d9919198a812c652f886779403cfca6f; assinatura verificada e quatro arquivos baixados anonimamente com hashes iguais. Nenhuma chave privada copiada ou publicada.
- Instalador público https://mcp.centralldark.com/install.sh GET/HEAD hash igual, text/x-shellscript, no-store; POST 418. Link current em /srv/centraldark/desktop-commander/web/.deploy/installers aponta para v0.3.8-alpha.3 por troca atômica; alpha.2 preservado como reversão limitada. Caddy e Traefik não reiniciados. Histórico Git e releases anteriores preservados.
- Backend centraldark_commandermcp 1/1, imagem sha256:8cd980ed10efd2916ec790e4a3e56c529775720e941af729182a5b451bb90ca0, mesma configuração de origem, rota, segredo referenciado (sem ler valor) e pin Linux cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3. Pin Windows 90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e. Primeiro deploy V2 desativado, drenagem comprovada; API e descoberta públicas 200, rotas privadas sem sessão 401. Fonte e nove arquivos compilados conferidos. Após todos os produtores compatíveis, UI e SQL, V2 ativado exclusivamente no mesmo serviço, sem alteração das outras variáveis. Contraprova da configuração anterior SHA256 40b1f2a5ac2ee2c1815704bbe056f668961289fd57d00d346ed4cd8985b8deaf (normalização da ordem de ambiente), serviço 1/1.
- Migração supabase/migrations/20270101065913_commander_native_receipt_v2.sql SHA256 187bd3185bcff0a3db0e1692a0d9df3212b47217be5a0258add710917be2be83 aplicada uma vez pelo Reality Judge, transação aprovada e confirmada, sem novas tabelas/permissões nem mudanças nas linhas antigas. PG17.6 isolado nove provas independentes. Validação V1 e V2 falhas locais/sistema aprovados, recibos antigos intactos. Casa 24 MD5 1bbb27e14dce40520277c99fb37c71f2; Contabo antigo três MD5 f0a0d4f9709816275427b31d0cb577ae; 31 políticas MD5 71b1890d8eed9b5f05c4c14f5f0b40fd. Fila vazia no corte, 177 chamadas existentes, 163 reservas existentes, três autorizações de conjunto existentes; nenhuma operação duplicada.
- UI publicada pelo observador existente no domínio oficial; versão e62f99dfc4ab146614136fd49340d2a32118011a79d8e9e745192822b54955ce, marcador SHA256 c7932616d74bc56b65f37b25dd77ae4570b9addc12ed4be4668ff12afe26b08d, JS SHA256 b9fb6f6a6c8a339e965e72fd01ecfc1dbad5b814dfe63df2754bb6ba5d1885cd, CSS SHA256 1ae26d18dd2380a9c53f47164fbc5083116c3244eda1afa14eb8e017dc507d11 igual à versão anterior. Rótulos de falha nativa sem marcar sucesso falso. Versão anterior bb05e038 em reversão; uma versão não referenciada arquivada no mesmo volume sem exclusão. Pages alternativo ainda contém versão anterior, primário correto, não declarar equivalência.

### Instalação root e autorização do proprietário

- CHEFE escolheu explicitamente root e publicação/aplicação. Processo antigo Ubuntu encerrado pelo PID exato após fila vazia. Perfil antigo e estado preservados sem copiar credenciais. Nenhuma segunda instância ativa. RDC permanece desligado. Runtime oficial Node22.23.5 previamente verificado, protegido em /opt/centraldark/node, SHA256 binário 2f822d544601dfff107f57d945b649d15c5bf6302595735a6bd9cdc7ee9669bd. Sem download de executor novo.
- Instalador assinado instalado com modo root, pacote /opt/centraldark/desktop-commander/0.3.8-alpha.3. Unidade centraldark-device-agent.service ativa e habilitada; processo 2843859 pai PID1 e motor 2843985 filho, UID/GID0 reais, NoNewPrivileges=1, executável /opt/centraldark/node/bin/node. Proteções nativas preservadas, estado root com modo0600. Confirmação oficial do proprietário concluída na mesma tentativa, novo dispositivo persistente online, canal nativo verificado e perfil linux-native-v2, cinco ferramentas anunciadas: edit_block, list_processes, read_file, start_process, write_file. Zero permissões automáticas no novo vínculo antes do consentimento. Casa24 e três permissões antigas inalteradas na contraprova; identidade antiga sem conexão ativa.
- Reconexão oficial ChatGPT da conta Contabo aberta com dispositivo vmi3790535 novo selecionado. Cinco ferramentas selecionadas pelo fluxo oficial. Pedido real de autorização local registrado, ainda pendente de confirmação pelo proprietário no instante desta redação. Nenhum código, credencial, detalhe de sessão ou endereço privado de retorno foi registrado aqui. Não repetir ou substituir a confirmação exigida. O ChatGPT deve confirmar identidade e execução com a conexão Contabo, nunca Primary ou SSH como substituto de prova.
- **PENDENTE:** chamadas reais de criação/edição/leitura/comando no novo vínculo root, recibos correspondentes, aceite e remoção eventual da instalação antiga apenas após prova e autorização específica. Provas de bancada não são prova de efeito MCP de produção. Nada removido por consequência desta atualização documental.

**Atualização 09:50:25 UTC:** o CHEFE confirmou no terminal a autorização local registrada, válida por 60 segundos e um único uso. Consumo pelo fluxo oficial, cinco permissões efetivas e chamadas MCP ainda aguardam contraprova neste ponto; nenhuma confirmação automatizada.

## RASTRO — 2027-01-01 — prova real Contabo e nova intenção de autorização persistente

```yaml
MISSION_ID: CD-COMMANDER-NATIVE-PERMISSIONS-20270101
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: alpha3-contabo-real-read-and-persistent-intent
FINDING_ID: repeat-local-approval-blocks-authorized-write
DATA_ISO: 2027-01-01T09:56:30Z
AGENTE: Jarvis / Reality Judge / integração
OWNER: CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: c271c5b0109fc5c97e815aab8e00f66403b66fe9
HEAD_SHA: c271c5b0109fc5c97e815aab8e00f66403b66fe9
BLOB_SHA: 40ebe830f5576d5b36c40e5e805499b9732de316
ARQUIVO: checkpoint/README.md
LINHA: append after alpha.3 publication and root installation
DESCOBERTA: cinco permissões efetivas no vínculo root, duas chamadas reais completas, escrita bloqueada por nova confirmação local.
HIPOTESE: manter autorização persistente explícita por dispositivo e ferramenta sem confirmação repetida para o mesmo escopo aprovado, preservar limites e revogação.
CAUSA: exigência de confirmação única por operação de efeito mesmo após autorização local das cinco ferramentas.
BASELINE_T0: alpha.3, root UID0, um agente ativo, Casa 24 e vínculo antigo três preservados.
MENOR_DELTA: investigação e candidato isolado do contrato de autorização persistente, não aplicado.
TESTE: MCP Contabo real leitura, processos e tentativa única de escrita, sem substituir por SSH.
RESULTADO_T1: leitura e processos completos, escrita cancelada antes da execução e arquivo ausente.
CONTRAPROVA: leitura independente do estado da autorização e da ausência do arquivo; nenhum efeito por SSH.
EVIDENCIA_SHA256: 1351f8beca6d5461cbd0eeb459b77f750d2c12c0990638e2f46638f8f6de2f1b
RECIBO: leitura 67845852-8ac0-41d3-be24-1a135b1907a3; processos cc0c51e9-f8f3-4dd7-943f-fb68068d3952; tentativa escrita d069f2ff-35af-45ae-ad44-ab6a1b0d59da.
STATUS: PENDENTE_CORRECAO_E_TESTE_REAL
DEPENDENCIAS: contrato seguro aprovado, integração isolada, testes de escopo, revogação e efeito único, publicação autorizada.
ULTIMO_PASS: cinco permissões efetivas, duas ferramentas MCP reais.
NEXT_CURSOR: corrigir a confirmação redundante dentro da autorização persistente aprovada; provar criação, edição e execução pelo mesmo vínculo Contabo.
FIXED_POINT: false
```

- Contraprova independente: autorização local do conjunto registrada às 09:50:19.153486 UTC; retorno OAuth consumido, sessão válida sem revogação, exatamente cinco permissões ativas e cinco provas nativas no dispositivo root novo. Casa 24 e antigo vínculo Ubuntu três inalterados. Não foram criadas permissões adicionais pela automação.
- MCP selecionado exclusivamente pela conta Contabo: leitura de /etc/hostname retornou vmi3790535; lista retornou 486 processos reais. Recibos identificados no RASTRO acima. Não houve fallback.
- Uma tentativa MCP de criar /var/tmp/centraldark-mcp-root-proof-20270101-259a3898.txt expirou por prazo de confirmação (confirmation_deadline), cancelada antes de ser assumida pelo agente. Contraprova independente por SSH somente leitura retornou ABSENT, sem arquivo ou link simbólico; nenhuma repetição, escrita ou aprovação por SSH. Edição e execução de comando ainda não realizadas nesse novo vínculo.
- Nova intenção do CHEFE: uma autorização explícita e persistente no pareamento/seleção das ferramentas, respeitada nas operações posteriores dentro do mesmo escopo real, evitando repetir confirmação desnecessária. Revogação, identidade, dispositivo, ferramenta, parâmetros, política, prazo, controles locais e recibos seguem como limites verificáveis. Não significa autoridade irrestrita, mudança de usuário, instalação diferente, remoção de controles de segurança ou efeito fora do escopo aprovado. O contrato e suas provas serão reconciliados pelos responsáveis em bancada isolada; nenhuma autorização anterior será ampliada automaticamente.
- A produção alpha.3 e o agente root permanecem ativos nesta atualização documental. Nova publicação só após critérios de aceite aplicáveis. Nenhum dado de sessão, código de autorização ou credencial registrado.


## RASTRO - 2027-01-01 - preservacao da autorizacao continua (handoff DOT)

```yaml
MISSION_ID: CD-COMMANDER-NATIVE-PERMISSIONS-20270101
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: continuous-scoped-candidate-main-preservation
FINDING_ID: dot-limit-source-preservation
DATA_ISO: 2027-01-01T11:02:26+00:00
AGENTE: SOL / integracao por ordem do CHEFE
OWNER: CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 8666f642c0182bb6957e049dfb9c0eb50d7142e1
HEAD_SHA: 8666f642c0182bb6957e049dfb9c0eb50d7142e1
BLOB_SHA: d397c7943a2e073d793728724a66bb6aac1efd29
ARQUIVO: checkpoint/README.md
LINHA: append
DESCOBERTA: candidato integrado de acesso continuo recuperado integralmente na VPS apos limite do DOT.
HIPOTESE: preservar fonte exata e provas permite retomar sem reconstruir nem disputar a frente de novos clientes.
CAUSA: confirmacao repetida em operacoes cobertas pelo acesso persistente; a publicacao anterior ainda nao continha o candidato.
BASELINE_T0: alpha.3 em producao; MAIN 8666f642c0182bb6957e049dfb9c0eb50d7142e1; candidato isolado sem alteracao da instalacao.
MENOR_DELTA: 14 arquivos exatos do candidato e este registro; nenhuma mudanca de ambiente ou permissao real.
TESTE: build Node 22.23.5 aprovado; suite centraldark 150 aprovados, zero falhas, tres pulados; web 63/63; typecheck aprovado.
RESULTADO_T1: candidato integral testado em bancada, pronto para preservacao de fonte; nao comprova deploy nem uso em producao.
CONTRAPROVA: blobs Git dos 14 arquivos conferidos antes/depois dos testes; manifesto da bancada nativa root/comum conferido; migration identica ao arquivo isolado do juiz. Sem teste de efeito em producao nesta etapa.
EVIDENCIA_SHA256: 4882b2f81c4c90e895ebb5723856b926844e5b1823e7b518ababae20d9afa4ac
RECIBO: teste integrado local na VPS, PID do comando RDC 24580, hashes abaixo; leitura GitHub e push nao equivalem a efeito MCP.
STATUS: CANDIDATO_FONTE_PRESERVADO_PRODUCAO_PENDENTE
DEPENDENCIAS: reconciliar frente CIMD/OpenCode nos arquivos compartilhados; executar gates aplicaveis, validar migracao e distribuidor oficial antes de ativacao.
ULTIMO_PASS: fonte integrada compilada; 213 testes aprovados; manifesto nativo isolado registra leitura, escrita, edicao, comando, recusa fora do escopo e revogacao.
NEXT_CURSOR: conferir MAIN publicada e reconciliar a frente CIMD existente, manter selecao explicita do proprietario e limites; validar publicacao e chamadas reais autorizadas.
FIXED_POINT: false
```

O CHEFE autorizou assumir a integracao para preservar o trabalho do DOT na MAIN. O candidato usa escolha explicita de pastas e comandos, preserva o acesso anterior e a revogacao; nao transforma pareamento em permissao irrestrita. A frente OpenCode permanece independente (revisao observada `b9871968c0aa60be88a08232a48189109d67cb00`, branch `feat/oauth-cimd-universal`), com arquivos compartilhados a reconciliar pelo integrador. Nao houve alteracao do banco ativo, reinicio, troca de pacote, mudanca de consentimento ou publicacao de release neste delta.

Candidato de origem: `/tmp/commander-continuous-integrated-8666.osYiCz`. Preservar sem descarte ate o aceite aplicavel. Manifesto nativo separado: SHA256 `8e7ef469565d9396d82d45418e5f6ec546abb19c4e244b9a7e2fc231c38807fc`. Tres testes do lote integrado foram pulados (matrizes de motor dependentes de fixture e teste de plataforma); nao promover esses skips a PASS. Prova isolada do manifesto nao substitui prova real do produto.

| Comprovante | SHA256 |
|---|---|
| build | `ebcac46eb2724b2cbc91bccc2a5013ba66bd51e97b0a02ee001b6db49bb26d36` |
| suite | `3b46dab335d08f5a7843cb3ce008c2882acc1340a707ec645516dce0daf32b14` |
| web-test | `ac3f8ad5af4ebf827f0cdcd03d5cb59658b3e8077c9cd9a35d47b16d6e346dbe` |
| web-typecheck | `b2c6c966f5c6b8bb144f5fca7bf1fcf7d1ca75ac04cb84cb668d6d02216c468d` |

Arquivos preservados (blob Git):

- `centraldark/cli.mjs` - `aed64140eb01f8cbc313d0b8710b4199da3fa546`
- `centraldark/linux-continuous-scope.mjs` - `4ad0a4f9518555a194d6d5d48d10e44ec5b0ca63`
- `centraldark/linux-exact-executor.mjs` - `82ca936ffa9569f5f7e3341c9c42e6a223320c41`
- `centraldark/linux-native-policy-v2.mjs` - `9f1bf7a12217e0bca390f2204b6248d4446a94e6`
- `centraldark/test/commander-linux-native-profile.test.mjs` - `efcb343de63202fde2670dd784271053d13d41d4`
- `centraldark/test/linux-installer.test.mjs` - `510a9c2eee5a9e5070acfe79bacde33b01325bf1`
- `centraldark/test/linux-native-v2.test.mjs` - `c9fca31c0aa91a5665a5ad8ceddc65299fffb6aa`
- `scripts/remote/install-centraldark-linux.sh` - `64271571ff167f499f030a49d29784a5d2bd40d9`
- `src/commander-native-readiness.ts` - `63772e75514174e07d407063c94542f7b0b2603c`
- `src/commander-oauth-consent-html.ts` - `a3459e4e82cd39686ebcb9778e63759aa241cabe`
- `src/commander-remote-tool-policy-preflight.d.mts` - `506699f7543dfc786b0eba72f4f3f900e72880f7`
- `src/commander-remote-tool-policy-preflight.mjs` - `10787ef496c89a8ddf00fd787512897e98f1d4f0`
- `src/commander-resource-oauth.ts` - `49f03c8ab541e0f8beaac8fe352f2e27e261b206`
- `supabase/migrations/20270101095726_commander_persistent_scoped_effect.sql` - `1634917d169050a10b86a8ab9150b9b8f4b5786c`


## RASTRO - 2027-01-01 - CI portavel e separacao de releases alpha

```yaml
MISSION_ID: CD-COMMANDER-NATIVE-PERMISSIONS-20270101
CHECKPOINT_ID: checkpoint/README.md
DELTA_ID: ci-portable-native-fixture-stable-tag-filter
FINDING_ID: package-94-release-alpha-trigger
DATA_ISO: 2027-01-01T11:11:18+00:00
AGENTE: SOL
OWNER: CentralDarkDesktopCommanderMCP
REPO: ServerVpss/CentralDarkDesktopCommanderMCP
BRANCH: main
MAIN_SHA: 63fbfb066dcdfb8d47d24a74fdce41342ec43b76
HEAD_SHA: 63fbfb066dcdfb8d47d24a74fdce41342ec43b76
BLOB_SHA: 7a71c7a35d407387efc325cec6849e2d14be3748
ARQUIVO: centraldark/test/linux-native-v2.test.mjs; .github/workflows/release.yml
LINHA: teste continuous owner scope; push.tags
DESCOBERTA: job 164522297944 no Ubuntu 26.04 falhou no teste 77; releases alpha.2 e alpha.3 foram encaminhadas ao workflow estavel.
HIPOTESE: o fixture id depende do caminho de executavel da distribuicao; o filtro v* inclui pre-releases.
CAUSA: commandRecord recusou o caminho de teste na linha 40; Ubuntu recente usa links para utilitarios uutils. O filtro v* inclui v0.3.8-alpha.N. Confirmar o caminho exato no proximo CI.
BASELINE_T0: pacote 149 aprovados, 1 falha, 3 pulados; build aprovado. Aviso Node 20 nao foi a causa.
MENOR_DELTA: fixture unitario usa caminho real de true, conserva negativas e acrescenta recusa de alias; workflow estavel exclui v*-*; sem mudanca no executor ou na autoridade.
TESTE: teste focal 1/1 na Contabo, incluindo alias recusado; 7/7 casos de filtro de tags.
RESULTADO_T1: candidato testado localmente; CI hospedado da nova revisao pendente.
CONTRAPROVA: alias criado para a bancada recusado; comparacao de argumentos distintos e negativas anteriores mantidas; tags estaveis e test-v continuam elegiveis.
EVIDENCIA_SHA256: 63ed62b3b07a026573510718296f811a6718c1924726f3d11956d2db08e077ec
RECIBO: job 164522297944; RDC PID 40632; blobs f9ac061fc882b0fb6eaab3568620b3b075abde62 e 57082c83d4a06dabe602accdb2355184dfc95c7b.
STATUS: CANDIDATO_CI_TESTADO_LOCALMENTE
DEPENDENCIAS: GitHub Actions da nova MAIN; prova final de producao e integracao CIMD continuam separadas.
ULTIMO_PASS: fixture focal e casos do filtro aprovados localmente.
NEXT_CURSOR: conferir pacote na MAIN, sem repetir releases antigas ou publicar nova versao nesta etapa.
FIXED_POINT: false
```

[CI original](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53129423355/job/164522297944). O teste de motor real e suas condicoes continuam intactos. O caminho nativo de distribuicao assinada permanece inalterado. Nenhuma tag, pacote npm, banco, servico ativo ou permissao real foi alterada. O aviso de runtime Node 20 das Actions permanece fora desta correcao focal.


**Contraprova posterior — 2027-01-01, CI oficial do commit `37227930abd2d9aaee8a05be2649fae02d33b021`:** [CentralDark remote package #95](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53130241700/job/164524868067) e [Codespell #161](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53130241698) concluídos com sucesso. O runner Ubuntu 26.04 confirmou `ID_REALPATH=/usr/lib/cargo/bin/coreutils/id` e `CI_NATIVE_TEST_BINARY=/usr/bin/gnutrue`; teste 77 aprovado, 150 testes aprovados, 0 falhas e 3 pulados. Compilação, ajuda CLI, pacote Linux e assinatura passaram, incluindo rejeição da assinatura após modificar o manifesto de teste. Confirma-se a causa do caminho não canônico sem relaxar a proteção do executor. O filtro de tags permanece validado nos sete casos locais, sem nova publicação de tag para ensaio. STATUS atualizado: CI_APROVADO; último PASS: pacote oficial #95. NEXT_CURSOR: integração das frentes existentes e prova autorizada em produção; FIXED_POINT global permanece false. Esta confirmação complementa o RASTRO de 29 campos acima, sem alterar o recibo histórico de bancada.


## RASTRO — 2027-01-01 — revisão e preservação da integração de clientes MCP

```yaml
MISSION_ID: "CD-COMMANDER-NATIVE-PERMISSIONS-20270101"
CHECKPOINT_ID: "checkpoint/README.md"
DELTA_ID: "preserve-opencode-cimd-and-review-integration"
FINDING_ID: "PR-8-main-cimd-convergence"
DATA_ISO: "2027-01-01T11:21:58Z"
AGENTE: "SOL / integrador por ordem do CHEFE"
OWNER: "CentralDarkDesktopCommanderMCP"
REPO: "ServerVpss/CentralDarkDesktopCommanderMCP"
BRANCH: "main"
MAIN_SHA: "1605754a281d9aafdb79236d81a0b0cb01c4af03"
HEAD_SHA: "c9940f2c13ebb082a1a784f4486615c2219dea71"
BLOB_SHA: "05a4d3f3624e1c881a89505da35b8251ee4ad901"
ARQUIVO: "checkpoint/README.md; PR 8"
LINHA: "append"
DESCOBERTA: "OpenCode publicou nove arquivos na branch existente; PR 8 criada em rascunho e conferida; GitHub informa mergeable=false."
HIPOTESE: "A convergencia exige conservar os deltas de acesso continuo e de clientes externos em tres arquivos compartilhados, alem da ordem das migrations."
CAUSA: "As branches divergem a partir de 8666f642; a migration CIMD verifica a definicao anterior de mcp_commander_toolset_prepare, que a migration de acesso continuo modifica. A aplicacao conjunta precisa de nova prova."
BASELINE_T0: "MAIN 1605754a; pacote oficial #95 verde na revisao 37227930; Contabo alpha.3 no ultimo estado provado; runtime atual nao reconsultado."
MENOR_DELTA: "PR 8 na branch existente e registro de continuidade; sem promover codigo nao reconciliado nem criar branch paralela."
TESTE: "GitHub confirma nove caminhos da PR, HEAD exata, rascunho e mergeable=false. Sem CI integrado ou teste de migration conjunta nesta etapa."
RESULTADO_T1: "Fonte do OpenCode preservada no GitHub; trabalho DOT e teste anterior preservados na MAIN; integracao funcional e deploy pendentes."
CONTRAPROVA: "Releitura de MAIN, checkpoint, PR 8 e lista completa de arquivos pelo conector oficial GitHub."
EVIDENCIA_SHA256: "PENDENTE (sem hash SHA256 de recibo novo; referencias Git imutaveis abaixo)"
RECIBO: "PR 8 / c9940f2c13ebb082a1a784f4486615c2219dea71 / CI 53130241700."
STATUS: "FONTE_PRESERVADA_INTEGRACAO_PENDENTE"
DEPENDENCIAS: "Reconciliar tres arquivos compartilhados; validar migrations juntas, origem segura dos metadados externos, identidade e limites de cada cliente. Acesso remoto VPS bloqueado nesta rodada; nao contornar."
ULTIMO_PASS: "CI oficial #95: 150 aprovados, zero falhas, tres skips; preservacao anterior dos 14 arquivos do DOT."
NEXT_CURSOR: "Integrar PR 8 preservando ambos os deltas; testar a arvore resultante e migrations isoladas; publicar pelo fluxo autorizado e comprovar efeitos reais."
FIXED_POINT: false
```

[PR #8 — integração no ramo existente](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/8) · [Fonte OpenCode](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/c9940f2c13ebb082a1a784f4486615c2219dea71) · [Último CI comprovado](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53130241700).

Arquivos compartilhados a reconciliar: `src/commander-native-readiness.ts`, `src/commander-oauth-consent-html.ts`, `src/commander-resource-oauth.ts`. Preservar perfil Linux v3, escolhas explícitas do proprietário e identidade de cliente. Validar conjuntamente as migrations `20270101095726_commander_persistent_scoped_effect.sql` e `20270101120000_commander_oauth_cimd_clients.sql`; a primeira muda uma função cuja definição anterior é exigida pela segunda. Não remover as verificações de integridade para conseguir uma passagem. Validar destinos e limites da obtenção de metadados de clientes externos antes de ativar o candidato.

Nenhum arquivo local não publicado foi presumido salvo. Nenhum serviço, banco, instalação, credencial, pareamento ou permissão real foi alterado nesta etapa. A publicação da fonte não equivale à ativação em produção.


## RASTRO - 2027-01-01 - integracao do acesso continuo com clientes MCP

```yaml
MISSION_ID: "CD-COMMANDER-NATIVE-PERMISSIONS-20270101"
CHECKPOINT_ID: "checkpoint/README.md"
DELTA_ID: "integrate-continuous-cimd-PR8"
FINDING_ID: "four-conflicts-and-sql-order"
DATA_ISO: "2027-01-01T11:39:51+00:00"
AGENTE: "SOL / integrador autorizado pelo CHEFE"
OWNER: "CentralDarkDesktopCommanderMCP"
REPO: "ServerVpss/CentralDarkDesktopCommanderMCP"
BRANCH: "main"
MAIN_SHA: "28e6963ed3a5008fc7a4136d9ce6eca7cf7b0fb4"
HEAD_SHA: "b9871968c0aa60be88a08232a48189109d67cb00"
BLOB_SHA: "92543c7902d8a3d9f237462ef891668400164e73"
ARQUIVO: "checkpoint/README.md; PR 8"
LINHA: "append"
DESCOBERTA: "Quatro conflitos de codigo reconciliados; CIMD ja ativo no banco; acesso continuo ainda nao aplicado."
HIPOTESE: "As duas alteracoes da funcao prepare comutam e preservam a autoridade anterior."
CAUSA: "Dois deltas independentes ancoravam a mesma definicao anterior. O merge tambem exigia conservar os tipos e testes dos dois perfis."
BASELINE_T0: "MAIN 28e6963e; OpenCode b9871968; prepare ativo 6ad486758a0cf93e1847e81428acca5e; agente root ativo."
MENOR_DELTA: "13 arquivos de integracao, guardas exatas das duas migrations, protecao de leitura externa de metadados e este registro. Sem nova instalacao."
TESTE: "Build aprovado; 153 testes aprovados, zero falhas e tres pulados. Ensaio SQL no banco real com rollback: COMBINED_SQL_EFFECT_POLICY_PASS."
RESULTADO_T1: "Candidato integrado testado; migracao em transacao de ensaio nao deixou alteracao no banco ativo."
CONTRAPROVA: "Prepare original 2ba0ed7e8d53851741c12b5b54f828cc; DOT 054b71bab0bd7ab26cb70099ecefe646; CIMD 6ad486758a0cf93e1847e81428acca5e; combinado 3c300349b0ecdf65cf25a5c0913ea31e em ambas ordens. Acesso fora da pasta recusado."
EVIDENCIA_SHA256: "a533f8f606efcd5e7c45b944037091752640d82d2a78cbbbb0550deb850febc9"
RECIBO: "RDC 42696 build e suite PASS; RDC 51984 SQL ensaio PASS e rollback confirmado; hashes abaixo."
STATUS: "INTEGRACAO_TESTADA_FONTE_PRONTA"
DEPENDENCIAS: "Conferir CI oficial, mecanismo ativo de publicacao, pacote assinado e efeitos reais autorizados antes de concluir."
ULTIMO_PASS: "153 testes, zero falhas, tres skips, compilacao e ensaio SQL aprovados."
NEXT_CURSOR: "Publicar merge na MAIN, confirmar CI e atualizar os componentes existentes pelo fluxo de distribuicao autorizado."
FIXED_POINT: false
```

O merge preserva a selecao explicita de ferramentas e limites pelo proprietario, revogacao e a identidade de cliente. Os dois hashes conhecidos de entrada de prepare sao aceitos; demais guardas permanecem. Leitura dos metadados externos limitada a HTTPS na porta padrao, DNS publico validado e conectado diretamente, sem seguir redirecionamentos e com limite de bytes; retorno ChatGPT original exato preservado. Nenhuma nova permissao, credencial, pareamento, banco ou instalacao foi criada.

| Comprovante | SHA256 |
|---|---|
| secure-build | `b8a296039872d7297c377062006bce3766fff79344ce7ece1b66876754de9f1c` |
| secure-suite | `a533f8f606efcd5e7c45b944037091752640d82d2a78cbbbb0550deb850febc9` |

Ensaio SQL: transacao revertida; leitura posterior confirmou o hash CIMD original e ausencia do helper de acesso continuo. Nao equivale a migracao aplicada. Testes de clientes externos usam fixtures; prova de login real permanece pendente. PR #8: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/8.


## RASTRO - 2027-01-01 - teste CIMD por identidade Linux

```yaml
MISSION_ID: "CD-COMMANDER-NATIVE-PERMISSIONS-20270101"
CHECKPOINT_ID: "checkpoint/README.md"
DELTA_ID: "cimd-native-ci-identity-test"
FINDING_ID: "CI-53133325441-test-78"
DATA_ISO: "2027-01-01T11:52:09.563087+00:00"
AGENTE: "SOL / integrador autorizado"
OWNER: "CentralDarkDesktopCommanderMCP"
REPO: "ServerVpss/CentralDarkDesktopCommanderMCP"
BRANCH: "main"
MAIN_SHA: "e91c755d854209e059526da05648d4277933eb29"
HEAD_SHA: "e91c755d854209e059526da05648d4277933eb29"
BLOB_SHA: "90d4c12b83b69410346206b98a456e6947f9da34"
ARQUIVO: "centraldark/test/linux-native-v2.test.mjs; checkpoint/README.md"
LINHA: "148-166"
DESCOBERTA: "CI test 78 esperava cinco ferramentas; runner nao-root publicou quatro."
HIPOTESE: "Identidade herdada nao-root sem NNP deve excluir start_process."
CAUSA: "Assert fixo de contagem ignorava a politica nativa ja existente."
BASELINE_T0: "Integracao e91c755d; CI 152 pass, 1 fail, 3 skip; runtime anterior preservado."
MENOR_DELTA: "Testar conjunto exato por identidade real, comparar capacidades antes/depois e grant; nenhum codigo de producao alterado."
TESTE: "Root, nonroot e nonroot com NNP: 2/2 em cada ambiente, 6/6."
RESULTADO_T1: "Teste corrigido e aprovado localmente."
CONTRAPROVA: "Linux protege start_process para nao-root sem NNP; grant de cliente externo nao amplia politica."
EVIDENCIA_SHA256: "PENDENTE: recibos RDC 23640 e 19944, sem hash de log novo."
RECIBO: "CI 53133325441 job 164534517721; RDC 23640 e 19944."
STATUS: "CORRECAO_TESTADA_LOCALMENTE"
DEPENDENCIAS: "CI oficial e atualizacao assinada da instalacao existente."
ULTIMO_PASS: "6/6 testes focais root/nonroot/NNP."
NEXT_CURSOR: "Publicar MAIN, confirmar CI, atualizar runtime existente e provar MCP real."
FIXED_POINT: false
```

CI anterior: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53133325441. Nenhuma regra do executor foi modificada.


## RASTRO - 2027-01-01 - alpha.4 assinada em producao Contabo

```yaml
MISSION_ID: "CD-COMMANDER-NATIVE-PERMISSIONS-20270101"
CHECKPOINT_ID: "checkpoint/README.md"
DELTA_ID: "signed-alpha4-contabo-production"
FINDING_ID: "CI-53135870037; deployment and native MCP proof"
DATA_ISO: "2027-01-01T12:17:28.025Z"
AGENTE: "SOL / integrador autorizado"
OWNER: "CentralDarkDesktopCommanderMCP"
REPO: "ServerVpss/CentralDarkDesktopCommanderMCP"
BRANCH: "main"
MAIN_SHA: "c34d39cef1cc7bd494ee4002f7d9c7a37dc2b2eb"
HEAD_SHA: "c34d39cef1cc7bd494ee4002f7d9c7a37dc2b2eb"
BLOB_SHA: "2893edbcb68938ef5eb8eea3d37cd742910fe1c8"
ARQUIVO: "Release v0.3.8-alpha.4; centraldark_commandermcp; centraldark-device-agent.service; web/.deploy/installers/current; checkpoint/README.md"
LINHA: "Publicacao e runtime da versao assinada"
DESCOBERTA: "CI oficial aprovou correcoes CIMD e escopo Linux; produto anterior alpha.3 ainda ativo."
HIPOTESE: "Promover pacote assinado e backend com dependencias existentes, migracao guardada e sessao persistente."
CAUSA: "Publicacao da fonte e CI nao atualizavam automaticamente o agente Linux instalado."
BASELINE_T0: "Agente alpha.3 root/NoNewPrivileges; backend oauth-cimd-tree-3c3b51ef; DB prepare MD5 6ad486758a0cf93e1847e81428acca5e; contagens 10/10/35."
MENOR_DELTA: "Release alpha.4 assinada com chave existente, migracao transacional, substituicao do servico existente e instalador publico por ponteiro atomico. Sem novo vinculo ou grant."
TESTE: "CI 156 total: 153 pass, 0 fail, 3 skip. Backend Alpine 7/7; native Ubuntu 6 pass, 2 skip. Assinatura Verified OK; prova SQL positiva/negativa. MCP Contabo read_file /etc/hostname e list_processes."
RESULTADO_T1: "Backend 1/1 linux-alpha4-c34d39ce, imagem sha256:c589baf334403bc981574f349ce20bb392d3ebf0da65cd2bc5cea3df400e932d. Agente alpha.4 ativo PID 3535881 root NNP=yes; instalador publico HTTP200 SHA256 7f83f41ddc35bfcc323546b5e944ca9dbdc62a1f16feb6243512f14fcc162342. Contagens 10/10/35. Alpha.3 removida: du 256M; apenas alpha.4 instalada."
CONTRAPROVA: "MCP proprio Contabo retornou vmi3790535 e lista contendo PID novo; DB prepare MD5 3c300349b0ecdf65cf25a5c0913ea31e e recusa fora do escopo. Pin cfad559893ee8c82b7e8aa19d19427afa9632c5febfc340ca0967ecc82addaa3 preservado. Patch antigo corresponde a b9871968, ja integrado; rollback assinado alpha.3 verificado. RDC VPS inactive intencional."
EVIDENCIA_SHA256: "Bundle assinado 88886bc0faff13a810de705bfaa8a3266843174f5f979a80b3b09c9986b0a33c"
RECIBO: "CI 53135870037 job 164542452524; release v0.3.8-alpha.4 commit c34d39ce; MCP read cad7bfb2-5075-4250-be5f-0d4f254def46; list 86fbe8ca-b31b-4a7e-8b74-3ec65c192b95; RDC deploy 21216/20460, upgrade 37900, public installer 39664, cleanup 39148."
STATUS: "PRODUCAO_ATUALIZADA_E_LEITURAS_MCP_COMPROVADAS"
DEPENDENCIAS: "Mesma identidade, permissoes, assinatura, servicos e distribuicao; rollback pelo release anterior e imagem anterior. Sem alteracao do RDC."
ULTIMO_PASS: "Alpha.4 em runtime e MCP leitura/listagem reais; instalacao antiga removida apos verificacao."
NEXT_CURSOR: "Atualizacao solicitada concluida. Provas reais de efeitos contínuos e OAuth OpenCode/Hermes ainda nao executadas nesta rodada; dependem de escopos efetivamente autorizados. Nao criar grants automaticamente."
FIXED_POINT: "SIM para atualizacao assinada, runtime e operacoes de leitura verificadas; PENDENTE para aceite integral das capacidades de efeito e clientes OAuth externos."
```

Provas: [CI](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/actions/runs/53135870037), [release assinada](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/tag/v0.3.8-alpha.4), [instalador publico](https://mcp.centralldark.com/install.sh).

#OBSERVACOES#: owner CentralDarkDesktopCommanderMCP; doc_ref checkpoint/README.md; escopo atualizacao assinada Contabo; efeito runtime e leitura/listagem MCP reais; recibos acima. Teste nativo com caminho Ubuntu /usr/bin/true nao se aplica ao Alpine backend; testes separados nos respectivos ambientes. Nenhuma regra de autorizacao relaxada. Mantido o historico GitHub e a possibilidade de reversao sem segunda instalacao ativa.

## RASTRO - 2027-01-02 - Windows native-core-v1

Owner CentralDarkDesktopCommanderMCP. O instalador Windows 0.1.8 SHA256 1724057fe45f143b7f2a9a227cae6b344ffac7090201db512cc8547903f0d162 contem motor com manifesto 8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35 (2711 arquivos). O backend linux-alpha4-c34d39ce fixava 90c10d20bcd14f98ca6bd7c934773b890f0e4e335bbe6d81bc72bd404475953e e rejeitava o perfil atual. A alteracao em src/index.ts e src/commander-native-readiness.ts aceita apenas os perfis conhecidos ate o pin configurado; preserva os perfis anteriores e a rota Linux, limita core a 30 capacidades e 240 provas, rejeita write_pdf no core e nao altera grants, sessoes, aprovacao, revogacao ou validacao de argumentos. O perfil core nao inclui processamento opcional PDF/Word/Excel.
Teste Node 26.15.1: build PASS; 12 testes aprovados, zero falhas, dois skips de execucao fisica Linux. Testes HTTP de catalogo 24/28/31/30; pin desconhecido e PDF no core recusados; compatibilidade anterior preservada. SHA256 log build 4f7af46838de7663347360ef787426b3566bc37df26694114814647d8d01955f; log testes a11a363b71eece316789a69a017bde089e36849d756d1b2624055cf2014bd9a5.
Estado: FONTE_TESTADA. Publicacao, implantacao, novo vinculo legitimo e homologacao de efeitos reais ainda exigem recibos proprios. Nao conceder escopos automaticamente.

## RASTRO - 2027-01-02 - Persistencia EasyPanel

O CHEFE confirmou `PERSISTENCIA_OK` apos salvar a montagem protegida e as tres variaveis do runtime no EasyPanel. O ultimo runtime verificado, commit 0e4a9c0c403efbf8db4a00e2637316164e08b89f, estava ativo, com credencial disponivel, configuracoes preservadas e HTTP 401 sem autenticacao. Este delta exclusivamente documental dispara a contraprova pelo webhook da MAIN. Aceite: nova tarefa ativa, montagem persistente legivel, tres variaveis preservadas e API respondendo; sem alterar codigo, credenciais, permissoes ou instaladores. Estado: CONTRAPROVA_DE_DEPLOY_PENDENTE.

## RASTRO - 2027-01-02 - Commander observability and native queue investigation

MISSION_ID: CD-COMMANDER-OBSERVABILITY-20270102
OWNER: CentralDarkDesktopCommanderMCP
Baseline: production image sha256:daa91c4716feaaa651f520206443e2d64e00180cf5cc4cf6dcb8ea0e9c6cc2ac; source base 7aefd83129768703c7b99240bf6db97cdb2e0c6b. No authorization scope, device identity, installer or service replaced.
Historical evidence: Casa old device 25 completed list_processes, 4 start_process and 1 read_process_output; Contabo 9 completed list_processes and 1 start_process. Current Casa reservation prefixes e4163eaf, 9c5f79b3 and 12c9dff2 cancelled before call_id. Native dispatch and exact historical HTTP status not established. Screenshot at 11:56:33 UTC reported EXACT_QUEUE_HTTP_REJECTED, not an inferred HTTP number.
Applied to Contabo Supabase: 20270102120316_commander_error_logs.sql, 20270102120644_commander_realtime_tool_events.sql, 20270102120720_commander_observation_manifest_names.sql, 20270102121225_commander_tool_attempts.sql. Observed 37 historical error events plus one explicitly attributed operator observation (38 total). Owner-scoped RLS, service-role writes, no new access to private grant policies. Transactional probes verified event publication, persistent request correlation, first-response idempotency, denied unauthenticated reads, and rollback with no test rows retained.
Source delta: commander-observability.ts plus existing native routes, MCP transport and HTTP backend. Record bounded error codes, stage, timestamp, correlation and HTTP status, not raw command, response payload, credentials or arbitrary headers. Preserve auth before database reads, existing execution authority, and async tool response behavior. Anonymous errors are rate-limited and deferred in bounded memory until authenticated activity; local sanitized fallback is not a crash-safe offline outbox.
Client candidate in existing isolated installer workspace: subscribe to commander_tool_event through the existing private channel; deduplicate, isolate owner/device, show request/reservation/receipt/error without fabricating dispatch. Reservation wakes the existing queue consumer. Native logs preserve bounded read_process_output counts and actual HTTP numeric status. Original sources backed up under build/observability-source-backup; installed app not replaced.
Proof: production Node 26.15.1 isolated runtime, build PASS and five suites PASS (commander-observability, commander-c13-exact-http, commander-c13-native-routes, commander-c13-native-readiness, commander-linux-native-profile); no network or credentials in fixture tests. Client UI observation and existing lifecycle privacy regression PASS; TypeScript/Vite production build PASS; existing VS2026 offline Rust builder three targeted tests PASS, process 45776 exit 0. Preauth regression detected and corrected without bypass. No real native call success inferred from fixtures.
STATUS: DATABASE_LIVE; SERVER_SOURCE_TESTED; CLIENT_CANDIDATE_TESTED; RUNTIME_DEPLOYMENT_PENDING.
NEXT_CURSOR: review and merge this exact backend delta through official gates, promote existing backend, reconcile Windows source without overwriting unrelated local changes, build and verify the existing native package, and collect one authenticated read-only tool attempt with real reservation/dispatch/receipt/output plus a real refused attempt. Implement durable offline reporting for edge/local-only failures before claiming complete error coverage. No new grants or parallel executor.

## RASTRO - 2027-01-02 - Persistent native file authorization

Owner CentralDarkDesktopCommanderMCP. Base d2c75013136c1116c03e89dfb83e74627d38e2ea. Existing OAuth consent flow, no additional screen or text; new compatible Windows agent advertises the continuous mode for create_directory, write_file, edit_block and move_file. Existing exact owner/native consent, native guard, policy digest, device/session identity, deadline and revocation remain required. Legacy grants are not converted or updated. No changes to terminal restrictions or Linux policy. Migration 20270102131600_commander_native_file_consent.sql SHA256 0da4019d7fa52f005a3f4cdbbbc100d908b1b8f2069a6fc0a614514ae1b87287 (only trailing newline normalized after tests).
Proof: backend build and native readiness, Linux profile, native route and exact HTTP regression suites passed; Windows native policy tests 15/15; isolated PostgreSQL 17.6 authority/prepare/decide/claim tests 81 cases PASS, approved review process 38448 exit 0. Verified new Windows installer receipt from existing builder, process 35424 exit 0; not installed. No production consent changed by tests.
STATUS: CANDIDATE_TESTED. NEXT_CURSOR: normal PR checks and MAIN webhook deploy; verify live migration and backend; install verified agent and use existing legitimate consent flow, then demonstrate actual file operations and revocation. Do not rebuild the already verified installer by routine. Native source reconciliation and real device acceptance remain pending.
