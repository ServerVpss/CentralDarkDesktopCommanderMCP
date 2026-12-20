// Recibos locais do cliente manual; não lê nem altera o arquivo de sessão.
// #OBSERVACOES# @owner: cliente manual | @doc_ref: centraldark/README.md
// @last_updated: 2026-12-18T22:46:48Z | @implementado: recibo local e CAS fail-closed.
// @pendente: sem prova de durabilidade/ACL no Windows; @next_cursor: homologar na Casa.
import { constants } from "node:fs";
import * as fs from "node:fs/promises";
import { dirname, isAbsolute, join, win32 } from "node:path";
import { randomUUID } from "node:crypto";

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ticks=/^[0-9]{10,24}$/;
const handle=/^[1-9][0-9]{0,19}$/;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const keys=(obj,expected)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&
  Object.keys(obj).sort().join(",")===[...expected].sort().join(",");
function validReceipt(r,id) {
  return keys(r,["version","call_id","state","window","shell","baseline_sha256","window_generation_id","window_created_at","session_id"]) &&
    r.version===1 && r.call_id===id && ["identified","close_requested","closed"].includes(r.state) &&
    /^[a-f0-9]{64}$/.test(r.baseline_sha256||"") && token(r.window_generation_id) &&
    token(r.session_id) && positive(r.window_created_at) &&
    keys(r.shell,["pid","created_at"]) && positive(r.shell.pid) && ticks.test(r.shell.created_at||"") &&
    keys(r.window,["hwnd","pid","created_at","executable"]) && handle.test(r.window.hwnd||"") &&
    positive(r.window.pid) && ticks.test(r.window.created_at||"") &&
    typeof r.window.executable==="string" && /^[A-Za-z]:\\/.test(r.window.executable) &&
    !r.window.executable.split(/[\\/]/).includes("..") &&
    win32.basename(r.window.executable).toLowerCase()==="notepad.exe";
}
const canonical=x=>{
  if(Array.isArray(x)) return x.map(canonical);
  if(x&&typeof x==="object") return Object.keys(x).sort().reduce((a,k)=>(a[k]=canonical(x[k]),a),{});
  return x;
};
const sameReceipt=(a,b)=>JSON.stringify(canonical({...a,state:""}))===JSON.stringify(canonical({...b,state:""}));

export function createNotepadReceiptStore({sessionFile}={}) {
  if(typeof sessionFile!=="string" || !isAbsolute(sessionFile))
    throw new Error("SESSION_PATH_INVALID");
  const base=dirname(sessionFile),dir=join(base,"notepad-receipts");
  if(process.platform==="win32")return windowsStore(base);
  const pathFor=id=>join(dir,id.toLowerCase()+".json");
  async function prepare() {
    // Sem no-follow nativo não há garantia contra troca concorrente de link.
    // Falhar fechado até haver implementação comprovada no Windows alvo.
    if(!constants.O_NOFOLLOW) throw new Error("RECEIPT_NOFOLLOW_UNAVAILABLE");
    const root=await fs.lstat(base);
    if(!root.isDirectory()||root.isSymbolicLink()) throw new Error("RECEIPT_ROOT_INVALID");
    try { await fs.mkdir(dir,{mode:0o700}); } catch(e) { if(e.code!=="EEXIST") throw e; }
    const st=await fs.lstat(dir);
    if(!st.isDirectory()||st.isSymbolicLink()) throw new Error("RECEIPT_DIR_INVALID");
  }
  async function load(id) {
    if(!uuid.test(id||"")) return null;
    await prepare();
    const file=pathFor(id);
    let handle;
    try {
      handle=await fs.open(file,constants.O_RDONLY | constants.O_NOFOLLOW);
      const st=await handle.stat();
      if(!st.isFile()||st.size>16384) return null;
      const value=JSON.parse(await handle.readFile({encoding:"utf8"}));
      return validReceipt(value,id)?value:null;
    } catch(e) {
      if(e.code==="ENOENT"||e.code==="ELOOP"||e instanceof SyntaxError) return null;
      throw e;
    } finally { await handle?.close(); }
  }
  async function locked(id,work) {
    if(!uuid.test(id||"")) return false;
    await prepare();
    const lock=join(dir,id.toLowerCase()+".lock");
    let fd;
    try { fd=await fs.open(lock,"wx",0o600); }
    catch(e) { if(e.code==="EEXIST") return false; throw e; }
    try { return await work(); }
    finally { await fd.close(); await fs.unlink(lock); }
  }
  async function write(id,value) {
    const temp=join(dir,id.toLowerCase()+"."+randomUUID()+".tmp");
    const fd=await fs.open(temp,"wx",0o600);
    let renamed=false;
    try {
      await fd.writeFile(JSON.stringify(value)+"\n",{encoding:"utf8"});
      await fd.sync();
      await fd.close();
      await fs.rename(temp,pathFor(id));
      renamed=true;
    } finally {
      if(!renamed) { await fd.close().catch(()=>{}); await fs.unlink(temp).catch(()=>{}); }
    }
  }
  async function create(receipt) {
    const id=receipt?.call_id;
    if(!uuid.test(id||"")||!validReceipt(receipt,id)||receipt.state!=="identified") return false;
    return locked(id,async()=>{
      // Existing, corrupt and symlink targets are never overwritten.
      try { await fs.lstat(pathFor(id)); return false; }
      catch(e) { if(e.code!=="ENOENT") throw e; }
      await write(id,receipt);return true;
    });
  }
  async function transition(id,expected,from,to) {
    if(!validReceipt(expected,id)) return false;
    return locked(id,async()=>{
      const current=await load(id);
      if(!current||current.state!==from||!sameReceipt(current,expected)) return false;
      await write(id,{...current,state:to});return true;
    });
  }
  return {load,create,
    claimClose:(id,receipt)=>transition(id,receipt,"identified","close_requested"),
    markClosed:(id,receipt)=>transition(id,receipt,"close_requested","closed")};
}


// Native transport is local-only, fixed executable, no shell or remote path arguments.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const winExe=fileURLToPath(new URL("./notepad-receipts-win32.exe",import.meta.url));
function nativeCall(base,id,op,expected,next){
  const b64=b=>Buffer.from(b).toString("base64");
  const input=[op,b64(base),id,...(op==="cas"?[expected===null?"-":b64(expected),b64(next)]:[])].join("\n")+"\n";
  return new Promise((resolve,reject)=>{
    const child=spawn(winExe,[],{windowsHide:true,stdio:["pipe","pipe","pipe"],shell:false});
    let out="",errText="",finished=false;
    const done=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);if(err)reject(err);else resolve(value)};
    const timer=setTimeout(()=>{child.kill();done(new Error("RECEIPT_NATIVE_INDETERMINATE"))},10000);
    child.on("error",()=>done(new Error("RECEIPT_NATIVE_UNAVAILABLE")));
    child.stdout.on("data",b=>{out+=b.toString("ascii");if(out.length>23000){child.kill();done(new Error("RECEIPT_NATIVE_OUTPUT_LIMIT"))}});
    child.stderr.on("data",b=>{if(errText.length<256)errText+=b.toString("ascii").slice(0,256-errText.length)});
    child.stdin.on("error",()=>{});
    child.on("close",code=>{if(code!==0){const reason=errText.trim();return done(new Error("RECEIPT_NATIVE_REFUSED"+(/^[A-Z0-9_]{3,80}$/.test(reason)?" "+reason:"")))}done(null,out.trim())});
    child.stdin.end(input,"ascii");
  });
}
function windowsStore(base){
  async function readRaw(id){
    if(typeof id!=="string"||!uuid.test(id))return null;
    const r=await nativeCall(base,id,"read");
    if(r==="MISSING")return null;
    if(r==="BUSY")throw new Error("RECEIPT_BUSY");
    if(!/^DATA [A-Za-z0-9+/]*={0,2}$/.test(r))throw new Error("RECEIPT_NATIVE_RESULT_INVALID");
    return Buffer.from(r.slice(5),"base64");
  }
  function parse(raw,id){
    if(!raw||raw.length>16384)return null;
    try{const value=JSON.parse(raw.toString("utf8"));return validReceipt(value,id)?value:null}catch{return null}
  }
  async function load(id){return parse(await readRaw(id),id)}
  async function cas(id,expected,next){
    const bytes=Buffer.from(JSON.stringify(next)+"\n");
    if(bytes.length>16384)return false;
    const r=await nativeCall(base,id,"cas",expected,bytes);
    if(r==="OK")return true;
    if(r==="BUSY"||r==="CONFLICT")return false;
    throw new Error("RECEIPT_NATIVE_RESULT_INVALID");
  }
  async function create(receipt){
    const id=receipt?.call_id;
    if(typeof id!=="string"||!uuid.test(id)||!validReceipt(receipt,id)||receipt.state!=="identified")return false;
    return cas(id,null,receipt);
  }
  async function transition(id,expected,from,to){
    if(typeof id!=="string"||!uuid.test(id)||!validReceipt(expected,id))return false;
    let raw;
    try{raw=await readRaw(id)}catch(e){if(e.message==="RECEIPT_BUSY")return false;throw e}
    const current=parse(raw,id);
    if(!current||current.state!==from||!sameReceipt(current,expected))return false;
    return cas(id,raw,{...current,state:to});
  }
  return {load,create,claimClose:(id,r)=>transition(id,r,"identified","close_requested"),markClosed:(id,r)=>transition(id,r,"close_requested","closed")};
}
