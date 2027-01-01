#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION=""
SIGNING_KEY=""
TRUSTED_PUBLIC_KEY=""
OUT=""
usage() { echo "Uso: $0 --version X.Y.Z --signing-key <arquivo-privado.pem> --trusted-public-key <arquivo-publico.pem> [--output pasta]"; }
while (($#)); do
  case "$1" in
    --version) VERSION="${2-}"; shift 2 ;;
    --signing-key) SIGNING_KEY="${2-}"; shift 2 ;;
    --trusted-public-key) TRUSTED_PUBLIC_KEY="${2-}"; shift 2 ;;
    --output) OUT="${2-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9]+)*$ ]] || { echo "Versão imutável inválida ou ausente." >&2; exit 2; }
[[ -n "$SIGNING_KEY" && -f "$SIGNING_KEY" && -n "$TRUSTED_PUBLIC_KEY" && -f "$TRUSTED_PUBLIC_KEY" ]] || { echo "Informe os arquivos PEM privado e público já aprovados pelo operador." >&2; exit 2; }
[[ -n "$OUT" ]] || OUT="$ROOT/release-artifacts/$VERSION"
[[ ! -e "$OUT" ]] || { echo "A pasta de saída já existe; use uma pasta nova por versão." >&2; exit 2; }
[[ "$(node -p "require('$ROOT/package.json').version")" == "$VERSION" ]] || { echo "--version precisa corresponder ao package.json do checkout." >&2; exit 2; }
[[ -s "$ROOT/dist/commander-tool-manifest.json" && -s "$ROOT/centraldark/cli.mjs" ]] || { echo "Compile primeiro e confirme dist/commander-tool-manifest.json e centraldark/cli.mjs." >&2; exit 1; }

for tool in node openssl sha256sum tar; do command -v "$tool" >/dev/null || { echo "Dependência ausente: $tool" >&2; exit 1; }; done
RELEASE_BASE="https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/download/v${VERSION}"
NAME="centraldark-linux-device-${VERSION}.tar.gz"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT" "$TMP/centraldark-device"

# Confirma que a chave pública ancorada no instalador corresponde à chave de assinatura.
openssl pkey -in "$SIGNING_KEY" -pubout -out "$TMP/from-private.pem" 2>/dev/null || { echo "Chave privada PEM inválida ou não utilizável sem interação." >&2; exit 1; }
openssl pkey -pubin -in "$TRUSTED_PUBLIC_KEY" -outform DER -out "$TMP/trusted.der" 2>/dev/null || { echo "Chave pública PEM inválida." >&2; exit 1; }
openssl pkey -pubin -in "$TMP/from-private.pem" -outform DER -out "$TMP/derived.der" 2>/dev/null
cmp -s "$TMP/trusted.der" "$TMP/derived.der" || { echo "Chaves privada e pública não correspondem." >&2; exit 1; }

cp -R "$ROOT/dist" "$ROOT/centraldark" "$TMP/centraldark-device/"
cp "$ROOT/package.json" "$ROOT/package-lock.json" "$TMP/centraldark-device/"
tar -C "$TMP" -czf "$OUT/$NAME" centraldark-device
(cd "$OUT" && sha256sum "$NAME" > "$NAME.sha256")
openssl dgst -sha256 -sign "$SIGNING_KEY" -out "$OUT/$NAME.sha256.sig" "$OUT/$NAME.sha256"
openssl dgst -sha256 -verify "$TMP/from-private.pem" -signature "$OUT/$NAME.sha256.sig" "$OUT/$NAME.sha256" | grep -qx 'Verified OK'

node --input-type=module - "$ROOT/scripts/remote/install-centraldark-linux.sh" "$OUT/install.sh" "$VERSION" "$RELEASE_BASE" "$TRUSTED_PUBLIC_KEY" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
const [templatePath, outputPath, version, releaseBase, pubkeyPath] = process.argv.slice(2);
const template = readFileSync(templatePath, 'utf8');
const publicKeyB64 = readFileSync(pubkeyPath).toString('base64');
const releasePattern = /^https:\/\/github\.com\/ServerVpss\/CentralDarkDesktopCommanderMCP\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+(?:[.-][A-Za-z0-9]+)*$/;
if (!releasePattern.test(releaseBase) || !/^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9]+)*$/.test(version)) throw new Error('Release URL/version not safe or not immutable');
const rendered = template
  .replaceAll('@CENTRALDARK_RELEASE_VERSION@', version)
  .replaceAll('@CENTRALDARK_RELEASE_BASE@', releaseBase)
  .replaceAll('@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@', publicKeyB64);
if (rendered.includes('@CENTRALDARK_')) throw new Error('Unrendered installer trust placeholder');
writeFileSync(outputPath, rendered, { mode: 0o755, flag: 'wx' });
NODE

printf 'Bundle: %s/%s\n' "$OUT" "$NAME"
printf 'SHA-256: '
cut -d' ' -f1 "$OUT/$NAME.sha256"
printf 'Motor manifest SHA-256 (configure on Commander server): '
sha256sum "$TMP/centraldark-device/dist/commander-tool-manifest.json" | cut -d' ' -f1
printf 'Rendered installer: %s/install.sh\n' "$OUT"
