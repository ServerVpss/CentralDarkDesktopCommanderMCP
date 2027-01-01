#!/usr/bin/env bash
set -euo pipefail

VERSION="@CENTRALDARK_RELEASE_VERSION@"
RELEASE_BASE="@CENTRALDARK_RELEASE_BASE@"
TRUSTED_PUBLIC_KEY_B64="@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@"
MODE=user
MODE_EXPLICIT=0
ACTION=auto
NODE_OVERRIDE=""

usage() {
  cat <<'EOF'
CentralDark Desktop Commander MCP · Agente remoto Linux
Uso: instalador [--user|--user-systemd|--root] [--node /caminho/node] [ação]
  Sem ação      Instalar se necessário; menu se já instalado
                Em root, escolher modo explicitamente pelo terminal
  --status      Consultar instalação, serviço e sessão local
  --check       Verificar configuração remota (somente consulta)
  --permissions Abrir permissões do vínculo local no terminal
  --enroll      Autorizar somente se não existir sessão local
  --resume      Retomar serviço existente, sem novo pareamento
  --update      Aplicar a versão assinada após escolha explícita
  --install     Instalação nova explícita (terminal se precisar autorizar)
  -h, --help    Mostrar esta ajuda
EOF
}
set_action() {
  [[ "$ACTION" == auto ]] || { usage >&2; exit 2; }
  ACTION="$1"
}
while (($#)); do
  case "$1" in
    --user) MODE=user; MODE_EXPLICIT=1 ;;
    --user-systemd) MODE=user-systemd; MODE_EXPLICIT=1 ;;
    --root) MODE=root; MODE_EXPLICIT=1 ;;
    --node) [[ $# -ge 2 && -n "$2" ]] || { usage >&2; exit 2; }; NODE_OVERRIDE="$2"; shift ;;
    --status) set_action status ;;
    --check) set_action check ;;
    --permissions) set_action permissions ;;
    --enroll) set_action enroll ;;
    --resume) set_action resume ;;
    --update) set_action update ;;
    --install) set_action install ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
  shift
done

# Help is safe before rendering; operations still require the signed release.
if [[ "$VERSION" == @* || "$RELEASE_BASE" == @* || "$TRUSTED_PUBLIC_KEY_B64" == @* ]]; then
  echo "Instalador sem versão, origem e chave confiável. Use o instalador renderizado do release assinado." >&2
  exit 1
fi
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9]+)*$ ]] || { echo "Versão inválida no instalador." >&2; exit 1; }
[[ "$RELEASE_BASE" == "https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/download/v${VERSION}" ]] || { echo "Origem de release inválida." >&2; exit 1; }
ARCHIVE="centraldark-linux-device-${VERSION}.tar.gz"

if [[ "$MODE" == root && "$(id -u)" -ne 0 ]]; then
  echo "Para executar como root, rode sudo bash $0 --root [--node /caminho/node]." >&2; exit 2
fi
# Resolve the existing HOME/XDG/system owner in the current environment.
# The configured root may be a legitimate mount; child paths must stay beneath
# that resolved root. No CWD-dependent defaults or sibling/symlink escapes.
valid_absolute_path() {
  local value="$1"
  [[ "$value" == /* && "$value" != *"/../"* && "$value" != */.. &&
    "$value" != *'"'* && "$value" != *'\'* && "$value" != *'%'* && ! "$value" =~ [[:cntrl:]] ]]
}
resolve_owned_path() {
  local root="$1" relative="$2" resolved expected actual
  valid_absolute_path "$root" || return 1
  resolved="$(realpath -m -- "$root")" || return 1
  valid_absolute_path "$resolved" || return 1
  expected="${resolved%/}/$relative"
  actual="$(realpath -m -- "$expected")" || return 1
  [[ "$actual" == "$expected" ]] && valid_absolute_path "$actual" || return 1
  printf '%s' "$actual"
}
command -v realpath >/dev/null || { echo "Não foi possível resolver os caminhos locais com segurança." >&2; exit 1; }
path_error() { echo "Caminho local inválido ou fora do diretório autorizado. Nenhum arquivo alterado." >&2; exit 1; }
# Shared visual menu only. The parent Bash still owns every action and guard.
# Pure renderer adapted from the owner's RDC Manager / Experimento-Aranha:
# row_updates, ease_cubic, blend_rgb, animated_rule and alternate-screen lifecycle.
choose_menu() {
  local fd="$1" title="$2" status="$3" result="" item
  shift 3
  MENU_CHOICE=""
  if [[ -n "$fd" && -t "$fd" && "${TERM:-dumb}" != dumb && -z "${NO_COLOR+x}" ]] && command -v python3 >/dev/null; then
    result="$(python3 -I -B - "$title" "$status" "$@" <<'PY_CENTRALDARK_MENU'
import os, sys, time, select, signal, termios, tty, textwrap

ESC = "\x1b["
GOLD, WHITE, GREY, GREEN, RED, DARK = "251;191;36","229;231;235","156;163;175","52;211;153","248;113;113","17;24;39"

def clean(s):
    return "".join(c for c in str(s) if c.isprintable() and c not in "\x1b\x7f")

def color(s, rgb):
    return ESC+"38;2;"+rgb+"m"+s+ESC+"0m"

def row_updates(previous, rows, synchronized=True):
    chunks=[]
    for i in range(max(len(previous),len(rows))):
        before=previous[i] if i<len(previous) else None
        after=rows[i] if i<len(rows) else ""
        if before!=after:
            chunks.append(ESC+f"{i+1};1H"+ESC+"0m"+after+ESC+"0m"+ESC+"K")
    if not chunks: return ""
    payload="".join(chunks)
    return ESC+"?2026h"+payload+ESC+"?2026l" if synchronized else payload

def ease_cubic(value):
    x=max(0.0,min(1.0,value))
    return 4*x*x*x if x<.5 else 1-((-2*x+2)**3)/2

def blend_rgb(start,end,amount):
    amount=max(0.0,min(1.0,amount))
    a,b=tuple(map(int,start.split(";"))),tuple(map(int,end.split(";")))
    return ";".join(str(round(x+(y-x)*amount)) for x,y in zip(a,b))

def animated_rule(length,now):
    length=max(0,length)
    if not length: return ""
    rail=GOLD
    position=(now*18)%length
    center=int(position)
    pieces=[]; previous_index=0
    for cell_index in range(max(0,center-4),min(length,center+5)):
        intensity=ease_cubic(max(0.0,1.0-abs(cell_index-position)/4.5))
        rgb=blend_rgb(rail,"255;255;255",intensity)
        if cell_index>previous_index:
            pieces.append(color("─"*(cell_index-previous_index),rail))
        pieces.append(color("─",rgb))
        previous_index=cell_index+1
    if length>previous_index:
        pieces.append(color("─"*(length-previous_index),rail))
    return "".join(pieces)

def render(title,status,options,index,width,height,now):
    if width<48 or height<12: return None
    width=min(width-1,78)
    inner=width-4
    def frame(s="",rgb=WHITE,selected=False):
        s=clean(s)[:inner].ljust(inner)
        if selected:
            body=ESC+"48;2;"+GOLD+"m"+ESC+"38;2;"+DARK+"m"+" "+s+" "+ESC+"0m"
        else:
            body=color(" "+s+" ",rgb)
        return color("│",GOLD)+body+color("│",GOLD)
    def rule(left,right):
        return color(left,GOLD)+animated_rule(width-2,now)+color(right,GOLD)
    def lines(text):
        for raw in text.splitlines():
            yield from textwrap.wrap(clean(raw),inner,break_long_words=True,break_on_hyphens=False) or [""]
    def tone(text):
        # Only actual state text, not an invented online/readiness indicator.
        if "Vínculo: SALVO" in text or "Agente: ATIVO" in text or "Agente em execução" in text: return GREEN
        if "FALHOU" in text: return RED
        if "NÃO" in text or "não" in text or "transição" in text or "preservado" in text: return GOLD
        return GREY
    out=[rule("┌","┐"),frame("CENTRALDARK  /  DESKTOP COMMANDER MCP",GOLD),
         frame(title,WHITE),rule("└","┘"),
         rule("┌","┐"),frame("ESTADO LOCAL",GOLD)]
    out.extend(frame(line,tone(line)) for line in lines(status))
    out.extend([rule("└","┘"),rule("┌","┐"),frame("AÇÕES",GOLD)])
    for i,(key,label) in enumerate(options):
        text=("▶ " if i==index else "  ")+key+". "+label
        wrapped=list(lines(text))
        out.extend(frame(line,WHITE,selected=i==index) for line in wrapped)
    out.extend([frame("↑ ↓  selecionar   Enter  confirmar   q/Esc  sair",GREY),rule("└","┘")])
    # Do not hide actionable rows or activate a choice that is off-screen.
    return out if len(out)<height else None

def read_escape(fd):
    # Consume the whole CSI/SS3 sequence, never replay its digits as shortcuts.
    # A lone escape cancels; incomplete/oversized sequences cancel safely.
    if not select.select([fd],[],[],.06)[0]: return "cancel"
    first=os.read(fd,1)
    if first not in (b"[",b"O"): return "cancel"
    seq=first
    deadline=time.monotonic()+.18
    for _ in range(16):
        left=deadline-time.monotonic()
        if left<=0 or not select.select([fd],[],[],left)[0]: return "cancel"
        char=os.read(fd,1)
        if not char or not 0x20<=char[0]<=0x7e: return "cancel"
        seq+=char
        if 0x40<=char[0]<=0x7e:
            if seq in (b"[A",b"OA"): return "up"
            if seq in (b"[B",b"OB"): return "down"
            # Bracketed paste is not a keyboard confirmation.
            if seq in (b"[200~",b"[201~"): return "cancel"
            return "ignore"
    return "cancel"

def choose(title,status,options):
    fd=os.open("/dev/tty",os.O_RDWR)
    saved=None; old_handlers={}; entered=False
    def write(s):
        data=s.encode("utf-8")
        while data:
            n=os.write(fd,data);data=data[n:]
    def interrupt(signum,frame):
        raise KeyboardInterrupt
    try:
        size=os.get_terminal_size(fd)
        if render(title,status,options,0,size.columns,size.lines,0) is None: return "__STATIC__"
        saved=termios.tcgetattr(fd)
        for sig in (signal.SIGINT,signal.SIGTERM,signal.SIGHUP,signal.SIGTSTP):
            old_handlers[sig]=signal.getsignal(sig);signal.signal(sig,interrupt)
        tty.setcbreak(fd,termios.TCSANOW)
        entered=True
        write(ESC+"?1049h"+ESC+"?25l"+ESC+"2J")
        index=0; previous=[]; oldsize=None
        while True:
            size=os.get_terminal_size(fd)
            rows=render(title,status,options,index,size.columns,size.lines,time.monotonic())
            if rows is None: return "__STATIC__"
            if oldsize!=size:
                write(ESC+"2J");previous=[];oldsize=size
            write(row_updates(previous,rows));previous=rows
            if not select.select([fd],[],[],.05)[0]: continue
            key=os.read(fd,1)
            if not key or key in (b"q",b"Q",b"\x03"): return "0"
            if key==b"\x1b":
                direction=read_escape(fd)
                if direction=="up": index=(index-1)%len(options)
                elif direction=="down": index=(index+1)%len(options)
                elif direction=="cancel":
                    termios.tcflush(fd,termios.TCIFLUSH)
                    return "0"
                continue
            if key in (b"\r",b"\n"): return options[index][0]
            # Numerics choose a visible action; Enter confirms, as in line mode.
            for i,(number,_) in enumerate(options):
                if key==number.encode("ascii"):
                    index=i;break
    except KeyboardInterrupt:
        return "0"
    finally:
        if saved is not None:
            try: termios.tcsetattr(fd,termios.TCSADRAIN,saved)
            finally:
                if entered: write(ESC+"?2026l"+ESC+"0m"+ESC+"?25h"+ESC+"?1049l")
        for sig,handler in old_handlers.items(): signal.signal(sig,handler)
        os.close(fd)

if __name__=="__main__":
    title,status=sys.argv[1:3]
    options=[tuple(item.split("|",1)) for item in sys.argv[3:]]
    try: print(choose(title,status,options))
    except (OSError,ValueError): print("__STATIC__")
PY_CENTRALDARK_MENU
)" || result="__STATIC__"
    if [[ "$result" != __STATIC__ ]]; then
      for item in "$@"; do
        if [[ "$result" == "${item%%|*}" ]]; then MENU_CHOICE="$result"; return 0; fi
      done
      # An uncertain renderer response must never authorize an action.
      MENU_CHOICE=0
      return 0
    fi
  fi
  # Plain line-mode fallback for no Python, no-color, dumb/narrow terminals and pipes.
  local gold="" reset=""
  if [[ -t 1 && "${TERM:-dumb}" != dumb && -z "${NO_COLOR+x}" ]]; then gold=$'\033[38;5;220m'; reset=$'\033[0m'; fi
  printf '%s+--------------------------------------------------------+\n| CENTRALDARK  /  DESKTOP COMMANDER MCP                  |\n+--------------------------------------------------------+%s\n' "$gold" "$reset"
  printf '%s\n\n%s\n' "$title" "$status"
  printf '\n%sAÇÕES%s\n' "$gold" "$reset"
  for item in "$@"; do printf '  %s. %s\n' "${item%%|*}" "${item#*|}"; done
  if [[ -z "$fd" || ! -t "$fd" ]]; then return 1; fi
  printf '\nEscolha uma opção: ' >&"$fd"
  IFS= read -r -u "$fd" MENU_CHOICE || MENU_CHOICE=0
  case "$MENU_CHOICE" in q|Q|$'\033') MENU_CHOICE=0;; esac
  return 0
}

# Root default entry is a selector, never an implicit elevation.
root_tty=""
root_open_tty() {
  if { exec {root_tty}<>/dev/tty; } 2>/dev/null && [[ -t "$root_tty" ]]; then return 0; fi
  return 1
}
declare -A ROOT_OTHER_USERS=()
root_native_pattern='(^|[[:space:]])([^[:space:]]*/)?centraldark/cli\.mjs[[:space:]]+remote([[:space:]]+--(resume|enroll))?[[:space:]]*$'
root_discover_other_agents() {
  local pids rc=0 pid uid entry name passwd resolved_uid gid gecos home shell
  ROOT_OTHER_USERS=()
  command -v pgrep >/dev/null && command -v ps >/dev/null && command -v getent >/dev/null || return 1
  pids="$(pgrep -f "$root_native_pattern" 2>/dev/null)" || rc=$?
  [[ "$rc" == 1 ]] && return 0
  [[ "$rc" == 0 && -n "$pids" ]] || return 1
  while IFS= read -r pid; do
    [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
    uid="$(ps -o uid= -p "$pid" 2>/dev/null)" || return 1
    uid="${uid//[[:space:]]/}"
    [[ "$uid" =~ ^[0-9]+$ ]] || return 1
    [[ "$uid" != 0 ]] || continue
    entry="$(getent passwd "$uid")" || return 1
    [[ "$entry" != *$'\n'* ]] || return 1
    IFS=: read -r name passwd resolved_uid gid gecos home shell <<< "$entry"
    [[ "$resolved_uid" == "$uid" && "$name" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ ]] || return 1
    valid_absolute_path "$home" || return 1
    ROOT_OTHER_USERS["$name"]="$home"
  done <<< "$pids"
}
root_print_other_agents() {
  local name home candidate_state
  for name in "${!ROOT_OTHER_USERS[@]}"; do
    home="${ROOT_OTHER_USERS[$name]}"
    printf 'Agente CentralDark em execução sob %s (não comprova conexão remota).\n' "$name"
    candidate_state="$(resolve_owned_path "$home/.local/state" centraldark/desktop-commander-device.json)" || continue
    if [[ -f "$candidate_state" && ! -L "$candidate_state" ]]; then
      printf 'Arquivo de vínculo local do usuário encontrado; preservado, sem leitura do conteúdo.\n'
    else
      printf 'Arquivo de vínculo no destino padrão não confirmado; não criar outro vínculo.\n'
    fi
  done
}
root_as_user() {
  local name="$1" action="$2" entry account passwd uid gid gecos home shell source
  [[ "$name" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ ]] || { echo "Nome de usuário inválido." >&2; exit 2; }
  entry="$(getent passwd "$name")" || { echo "Usuário não encontrado." >&2; exit 2; }
  [[ "$entry" != *$'\n'* ]] || exit 2
  IFS=: read -r account passwd uid gid gecos home shell <<< "$entry"
  [[ "$account" == "$name" && "$uid" =~ ^[0-9]+$ && "$uid" != 0 && "$gid" =~ ^[0-9]+$ ]] &&
    valid_absolute_path "$home" && [[ -d "$home" ]] || { echo "Usuário não confirmado; nenhuma ação executada." >&2; exit 2; }
  root_discover_other_agents || { echo "Não foi possível confirmar os agentes locais." >&2; exit 1; }
  if (("${#ROOT_OTHER_USERS[@]}" > 0)); then
    [[ "$action" == --status || "$action" == --check ]] && [[ -v 'ROOT_OTHER_USERS[$name]' ]] || {
      root_print_other_agents
      echo "Transição controlada necessária. Nenhum agente ou vínculo novo iniciado." >&2; exit 1;
    }
  fi
  # Root opens the downloaded file; unprivileged bash reads its descriptor.
  source="$(realpath -e -- "${BASH_SOURCE[0]-}" 2>/dev/null || true)"
  [[ -n "$source" && -f "$source" && -r "$source" ]] || {
    echo "Para usar outro usuário, salve o instalador em arquivo antes de executar (curl -fsSL https://mcp.centralldark.com/install.sh -o install.sh && bash install.sh)." >&2; exit 2;
  }
  command -v runuser >/dev/null || { echo "runuser não disponível. Entre no usuário existente e execute o instalador." >&2; exit 2; }
  local -a child_env=(env -i "HOME=$home" "USER=$name" "LOGNAME=$name" "PATH=/usr/local/bin:/usr/bin:/bin" "TERM=${TERM:-dumb}")
  local runtime="/run/user/$uid"
  if [[ -d "$runtime" && ! -L "$runtime" && "$(stat -c %u -- "$runtime")" == "$uid" && -S "$runtime/bus" && ! -L "$runtime/bus" ]]; then
    child_env+=("XDG_RUNTIME_DIR=$runtime" "DBUS_SESSION_BUS_ADDRESS=unix:path=$runtime/bus")
  fi
  [[ -z "${NO_COLOR+x}" ]] || child_env+=("NO_COLOR=1")
  local -a child_args=(--user)
  [[ -z "$NODE_OVERRIDE" ]] || child_args+=(--node "$NODE_OVERRIDE")
  [[ -z "$action" ]] || child_args+=("$action")
  exec runuser -u "$name" -- "${child_env[@]}" /bin/bash -s -- "${child_args[@]}" < "$source"
}
root_selector() {
  local choice name status
  root_open_tty || { echo "Terminal root não interativo. Nenhuma ação executada; escolha o usuário em terminal interativo ou use um modo explícito." >&2; exit 2; }
  root_discover_other_agents || { echo "Não foi possível confirmar os agentes locais. Nenhuma ação executada." >&2; exit 1; }
  if (("${#ROOT_OTHER_USERS[@]}" > 0)); then
    status="$(root_print_other_agents)"
    status="${status//Agente CentralDark em execução sob /Agente em execução · usuário }"
    status="${status// (não comprova conexão remota)./ (conexão remota não confirmada).}"
    status="${status//Arquivo de vínculo local do usuário encontrado; preservado, sem leitura do conteúdo./Vínculo salvo (arquivo encontrado e preservado).}"
    status="${status//Arquivo de vínculo no destino padrão não confirmado; não criar outro vínculo./Vínculo não confirmado. Não será criado outro.}"
    status+=$'\nJá existe um agente em uso. Para proteger seu vínculo, não será criada outra instalação.\nUse o mesmo usuário. A troca para a instalação definitiva exige uma transição autorizada.'
    choose_menu "$root_tty" "Agente remoto Linux - escolher usuário" "$status" '1|Estado do agente' '2|Verificar configuração' '6|Ajuda' '0|Sair' || exit 2
  else
    status=$'Nenhum outro agente em uso foi encontrado.\nSe já tiver um vínculo, escolha o usuário que o criou. Administrador cria uma identidade separada.'
    choose_menu "$root_tty" "Agente remoto Linux - escolher usuário" "$status" '1|Usuário comum' '2|Administrador (root)' '6|Ajuda' '0|Sair' || exit 2
  fi
  choice="$MENU_CHOICE"
  case "$choice" in
    0|'') exit 0;; 6) usage; exit 0;;
    1|2) ;;
    *) echo "Opção inválida. Nenhuma ação executada." >&2; exit 2;;
  esac
  if (("${#ROOT_OTHER_USERS[@]}" > 0)); then
    if (("${#ROOT_OTHER_USERS[@]}" == 1)); then
      for name in "${!ROOT_OTHER_USERS[@]}"; do :; done
      printf 'Usuário confirmado: %s\n' "$name"
    else
      printf 'Nome exato do usuário ativo: ' >&"$root_tty"; IFS= read -r -u "$root_tty" name || exit 0
    fi
    if [[ "$choice" == 1 ]]; then root_as_user "$name" --status; else root_as_user "$name" --check; fi
  elif [[ "$choice" == 1 ]]; then
    printf 'Nome exato do usuário existente: ' >&"$root_tty"; IFS= read -r -u "$root_tty" name || exit 0
    root_as_user "$name" ""
  else
    printf 'Confirme root somente se não estiver substituindo vínculo de outro usuário (digite root): ' >&"$root_tty"
    IFS= read -r -u "$root_tty" choice || exit 0
    [[ "$choice" == root ]] || { echo "Nenhuma ação executada."; exit 0; }
    root_discover_other_agents && (("${#ROOT_OTHER_USERS[@]}" == 0)) || { echo "Outro agente apareceu; nenhuma instalação iniciada." >&2; exit 1; }
    MODE=root
  fi
}
if [[ "$MODE" != root && "$(id -u)" -eq 0 ]]; then
  if [[ "$MODE_EXPLICIT" == 0 && "$ACTION" == auto ]]; then root_selector
  else echo "A instalação de usuário precisa iniciar como esse usuário, sem sudo. Sem argumentos, o terminal root oferece a seleção de usuário." >&2; exit 2; fi
fi
if [[ "$MODE" == root ]]; then
  BASE="$(resolve_owned_path /opt centraldark/desktop-commander)" || path_error
  STATE="$(resolve_owned_path /var/lib centraldark/desktop-commander-device.json)" || path_error
  UNIT="$(resolve_owned_path /etc/systemd/system centraldark-device-agent.service)" || path_error
  SERVICE_SCOPE=system
  WANTED_TARGET=multi-user.target
  RUN_USER=root
  RUN_GROUP=root
elif [[ "$MODE" == user-systemd ]]; then
  BASE="$(resolve_owned_path "${XDG_DATA_HOME:-$HOME/.local/share}" centraldark/desktop-commander)" || path_error
  STATE="$(resolve_owned_path "${XDG_STATE_HOME:-$HOME/.local/state}" centraldark/desktop-commander-device.json)" || path_error
  UNIT="$(resolve_owned_path /etc/systemd/system centraldark-device-agent.service)" || path_error
  SERVICE_SCOPE=system-user
  WANTED_TARGET=multi-user.target
  RUN_USER="$(id -un)"
  RUN_GROUP="$(id -gn)"
else
  BASE="$(resolve_owned_path "${XDG_DATA_HOME:-$HOME/.local/share}" centraldark/desktop-commander)" || path_error
  STATE="$(resolve_owned_path "${XDG_STATE_HOME:-$HOME/.local/state}" centraldark/desktop-commander-device.json)" || path_error
  UNIT="$(resolve_owned_path "${XDG_CONFIG_HOME:-$HOME/.config}" systemd/user/centraldark-device-agent.service)" || path_error
  SERVICE_SCOPE=user
  WANTED_TARGET=default.target
  RUN_USER="$(id -un)"
  RUN_GROUP="$(id -gn)"
fi
DEST="$BASE/$VERSION"
[[ "$(realpath -m -- "$DEST")" == "$DEST" ]] || path_error

UNIT_SEEN=0
INSTALLED=""
INSTALLED_VERSION=""
INSTALLED_NODE=""
if [[ -e "$UNIT" || -L "$UNIT" ]]; then
  UNIT_SEEN=1
  if [[ -f "$UNIT" && ! -L "$UNIT" && -r "$UNIT" ]] &&
     { grep -Fxq "Environment=CENTRALDARK_DEVICE_SESSION_FILE=$STATE" "$UNIT" || grep -Fxq "Environment=\"CENTRALDARK_DEVICE_SESSION_FILE=$STATE\"" "$UNIT"; } &&
     { [[ "$SERVICE_SCOPE" == user ]] || { grep -Fxq "User=$RUN_USER" "$UNIT" && grep -Fxq "Group=$RUN_GROUP" "$UNIT"; }; }; then
    mapfile -t execs < <(grep '^ExecStart=' "$UNIT" || true)
    if [[ "${#execs[@]}" == 1 ]]; then
      exec_line="${execs[0]#ExecStart=}"
      quoted_exec='^"([^"]+)"[[:space:]]+"([^"]+)"[[:space:]]+remote[[:space:]]+--resume$'
      legacy_exec='^([^[:space:]"]+)[[:space:]]+([^[:space:]"]+)[[:space:]]+remote[[:space:]]+--resume$'
      unit_node=""; command_path=""
      if [[ "$exec_line" =~ $quoted_exec || "$exec_line" =~ $legacy_exec ]]; then
        unit_node="${BASH_REMATCH[1]}"; command_path="${BASH_REMATCH[2]}"
      fi
      if valid_absolute_path "$unit_node" && valid_absolute_path "$command_path" && [[ "$command_path" == "$BASE/"*"/centraldark/cli.mjs" ]]; then
        candidate="${command_path%/centraldark/cli.mjs}"
        candidate_version="${candidate#"$BASE/"}"
        if [[ "$candidate_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9]+)*$ && -d "$candidate" && ! -L "$candidate" && "$(realpath -m -- "$candidate")" == "$candidate" &&
          -f "$candidate/centraldark/cli.mjs" && "$(realpath -m -- "$candidate/centraldark/cli.mjs")" == "$candidate/centraldark/cli.mjs" &&
          -f "$candidate/centraldark/device-session.mjs" && "$(realpath -m -- "$candidate/centraldark/device-session.mjs")" == "$candidate/centraldark/device-session.mjs" &&
          -s "$candidate/dist/commander-tool-manifest.json" && "$(realpath -m -- "$candidate/dist/commander-tool-manifest.json")" == "$candidate/dist/commander-tool-manifest.json" ]]; then
          INSTALLED="$candidate"
          INSTALLED_VERSION="$candidate_version"
          INSTALLED_NODE="$unit_node"
        fi
      fi
    fi
  fi
fi

service_state() {
  local value
  if [[ "$SERVICE_SCOPE" == user ]]; then value="$(systemctl --user is-active centraldark-device-agent.service 2>/dev/null || true)"
  else value="$(systemctl is-active centraldark-device-agent.service 2>/dev/null || true)"; fi
  case "$value" in active|inactive|failed|activating|deactivating) printf '%s' "$value";; *) printf unknown;; esac
}
NODE="${NODE_OVERRIDE:-${INSTALLED_NODE:-$(command -v node || true)}}"
if [[ -n "$NODE" ]]; then
  NODE="$(realpath -e -- "$NODE" 2>/dev/null || true)"
  valid_absolute_path "$NODE" || NODE=""
fi
node_available() {
  [[ -n "$NODE" && -x "$NODE" ]] &&
    "$NODE" -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major < 22 || (major === 22 && minor < 12) ? 1 : 0)' >/dev/null 2>&1
}
session_is_persistent() {
  local path="$1"
  [[ -f "$STATE" && ! -L "$STATE" ]] && node_available &&
    "$NODE" --input-type=module -e '
      import {pathToFileURL} from "node:url";
      try {const {fileStorage}=await import(pathToFileURL(process.argv[1]).href);
        const s=fileStorage(process.argv[2]).load();process.exit(s?.binding_mode==="persistent"?0:1);}
      catch {process.exit(1);}
    ' "$path/centraldark/device-session.mjs" "$STATE" >/dev/null 2>&1
}
session_writer_free() {
  local path="$1"
  "$NODE" --input-type=module -e '
    import {pathToFileURL} from "node:url";
    try { const {fileStorage}=await import(pathToFileURL(process.argv[1]).href);
      const release=await fileStorage(process.argv[2]).acquire(); await release(); }
    catch {process.exit(1);}
  ' "$path/centraldark/device-session.mjs" "$STATE" >/dev/null 2>&1
}
# Do not print process command lines. The native CLI is distinct from RDC.
# A foreground/candidate executor must be handed off before a new service.
no_other_agent() {
  local rc=0 pids pid exclude="${1-}"
  if [[ "$MODE" == root ]]; then
    root_discover_other_agents && (("${#ROOT_OTHER_USERS[@]}" == 0)) || { echo "Outro agente apareceu; nenhuma instalação iniciada." >&2; return 1; }
  fi
  command -v pgrep >/dev/null || { echo "Não foi possível confirmar ausência de outro agente CentralDark." >&2; return 1; }
  pids="$(pgrep -u "$RUN_USER" -f '(^|[[:space:]])([^[:space:]]*/)?centraldark/cli\.mjs[[:space:]]+remote([[:space:]]+--(resume|enroll))?[[:space:]]*$' 2>/dev/null)" || rc=$?
  [[ "$rc" == 1 ]] && return 0
  if [[ "$rc" == 0 && -n "$pids" && -n "$exclude" ]]; then
    while IFS= read -r pid; do [[ "$pid" == "$exclude" ]] || { echo "Outro agente CentralDark ativo. Faça a transição planejada." >&2; return 1; }; done <<< "$pids"
    return 0
  fi
  echo "Outro agente CentralDark ativo ou estado não confirmado. Faça a transição planejada; nenhuma sessão foi alterada." >&2
  return 1
}
service_main_pid() {
  local pid
  if [[ "$SERVICE_SCOPE" == user ]]; then pid="$(systemctl --user show centraldark-device-agent.service --property=MainPID --value 2>/dev/null || true)"
  else pid="$(systemctl show centraldark-device-agent.service --property=MainPID --value 2>/dev/null || true)"; fi
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  printf '%s' "$pid"
}
legacy_session_exists() {
  local legacy_state="$HOME/.centraldark/desktop-commander-device.json"
  [[ -e "$legacy_state" || -L "$legacy_state" ]] && [[ "$(realpath -m -- "$legacy_state")" != "$STATE" ]]
}
show_status() {
  local status
  status="$(service_state)"
  if [[ -n "$INSTALLED" ]]; then printf 'Instalação local: ENCONTRADA (%s)\n' "$INSTALLED_VERSION"
  elif [[ "$UNIT_SEEN" == 1 || -e "$DEST" || -L "$DEST" ]]; then printf 'Instalação local: NÃO CONFIRMADA (preservada)\n'
  else printf 'Instalação local: NÃO ENCONTRADA\n'; fi
  case "$status" in
    active) printf 'Serviço: ATIVO (não comprova conexão remota)\n';;
    inactive) printf 'Serviço: INATIVO\n';;
    failed) printf 'Serviço: FALHOU\n';;
    activating|deactivating) printf 'Serviço: EM TRANSIÇÃO\n';;
    *) printf 'Serviço: NÃO CONFIRMADO\n';;
  esac
  if [[ -n "$INSTALLED" ]] && session_is_persistent "$INSTALLED"; then printf 'Vínculo local: PERSISTENTE (sessão preservada)\n'
  elif [[ -e "$STATE" || -L "$STATE" ]]; then printf 'Vínculo local: NÃO CONFIRMADO (arquivo preservado)\n'
  else printf 'Vínculo local: NÃO ENCONTRADO\n'; fi
}
require_installed() {
  [[ -n "$INSTALLED" ]] || { echo "Instalação não confirmada. Nenhuma ação executada." >&2; exit 1; }
}
tty_fd=""
open_tty() {
  [[ -n "$tty_fd" && -t "$tty_fd" ]] && return 0
  tty_fd=""
  # curl | bash owns stdin; read only the real controlling terminal.
  if { exec {tty_fd}<>/dev/tty; } 2>/dev/null && [[ -t "$tty_fd" ]]; then return 0; fi
  tty_fd=""
  return 1
}
menu() {
  local choice status
  status="$(show_status)"
  status="${status//Instalação local:/Instalação:}"
  status="${status//Serviço:/Agente:}"
  status="${status//não comprova conexão remota/conexão remota não confirmada}"
  status="${status//Vínculo local:/Vínculo:}"
  status="${status//PERSISTENTE (sessão preservada)/SALVO (preservado)}"
  open_tty || true
  if ! choose_menu "$tty_fd" "Agente remoto Linux" "$status" '1|Estado do agente' '2|Verificar configuração' '3|Vincular dispositivo (se ainda não vinculado)' '4|Reconectar' "5|Atualizar Commander ($VERSION)" '6|Ajuda' '7|Permissões' '0|Sair'; then
    printf '\nTerminal não interativo. Nenhuma ação executada.\n'
    usage
    exit 0
  fi
  choice="$MENU_CHOICE"
  case "$choice" in
    1) ACTION=status;; 2) ACTION=check;; 3) ACTION=enroll;;
    4) ACTION=resume;; 5) ACTION=update;; 6) usage; exit 0;;
    7) ACTION=permissions;;
    0|'') exit 0;; *) echo "Opção inválida. Nenhuma ação executada." >&2; exit 2;;
  esac
}
if [[ "$ACTION" == auto && -n "$INSTALLED" ]]; then menu; fi
if [[ "$ACTION" == status ]]; then show_status; exit 0; fi
# An administrator action cannot execute a runtime or entrypoint writable by another owner.
permissions_root_path_secure() {
  local p="$1" owner mode
  [[ "$(realpath -e -- "$p" 2>/dev/null)" == "$p" ]] || return 1
  while :; do
    [[ ! -L "$p" ]] || return 1
    read -r owner mode < <(stat -c '%u %a' -- "$p" 2>/dev/null) || return 1
    [[ "$owner" == 0 && "$mode" =~ ^[0-7]{3,4}$ ]] && (((8#$mode & 8#022) == 0)) || return 1
    [[ "$p" == / ]] && break
    p="${p%/*}"; p="${p:-/}"
  done
}
# Only the installed owner's native CLI can inspect or change continuous access.
# Do not pass a challenge, approve a prompt, start another agent or pair again.
permissions_menu() {
  local choice permission_action module status
  require_installed
  open_tty || { echo "Abra um terminal interativo para acessar permissões. Nenhuma ação executada." >&2; exit 2; }
  module="$INSTALLED/centraldark/linux-continuous-scope.mjs"
  if [[ ! -f "$module" || -L "$module" || "$(realpath -e -- "$module" 2>/dev/null)" != "$module" ]]; then
    echo "Acesso contínuo indisponível nesta instalação. Atualize o Commander para usar esta opção. Nenhuma permissão alterada." >&2; exit 1
  fi
  # Ignore a runtime override for this action; use the exact runtime of the installed service.
  NODE="$(realpath -e -- "$INSTALLED_NODE" 2>/dev/null || true)"
  valid_absolute_path "$NODE" || { echo "Runtime da instalação não confirmado. Nenhuma permissão alterada." >&2; exit 1; }
  if [[ "$MODE" == root ]] &&
     ! { permissions_root_path_secure "$NODE" && permissions_root_path_secure "$INSTALLED/centraldark/cli.mjs" &&
         permissions_root_path_secure "$INSTALLED/centraldark/device-session.mjs" &&
         permissions_root_path_secure "$module" && permissions_root_path_secure "$STATE"; }; then
    echo "Arquivos de administrador não confirmados como protegidos. Nenhuma permissão alterada." >&2; exit 1
  fi
  node_available || { echo "Node.js 22.12 ou superior é necessário." >&2; exit 1; }
  session_is_persistent "$INSTALLED" || { echo "Vínculo local persistente não confirmado. Nenhuma permissão alterada." >&2; exit 1; }
  status=$'O acesso contínuo vale apenas para as pastas e comandos literais escolhidos pelo proprietário.\nFora desse escopo, continuam valendo os controles existentes. Você pode desativar o acesso contínuo neste menu.'
  choose_menu "$tty_fd" "Permissões do agente" "$status" '1|Acesso contínuo' '2|Ver permissões' '3|Desativar acesso contínuo' '0|Sair' || exit 2
  choice="$MENU_CHOICE"
  case "$choice" in
    1) permission_action=--continuous-access;;
    2) permission_action=--continuous-status;;
    3) permission_action=--continuous-disable;;
    0|'') exit 0;;
    *) echo "Opção inválida. Nenhuma ação executada." >&2; exit 2;;
  esac
  # Preserve terminal and the same session; the helper owns review and explicit consent.
  CENTRALDARK_DEVICE_SESSION_FILE="$STATE" "$NODE" "$INSTALLED/centraldark/cli.mjs" remote "$permission_action" <&"$tty_fd" >&"$tty_fd" 2>&"$tty_fd"
}
if [[ "$ACTION" == permissions ]]; then permissions_menu; exit 0; fi
if [[ "$ACTION" == check ]]; then
  require_installed
  node_available || { echo "Node.js 22.12 ou superior é necessário." >&2; exit 1; }
  CENTRALDARK_DEVICE_SESSION_FILE="$STATE" "$NODE" "$INSTALLED/centraldark/cli.mjs" remote --check
  exit 0
fi
if [[ "$ACTION" == enroll ]]; then
  require_installed
  [[ ! -e "$STATE" && ! -L "$STATE" ]] || { echo "Já existe uma sessão local. Preservada; use retomar ou consulte o estado." >&2; exit 1; }
  status="$(service_state)"
  [[ "$status" == inactive || "$status" == failed ]] || { echo "Serviço ativo, em transição ou não confirmado. Nenhum novo vínculo iniciado." >&2; exit 1; }
  no_other_agent || exit 1
  if legacy_session_exists; then echo "Sessão CentralDark anterior preservada. Faça a transição planejada sem novo vínculo." >&2; exit 1; fi
  open_tty || { echo "Abra um terminal interativo para autorizar o dispositivo." >&2; exit 1; }
  node_available || { echo "Node.js 22.12 ou superior é necessário." >&2; exit 1; }
  CENTRALDARK_DEVICE_SESSION_FILE="$STATE" "$NODE" "$INSTALLED/centraldark/cli.mjs" remote --enroll <&"$tty_fd"
  session_is_persistent "$INSTALLED" || { echo "Vínculo persistente não confirmado." >&2; exit 1; }
  printf 'Sessão local autorizada. Use retomar para iniciar o serviço existente.\n'
  exit 0
fi
if [[ "$ACTION" == resume ]]; then
  require_installed
  status="$(service_state)"
  if [[ "$status" == active ]]; then printf 'Serviço já ativo. Nenhum processo adicional iniciado.\n'; exit 0; fi
  [[ "$status" == inactive || "$status" == failed ]] || { echo "Estado do serviço não confirmado. Nenhum processo iniciado." >&2; exit 1; }
  session_is_persistent "$INSTALLED" || { echo "Sessão local persistente não confirmada. Nenhum novo pareamento iniciado." >&2; exit 1; }
  no_other_agent && session_writer_free "$INSTALLED" || { echo "Escritor da sessão local não disponível; preserve o cliente atual." >&2; exit 1; }
  if [[ "$SERVICE_SCOPE" == system ]]; then systemctl start centraldark-device-agent.service
  elif [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl start centraldark-device-agent.service
  else systemctl --user start centraldark-device-agent.service; fi
  [[ "$(service_state)" == active ]] || { echo "Serviço não confirmado após a solicitação." >&2; exit 1; }
  printf 'Serviço ativo. A conexão remota ainda deve ser confirmada no painel.\n'
  exit 0
fi
if [[ -n "$INSTALLED" ]]; then
  [[ "$ACTION" == update ]] || { echo "Instalação existente preservada. Use --update para aplicar uma versão assinada."; exit 0; }
  if [[ "$INSTALLED_VERSION" == "$VERSION" ]]; then printf 'Versão %s já instalada. Nenhuma reinstalação executada.\n' "$VERSION"; exit 0; fi
  session_is_persistent "$INSTALLED" || { echo "Sessão local não confirmada. Atualização não iniciada." >&2; exit 1; }
  unit_before="$(sha256sum "$UNIT" | cut -d' ' -f1)"
  status="$(service_state)"
  if [[ "$status" == active ]]; then
    own_pid="$(service_main_pid)" || { echo "Serviço anterior sem PID confirmado. Atualização não iniciada." >&2; exit 1; }
    no_other_agent "$own_pid" || exit 1
  elif [[ "$status" == inactive || "$status" == failed ]]; then
    no_other_agent && session_writer_free "$INSTALLED" || { echo "Sessão local em uso. Atualização não iniciada." >&2; exit 1; }
  else echo "Estado do serviço não confirmado. Atualização não iniciada." >&2; exit 1; fi
elif [[ "$UNIT_SEEN" == 1 || -e "$DEST" || -L "$DEST" ]]; then
  echo "Instalação anterior não confirmada. Arquivos e serviço preservados; investigue antes de instalar." >&2; exit 1
elif [[ "$ACTION" == update ]]; then
  echo "Nenhuma instalação confirmada para atualizar. Use --install." >&2; exit 1
else
  status="$(service_state)"
  [[ "$status" != active && "$status" != activating && "$status" != deactivating ]] || { echo "Serviço anterior ativo ou em transição; instalação não iniciada." >&2; exit 1; }
  no_other_agent || exit 1
  if legacy_session_exists; then
    echo "Sessão CentralDark anterior encontrada fora do destino do serviço. Faça a transição planejada sem novo vínculo." >&2; exit 1
  fi
  if ! open_tty; then
    [[ "$ACTION" == install && -s "$STATE" && -f "$STATE" && ! -L "$STATE" ]] || { echo "Instalação não interativa exige --install e sessão local existente. Abra terminal para autorizar." >&2; exit 1; }
  fi
fi

if [[ "$MODE" == user-systemd ]]; then
  command -v sudo >/dev/null || { echo "sudo é necessário para registrar o serviço do sistema." >&2; exit 1; }
  sudo -v
fi

for tool in curl tar sha256sum openssl base64; do command -v "$tool" >/dev/null || { echo "Dependência ausente: $tool" >&2; exit 1; }; done
[[ -n "$NODE" && -x "$NODE" ]] || { echo "Node.js não encontrado. Use --node /caminho/node com Node 22.12+ instalado." >&2; exit 1; }
if ! node_available; then
  echo "Node.js 22.12 ou superior é necessário." >&2; exit 1
fi
NPM="$(dirname "$NODE")/npm"
[[ -x "$NPM" ]] || NPM="$(command -v npm || true)"
[[ -n "$NPM" && -x "$NPM" ]] || { echo "npm não encontrado junto ao Node.js." >&2; exit 1; }

if [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl show-environment >/dev/null
elif [[ "$SERVICE_SCOPE" == user ]]; then
  systemctl --user show-environment >/dev/null 2>&1 || { echo "systemd --user não está disponível. Use --user-systemd para registrar um serviço de sistema que executa sob seu usuário." >&2; exit 1; }
fi

TMP="$(mktemp -d)"
STAGE=""
SWITCHED=0
WAS_ACTIVE=0
OLD_UNIT=""
rollback() {
  local rc=$?
  if [[ "$rc" -ne 0 && ( "$SWITCHED" == 1 || "$WAS_ACTIVE" == 1 ) ]]; then
    if [[ "$SERVICE_SCOPE" == system ]]; then systemctl stop centraldark-device-agent.service >/dev/null 2>&1 || true
    elif [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl stop centraldark-device-agent.service >/dev/null 2>&1 || true
    else systemctl --user stop centraldark-device-agent.service >/dev/null 2>&1 || true; fi
    if [[ "$SWITCHED" == 1 ]]; then
      [[ ! -d "$DEST" ]] || mv "$DEST" "$TMP/failed-install"
      [[ ! -d "$TMP/previous-install" ]] || mv "$TMP/previous-install" "$DEST"
      if [[ "$SERVICE_SCOPE" == system-user ]]; then
        if [[ "$OLD_UNIT" == 1 ]]; then sudo install -m 0644 "$TMP/previous-unit" "$UNIT"
        else sudo rm -f "$UNIT"; fi
      elif [[ "$OLD_UNIT" == 1 ]]; then cp -p "$TMP/previous-unit" "$UNIT"
      else rm -f "$UNIT"; fi
    fi
    if [[ "$SERVICE_SCOPE" == system ]]; then
      systemctl daemon-reload >/dev/null 2>&1 || true
      [[ "$WAS_ACTIVE" != 1 ]] || systemctl start centraldark-device-agent.service >/dev/null 2>&1 || true
    elif [[ "$SERVICE_SCOPE" == system-user ]]; then
      sudo systemctl daemon-reload >/dev/null 2>&1 || true
      [[ "$WAS_ACTIVE" != 1 ]] || sudo systemctl start centraldark-device-agent.service >/dev/null 2>&1 || true
    else
      systemctl --user daemon-reload >/dev/null 2>&1 || true
      [[ "$WAS_ACTIVE" != 1 ]] || systemctl --user start centraldark-device-agent.service >/dev/null 2>&1 || true
    fi
    echo "Falha ao ativar a nova versão; instalação e unidade anteriores foram restauradas." >&2
  fi
  [[ -z "$STAGE" || ! -d "$STAGE" ]] || rm -rf "$STAGE"
  rm -rf "$TMP"
  return "$rc"
}
trap rollback EXIT
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "$RELEASE_BASE/$ARCHIVE" -o "$TMP/$ARCHIVE"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "$RELEASE_BASE/$ARCHIVE.sha256" -o "$TMP/$ARCHIVE.sha256"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "$RELEASE_BASE/$ARCHIVE.sha256.sig" -o "$TMP/$ARCHIVE.sha256.sig"
grep -Eq "^[a-f0-9]{64}  ${ARCHIVE//./\\.}$" "$TMP/$ARCHIVE.sha256" || { echo "Manifesto SHA-256 inválido." >&2; exit 1; }
printf '%s' "$TRUSTED_PUBLIC_KEY_B64" | base64 -d > "$TMP/trusted-release-key.pem"
if ! openssl dgst -sha256 -verify "$TMP/trusted-release-key.pem" -signature "$TMP/$ARCHIVE.sha256.sig" "$TMP/$ARCHIVE.sha256" | grep -qx 'Verified OK'; then
  echo "Assinatura do manifesto não confere com a chave confiável." >&2; exit 1
fi
(cd "$TMP" && sha256sum --check "$ARCHIVE.sha256")
tar -xzf "$TMP/$ARCHIVE" -C "$TMP"
[[ -s "$TMP/centraldark-device/centraldark/cli.mjs" && -s "$TMP/centraldark-device/dist/commander-tool-manifest.json" ]] || { echo "Bundle assinado incompleto." >&2; exit 1; }

[[ "$(realpath -m -- "$BASE")" == "$BASE" && "$(realpath -m -- "$STATE")" == "$STATE" && "$(realpath -m -- "$UNIT")" == "$UNIT" ]] || path_error
expected_base="$BASE"; expected_state="$STATE"
BASE="$(mkdir -p "$BASE" && cd "$BASE" && pwd -P)"
STATE_DIR="$(mkdir -p "$(dirname "$STATE")" && cd "$(dirname "$STATE")" && pwd -P)"
STATE="$STATE_DIR/$(basename "$STATE")"
[[ "$BASE" == "$expected_base" && "$STATE" == "$expected_state" ]] || path_error
chmod 0700 "$STATE_DIR"
DEST="$BASE/$VERSION"
STAGE="$BASE/.${VERSION}.stage.$$"
mkdir -m 0700 "$STAGE"
cp -R "$TMP/centraldark-device/." "$STAGE/"
(cd "$STAGE" && "$NPM" ci --omit=dev --ignore-scripts --no-audit --no-fund)
chmod 0700 "$STAGE/centraldark/cli.mjs"

SERVICE_ACTIVE=0
if [[ "$SERVICE_SCOPE" == system ]]; then
  systemctl is-active --quiet centraldark-device-agent.service && SERVICE_ACTIVE=1 || true
elif [[ "$SERVICE_SCOPE" == system-user ]]; then
  sudo systemctl is-active --quiet centraldark-device-agent.service && SERVICE_ACTIVE=1 || true
else
  systemctl --user is-active --quiet centraldark-device-agent.service && SERVICE_ACTIVE=1 || true
fi
if [[ "$SERVICE_ACTIVE" == 1 && ! -s "$STATE" ]]; then
  echo "Serviço anterior ativo sem sessão local segura; preservado. Investigue antes de reinstalar." >&2; exit 1
fi

if [[ ! -e "$STATE" && ! -L "$STATE" ]]; then
  no_other_agent || exit 1
  if legacy_session_exists; then echo "Sessão CentralDark anterior preservada. Nenhum novo vínculo iniciado." >&2; exit 1; fi
  open_tty || { echo "Abra terminal interativo para autorizar; nenhuma sessão foi alterada." >&2; exit 1; }
  echo "Autorizando no terminal sob $RUN_USER. Confirme o código no navegador; não use sudo na opção de usuário."
  CENTRALDARK_DEVICE_SESSION_FILE="$STATE" "$NODE" "$STAGE/centraldark/cli.mjs" remote --enroll <&"$tty_fd"
fi
if ! session_is_persistent "$STAGE"; then
  echo "A sessão autorizada não é persistente. Selecione vínculo persistente no consentimento e execute o instalador novamente." >&2; exit 1
fi

if [[ "$SERVICE_ACTIVE" != 1 ]]; then
  no_other_agent && session_writer_free "$STAGE" || { echo "Sessão local em uso; faça a transição planejada antes de ativar." >&2; exit 1; }
fi

UNIT_TMP="$TMP/centraldark-device.service"
cat > "$UNIT_TMP" <<EOF
[Unit]
Description=CentralDark Headless Remote Device Agent
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
NoNewPrivileges=true
Environment="CENTRALDARK_DEVICE_SESSION_FILE=$STATE"
ExecStart="$NODE" "$DEST/centraldark/cli.mjs" remote --resume
Restart=on-failure
RestartSec=5
RestartPreventExitStatus=78

[Install]
WantedBy=$WANTED_TARGET
EOF
if [[ "$SERVICE_SCOPE" != user ]]; then
  # NoNewPrivileges applies to both managers. Insert explicit account and
  # filesystem hardening only for system units; the user manager retains its UID.
  sed -i "/^Type=simple$/a User=$RUN_USER\nGroup=$RUN_GROUP\nProtectSystem=full\nProtectHome=read-only\nReadWritePaths=\"$STATE_DIR\"" "$UNIT_TMP"
else
  sed -i '/^Wants=network-online.target$/d; /^After=network-online.target$/d' "$UNIT_TMP"
fi

# Last owner/readiness check after all downloads/npm and immediately before
# stopping or replacing the exact unit. An unexpected contender is preserved.
if [[ -n "$INSTALLED" ]]; then
  [[ -f "$UNIT" && ! -L "$UNIT" && "$(sha256sum "$UNIT" | cut -d' ' -f1)" == "$unit_before" ]] || { echo "Unidade mudou durante a preparação. Atualização não iniciada." >&2; exit 1; }
  if [[ "$SERVICE_ACTIVE" == 1 ]]; then
    [[ "$(service_state)" == active ]] || { echo "Estado do serviço mudou. Atualização não iniciada." >&2; exit 1; }
    current_pid="$(service_main_pid)" || { echo "PID do serviço não confirmado." >&2; exit 1; }
    [[ "${own_pid-}" == "$current_pid" ]] && no_other_agent "$current_pid" || { echo "Outro processo ou serviço mudou durante a preparação." >&2; exit 1; }
  else
    [[ -z "${own_pid-}" ]] || { echo "Serviço anterior mudou de estado durante a preparação." >&2; exit 1; }
    status="$(service_state)"
    [[ "$status" == inactive || "$status" == failed ]] && no_other_agent && session_writer_free "$STAGE" || { echo "Sessão ou serviço mudou durante a preparação." >&2; exit 1; }
  fi
else
  [[ ! -e "$UNIT" && ! -L "$UNIT" ]] || { echo "Unidade apareceu durante a preparação. Instalação não iniciada." >&2; exit 1; }
  status="$(service_state)"
  [[ "$status" != active && "$status" != activating && "$status" != deactivating ]] && no_other_agent && session_writer_free "$STAGE" || { echo "Outro agente apareceu durante a preparação. Instalação não iniciada." >&2; exit 1; }
fi

if [[ "$SERVICE_ACTIVE" == 1 ]]; then
  if [[ "$SERVICE_SCOPE" == system ]]; then systemctl stop centraldark-device-agent.service
  elif [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl stop centraldark-device-agent.service
  else systemctl --user stop centraldark-device-agent.service; fi
  WAS_ACTIVE=1
  no_other_agent && session_writer_free "$STAGE" || { echo "Sessão em uso após parar o serviço; restaurando instalação anterior." >&2; exit 1; }
fi
if [[ -f "$UNIT" ]]; then
  if [[ "$SERVICE_SCOPE" == system-user ]]; then cp --preserve=mode,timestamps "$UNIT" "$TMP/previous-unit"
  else cp -p "$UNIT" "$TMP/previous-unit"; fi
  OLD_UNIT=1
fi
SWITCHED=1
if [[ -d "$DEST" ]]; then mv "$DEST" "$TMP/previous-install"; fi
mv "$STAGE" "$DEST"
STAGE=""
if [[ "$SERVICE_SCOPE" == system ]]; then
  install -m 0644 "$TMP/centraldark-device.service" "$UNIT"
  systemctl daemon-reload
  systemctl enable --now centraldark-device-agent.service
elif [[ "$SERVICE_SCOPE" == system-user ]]; then
  sudo install -m 0644 "$TMP/centraldark-device.service" "$UNIT"
  sudo systemctl daemon-reload
  sudo systemctl enable --now centraldark-device-agent.service
else
  mkdir -p "$(dirname "$UNIT")"
  cp "$TMP/centraldark-device.service" "$UNIT"
  systemctl --user daemon-reload
  systemctl --user enable --now centraldark-device-agent.service
fi

if [[ "$SERVICE_SCOPE" == system ]]; then systemctl is-active --quiet centraldark-device-agent.service
elif [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl is-active --quiet centraldark-device-agent.service
else systemctl --user is-active --quiet centraldark-device-agent.service; fi
printf 'Agente ativo como %s. RDC não foi alterado.\n' "$RUN_USER"
printf 'Motor manifest SHA-256 para configurar no Commander servidor: '
sha256sum "$DEST/dist/commander-tool-manifest.json" | cut -d' ' -f1
if [[ "$SERVICE_SCOPE" == user ]]; then echo "Para iniciar antes do login, habilite linger: sudo loginctl enable-linger $RUN_USER"; fi
