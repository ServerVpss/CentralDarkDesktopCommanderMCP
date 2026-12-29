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
ULTIMO_PASS: SOURCE_C06_RECUPERADA_4_4; BUILD_ISOLADO_PASS; PAIRING_ONLY_HTTP_404
NEXT_CURSOR: Provar C09 com OAuth real, identidade humana verificada e vínculo do dispositivo; depois C10 com tools/list e uma tools/call somente leitura via ChatGPT comum em /api/mcp. Preservar pairingOnly até a prova; sem deploy.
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


### Delta — ChatGPT em conversa comum como cliente do Commander MCP — 2026-12-29 UTC

```yaml
MISSION_ID: CD-PRODUCT-BOUNDARY-20261219
DELTA_ID: CHATGPT-NATIVE-MCP-CLIENT-20261229
OWNER: ServerVpss/CentralDarkDesktopCommanderMCP
DOC_REF: checkpoint/README.md
RASTRO: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/5
BASE_MAIN: c1443d2430987ac479a31ff731f2bc0e2992211d
STATUS: DIRECAO_REGISTRADA; IMPLEMENTACAO_NAO_COMPROVADA
FIXED_POINT: PENDENTE
```

**Decisão de produto:** oferecer o CentralDark Desktop Commander como ferramenta MCP utilizável numa conversa comum do ChatGPT, sem exigir Codex e sem depender do OpenBot. O ChatGPT será o cliente MCP; o Commander continuará sendo o produto executor. Esta é uma direção de integração do mesmo produto, não um segundo Commander, agente, motor, Gateway ou serviço.

**Fluxo-alvo, ainda não homologado:**

```text
ChatGPT — conversa comum / cliente MCP
  -> conexão MCP personalizada + OAuth
  -> https://mcp.centralldark.com/api/mcp
  -> backend comercial: identidade humana verificada, sessão, consentimento e política
  -> despacho correlacionado para o dispositivo pareado
  -> Casa / SEGREDO: cliente remoto existente
  -> motor Desktop Commander existente por MCP STDIO
  -> resultado e recibo da mesma chamada retornam ao ChatGPT
```

**Reuso obrigatório:** preservar o motor MCP local e o cliente remoto existentes. Reconciliar o caminho real de despacho/retorno e o armazenamento de recibos já presente antes de alterar qualquer componente. Não duplicar catálogo, fila, sessão, motor, instalador ou serviço. A Casa mantém a execução local, sob a conta e os limites do usuário; não abrir porta pública na Casa. O endpoint HTTPS do produto é a entrada remota.

**Fronteiras de identidade e autorização:**

- A identidade OAuth do usuário que conecta o ChatGPT precisa chegar ao backend comercial como identidade verificável. Validar emissor, audiência, assinatura, expiração, usuário e sessão; não tratar uma credencial de serviço como se fosse a identidade humana do CHEFE.
- Vincular a identidade autenticada à conta CentralDark, ao dispositivo pareado e ao consentimento vigente. Verificar a autorização novamente em cada `tools/call`.
- `tools/list` deve expor somente as ferramentas permitidas para aquela identidade/dispositivo. Não cadastrar cada ferramenta manualmente num catálogo paralelo e não criar `allow-all`.
- Manter aprovação explícita para escrita, terminal e operações sensíveis. A primeira prova externa deve usar somente leitura.
- Preservar idempotência por chamada: perda de resposta ou retry deve recuperar o mesmo recibo/resultado, sem executar a ferramenta duas vezes.

**Estado comprovado na MAIN desta entrada:**

- `centraldark/README.md` define este fork como owner independente do produto comercial e aponta `https://mcp.centralldark.com/api/mcp` como endpoint público pretendido. Não encaminhar chamadas comerciais ao Gateway interno do Core.
- `centraldark/device-session.mjs` contém o adaptador de cliente MCP local por STDIO e a chamada `callTool`. A presença desse código não prova despacho remoto ponta a ponta.
- `src/remote-http-backend.ts` ainda anuncia `pairingOnly: true` em `/api/mcp-info` e implementa rotas de pareamento/revogação; não implementa o transporte MCP de ferramentas em `/api/mcp`. O teste registrado no checkpoint confirma `/api/mcp` HTTP 404.
- `centraldark/remote-config.mjs` exige `pairingOnly === true`; cliente e backend continuam no modo de pareamento, não no modo MCP remoto completo.
- C09 (pareamento, identidade e sessão reais) e C10 (primeira ferramenta autorizada) continuam PENDENTES. A documentação genérica upstream que menciona ChatGPT não prova integração deste fork.
- As capturas do OpenBot/Jarvis são referência de experiência de uso — ferramenta chamada dentro da conversa e retorno no mesmo chat —, não evidência de que o ChatGPT já esteja conectado ao CentralDark Commander.

**Menor caminho de validação, sem promover produção:**

1. Reconciliar os contratos atuais do cliente, backend, sessão e recibo. Reutilizar os owners e mecanismos existentes; não reconstruir o motor.
2. Implementar em bancada isolada o transporte MCP real em `/api/mcp`, com autenticação OAuth do usuário e autorização por identidade/sessão/dispositivo. Manter `pairingOnly` ativo na origem até os gates passarem.
3. Comprovar `initialize` e `tools/list` a partir de um cliente MCP compatível, retornando apenas ferramentas autorizadas.
4. Conectar uma conversa comum do ChatGPT ao endpoint e executar uma única ferramenta de leitura no dispositivo de teste SEGREDO. Conferir o efeito local, o `call_id`, o recibo e o resultado recebido na mesma conversa.
5. Fazer contraprovas de identidade ausente, inválida, expirada, revogada, conta/dispositivo divergente, ferramenta não autorizada, retry e chamadas simultâneas. Recusas devem produzir zero execução; retries devem recuperar o mesmo resultado sem duplicação.
6. Só depois avaliar expansão para escrita e terminal, sempre com aprovação nativa por operação. Publicação, deploy, restart e ativação em produção continuam fora deste delta e exigem os gates e a autorização próprios.

**Critério de aceite:** uma chamada de leitura originada numa conversa comum do ChatGPT percorre o endpoint HTTPS do produto, chega ao dispositivo pareado pelo cliente existente, executa uma única vez no motor local e devolve resultado correlacionado ao mesmo chat; as contraprovas de identidade, autorização, revogação e duplicação passam. Até lá, classificar como PLANEJADO/EM BANCADA, nunca como integrado ou concluído.

**Limites desta atualização:** somente documentação no checkpoint canônico. Nenhum código, credencial, conta, permissão, banco, dispositivo, endpoint, túnel, serviço, container, deploy ou produção foi alterado.
