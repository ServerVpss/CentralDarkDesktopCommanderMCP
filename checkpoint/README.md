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
RASTRO: https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3
API_PUBLICA: https://mcp.centralldark.com/api/mcp
MAIN_OBSERVADA_NA_ENTRADA: be95f3395ed9e4418f39d4a45c58ebe040528ec3
ULTIMO_PASS: C08_ROTEAMENTO_E_GATE_AUTH (recibo 7891609117)
NEXT_CURSOR: C09 — consentimento humano e homologação do pareamento autorizado
FIXED_POINT: PENDENTE
```

**Objetivo:** produto comercial independente, usando seu próprio backend e a infraestrutura existente, sem depender da API/Gateway interno do Core e sem expor o catálogo administrativo.

### Roadmap e checklist cumulativo

| Etapa | Estado | Evidência e limite |
| --- | --- | --- |
| C05 — backend próprio | APROVADO no candidato histórico | [Implementação/testes C05-C06](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7889207148): tsc PASS, backend 2/2, Worker 6/6, web typecheck/build PASS. Publicação Git e equivalência com a imagem ainda não comprovadas. |
| C06 — OAuth/PKCE | APROVADO na configuração e testes relatados | [Recibo C06](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7889137206): OAuth Supabase e retorno registrados; sessão humana real ainda pendente. |
| C07 — app existente | APROVADO no escopo interno | [Recibo C07](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7889527138): APP 1/1 e descoberta interna HTTP 200; serviço separado do Core. |
| C08 — HTTPS e gate de autenticação | APROVADO conforme último recibo do executor | [C08 atual](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891609117): descoberta pública JSON 200, controles negativos e início OAuth válidos; portal, Supabase e Gateway antigo preservados. Não equivale a sessão ou ferramenta. |
| C09 — pareamento autorizado | PENDENTE | Aprovação humana explícita, troca OAuth, vínculo de dispositivo, isolamento entre contas e sessão restrita, Realtime/heartbeat e revogação; provar cada resultado no ambiente autorizado. |
| C10 — primeira ferramenta | PENDENTE | Leitura autorizada em dispositivo de teste identificado; comprovar resultado e recibo, negativa de acesso indevido e isolamento. Não importar provas do MCP interno. |
| Publicação e distribuição | PENDENTE | Reconciliar candidato implantado com fonte do fork, gates do próprio produto, instalador, releases e readback. Não considerar deploy ou merge prova de efeito. |

### Descobertas, erros e acertos preservados

- F01 — proposta antiga de absorção integral do MCP geral foi superada pela decisão de 19/12. [Corte documental](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891593411). Não transportar as 164 ferramentas administrativas, quarentenas, catálogo ou roadmap internos do Core.
- F02 — [C08 anterior](https://github.com/ServerVpss/CentralDark/pull/2236#issuecomment-7891461553): APP saudável internamente, origem HTTPS ausente, público 502/405. A porta direta temporária foi removida. Este erro é histórico; o novo recibo abaixo é o último verde, não repetir o diagnóstico sem delta.
- F03 — [C08 atualizado](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/pull/3#issuecomment-7891609117): origem exclusiva e Worker existentes usados pelo executor; descoberta 200 JSON, PKCE ausente e poll desconhecido 400, revoke sem Bearer 401, PKCE S256 válido 200 e redirecionamento para consentimento. Porta direta externa não acessível. Essas evidências são relatos do executor registrados no RASTRO, não medições repetidas nesta edição.
- F04 — fonte do backend implantado não encontrada na MAIN observada no ingresso documental anterior; reconciliar somente o candidato próprio e os arquivos comprovadamente afetados. Preservar alterações locais e distinguir imagem ativa de código publicado.
- F05 — checkpoint interno preservado no Core; nesta entrada a MAIN e o HEAD da PR comercial ainda não tinham `checkpoint/README.md` (404). A Casa confirmou o checkout com origin do fork, nenhuma pasta ou caminho de checkpoint rastreado e 65 alterações locais. Criar uma pasta única no owner separado, sem copiar o arquivo interno inteiro ou sobrescrever o checkout.

### Último PASS e próximo passo

Último PASS técnico registrado: C08 HTTPS e gate de autenticação. C09 depende de consentimento humano legítimo e prova real de sessão, isolamento, presença, revogação e resultado autorizado. Reconciliar a fonte do candidato e os gates do produto antes de promoção. Provas C08 e anteriores são reutilizáveis enquanto o fingerprint material permanecer válido.

**FIXED_POINT=PENDENTE.** Esta migração de continuidade é documental; não altera runtime, credenciais, permissões, DNS, túnel, Worker ou motor. O RASTRO conserva o histórico e os novos recibos no owner comercial; após a conclusão da PR atual, a próxima mudança usa o PR comercial aplicável, sempre referenciando este mesmo checkpoint.
