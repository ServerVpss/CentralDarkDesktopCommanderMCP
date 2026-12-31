# Checkpoint único — DesktopCommanderMCP comercial

> Owner: ServerVpss/CentralDarkDesktopCommanderMCP. Este é o único checkpoint ativo do produto, na raiz do seu repositório Git: `checkpoint/README.md`. O [checkpoint MCP do Core](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/apps/modulos/checkpoint/mcp.md) permanece no lugar e continua responsável pelo MCP interno. Não copiá-lo integralmente nem manter outro checklist ativo do produto.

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