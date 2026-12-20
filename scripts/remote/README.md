# Inicializadores do dispositivo remoto

Estes scripts iniciam o cliente remoto do Desktop Commander no computador.

Se o Node.js não estiver instalado, o instalador explica o que será instalado e pede uma confirmação. Digite **Yes** (Sim) para continuar ou **No** (Não) para cancelar. Pressione **Enter** para escolher **Yes**.

- **Yes** ou Enter: instala o Node.js 24 e inicia o Desktop Commander.
- **No** ou uma resposta não reconhecida: encerra sem instalar nem iniciar nada.
- Se o instalador não conseguir ler a resposta, nada será instalado.
- Se encontrar uma versão compatível do Node.js, inicia o Desktop Commander sem perguntar novamente.

O instalador apresenta duas opções: baixar o Node.js por um link direto, adequado ao computador, ou executar manualmente o comando em um novo terminal se o Node.js já estiver instalado.

## Downloads manuais do Node.js

Os links manuais apontam diretamente para arquivos do Node.js v24.22.1. O instalador não precisa consultar a internet para montar esses links.

- **macOS:** recebe um instalador universal.
- **Windows e Linux compatível:** recebem o arquivo adequado à arquitetura do processador.
- Abrir um link inicia o download. No macOS e no Windows, abra o arquivo baixado para instalar. No Linux, extraia e instale o arquivo manualmente.
- Processadores sem um arquivo compatível recebem o link da [página oficial de downloads do Node.js](https://nodejs.org/en/download).

Mantenha esses links fixos em sincronia com os downloads manuais usados na página de onboarding.

## Arquivos dos inicializadores

Consulte o código-fonte de cada sistema:

- [macOS](remote-macos.sh)
- [Linux](remote-linux.sh)
- [Windows PowerShell](remote-windows.ps1)
- [Windows CMD](remote-windows.cmd)

Quando ocorre um erro dentro de um inicializador baixado, ele termina com uma linha em branco e esta mensagem original:

> If you have any questions or problems with installation, email support@desktopcommander.app. We're happy to help.

Esse endereço de suporte pertence ao texto herdado do projeto upstream. Ele não é apresentado como endereço de suporte da CentralDark.

Sucesso, cancelamento da instalação e interrupções reconhecidas por **Ctrl+C** não exibem essa mensagem. Se o download inicial falhar antes de o script começar, o inicializador não consegue acrescentá-la. No PowerShell, o próprio shell controla a apresentação das quebras de linha nas mensagens de erro.

## Comandos de instalação

Os comandos abaixo baixam os inicializadores deste fork, sempre da branch \`main\`:

**macOS** — funciona em zsh, bash e fish:

\`\`\`sh
curl -fsSL https://raw.githubusercontent.com/ServerVpss/CentralDarkDesktopCommanderMCP/main/scripts/remote/remote-macos.sh | sh
\`\`\`

**Linux** — usa o shell POSIX \`sh\`:

\`\`\`sh
curl -fsSL https://raw.githubusercontent.com/ServerVpss/CentralDarkDesktopCommanderMCP/main/scripts/remote/remote-linux.sh | sh
\`\`\`

### Windows — PowerShell 5.1 ou mais recente

\`\`\`powershell
irm -ErrorAction Stop https://raw.githubusercontent.com/ServerVpss/CentralDarkDesktopCommanderMCP/main/scripts/remote/remote-windows.ps1 | iex
\`\`\`

O comando do PowerShell usa as configurações TLS padrão do próprio PowerShell no primeiro download. Em configurações antigas do Windows, essa conexão pode falhar.

### Windows — Prompt de Comando (CMD)

\`\`\`cmd
powershell.exe -NoProfile -Command "irm -ErrorAction Stop https://raw.githubusercontent.com/ServerVpss/CentralDarkDesktopCommanderMCP/main/scripts/remote/remote-windows.ps1 | iex"
\`\`\`

Como alternativa, salve e execute [remote-windows.cmd](remote-windows.cmd).

Pressione **Ctrl+C** para parar. Execute o mesmo comando novamente para reconectar. Durante a instalação, o Windows pode pedir confirmação. Abra uma janela do terminal para responder. O instalador não instalará o Node.js se não conseguir ler sua resposta.

## Como o inicializador funciona

O Node.js **22.12 ou mais recente** é reutilizado. Se o Node.js estiver ausente e você escolher **Yes**, o inicializador baixa a versão mais recente do Node.js 24 em \`nodejs.org\` e verifica o SHA-256 antes de instalar.

- **macOS:** usa o instalador oficial \`.pkg\` com \`installer -target /\`. O Node.js e o npm ficam em \`/usr/local\`.
- **Windows:** usa o instalador oficial \`.msi\`, no diretório padrão. Normalmente, o caminho é \`C:\Program Files\nodejs\`.
- **Linux:** instala o arquivo binário oficial em \`/usr/local\`, o prefixo padrão do Node.js. Essa instalação não é gerenciada pelo gerenciador de pacotes da distribuição.

Depois, o inicializador executa:

\`\`\`sh
npx --yes @wonderwhy-er/desktop-commander@latest remote
\`\`\`

No Windows, usa \`npx.cmd\`. O npm baixa o pacote para o cache e inicia o cliente. A opção \`--yes\` aceita a pergunta de download do npm.

Somente a instalação do Node.js solicita elevação de privilégio. O Desktop Commander é executado com a conta que iniciou o terminal. O inicializador não altera o perfil do shell nem a política de execução do PowerShell.

Nas próximas execuções, o inicializador reutiliza o Node.js instalado. Ele disponibiliza o executável para o comando atual. Abra um novo terminal para carregar alterações de PATH feitas pelo instalador. Instalações privadas anteriores não são removidas.

## Limite atual da integração CentralDark

Os endereços de download desta página apontam para os inicializadores publicados no repositório CentralDark. Porém, o comando interno dos inicializadores ainda baixa o pacote público \`@wonderwhy-er/desktop-commander@latest\` do npm.

Portanto, mudar o endereço do inicializador não muda, por si só, o pacote instalado nem o servidor remoto usado pelo cliente. A conexão do cliente com o backend CentralDark ainda precisa de integração e homologação próprias. Não considere o pareamento com \`mcp.centralldark.com\` comprovado apenas porque o script foi baixado deste fork.

## Sistemas compatíveis e requisitos

A instalação automática é compatível com:

- Macs Intel e Apple Silicon.
- Windows x64 e ARM64.
- Linux com glibc, x64 ou ARM64, compatível com o Node.js 24.

Outros sistemas precisam ter Node.js e npm compatíveis instalados antes.

É necessário acesso à internet. No Unix, também são necessários:

- \`curl\`;
- \`shasum\` no macOS;
- \`tar\` e \`sha256sum\` no Linux;
- \`sudo\` quando a instalação for feita por um usuário sem privilégios administrativos.

## Testes

- \`npm test\`: executa os testes dos inicializadores Unix e Windows.
- \`node test/remote-launchers.test.js\`: testa os inicializadores Unix depois de \`npm run build\`.
- \`pwsh -NoProfile -File test/remote-launcher-windows.test.ps1\`: testa o inicializador Windows. No Windows, também é possível usar \`powershell\`.

Os testes simulam downloads, instalação com privilégios e comandos do dispositivo. As simulações não instalam Node.js nem alteram o computador usado nos testes.
