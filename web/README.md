# CentralDark · MCP — login e pareamento

Aplicação React isolada para a interface de conexão; não é o servidor MCP nem um painel administrativo. Porta a UI existente do CentralDark (login, Google, recuperação, retorno OAuth, consentimento e confirmação humana). Não transporta o Core, o motor local, credenciais, stores ou o dashboard. Preserva a API de autorização em https://mcp.centralldark.com/authorize.

> **Corte vigente — CD-PRODUCT-BOUNDARY-20261219:** o site, a API e o pareamento pertencem ao DesktopCommanderMCP comercial, neste fork. Consultar [checkpoint único do produto](../checkpoint/README.md). A API pública pretendida é `https://mcp.centralldark.com/api/mcp`; não reutilizar `api.centralldark.com` nem o Gateway interno Core/Hermes. As referências Core #2191 e aos commits Core abaixo são proveniência histórica, não destino de escrita ou autorização para compartilhar catálogos/sessões. Supabase compartilhado somente com isolamento comprovado. O último recibo C08 comprova roteamento e gate de autenticação; não comprova sessão autenticada ou ferramenta. Consultar o checkpoint para o estado vigente.

## Desenvolvimento e publicação

> **Política vigente do produto CentralDark (01/01/2027):** desenvolver e implantar melhorias incrementais no site real em uso, imediatamente após a validação pertinente, usando o publicador e a origem existentes. Não exigir uma pausa artificial ou homologação permanente. Reiniciar apenas componentes afetados quando necessário; indisponibilidade breve é aceitável nesta fase, com conferência do efeito no site real. Novas publicações seguem versões numéricas sem sufixos de pré-lançamento. Preservar identidade, dados, proteções, assinatura quando aplicável e reversão. Ver [regra do produto](../centraldark/README.md#produção-incremental-em-tempo-real) e [checkpoint](../checkpoint/README.md); relatos anteriores são históricos.

Node >=22.12; `npm install`, `npm test`, `npm run build` dentro de `web/`. Cloudflare Pages: diretório raiz `web`, comando `npm run build`, saída `dist`. Configure apenas VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY do projeto autorizado existente; jamais service_role ou sb_secret_. Sem configuração, a UI fica explicitamente indisponível. A sessão do novo domínio é própria; não se copiam tokens de admin.centralldark.com. Não configure credenciais reais em previews públicos não aprovados.

## Proveniência e limites

Fonte: https://github.com/ServerVpss/CentralDark/tree/main/CentralDark-Core/apps/instinto-superior/src
- routes/auth.tsx: 90fe66cc0f63782769551e478236acfc55ecc9f4
- routes/mcp-autorizar.tsx: 79c3b42f45c735917fb9e2e854a8a7c4f0ff08d1
- routes/auth.callback.tsx: e517ed849dc3363f93c94daebfaaa281cd51d625
- routes/reset-password.tsx: 8c664f926ed7434fc48d174d7c09acac0dbff545
- components/ui/button.tsx: bc3bc9f6bbefc3155d1f4d053ff58f9b8662edbe
- components/ui/input.tsx: 7db524115c08e80b10d5282d1bb504b06b238d17
- lib/utils.ts: a5ef193506d07d0459fec4f187af08283094d7c8
- styles.css: c1efb3e7453bc6235ba44a406410db6884ab71e6

Estado da integração: o domínio MCP e a API de autorização existentes estão publicados; o OAuth por conta usa Supabase Auth e os papéis vigentes. O pareamento temporário Desktop foi comprovado. Ainda faltam autenticação real de cada cliente MCP, renovação persistente e execução remota multicliente. Nunca promover token administrativo a token de dispositivo, nem considerar um HTTP 200 prova da conexão.

## Origem de autenticação CentralDark

A interface aceita somente a origem Supabase `https://supabase.centralldark.com` e uma chave pública. A chave deve ser injetada pelo ambiente da publicação. Não copie sessões do cockpit para o dispositivo. O backend ainda deve implementar e testar o protocolo de pareamento e o isolamento das sessões antes de liberar execução remota.

A página do fork preenche o código exibido pelo NPX a partir de um fragmento local restrito ao pedido Bridge válido, remove o fragmento da barra de endereço e pede conferência com o terminal e clique explícito. O retorno após login conserva esse pedido na sessão da aba e o consome uma vez. A digitação continua disponível como fallback. Ignora sucesso e código recebidos por query; só exibe confirmação após resposta de sucesso do backend. Nenhum segredo de posse ou token é levado ao navegador pelo NPX. Backend de pareamento: PR https://github.com/ServerVpss/CentralDark/pull/2191. A publicação e o pareamento temporário NPX foram comprovados em 28/11/2026.

## Login no domínio MCP

A landing em / permanece independente; /auth usa e-mail/senha, cadastro e recuperação existentes. A preferência opcional Lembrar meu e-mail guarda somente o endereço, nunca a senha. A sessão mantém a política do cliente Supabase. O retorno de autenticação consome uma única vez o caminho de consentimento permitido. O botão Google consulta as configurações públicas e fica indisponível enquanto o provedor não estiver habilitado. A validação TypeScript roda antes do build. Para confirmação por e-mail, OAuth e recuperação, conferir os retornos exatos https://mcp.centralldark.com/auth/callback e https://mcp.centralldark.com/reset-password no Supabase. Não alterar Site URL do projeto compartilhado nem conceder papel administrativo ao criar conta.

## Conclusão OAuth local (28/11/2026)

A mesma tela de consentimento acompanha o retorno loopback do cliente MCP. Após consentimento explícito, o código é entregue somente ao callback registrado, em uma janela de retorno aberta pelo gesto do usuário; se o navegador bloquear a janela, existe a opção Concluir no aplicativo. O endereço do callback não é trocado pelo domínio da CentralDark. A tela original mostra Permissão concedida e consulta o recibo temporário da conta no mesmo `POST /authorize`. Só mostra Autenticado com sucesso depois da emissão do token OAuth pelo servidor; se não houver confirmação no prazo, pede iniciar outra conexão no aplicativo. Nenhum token ou código aparece no texto da página ou é persistido pelo componente. O recibo não autentica chamadas MCP, expira e exige a mesma conta/sessão/papel. Clientes HTTPS externos mantêm o redirecionamento registrado normal.

Backend: [Core e99a9b4](https://github.com/ServerVpss/CentralDark/commit/e99a9b4c422e1bc88c46dcd4eebe57dfe6235030). Testes web 9/9, typecheck e build aprovados. Testes backend em contêiner isolado 18/18, incluindo isolamento do recibo e PKCE negativo. Autenticação real pelo Codex/ChatGPT, persistência de sessão e execução de ferramenta continuam dependentes de provas próprias. Não há mudança no ZIP, no NPX, na identidade do plugin ou no endpoint /api/mcp.


### Retorno OAuth contextual
- Preservar o redirect OAuth exatamente registrado; o cliente web recebe o callback HTTPS diretamente, antes de declarar sucesso (a troca de código acontece no cliente).
- Loopback: acompanhar recibo autenticado, guardar a referência de toda janela criada inclusive na alternativa manual, fechar somente após emissão da sessão e repetir a tentativa de fechamento após três segundos. Se o navegador bloquear a janela, a alternativa manual utiliza a mesma URL registrada nesta aba.
- CIMD oficial do Codex é comum ao terminal e ao desktop. Não inferir o aplicativo de origem pelo Windows. Depois da confirmação, o botão opcional usa o deep link documentado `codex://settings` para abrir o aplicativo ChatGPT; não representa retorno à conversa original e não recebe código, token ou state. A tela também oferece tentativa manual de fechamento/retorno. Clientes desconhecidos não ganham deep link.
- O navegador controla o fechamento e a confirmação de abertura de aplicativos. Nenhuma configuração de isolamento é desativada.


### Retorno local em segundo plano
- Codex (CIMD oficial, loopback numérico, porta e caminho /callback exatos): primeiro tenta GET sem navegação, sem cookies, bearer, referrer nem redirects. CSP permite somente os dois hosts numéricos loopback no connect-src; não habilita IPs de LAN, não desativa proteção do navegador.
- A resposta opaca nunca comprova autenticação. O recibo anterior continua sendo a única prova. Em caso de bloqueio, alternativa manual só após consentimento ainda pending e tentativa encerrada; nunca repetir código automaticamente.
- Após confirmação, tenta abrir `codex://settings` uma vez, 3 segundos depois. O consentimento mostra a preferência de retorno (desmarcável para CLI). Chrome pode exigir ação direta; botão alternativo permanece. Tenta fechar a aba somente após ficar oculta ou por ação manual, sem alegar prova de aceite do protocolo.
- HTTPS externo e pareamento mantêm navegação original. Não distingue edição estável/Beta por CIMD; a associação de protocolo é do sistema operacional. Acesso loopback depende da permissão do navegador, não é forçado. Prova em navegador real obrigatória antes de declarar FIXED_POINT.


## Minha conta — preview local (2026-12-02)

Rota /conta, com Dispositivos, Uso, Planos e cobrança, Configurações e Central de ajuda.
Reutiliza o cliente Supabase e verifica a sessão com getUser; preserva o retorno OAuth quando existe solicitação de pareamento.
Sem alterações em serviços, RLS, dados, autenticação do servidor ou planos comerciais.
As consultas de dispositivos, consumo e cobrança permanecem pendentes; nenhum valor fictício apresentado.
Marcas SVG: public/icons/clients/SOURCES.md. Carregamento local, sem novas dependências.
Arquivos: src/routes/account.tsx, src/routes/landing.tsx, src/main.tsx, src/lib/return-to.ts e src/styles.css.
Preview local na Forja 5175, aguardando aprovação antes da reconciliação com main.

Publicacao aprovada pelo usuario em 2026-12-03T00:03:49.288Z.
Base testada: 64e0556f6f6e064933de203357547b39a422815d. Base de publicacao: 64e0556f6f6e064933de203357547b39a422815d.
Prova: TypeScript PASS; 16/16 testes de login e retorno OAuth PASS; Vite PASS em staging isolado; cinco SVGs presentes no build e HTTP 200 na Forja 5175. Sessao autenticada e painel conferidos no navegador local antes da publicacao.
CODE_REF: src/routes/account.tsx, src/routes/landing.tsx, src/main.tsx, src/lib/return-to.ts, src/styles.css, public/icons/clients.
NEXT_CURSOR: integrar dados reais da conta ao catalogo existente (dispositivos, uso e cobranca), mantendo escopos e autorizacao server-side. Deploy publico e sincronizacao completa da Casa nao executados neste delta.


### Administração MCP — 18/12/2026
A rota /conta#administracao reutiliza a sessão atual e consulta o papel admin da própria conta em user_roles sob RLS. A área fica oculta para papéis não comprovados; a ponte /admin/provider aplica autorização novamente no servidor. Exibe apenas catálogo e estado das credenciais, sem mutações ou valores secretos. A administração global permanece no Harness OS. A origem Auth e a configuração de produção não mudam neste delta. Prova na Casa: typecheck exit 0 e 16/16 testes existentes. A consulta autenticada no endpoint e o aceite visual exigem readback; não se presume deploy pelo commit.

### MCP-ADMIN-PARITY-01 — candidato (18/12/2026)
Mesmo portal e sessão. Lista e revogação de dispositivos usam o registro já existente, com identidade obtida por verifySupabaseAccount e escopo owner_user_id; nunca importam registros do Desktop Commander externo. Dispositivo sem heartbeat válido, inclusive pareamento desktop-only, aparece UNKNOWN. Reconectar orienta novo pareamento, sem revogar automaticamente. A leitura de provedores usa a ponte existente em /admin/provider/read, que recusa provider_mutate. Diagnóstico distingue HTTP, sessão, timeout, rede e resposta inválida. Cotas/consumo não homologados ficam UNKNOWN. Sem mudança de Supabase ou .env.
Publicação e restart não autorizados neste delta. Para homologação, gerar dist pelo builder existente e autorizar os três caminhos exatos no Worker já existente e no Traefik: /admin/provider/read POST/OPTIONS; /device/account/devices GET/OPTIONS; /device/account/devices/revoke POST/OPTIONS. Não expor rotas administrativas legadas. Testes e readback real precisam ser registrados antes de declarar PASS. Fonte visual: portal Desktop Commander aberto na Casa (lista de dispositivos, revogação, reconexão, uso e menu); as telas internas de settings/usage/billing ainda não foram inspecionadas integralmente. NEXT_CURSOR: validar candidato, autorizar publicação, verificar HTTP 401 sem sessão e dados próprios autenticados.
Publicação direta na MAIN autorizada pelo CHEFE; nenhuma nova branch. Restart restrito ao serviço existente, conforme fluxo de publicação. Para homologação, gerar dist pelo builder existente e autorizar os três caminhos exatos no Worker já existente e no Traefik: /admin/provider/read POST/OPTIONS; /device/account/devices GET/OPTIONS; /device/account/devices/revoke POST/OPTIONS. Não expor rotas administrativas legadas. Testes e readback real precisam ser registrados antes de declarar PASS. Fonte visual: portal Desktop Commander aberto na Casa (lista de dispositivos, revogação, reconexão, uso e menu); as telas internas de settings/usage/billing ainda não foram inspecionadas integralmente. NEXT_CURSOR: validar candidato, autorizar publicação, verificar HTTP 401 sem sessão e dados próprios autenticados.

**Recibo de integração:** TypeScript exit 0; portal 16/16, dispositivos 12/12, Worker 11/11, total 39/39 (Casa, candidato b50b9ce). Os três módulos de runtime foram compilados com o TypeScript existente (ES2022, ESNext, source maps), syntax check exit 0; artefatos dist e mapas incluídos no mesmo delta. Aceite do domínio, autenticação real, leitura por conta e consumo continuam dependentes de readback de produção. Nenhuma operação real de revogação executada.


---

## Text Shimmer — brilho nas letras

**Decisão do CHEFE — 01/01/2027:** cristalizar a demonstração original aprovada no chat como receita visual reutilizável no Design System CentralDark e no fork comercial CentralDark Desktop Commander MCP. Os pedidos “brilho nas letras”, “efeito que brilha”, “brilho do nosso Design System”, “brilho nas letras do Remote/Commander” e `TextShimmer` devem recuperar esta receita, sem reinventar o efeito.

**Nome técnico:** CSS Text Shimmer Effect — Animated Linear Gradient + Background Clip Text + Keyframe Animation. Brilho estreito que atravessa apenas os glifos, sem animar o fundo do card, sem deslocar o layout e sem bibliotecas ou JavaScript para a animação. A origem é o exemplo CSS produzido e aprovado nesta conversa, não o código interno do ChatGPT.

### Fixture original de referência (não modificar os valores)

```html
<div class="demo">
  <div class="shimmer">Estou pensando...</div>
  <div class="shimmer delay">Analisando as informações...</div>
  <div class="shimmer delay2">Preparando a resposta...</div>
</div>
```

```css
.demo{padding:24px 18px;display:flex;flex-direction:column;gap:20px;font-family:system-ui,sans-serif;--base:#85858d;--shine:#25252b}
.shimmer{font-size:17px;font-weight:500;width:max-content;max-width:100%;color:var(--base);background:linear-gradient(105deg,var(--base) 38%,var(--shine) 49%,var(--base) 60%);background-size:250% 100%;background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:transparent;animation:shimmer 2.6s linear infinite}
.delay{animation-delay:.25s}.delay2{animation-delay:.5s}
@keyframes shimmer{from{background-position:150% 0}to{background-position:-100% 0}}
@media(prefers-color-scheme:dark){.demo{--base:#777780;--shine:#ffffff}}
@media(prefers-reduced-motion:reduce){.shimmer{animation:none;background-position:50% 0}}
```

**Contrato visual:** 105deg; stops 38% / 49% / 60%; background-size 250% 100%; percurso 150% 0 → -100% 0; 2.6s linear infinite; delays opcionais .25s e .5s. Fonte de referência system-ui, 17px, peso 500. No tema escuro, base #777780 e faixa branca #ffffff; no claro, base #85858d e faixa escura #25252b. Movimento reduzido: animation:none, posição 50% 0. O wrapper e as três linhas formam a bancada visual, não exigem que a aplicação replique seu layout.

### Método de aplicação e aceite

1. Recuperar este contrato e o owner visual/tema ativo do aplicativo; localizar o componente e os tokens existentes. Reusar antes de criar. O componente/utility reutilizável pode se chamar `TextShimmer`; não criar outro design system, engine ou biblioteca.
2. Para reprodução idêntica, usar os valores da fixture, inclusive o gradiente, duração, easing, largura e direção. Se a pele ativa exigir adaptação de cores ou tipografia, manter a fixture intocada, documentar o delta e não apresentar a adaptação como reprodução 100% idêntica. Escopar classes e variáveis ao componente; não redefinir a paleta global.
3. Ativar a animação somente enquanto o estado real do agente/operação estiver ativo (pensando, analisando, executando, processando); retirar a classe ou a animação em repouso, conclusão, erro e cancelamento. Não inferir atividade, progresso ou autorização a partir da animação. Respeitar o tema ativo, acessibilidade, contraste e `prefers-reduced-motion`; preservar texto legível quando o movimento estiver reduzido ou o recorte de texto não for suportado. Não anunciar cada frame a leitores de tela.
4. A regra de movimento infinito é específica para este indicador temporal de atividade real; não altera as proibições existentes de loops decorativos em outros componentes.
5. Provar no alvo real: brilho atravessa somente as letras; mesma cadência/gradiente da fixture; dimensões sem deslocamento; ausência de animação no estado inativo; temas claro/escuro e reduced-motion; verificar a superfície afetada sem alterar auth, MCP, dados, rotas ou outros componentes. Comparar a receita com a fixture antes de declarar paridade.

### Aplicação: sessão autenticada do painel de conta

Por solicitação explícita do CHEFE (01/01/2027), a classe reutilizável cd-text-shimmer aplica o efeito contínuo de 2.6s linear apenas aos textos selecionados: sessão autenticada no rodapé; última conexão com data válida nas linhas de dispositivos, independentemente da presença online ou offline; Dados da sua sessão atual; rótulo do provedor da conta; Atualize a senha utilizada para entrar; Escolha a aparência do painel da sua conta. O texto de última conexão não comprovada fica estático. Todos conservam tipografia, quebra de linha e ícones existentes. Esta é uma exceção visual específica: não representa processamento, presença online ou mudança de autorização, nem altera a regra geral de movimento. Com movimento reduzido ou ausência de suporte ao recorte de texto, a cor original permanece legível. A fixture original continua intacta. Para estes textos selecionados, a variante Seamless Continuous Text Shimmer conserva o gradiente de 105 graus, stops 38/49/60, cores e 2.6s linear, mas repete horizontalmente uma faixa com largura de 80% da caixa do texto e percorre exatamente uma faixa da esquerda para a direita por ciclo (background-position de 0% a 400%, correspondente a +80% da caixa). O fim e o começo têm a mesma fase visual, sem intervalo vazio entre ciclos. O tamanho da fonte continua herdado. A atualização de dispositivos mantém as linhas verificadas do mesmo titular durante a consulta, identificadas como últimos dados verificados; falhas removem dados não confirmados e a troca de titular invalida a visualização anterior.

### Referências técnicas

- [MDN — linear-gradient](https://developer.mozilla.org/en-US/docs/Web/CSS/gradient/linear-gradient)
- [MDN — background-clip](https://developer.mozilla.org/en-US/docs/Web/CSS/background-clip)
- [MDN — background-position](https://developer.mozilla.org/en-US/docs/Web/CSS/background-position)
- [MDN — background-size](https://developer.mozilla.org/en-US/docs/Web/CSS/background-size)
- [MDN — animation](https://developer.mozilla.org/en-US/docs/Web/CSS/animation)
- [MDN — @keyframes](https://developer.mozilla.org/en-US/docs/Web/CSS/@keyframes)
- [MDN — prefers-color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme)
- [MDN — prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)

**Limite da etapa:** receita e decisão documentadas; implementação nos componentes, build, deploy e paridade em runtime ainda dependem de teste no alvo. Não alterar o site/instalação atual por esta cristalização.

**Owner e fonte única do contrato:** [Design System CentralDark — Text Shimmer](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/CONSCIENCIA/ARQUITETURA/DESIGN-SISTEMA.md#text-shimmer--brilho-nas-letras). A fixture acima é uma reprodução de referência desse contrato, não um segundo owner. Consultar o contrato vigente antes de qualquer adaptação. No portal, reusar os tokens e componentes de `web/src/styles.css` e os componentes existentes; no Agente Remoto, o owner local faz a integração.

<!-- #OBSERVACOES#
@owner: DesktopCommanderMCP / frontend web 
@doc_ref: web/README.md
@last_updated: 2027-01-01
@escopo: registro documental de Text Shimmer aprovado pelo CHEFE; sem alteração de runtime
@implementado: fixture original HTML/CSS, aliases, referências, método de reuso
@pendente: consumo pelo componente e prova visual no alvo quando solicitado
-->


## Preferências visuais aprovadas — painel da conta (01/01/2027)

O [Design System CentralDark](https://github.com/ServerVpss/CentralDark/blob/main/CentralDark-Core/docs/CONSCIENCIA/ARQUITETURA/DESIGN-SISTEMA.md) permanece a fonte única das receitas visuais. Este registro localiza as aplicações comprovadas no portal comercial, sem criar outro sistema de design. Referência de implementação aprovada pelo CHEFE: [45dd6d85](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/45dd6d85f021b566226e055fb5948ff9d0976f0d).

| Elemento aprovado | Receita e owner no portal |
| --- | --- |
| Brilho contínuo sem reversão | `web/src/styles.css` — `.cd-text-shimmer` e `@keyframes cd-text-shimmer`, variante Seamless descrita acima. Faixa ampla de 80% da caixa, repetição horizontal e avanço 0% a 400% (deslocamento físico positivo de uma faixa); 105 graus, stops 38/49/60, 2.6s linear, mesmas cores. Não aplicar globalmente a parágrafos, títulos ou ícones. |
| Atualizar | `web/src/routes/account.tsx` — botão existente do painel Dispositivos; `web/src/styles.css` — `.cd-account-device-refresh` e `cd-account-refresh-turn`. Somente o SVG gira 360 graus em .85s, ease-in-out no hover, foco e acionamento; linear infinito somente enquanto consulta real está pendente. Desabilitado durante operação; sem nova consulta por animação. |
| Presença real | `web/src/styles.css` — `.cd-account-device-name`, `.cd-account-status-dot`, `.cd-account-device-status`, `cd-account-status-pulse`. Bolinha de 8px ao lado do nome; verde do token neon-green somente para Online, contorno de 1px com inset -3px, pulsação 1.9s ease-out, opacidade .55 a 0 e escala .8 a 1.55. Offline usa token destructive estático; desconhecido usa muted-foreground estático. Cápsulas min-height 24px, padding 3px 9px, raio 8px, fonte 12px, cores e fundos por estado real. |
| Botões de conta | `web/src/routes/account.tsx` — AccountButton reutiliza Button nativo; `web/src/styles.css` — `.cd-account-btn`, `.cd-account-btn-outline`, `.cd-account-btn-primary`, `.cd-account-device-danger`. Geral: 36px de altura, padding 13px, fonte 13px, radius-md. Compacto no cartão de dispositivos: altura 28px, padding 9px, fonte 12px; Adicionar dispositivo primário separado acima do cartão, neutral outline para Atualizar/Reconectar, destructive outline para Revogar/Remover vínculo. Hover .16s e foco visível de 2px com offset 3px. Não substituir ações nativas por links falsos. |
| Confirmação destrutiva | `web/src/routes/account.tsx` — dialog nativo, alvo e lista de vínculos conferidos; `web/src/styles.css` — `.cd-account-dialog`, largura min(460px, 100% menos 32px), backdrop .64, sombra 0 24px 70px / .45, botões com gap10. Foco inicial Cancelar, Escape e Cancelar sem POST, confirmação única, erro sem repetição automática, atualização após sucesso. |
| Cartões e integrações | `web/src/styles.css` — `.cd-account-integrations` e `.cd-account-device-panel` usam borda do card e segundo contorno interno 1px, border a 45%. Integrações: padding 20px 22px, linhas de no mínimo 68px sem divisórias individuais, logos 36x36px (32px em largura até 540px), raio 9px, nome 14px/peso600, descrição 12px, ação 13px neon-blue (11px móvel), chevron 160ms e 180 graus aberto. Preservar oito clientes e detalhes nativos por teclado; consultar `web/public/icons/clients/SOURCES.md` para assets locais e licença. |
| Caixa de dispositivos | `.cd-account-device-panel`: padding 15px 22px 8px, título 14px/peso700, linhas min-height 60px com borda superior, padding 11px 0 e gap 8px 12px. Abaixo de 540px: padding 13px 15px 6px, identidade e ações passam a linhas próprias, cápsula à esquerda, ações à direita, sem cortar nome ou horário. |
| Menu adaptável | `web/src/routes/account.tsx` e `web/src/styles.css` — sidebar original em desktop (248px); até 850px, cabeçalho de 60px, menu hambúrguer 40x40px (ícone 20px), mesma navegação de conta com disclosure, fechamento por seleção, Escape e clique fora. Grid móvel 60px auto com align-content:start; padding superior 25px do conteúdo, sem faixa vazia nem rolagem horizontal de menu. Desktop fica intacto. |

Reutilizar o componente e os tokens atuais antes de estilizar outra tela. Movimento reduzido: eliminar animações e transições conforme as regras escopadas; texto mantém cor legível. A animação não significa autorização, execução, presença ou processamento quando o dado real não comprova isso. Preserve titular, estados honestos, consultas e ações existentes. Ao atualizar dispositivos, conservar a mesma linha e relógio de animação enquanto a consulta está pendente, identificando últimos dados verificados; falha ou troca de titular não deixa dados anteriores aparentarem atuais.

**Evidências de implementação:** [modal e recarga](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/b0c221dea2c0032bd0efdeb8f0cc0977a8898760), [pulso](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/566f55b45247ff634e70732f7777f08b37ce00ec), [integrações](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/d5d3e9974a77d0e4fdc6dfc8a7e3c4ef871b1f31), [cartão e menu](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/af183e89523468379390e2e2a156a79f635d6274), [giro](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/cb2dc30c867e34ca7db2bece3841da5e31e2c8bc), [espaçamento móvel](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/9b5b67a9ab3b25d08f7342b32c95df15c138a458), [continuidade e titular](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/4759cc81f6f3e9b6b0327869e1faa0498db8f135), [direção original](https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/commit/45dd6d85f021b566226e055fb5948ff9d0976f0d).

**Aceite comprovado no portal:** build watch 33/33; Chrome com dados sintéticos em larguras 320, 520, 570, 827 e 1280px, sem transbordamento horizontal nos escopos verificados; cabeçalho móvel 60px e título a 25px do fim do cabeçalho em viewport alta/baixa; tema claro/escuro e redução de movimento; 13/13 fases do brilho com banda visível em cada tema no rodapé e texto quebrado; duração/fase inicial e final iguais, sem afirmar igualdade pixel a pixel imediatamente antes da emenda no renderer fracionário. Mesma linha e startTime da animação na consulta manual, erro UNKNOWN e isolamento de titular. Nenhuma revogação real executada nos testes. Release verificado: b79ece69d4cb9d9f734bddd2018918df333a7fd9f5f727680e44f48ced1f0d04. Este registro não altera runtime ou mecanismos de autorização.


## Uso real e configuração administrativa do Commander — contrato de homologação

**Escopo:** somente o Commander comercial e seus próprios registros. Não cria cobrança, assinatura financeira, bloqueio de chamadas, limite técnico ou nova autorização de ferramentas. A conta administrativa continua ilimitada por papel de usuário verificado; um plano atribuído não muda essa regra. Planos, preços e referências são configuração persistida; não há valor comercial fixo no código nem plano fictício. A primeira referência é salva pelo administrador autenticado (versão esperada 0), sem ator de bootstrap inventado.

### Medição e comparação

- Histórico operacional: registros remotos retidos em `public.mcp_remote_calls`, seis meses calendários na zona `America/Bahia`, pela data de criação. Total de solicitações persistidas e concluídas são medidas distintas. A chave primária e a chave idempotente existentes impedem contagem duplicada da mesma solicitação; registros apagados por cascata de dispositivo não compõem um histórico vitalício. Falha de consulta não vira zero.
- Comparação oficial simulada: seis meses UTC pela data de conclusão. O subconjunto confirmado conta apenas registros concluídos com resultado não nulo (também exclui JSON null), claim e conclusão comprovados, e exclui ferramentas auxiliares `ping`, `shutdown`, `force_terminate`, `kill_process`, `list_sessions`, `list_processes`, `get_usage_stats` conforme [referência upstream](https://github.com/wonderwhy-er/DesktopCommanderMCP/blob/f293ae3fe2ad17ddee5fa2fdfe0c13caf8834ba4/src/utils/monthly-usage.ts#L30-L40). Timeout e falhas sem execução confirmada não são contados. Falhas terminais genéricas com claim ficam separadas como não classificadas, pois não há prova suficiente de resultado devolvido. A comparação não é fatura oficial, custo de tokens ou gasto real; é um subconjunto confirmado dos registros retidos, possivelmente incompleto.
- Simulação: uma referência dinâmica (quantidade, preço inteiro em milionésimos da moeda, USD ou BRL, habilitação e versão) multiplica apenas o subconjunto confirmado UTC. Não confundir a referência com cota, preço contratado ou política de cobrança. Sem referência, dados reais permanecem visíveis e estimativa desconhecida. Não inferir ou aplicar cobrança.
- Configuração, catálogo de planos e atribuições: histórico imutável e revisões com compare-and-swap (CAS). Autoridade deriva do bearer verificado no Supabase e vínculo de sessão existente; admin de fato necessário para alterações. Não aceitar ator no corpo, não ampliar grants, permissões, confirmação local ou motor. A projeção administrativa não expõe identificador do ator do histórico; ele permanece registrado no owner privado.

### Rotas exatas e contratos

`src/remote-http-backend.ts` e `src/commander-metering-admin.ts` reutilizam a autoridade existente e respondem sem cache, filtros arbitrários ou registros brutos. O Worker existente deve encaminhar somente os novos caminhos exatos e métodos listados, preservando o restante da allowlist e o upstream vigente. Nenhum proxy geral ou nova porta.

| Método | Caminho |
| --- | --- |
| GET / OPTIONS | /device/account/usage |
| GET / POST / OPTIONS | /admin/commander/metering |
| GET / OPTIONS | /device/account/plan |
| GET / OPTIONS | /admin/commander/plans |
| POST / OPTIONS | /admin/commander/plans/save |
| POST / OPTIONS | /admin/commander/assignments |
| POST / OPTIONS | /admin/commander/assignments/save |
| POST / OPTIONS | /admin/commander/history |

Migração na ordem: `supabase/migrations/20270101055959_commander_metering_config.sql`, `supabase/migrations/20270101060000_commander_account_usage.sql`, `supabase/migrations/20270101063000_commander_plan_metadata.sql`. RPCs concedidos somente ao service_role; papéis anon e authenticated não acessam as tabelas privadas ou RPCs novos. Alterações administrativas com controle de revisão; conflito não é repetido automaticamente.

**Provas do candidato:** PostgreSQL 17.6 isolado (sem rede ou banco real), seis meses, passagem de mês Bahia e UTC, exclusões e falhas ambíguas, titular e função admin, revisão imutável e CAS concorrente, ACL, paginação. TypeScript 6.0.3 conforme alvo ES2020 do projeto; teste HTTP real em loopback com dados sintéticos e sem rede externa: `test/test-commander-account-metering.js` e `test/commander-metering-admin.test.js`. Qualquer implantação e readback autenticado permanecem pendentes até a promoção controlada e comprovação no alvo real.


### Cartão lateral de uso — hierarquia visual (01/01/2027)

#OBSERVACOES#: owner Commander Web; escopo SidebarUsage e ReferenceDetails compacto. Separadores entre contagem UTC/Bahia, referência mensal e valor de referência; barra proporcional e CTA herdados do tema ativo. Preservados dados dinâmicos, cálculo, estados desconhecido/desativado, link Ver uso, regras de contabilização e ausência de cobrança/limite. Gate visual: referência aprovada pelo CHEFE, temas escuro/claro, largura lateral nativa, sem overflow e casos de dados ausentes/desativados. Nenhuma alteração de API, banco, OAuth, permissões ou infraestrutura. Publicação usa o build-watch existente e o mesmo artefato no fallback Pages; prova de runtime separada do commit.
