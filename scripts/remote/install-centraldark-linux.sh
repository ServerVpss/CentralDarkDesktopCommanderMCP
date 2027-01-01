#!/usr/bin/env bash
set -euo pipefail

VERSION="@CENTRALDARK_RELEASE_VERSION@"
RELEASE_BASE="@CENTRALDARK_RELEASE_BASE@"
TRUSTED_PUBLIC_KEY_B64="@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@"
if [[ "$VERSION" == @* || "$RELEASE_BASE" == @* || "$TRUSTED_PUBLIC_KEY_B64" == @* ]]; then
  echo "Instalador sem versão, origem e chave confiável. Use o instalador renderizado do release assinado." >&2
  exit 1
fi
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9]+)*$ ]] || { echo "Versão inválida no instalador." >&2; exit 1; }
[[ "$RELEASE_BASE" == "https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/download/v${VERSION}" ]] || { echo "Origem de release inválida." >&2; exit 1; }
ARCHIVE="centraldark-linux-device-${VERSION}.tar.gz"
MODE=user
NODE_OVERRIDE=""

usage() { echo "Uso: $0 [--user|--user-systemd|--root] [--node /caminho/node]"; }
while (($#)); do
  case "$1" in
    --user) MODE=user ;;
    --user-systemd) MODE=user-systemd ;;
    --root) MODE=root ;;
    --node) NODE_OVERRIDE="${2-}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
  shift
done

if [[ "$MODE" == root && "$(id -u)" -ne 0 ]]; then
  echo "Para executar como root, rode sudo bash $0 --root [--node /caminho/node]." >&2; exit 2
fi
if [[ "$MODE" != root && "$(id -u)" -eq 0 ]]; then
  echo "A instalação de usuário precisa iniciar como esse usuário, sem sudo." >&2; exit 2
fi
if [[ "$MODE" == user-systemd ]]; then
  command -v sudo >/dev/null || { echo "sudo é necessário para registrar o serviço do sistema." >&2; exit 1; }
  sudo -v
fi

for tool in curl tar sha256sum openssl base64; do command -v "$tool" >/dev/null || { echo "Dependência ausente: $tool" >&2; exit 1; }; done
NODE="${NODE_OVERRIDE:-$(command -v node || true)}"
[[ -n "$NODE" && -x "$NODE" ]] || { echo "Node.js não encontrado. Use --node /caminho/node com Node 22.12+ instalado." >&2; exit 1; }
if ! "$NODE" -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major < 22 || (major === 22 && minor < 12) ? 1 : 0)'; then
  echo "Node.js 22.12 ou superior é necessário." >&2; exit 1
fi
NPM="$(dirname "$NODE")/npm"
[[ -x "$NPM" ]] || NPM="$(command -v npm || true)"
[[ -n "$NPM" && -x "$NPM" ]] || { echo "npm não encontrado junto ao Node.js." >&2; exit 1; }

if [[ "$MODE" == root ]]; then
  BASE=/opt/centraldark/desktop-commander
  STATE=/var/lib/centraldark/desktop-commander-device.json
  UNIT=/etc/systemd/system/centraldark-device-agent.service
  SERVICE_SCOPE=system
  WANTED_TARGET=multi-user.target
  RUN_USER=root
  RUN_GROUP=root
elif [[ "$MODE" == user-systemd ]]; then
  BASE="${XDG_DATA_HOME:-$HOME/.local/share}/centraldark/desktop-commander"
  STATE="${XDG_STATE_HOME:-$HOME/.local/state}/centraldark/desktop-commander-device.json"
  UNIT=/etc/systemd/system/centraldark-device-agent.service
  SERVICE_SCOPE=system-user
  WANTED_TARGET=multi-user.target
  RUN_USER="$(id -un)"
  RUN_GROUP="$(id -gn)"
  sudo systemctl show-environment >/dev/null
else
  BASE="${XDG_DATA_HOME:-$HOME/.local/share}/centraldark/desktop-commander"
  STATE="${XDG_STATE_HOME:-$HOME/.local/state}/centraldark/desktop-commander-device.json"
  UNIT="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/centraldark-device-agent.service"
  SERVICE_SCOPE=user
  WANTED_TARGET=default.target
  RUN_USER="$(id -un)"
  RUN_GROUP="$(id -gn)"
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
      if [[ "$OLD_UNIT" == 1 ]]; then cp -p "$TMP/previous-unit" "$UNIT"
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

BASE="$(mkdir -p "$BASE" && cd "$BASE" && pwd)"
STATE_DIR="$(mkdir -p "$(dirname "$STATE")" && cd "$(dirname "$STATE")" && pwd)"
STATE="$STATE_DIR/$(basename "$STATE")"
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

if [[ ! -s "$STATE" ]]; then
  echo "Autorizando no terminal sob $RUN_USER. Confirme o código no navegador; não use sudo na opção de usuário."
  CENTRALDARK_DEVICE_SESSION_FILE="$STATE" "$NODE" "$STAGE/centraldark/cli.mjs" remote --enroll
fi
if ! "$NODE" -e 'const fs=require("node:fs");let s;try{s=JSON.parse(fs.readFileSync(process.argv[1],"utf8"))}catch{process.exit(1)}process.exit(s.binding_mode==="persistent"?0:1)' "$STATE"; then
  echo "A sessão autorizada não é persistente. Selecione vínculo persistente no consentimento e execute o instalador novamente." >&2; exit 1
fi

UNIT_TMP="$TMP/centraldark-device.service"
cat > "$UNIT_TMP" <<EOF
[Unit]
Description=CentralDark Headless Remote Device Agent
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
Environment=CENTRALDARK_DEVICE_SESSION_FILE=$STATE
ExecStart=$NODE $DEST/centraldark/cli.mjs remote --resume
Restart=on-failure
RestartSec=5
RestartPreventExitStatus=78

[Install]
WantedBy=$WANTED_TARGET
EOF
if [[ "$SERVICE_SCOPE" != user ]]; then
  # Insert explicit account and hardening only for system units. A user manager
  # already runs under the target UID and can reject User=/Group= directives.
  sed -i "/^Type=simple$/a User=$RUN_USER\nGroup=$RUN_GROUP\nNoNewPrivileges=true\nProtectSystem=full\nProtectHome=read-only\nReadWritePaths=$STATE_DIR" "$UNIT_TMP"
else
  sed -i '/^Wants=network-online.target$/d; /^After=network-online.target$/d' "$UNIT_TMP"
fi

if [[ "$SERVICE_ACTIVE" == 1 ]]; then
  if [[ "$SERVICE_SCOPE" == system ]]; then systemctl stop centraldark-device-agent.service
  elif [[ "$SERVICE_SCOPE" == system-user ]]; then sudo systemctl stop centraldark-device-agent.service
  else systemctl --user stop centraldark-device-agent.service; fi
  WAS_ACTIVE=1
fi
if [[ -f "$UNIT" ]]; then cp -p "$UNIT" "$TMP/previous-unit"; OLD_UNIT=1; fi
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
