// Owner-local continuous authorization. No remote configuration or credentials.
import {createHash,randomUUID} from "node:crypto";
import {closeSync,constants,fstatSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {dirname,basename,resolve,isAbsolute,relative,sep,join} from "node:path";
import {homedir} from "node:os";
import {uuidPattern} from "./linux-local-approval.mjs";
export const LINUX_NATIVE_V3="linux-native-v3";
export const PERSISTENT_MODE="persistent_scoped_effect_v1";
export const PERSISTENT_SOURCE="persistent_scoped_grant";
const MAX_COMMANDS=8, MAX_COMMAND_BYTES=4096, MAX_BINARY_BYTES=33554432;
const excludedCommands=new Set('sh bash dash zsh fish ksh csh tcsh sudo su pkexec doas env node nodejs python python2 python3 perl ruby php awk gawk mawk sed find xargs rm rmdir dd mkfs chmod chown chgrp chattr mount umount systemctl reboot shutdown kill pkill curl wget ssh scp rsync git make npm npx pip docker podman tar unzip apt apt-get dpkg'.split(' '));
const hash=v=>createHash("sha256").update(v).digest("hex");
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":object(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const within=(r,p)=>{const q=relative(r,p);return q===""||(!isAbsolute(q)&&q!==".."&&!q.startsWith(".."+sep));};
const badRoot=new Set(["/","/root","/home","/etc","/usr","/var","/opt","/srv","/tmp","/run","/dev","/proc","/sys","/bin","/sbin","/lib","/lib64","/boot",homedir()]);
const systemTrees=["/etc","/usr","/boot","/proc","/sys","/dev","/run","/bin","/sbin","/lib","/lib64","/var/lib","/var/spool","/var/log"];
const secretTrees=[".ssh",".gnupg",".aws",".kube",".config/gcloud",".local/share/keyrings",".docker"].map(x=>join(homedir(),x));
function scopePath(sessionFile,create=false){
 if(process.platform!=="linux")throw Error("Acesso contínuo disponível somente no Linux.");
 const dir=join(dirname(resolve(sessionFile)),"linux-mcp-approvals");
 if(create)mkdirSync(dir,{recursive:true,mode:0o700});
 const st=lstatSync(dir);
 if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o777)!==0o700||realpathSync(dir)!==dir)throw Error("UNSAFE_CONTINUOUS_SCOPE_DIRECTORY");
 return join(dir,"continuous-scope-v1.json");
}
function owner(session){return session?.binding_mode==="persistent"&&uuidPattern.test(session?.device_id||"")&&uuidPattern.test(session?.owner_user_id||"");}
function canonicalDirectory(raw,sessionFile){
 if(typeof raw!=="string"||!isAbsolute(raw)||raw.includes("\0")||raw!==resolve(raw)||raw.length>1024||/[\\\x00-\x1f\x7f<>|?*]/.test(raw)||badRoot.has(raw)||
    systemTrees.some(d=>within(d,raw))||secretTrees.some(d=>within(d,raw)||within(raw,d))||
    within(raw,dirname(resolve(sessionFile)))||within(dirname(resolve(sessionFile)),raw))throw Error("Escolha uma pasta de projeto específica, sem credenciais ou diretórios do sistema.");
 const real=realpathSync(raw),st=lstatSync(raw,{bigint:true});
 if(real!==raw||!st.isDirectory()||st.uid!==BigInt(process.geteuid())||(st.mode&0o022n)!==0n)throw Error("Pasta inválida: use o caminho real de uma pasta protegida.");
 return {path:real,dev:String(st.dev),ino:String(st.ino)};
}
function commandRecord(command,roots){
 if(typeof command!=="string"||Buffer.byteLength(command)>MAX_COMMAND_BYTES||!/^\/[A-Za-z0-9_./:@%+=,-]+(?: [A-Za-z0-9_./:@%+=,-]+)*$/.test(command))throw Error("Use um caminho absoluto de executável e argumentos literais, sem operadores de shell.");
 const parts=command.split(" "),exe=parts[0];
 if(parts.length>17||parts.slice(1).some(v=>/^(?:-c|-e|--(?:command|exec(?:ute)?|eval|script|plugin)(?:=|$))/.test(v))||exe!==resolve(exe)||excludedCommands.has(basename(exe))||/^(?:python|perl|ruby|php|node|mkfs)(?:[.0-9].*)?$/.test(basename(exe))||
    realpathSync(exe)!==exe||roots.some(r=>within(r.path,exe)))throw Error("Executável fora do perfil contínuo; use aprovação pontual.");
 let parent=dirname(exe);
 while(true){const st=lstatSync(parent);if(!st.isDirectory()||st.isSymbolicLink()||(st.mode&0o022)!==0||st.uid!==0&&st.uid!==process.geteuid())throw Error("Caminho de executável não protegido.");if(parent==="/")break;parent=dirname(parent);}
 const fd=openSync(exe,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
   const st=fstatSync(fd,{bigint:true});
   if(!st.isFile()||st.nlink!==1n||st.uid!==0n&&st.uid!==BigInt(process.geteuid())||(st.mode&0o6022n)!==0n||(st.mode&0o111n)===0n||st.size<4n||st.size>BigInt(MAX_BINARY_BYTES))throw Error("Executável não protegido ou não elegível.");
   const bytes=readFileSync(fd);
   if(bytes.length!==Number(st.size)||!bytes.subarray(0,4).equals(Buffer.from([127,69,76,70])))throw Error("Use binário ELF local; scripts exigem confirmação pontual.");
   return {command,dev:String(st.dev),ino:String(st.ino),sha:hash(bytes)};
 }finally{closeSync(fd);}
}
function matchesOwner(record,session,identity){
 return owner(session)&&object(record)&&Object.keys(record).sort().join(",")==="commands,device_id,gid,nonce,owner_id,roots,uid,version"&&
   record.version===1&&uuidPattern.test(record.nonce||"")&&record.device_id===session.device_id&&record.owner_id===session.owner_user_id&&
   record.uid===identity.uid&&record.gid===identity.gid&&Array.isArray(record.roots)&&record.roots.length<=8&&
   Array.isArray(record.commands)&&record.commands.length<=MAX_COMMANDS;
}
function validateRecord(record,sessionFile,session,identity){
 if(!matchesOwner(record,session,identity))return null;
 try{
   const roots=record.roots.map(r=>canonicalDirectory(r.path,sessionFile));
   if(canonical(roots)!==canonical(record.roots)||new Set(roots.map(r=>r.path)).size!==roots.length||
      new Set(record.commands.map(c=>c.command)).size!==record.commands.length||canonical(record.commands.map(c=>commandRecord(c.command,roots)))!==canonical(record.commands)||
      (!roots.length&&!record.commands.length))return null;
   return record;
 }catch{return null;}
}
export function readContinuousScope(sessionFile,session,identity){
 try{
   const fd=openSync(scopePath(sessionFile),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   try{
     const st=fstatSync(fd);
     if(!st.isFile()||st.uid!==process.getuid()||st.nlink!==1||(st.mode&0o777)!==0o600||st.size<1||st.size>16384)return null;
     return validateRecord(JSON.parse(readFileSync(fd,"utf8")),sessionFile,session,identity);
   }finally{closeSync(fd);}
 }catch{return null;}
}
// The caller must obtain explicit owner-local TTY consent before writing.
// Fresh nonce prevents an old revoked grant from reappearing on re-enable.
export function prepareContinuousScope(sessionFile,session,identity,roots,commands){
 if(!owner(session)||identity.uid!==process.geteuid()||identity.gid!==process.getegid()||!Array.isArray(roots)||roots.length>8||
    !Array.isArray(commands)||commands.length>MAX_COMMANDS)throw Error("Dispositivo ou escopo local inválido.");
 const directories=[...new Set(roots)].sort().map(r=>canonicalDirectory(r,sessionFile));
 const record={version:1,nonce:randomUUID(),device_id:session.device_id,owner_id:session.owner_user_id,uid:identity.uid,gid:identity.gid,
    roots:directories,commands:[...new Set(commands)].sort().map(c=>commandRecord(c,directories))};
 if(!validateRecord(record,sessionFile,session,identity))throw Error("Escolha pelo menos uma pasta ou comando válido.");
 return record;
}
export function saveContinuousScope(sessionFile,session,identity,record){
 if(!validateRecord(record,sessionFile,session,identity))throw Error("Escopo local não confirmado.");
 const path=scopePath(sessionFile,true),tmp=path+"."+randomUUID()+".tmp";
 // Do not replace an unexpected file, symlink or another user's record.
 try{const st=lstatSync(path);if(!st.isFile()||st.uid!==process.getuid()||st.nlink!==1||(st.mode&0o777)!==0o600)throw Error("UNSAFE_CONTINUOUS_SCOPE_FILE");}
 catch(e){if(e.code!=="ENOENT")throw e;}
 writeFileSync(tmp,JSON.stringify(record)+"\n",{encoding:"utf8",mode:0o600,flag:"wx"});
 try{renameSync(tmp,path);}finally{try{unlinkSync(tmp);}catch(e){if(e.code!=="ENOENT")throw e;}}
}
export function revokeContinuousScope(sessionFile){
 try{const path=scopePath(sessionFile),st=lstatSync(path);
   if(!st.isFile()||st.uid!==process.getuid()||st.nlink!==1||(st.mode&0o777)!==0o600)throw Error("UNSAFE_CONTINUOUS_SCOPE_FILE");
   unlinkSync(path);return true;
 }catch(e){if(e.code==="ENOENT")return false;throw e;}
}
export function continuousVariants(snapshot,record){
 const result=new Map();
 if(!record)return result;
 const roots=record.roots.map(r=>r.path);
 if(snapshot.roots.length&&roots.some(r=>!snapshot.roots.some(base=>within(base,r))))return result;
 const scopeDigest=hash(canonical(record));
 for(const name of ["write_file","edit_block","start_process"]){
   const base=snapshot.policies.get(name),command=name==="start_process";
   if(!base||!(command?record.commands.length:roots.length))continue;
   const constraints={access_boundary:command?"native_local_machine":"confined_roots",
     native_policy_digest:hash(canonical({base:base.constraints.native_policy_digest,scopeDigest,name})),confirmation_mode:PERSISTENT_MODE,scope_digest:scopeDigest};
   result.set(name,{...base,authorized_roots:command?[]:roots,constraints});
 }
 return result;
}
// Scope is deliberately narrower than native v2: only exact canonical text
// paths with existing parent, no symlink aliases, hardlinks, special files or executables.
export function continuousCheckedArgs(name,args,checked,record){
 if(!record)return null;
 if(name==="start_process"){
   const selected=record.commands.map(k=>k.command);
   if(!selected.includes(args.command)||(args.shell!==undefined&&args.shell!=="/bin/sh"))return null;
   if(canonical(commandRecord(args.command,record.roots))!==canonical(record.commands.find(c=>c.command===args.command)))return null;
   return {...checked,args:{...checked.args,shell:"/bin/sh"}};
 }
 if(!["write_file","edit_block"].includes(name))return null;
 const source=args[name==="edit_block"?"file_path":"path"],target=checked?.target;
 if(!target||source!==target||!record.roots.some(r=>within(r.path,target)&&r.path!==target)||secretTrees.some(r=>within(r,target)))return null;
 try{
   const parent=dirname(target);
   if(realpathSync(parent)!==parent)return null;
   const root=record.roots.find(r=>within(r.path,target));
   const chain=relative(root.path,parent).split(sep).filter(Boolean);
   let dir=root.path;
   for(const part of chain){dir=join(dir,part);const st=lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.geteuid()||(st.mode&0o022)!==0)return null;}
   try{const st=lstatSync(target);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.geteuid()||st.nlink!==1||(st.mode&0o111)!==0)return null;}
   catch(e){if(e.code!=="ENOENT"||name==="edit_block")throw e;}
   return checked;
 }catch(e){if(e?.code==="EACCES"||e?.code==="EPERM")throw e;return null;}
}
