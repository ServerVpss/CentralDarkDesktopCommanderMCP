# Commander: biblioteca persistente e receitas visuais C13.8 (candidato)

Owner: ServerVpss/CentralDarkDesktopCommanderMCP. Continuidade: [checkpoint](../checkpoint/README.md), missão `CD-CASA-COMMANDER-20261231`. Este documento é uma referência técnica, não outro checkpoint, grant ou motor. As 24 receitas anteriores permanecem em [Commander MCP, referência Core pinada](https://github.com/ServerVpss/CentralDark/blob/a95ed000c2e6684982ee629dc8bcc1ac1498c7c1/CentralDark-Core/.agents/skills/centraldark-operational-method/Skills/segredo-agente-remoto/references/commander-mcp.md). O catálogo autorizado e a disponibilidade são distintos.

## Contrato da biblioteca

Fonte nativa: `src/commander-tool-manifest.json`. O catálogo SQL existente `centraldark_private.commander_tool_policy` recebe apenas metadados de contrato e referências versionadas, com o texto JSON canônico do input nativo verificável pelo `schema_digest` original. Não é fonte de concessão nem registro de readiness. A RPC `public.mcp_commander_tool_library(text,text)` usa a credencial OAuth atual, grants individuais e conjunto aprovado; não exige heartbeat para consulta histórica. Retorna somente as ferramentas autorizadas e estado gravado, não autoriza executar. O backend deve comparar schema/policy com sua fonte, projetar `publicInputSchema` (retirar campos internos), manter o ID da reserva do próprio usuário e revalidar antes de devolver. Não expor argumentos, resultados brutos, erros, identificadores de conta/dispositivo/grant ou valores de credencial.

`last_recorded` é a última reserva exata registrada, inclusive pending/failed/denied. `last_completed` é a última chamada terminal registrada como completed (não é prova independente de efeito físico). Ambos são consultivos e podem estar ausentes. A RPC existente `mcp_commander_tool_result` continua sendo o owner de consulta de um recibo específico. Nenhum lookup reexecuta a operação. A fila `mcp_remote_calls` e reservas persistentes são as fontes de lifecycle; não inventar eventos de transporte que não foram gravados.

## Visual recipes (candidate evidence only)

Todas abaixo exigem grant exato, dispositivo/alvo autorizado e contratos do CUA existente. São receitas candidatas, não prova de execução remota real. Não desativar guard, inventar token, trocar alvo ou repetir efeito incerto.

| Tool | Entrada e receita | Prova/limite |
|---|---|---|
| `list_monitors` | `{}`; enumerar monitores do dispositivo autorizado, usar IDs reais retornados. | Leitura; conferir contagem real, geometria e primary. Não capturar conteúdo. |
| `list_windows` | `display_id` retornado pelo inventário; listar janelas restritas ao display. | Leitura; token curto de janela, identidade/intervalo vigente. |
| `get_window_state` | `window_token` válido; consultar estado e snapshot do alvo. | Leitura; estado/snapshot atual, elementos limitados. Não confundir snapshot com efeito. |
| `capture_window` | `window_token` válido; capturar exclusivamente a janela autorizada. | Leitura visual; PNG limitado, sem imagem de desktop inteiro. Não gravar conteúdo sensível no log. |
| `set_halo_state` | `window_token`, `state` (working/idle); sinalização nativa virtual. | Escrita restrita; consentimento persistente específico versionado, claim exato; verificar estado e retornar idle ao fim. Não mover foco. |
| `move_agent_cursor` | `window_token`, `x`, `y`; coordenadas do alvo dentro da geometria válida. | Escrita restrita; cursor virtual, não físico; consentimento persistente específico, claim exato, posição verificada. Sem click. |
| `interact_with_window` | `window_token`, `element_index`, `snapshot_id`, `action` e `value` quando exigido; alvo e snapshot atuais. | Escrita; confirmação humana aplicável, click ou set_value estritos, verificação do efeito; sem clique/retry quando resultado incerto. |

## Fluxo de referência

Representação do [desenho já registrado no checkpoint](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/blob/151b004e89fdeb20080cc94fd3bc854370c35b1c/checkpoint/README.md#L587-L600); não introduz outro executor.

```mermaid
flowchart TD
    A[OAuth e grant exatos] --> B[Reserva assinada]
    B --> C[Preflight e decisão nativa]
    C --> D[Claim único]
    D --> E[Motor existente]
    E --> F[Recibo terminal]
    F --> G[Consulta histórica autorizada]
    B --> G
    H[Catálogo e receita versionados] --> G
```

O ramo de consulta apenas lê o último estado persistido, sem chamar o motor nem concluir efeito. Estados ainda não comprovados no dispositivo permanece pendentes.
