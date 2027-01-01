import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const digestPattern = /^[0-9a-f]{64}$/;
const permitLifetimeMs = 60000;

function sameShape(kind, binding) {
  if (!binding || !uuidPattern.test(binding.id || "") || !digestPattern.test(binding.digest || "")) return false;
  if (kind === "toolset") return Object.keys(binding).length === 2;
  return (kind === "hostname" || kind === "operation") && Object.keys(binding).length === 3 && digestPattern.test(binding.policyDigest || "");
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

// Same owner-only approval directory; review is immutable and used only
// for an interactive description of the exact operation, never service logs.
const REVIEW_MAX_BYTES=300000;
const operationTools=new Set(["write_file","edit_block","start_process"]);
const reviewName=(sessionFile,binding,create)=>location(sessionFile,"operation",binding,create).replace(/operation-([a-f0-9-]+)$/i,"operation-review-$1");
const digestText=text=>createHash("sha256").update(text).digest("hex");
function safeReview(record,binding,now=Date.now(),allowExpired=false){
  if(!record||typeof record!=="object"||Object.keys(record).length!==7||!sameShape("operation",binding)||
    record.id!==binding.id||record.digest!==binding.digest||record.policyDigest!==binding.policyDigest||
    !operationTools.has(record.tool)||typeof record.canonicalArgs!=="string"||Buffer.byteLength(record.canonicalArgs)>131072||
    digestText(record.canonicalArgs)!==binding.digest||!Number.isSafeInteger(record.expiresAt)||
    (!allowExpired&&(record.expiresAt<=now||record.expiresAt>now+125000))||
    !(record.target===null||typeof record.target==="string"&&record.target.startsWith("/")&&!record.target.includes("\0")))return false;
  try{const args=JSON.parse(record.canonicalArgs);return !!args&&typeof args==="object"&&!Array.isArray(args);}catch{return false;}
}
function readReviewFile(path){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stats=fstatSync(fd);
    if(!stats.isFile()||stats.nlink!==1||stats.uid!==process.getuid()||(stats.mode&0o777)!==0o600||
       stats.size<1||stats.size>REVIEW_MAX_BYTES)return null;
    return JSON.parse(readFileSync(fd,"utf8"));
  }finally{closeSync(fd);}
}
function equalReview(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function pruneLinuxReviews(sessionFile,binding,now=Date.now()){
  const base=dirname(reviewName(sessionFile,binding,true));let active=0;
  for(const file of readdirSync(base)){
    if(!/^operation-review-[a-f0-9-]{36}$/i.test(file))continue;
    const p=join(base,file);
    try{
      const record=readReviewFile(p);
      if(!record||file!=="operation-review-"+record.id)continue;
      const b={id:record.id,digest:record.digest,policyDigest:record.policyDigest};
      if(!safeReview(record,b,now,true))continue;
      if(record.expiresAt<=now)unlinkSync(p);else active++;
    }catch{}
  }
  return active;
}
export function writeLinuxReview(sessionFile,binding,{tool,canonicalArgs,target,expiresAt},now=Date.now()){
  const record={...binding,tool,canonicalArgs,target,expiresAt};
  if(!safeReview(record,binding,now))return false;
  const path=reviewName(sessionFile,binding,true);
  try{
    const old=readReviewFile(path);
    return !!old&&safeReview(old,binding,now)&&equalReview(old,record);
  }catch(e){if(e?.code!=="ENOENT")return false;}
  if(pruneLinuxReviews(sessionFile,binding,now)>=16)return false;
  try{
    writeFileSync(path,JSON.stringify(record)+"\n",{encoding:"utf8",mode:0o600,flag:"wx"});
    return true;
  }catch{return false;}
}
export function readLinuxReview(sessionFile,binding,now=Date.now()){
  try{const record=readReviewFile(reviewName(sessionFile,binding,false));return safeReview(record,binding,now)?record:null;}
  catch{return null;}
}
export function clearLinuxReview(sessionFile,binding){
  try{
    const path=reviewName(sessionFile,binding,false),record=readReviewFile(path);
    if(!safeReview(record,binding,Date.now(),true))return false;
    unlinkSync(path);return true;
  }catch{return false;}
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
      let scope = kind === "toolset" ? "o conjunto exato exibido pelo agente" : "uma execução de /usr/bin/hostname";
      if(kind==="operation"){
        const review=readLinuxReview(session,binding);
        if(!review)throw Error("Solicitação indisponível ou expirada. Não há operação para autorizar.");
        // JSON encoding escapes terminal control characters. Review remains
        // on this interactive local TTY, not in the service event history.
        console.log("Operação solicitada: "+review.tool);
        if(review.target!==null)console.log("Destino local efetivo: "+JSON.stringify(review.target));
        console.log(JSON.stringify(JSON.parse(review.canonicalArgs),null,2));
        scope="essa operação exata";
      }
      const reply = await input.question("Autorizar " + scope + " para " + id + "? Digite SIM: ");
      if (reply !== "SIM") throw new Error("Autorização local não concedida.");
      if(kind==="operation"&&!readLinuxReview(session,binding))throw Error("Solicitação expirou; autorização não registrada.");
    } finally { input.close(); }
    writeLinuxPermit(session,kind,binding);
    console.log("Autorização local registrada. Válida por 60 segundos e um único uso.");
  } catch (error) {
    console.error(error.code === "EEXIST" ? "Já há uma autorização local para este pedido." : error.message);
    process.exitCode = 1;
  }
}
