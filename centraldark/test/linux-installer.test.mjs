import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const installer = readFileSync(new URL("../../scripts/remote/install-centraldark-linux.sh", import.meta.url), "utf8");
const packager = readFileSync(new URL("../../scripts/remote/build-centraldark-linux-release.sh", import.meta.url), "utf8");

test("installer fails closed until an immutable release and trusted public key are rendered", () => {
  assert.match(installer, /@CENTRALDARK_RELEASE_VERSION@/);
  assert.match(installer, /@CENTRALDARK_RELEASE_BASE@/);
  assert.match(installer, /@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@/);
  assert.match(installer, /Instalador sem versão, origem e chave confiável/);
  assert.doesNotMatch(installer, /0\.3\.8-alpha\.0/);
});

test("default one-line targets the current user; root and system unit need explicit modes", () => {
  assert.match(installer, /MODE=user/);
  assert.match(installer, /--root\) MODE=root/);
  assert.match(installer, /--user-systemd\) MODE=user-systemd/);
  assert.match(installer, /remote --enroll/);
  assert.match(installer, /remote --resume/);
  assert.match(installer, /binding_mode==="persistent"/);
  assert.match(installer, /RestartPreventExitStatus=78/);
  assert.doesNotMatch(installer, /rm -rf "\$DEST"/);
});

test("manifest signature is validated before the bundle checksum and install", () => {
  const signatureCheck = installer.indexOf("openssl dgst -sha256 -verify");
  const checksumCheck = installer.indexOf("sha256sum --check");
  const extraction = installer.indexOf("tar -xzf");
  assert.ok(signatureCheck >= 0 && checksumCheck > signatureCheck && extraction > checksumCheck);
});

test("packager requires externally supplied matching PEM keys and signs a pinned release", () => {
  assert.match(packager, /--version/);
  assert.match(packager, /--signing-key/);
  assert.match(packager, /--trusted-public-key/);
  assert.match(packager, /cmp -s/);
  assert.match(packager, /openssl dgst -sha256 -sign/);
  assert.match(packager, /Motor manifest SHA-256/);
  assert.doesNotMatch(packager, /genpkey|genrsa/);
});

test("same-version staging retains the prior install until the new service is active", () => {
  assert.match(installer, /\.\$\{VERSION\}\.stage/);
  assert.match(installer, /previous-install/);
  assert.match(installer, /instalação e unidade anteriores foram restauradas/);
});
