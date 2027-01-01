import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const digestPattern = /^[0-9a-f]{64}$/;
const permitLifetimeMs = 60000;

function sameShape(kind, binding) {
  if (!binding || !uuidPattern.test(binding.id || "") || !digestPattern.test(binding.digest || "")) return false;
  if (kind === "toolset") return Object.keys(binding).length === 2;
  return kind === "hostname" && Object.keys(binding).length === 3 && digestPattern.test(binding.policyDigest || "");
}

function location(sessionFile, kind, binding, create) {
  if (process.platform !== "linux" || !sameShape(kind, binding)) throw new Error("INVALID_LOCAL_APPROVAL");
  const path = join(dirname(resolve(sessionFile)), "linux-mcp-approvals");
  if (create) mkdirSync(path, {recursive:true,mode:0o700});
  const stats = lstatSync(path);
  if (!stats.isDirectory() || stats.uid !== process.getuid() || (stats.mode & 0o777) !== 0o700 ||
      realpathSync(path) !== path) throw new Error("UNSAFE_LOCAL_APPROVAL_DIRECTORY");
  return join(path, kind + "-" + binding.id);
}

export function writeLinuxPermit(sessionFile, kind, binding, now = Date.now()) {
  const path = location(sessionFile, kind, binding, true);
  writeFileSync(path, JSON.stringify({ ...binding, expiresAt:now + permitLifetimeMs }) + "\n",
    {encoding:"utf8",mode:0o600,flag:"wx"});
}

export function consumeLinuxPermit(sessionFile, kind, binding, {now=Date.now(),deadline=Infinity} = {}) {
  try {
    const path = location(sessionFile, kind, binding, false);
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stats = fstatSync(fd);
      if (!stats.isFile() || stats.nlink !== 1 || stats.uid !== process.getuid() ||
          (stats.mode & 0o777) !== 0o600 || stats.size < 1 || stats.size > 512) return false;
      const {expiresAt,...stored} = JSON.parse(readFileSync(fd, "utf8"));
      if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now+permitLifetimeMs) {
        unlinkSync(path);
        return false;
      }
      if (deadline <= now || !sameShape(kind,stored) ||
          Object.keys(binding).some(key => binding[key] !== stored[key])) return false;
      unlinkSync(path);
      return true;
    } finally { closeSync(fd); }
  } catch { return false; }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [kind,id,digest,policyDigest,...extra] = process.argv.slice(2);
  const binding = policyDigest ? {id,digest,policyDigest} : {id,digest};
  const session = process.env.CENTRALDARK_DEVICE_SESSION_FILE ||
    join(homedir(), ".centraldark", "desktop-commander-device.json");
  try {
    if (!process.stdin.isTTY || !process.stdout.isTTY || extra.length || !sameShape(kind,binding))
      throw new Error("Abra um terminal Linux interativo como o usuário do serviço e copie o comando exibido pelo agente.");
    const { createInterface } = await import("node:readline/promises");
    const input = createInterface({input:process.stdin,output:process.stdout});
    try {
      const scope = kind === "toolset" ? "o conjunto exibido de leituras e prova hostname" : "uma execução de /usr/bin/hostname";
      const reply = await input.question("Autorizar " + scope + " para " + id + "? Digite SIM: ");
      if (reply !== "SIM") throw new Error("Autorização local não concedida.");
    } finally { input.close(); }
    writeLinuxPermit(session,kind,binding);
    console.log("Autorização local registrada. Válida por 60 segundos e um único uso.");
  } catch (error) {
    console.error(error.code === "EEXIST" ? "Já há uma autorização local para este pedido." : error.message);
    process.exitCode = 1;
  }
}
