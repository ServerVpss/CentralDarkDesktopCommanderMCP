import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { realpath,lstat,readlink,stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname,basename,isAbsolute,join,resolve,relative,sep } from "node:path";

export const LINUX_NATIVE_V2="linux-native-v2";
export const LINUX_NATIVE_V1="linux-native-v1";
const rules=Object.freeze({
  read_file:{guard:"path-or-network",effect:"read",restriction:"local-text-native-path"},
  write_file:{guard:"path",effect:"write",restriction:"native-path-exact-review"},
  edit_block:{guard:"path",effect:"write",restriction:"native-text-edit-exact-review"},
  list_processes:{guard:"device",effect:"read",restriction:"no-arguments"},
  start_process:{guard:"native-command-policy",effect:"execute",restriction:"inherited-identity-native-command-policy-exact-review"},
});
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const sha=v=>createHash("sha256").update(v).digest("hex");
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":object(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const plainString=v=>typeof v==="string"&&v.length>0&&!v.includes("\0");
export function inheritedLinuxIdentity(){
  if(process.platform!=="linux")throw Error("LINUX_PLATFORM_UNAVAILABLE");
  const uid=process.geteuid(),gid=process.getegid(),groups=[...new Set(process.getgroups())].sort((a,b)=>a-b);
  let noNewPrivs=null;
  try{const lines=readFileSync("/proc/self/status","utf8").match(/^NoNewPrivs:\s*([01])\s*$/gm);
    if(lines?.length===1)noNewPrivs=lines[0].trim().endsWith("1");}catch{}
  return {uid,gid,groups,noNewPrivs};
}
function validIdentity(v){
  return object(v)&&Number.isSafeInteger(v.uid)&&v.uid>=0&&Number.isSafeInteger(v.gid)&&v.gid>=0&&
    Array.isArray(v.groups)&&v.groups.every(n=>Number.isSafeInteger(n)&&n>=0)&&
    (v.noNewPrivs===true||v.noNewPrivs===false||v.noNewPrivs===null);
}
function nativePath(v){
  if(!plainString(v))throw Error("LINUX_NATIVE_PATH_INVALID");
  return resolve(v==="~"?homedir():v.startsWith("~/")?join(homedir(),v.slice(2)):v);
}
// Native motor validates again at execution. This case-sensitive POSIX
// counterpart prevents a spelling/case or symlink alias from widening its
// configured allowlist, and resolves the actual destination for new files.
export async function canonicalLocalPath(path){
  if(!plainString(path)||!isAbsolute(path))throw Error("LINUX_NATIVE_PATH_INVALID");
  let links=0;
  async function walk(p){
    try{return await realpath(p);}catch(e){if(e?.code!=="ENOENT")throw e;}
    const parent=dirname(p);
    if(parent===p)return p;
    const dir=await walk(parent),candidate=join(dir,basename(p));
    try{
      if(!(await lstat(candidate)).isSymbolicLink())return candidate;
      if(++links>40)throw Object.assign(Error("LINUX_NATIVE_PATH_LINK_LOOP"),{code:"ELOOP"});
      const target=await readlink(candidate);
      return walk(resolve(dir,target));
    }catch(e){if(e?.code==="ENOENT")return candidate;throw e;}
  }
  return walk(resolve(path));
}
const within=(root,target)=>{const rel=relative(root,target);return rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+sep));};
async function controlPaths(sessionFile){
  if(!plainString(sessionFile))throw Error("LINUX_CONTROL_PATH_UNVERIFIED");
  const session=resolve(sessionFile),config=join(homedir(),".claude-server-commander","config.json");
  const pair=await Promise.all([canonicalLocalPath(session),canonicalLocalPath(config),
    canonicalLocalPath(join(dirname(session),"linux-mcp-approvals"))]);
  return {session:[session,pair[0]],config:[config,pair[1]],permits:[join(dirname(session),"linux-mcp-approvals"),pair[2]]};
}
function exactArtifact(candidate,base,kind){
  if(candidate===base)return true;
  if(dirname(candidate)!==dirname(base))return false;
  const name=basename(candidate),prefix=basename(base)+".";
  if(!name.startsWith(prefix))return false;
  const suffix=name.slice(prefix.length);
  return kind==="session"?/^[a-f0-9-]{36}\.tmp$/i.test(suffix):
    /^(?:lock|\d+\.tmp|corrupt\.\d+\.\d+)$/.test(suffix);
}
async function protectsControlPath(original,target,paths){
  if(!paths)return false;
  for(const candidate of [resolve(original),target]){
    if(paths.permits.some(dir=>within(dir,candidate))||
       paths.session.some(base=>exactArtifact(candidate,base,"session"))||
       paths.config.some(base=>exactArtifact(candidate,base,"config")))return true;
  }
  // Detect an already existing hard-link alias of an exact credential file.
  let inode;
  try{inode=await stat(target,{bigint:true});}catch(error){if(error?.code!=="ENOENT")throw error;return false;}
  for(const file of [...paths.session,...paths.config,...paths.permits.map(dir=>join(dir,"continuous-scope-v1.json"))]){
    try{const guarded=await stat(file,{bigint:true});if(inode.dev===guarded.dev&&inode.ino===guarded.ino)return true;}
    catch(error){if(error?.code!=="ENOENT")throw error;}
  }
  return false;
}
export async function canonicalV2Arguments(name,args,snapshot){
  if(!["read_file","write_file","edit_block"].includes(name))return {args,target:null};
  const field=name==="edit_block"?"file_path":"path";
  const target=await canonicalLocalPath(args[field]);
  if(await protectsControlPath(args[field],target,snapshot.protectedPaths))
    throw Object.assign(Error("LINUX_NATIVE_PATH_DENIED"),{code:"LINUX_NATIVE_PATH_DENIED"});
  if(snapshot.roots.length&&!snapshot.roots.some(root=>within(root,target)))throw Object.assign(Error("LINUX_NATIVE_PATH_DENIED"),{code:"LINUX_NATIVE_PATH_DENIED"});
  // Keep explicitly authorized original arguments untouched in the signed
  // envelope; dispatch the canonical local target, no shell or URL fallback.
  return {args:{...args,[field]:target},target};
}
export async function snapshotV2(engine,definitions,pin,identity=inheritedLinuxIdentity(),sessionFile=null){
  if(!validIdentity(identity))throw Error("LINUX_NATIVE_IDENTITY_UNVERIFIED");
  const listed=await engine.listTools();
  if(!Array.isArray(listed?.tools))throw Error("LINUX_MOTOR_TOOLS_MISSING");
  const result=await engine.callTool("get_config",{});
  const cfg=result?.structuredContent?.config;
  if(result?.isError===true||!object(cfg)||!Array.isArray(cfg.allowedDirectories)||!cfg.allowedDirectories.every(plainString)||
    !Array.isArray(cfg.blockedCommands)||!cfg.blockedCommands.every(plainString)||!plainString(cfg.defaultShell))
    throw Error("LINUX_NATIVE_POLICY_UNVERIFIED");
  const roots=await Promise.all(cfg.allowedDirectories.map(v=>canonicalLocalPath(nativePath(v))));
  const protectedPaths=sessionFile===null?null:await controlPaths(sessionFile);
  const local={identity,allowedDirectories:cfg.allowedDirectories,roots,blockedCommands:cfg.blockedCommands,defaultShell:cfg.defaultShell,protectedPaths};
  // Never expose these local paths/configuration or UID values in a grant.
  const digest=sha(canonical({pin,profile:LINUX_NATIVE_V2,local}));
  const policies=new Map();
  for(const [name,rule] of Object.entries(rules)){
    if(name==="start_process"&&identity.uid!==0&&identity.noNewPrivs!==true)continue;
    const match=definitions.filter(t=>t?.name===name&&t.policy?.remotePotential===true&&t.policy.guard===rule.guard&&t.policy.effect===rule.effect&&object(t.inputSchema));
    const actual=listed.tools.filter(t=>t?.name===name&&object(t.inputSchema));
    if(match.length!==1||actual.length!==1||canonical(actual[0].inputSchema)!==canonical(match[0].inputSchema))continue;
    policies.set(name,{tool:name,schema_digest:sha(canonical(match[0].inputSchema)),guard:rule.guard,authorized_roots:[],
      constraints:{access_boundary:"native_local_machine",native_policy_digest:sha(canonical({digest,rule}))}});
  }
  if(!policies.size)throw Error("LINUX_MOTOR_TOOLS_MISSING");
  return {digest,roots,policies,protectedPaths};
}
