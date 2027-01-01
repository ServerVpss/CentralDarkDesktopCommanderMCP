// Single-writer Vite production build publication. No public dev server.
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, readlink, rename, rm, rmdir, symlink, watch, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawn } from 'node:child_process';

const DIGEST = /^[a-f0-9]{64}$/;
const PUBLIC_ENV = new Set(['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY']);
const BUILD_VERSION = '_centraldark/build-version.json';
const MAX_RELEASES = 8;
const SOURCE_DIRS = ['src','public','test','scripts'];
const ROOT_INPUTS = ['.gitignore','.env.example','.env','.env.local','.env.production','.env.production.local','README.md','index.html','package.json','tsconfig.json','vite.config.ts'];
const PARENT_INPUTS = ['package-lock.json','.gitignore'];
const HEX_POINTER = /^releases\/[a-f0-9]{64}$/;
const hash = () => createHash('sha256');
const missing = e => e?.code === 'ENOENT';

async function tree(root, relative = '') {
  const dir = path.join(root, relative);
  const st = await lstat(dir);
  if (!st.isDirectory() || st.isSymbolicLink()) throw Error('UNSAFE_DIRECTORY');
  const result = [];
  for (const entry of (await readdir(dir)).sort()) {
    const rel = path.posix.join(relative, entry);
    if (entry.includes('\\')) throw Error('UNSAFE_FILENAME');
    const current = await lstat(path.join(root, rel));
    if (current.isSymbolicLink() || (!current.isFile() && !current.isDirectory())) throw Error('UNSAFE_TREE_ENTRY');
    if (current.isDirectory()) result.push(...await tree(root, rel));
    else if (current.nlink !== 1) throw Error('UNSAFE_HARDLINK');
    else result.push(rel);
  }
  return result;
}
async function record(h, relative, file) {
  const st = await lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1) throw Error('UNSAFE_FILE');
  const bytes = await readFile(file);
  h.update(JSON.stringify([relative, bytes.length])).update('\0').update(bytes).update('\0');
}
async function optionalFile(h, base, name) {
  try { await record(h, name, path.join(base, name)); } catch(e) { if (!missing(e)) throw e; h.update(name+'\0ABSENT\0'); }
}
function publicValue(key,value) {
  if(key==='VITE_SUPABASE_URL' && value) {
    let u;try{u=new URL(value);}catch{throw Error('INVALID_PUBLIC_URL');}
    if(u.protocol!=='https:' || u.username || u.password || u.search || u.hash || u.origin!==value.replace(/\/$/,'')) throw Error('INVALID_PUBLIC_URL');
  }
  if(key==='VITE_SUPABASE_PUBLISHABLE_KEY' && value) {
    let valid=/^sb_publishable_[A-Za-z0-9_-]+$/.test(value);
    if(!valid) try {const parts=value.split('.');valid=parts.length===3 && JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).role==='anon';}catch{}
    if(!valid) throw Error('NOT_A_PUBLIC_SUPABASE_KEY');
  }
}
async function publicEnvironment(root) {
  for (const key of Object.keys(process.env)) if (key.startsWith('VITE_') && !PUBLIC_ENV.has(key)) throw Error('UNAPPROVED_PUBLIC_ENV_NAME');
  const names = ['.env','.env.local','.env.production','.env.production.local'];
  const values={};
  for (const name of names) {
    let text;
    try { const s = await lstat(path.join(root,name)); if(!s.isFile() || s.isSymbolicLink() || s.nlink !==1) throw Error('UNSAFE_ENV'); text = await readFile(path.join(root,name),'utf8'); }
    catch(e) { if (missing(e)) continue; throw e; }
    // Reject all non-public variable definitions and variable interpolation.
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || line.trim().startsWith('#')) continue;
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
      if (!m || !PUBLIC_ENV.has(m[1]) || m[2].includes('$')) throw Error('UNAPPROVED_ENV_DEFINITION');
      let value=m[2].trim().replace(/^(['"])(.*)\1$/,'$2');
      publicValue(m[1],value); values[m[1]]=value;
    }
  }
  for(const key of PUBLIC_ENV) if(Object.hasOwn(process.env,key)){publicValue(key,process.env[key]);values[key]=process.env[key];}
  return {names,values};
}
export async function sourceDigest(root) {
  const h = hash();
  const {names:env} = await publicEnvironment(root);
  for(const name of SOURCE_DIRS) {
    let exists=true;
    try { await lstat(path.join(root,name)); } catch(e) { if(!missing(e) || name==='src') throw e; exists=false; }
    if(exists) for(const file of await tree(path.join(root,name))) await record(h,name+'/'+file,path.join(root,name,file));
    else h.update(name+'\0ABSENT\0');
  }
  for(const name of new Set([...ROOT_INPUTS,...env])) await optionalFile(h,root,name);
  for(const name of PARENT_INPUTS) await optionalFile(h,path.dirname(root),name);
  for (const key of [...PUBLIC_ENV].sort()) h.update(JSON.stringify([key,process.env[key] ?? null]));
  return h.digest('hex');
}
function validateAssetPath(raw) {
  if (/^(data:|https?:|#)/i.test(raw)) throw Error('EXTERNAL_OR_INLINE_INDEX_ASSET');
  if (!/^\/[A-Za-z0-9_./-]+$/.test(raw) || raw.includes('//') || raw.split('/').includes('..') || raw.split('/').includes('.')) throw Error('UNSAFE_INDEX_ASSET');
  return raw.slice(1);
}
export async function verifyArtifact(dir) {
  const files = await tree(dir);
  const names = new Set(files);
  if(!names.has('index.html')) throw Error('INDEX_MISSING');
  if(names.has(BUILD_VERSION)) throw Error('RESERVED_MARKER');
  const index = await readFile(path.join(dir,'index.html'),'utf8');
  if (/\/(@vite\/client|@react-refresh|src\/main\.)|\bimport\s+["']\/@vite/.test(index)) throw Error('DEV_INDEX');
  const refs = [...index.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>validateAssetPath(m[1]));
  if (!refs.some(n=>/^assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(?:m?js)$/.test(n))) throw Error('HASHED_ENTRY_MISSING');
  for (const ref of refs) if(!names.has(ref)) throw Error('INDEX_ASSET_MISSING');
  const h = hash();
  for (const file of files) {
    if (file.split('/').some(s=>s.startsWith('.') || /^(?:node_modules|secrets?)$/i.test(s)) || /\.(?:map|pem|key|env)$/i.test(file) || /(?:^|\/)(?:package-lock\.json|vite\.config\.[^/]+)$/.test(file)) throw Error('FORBIDDEN_ARTIFACT');
    if (/\.(?:js|mjs|css|html)$/i.test(file)) {
      if((await lstat(path.join(dir,file))).size===0) throw Error('EMPTY_ARTIFACT');
      const text=await readFile(path.join(dir,file),'utf8');
      if (/\/\/[#@]\s*sourceMappingURL=|\/\*[#@]\s*sourceMappingURL=|\/@vite\/client|\/@react-refresh/.test(text)) throw Error('DEV_OR_SOURCEMAP_ARTIFACT');
      if(/sb_secret_[A-Za-z0-9_-]{12,}/.test(text))throw Error('PRIVATE_KEY_IN_ARTIFACT');
    }
    await record(h,file,path.join(dir,file));
  }
  return h.digest('hex');
}
async function safeDir(dir) {
  try { await mkdir(dir,{mode:0o755}); } catch(e) { if(e.code!=='EEXIST') throw e; }
  const st=await lstat(dir); if(!st.isDirectory() || st.isSymbolicLink()) throw Error('UNSAFE_DEPLOY_DIRECTORY');
}
async function pointer(dir,name) {
  try {
    const target=await readlink(path.join(dir,name)); if(!HEX_POINTER.test(target)) throw Error('UNSAFE_POINTER');
    const st=await lstat(path.join(dir,target)); if(!st.isDirectory() || st.isSymbolicLink()) throw Error('UNSAFE_RELEASE');
    return target;
  } catch(e) { if(missing(e)) return null; throw e; }
}
async function atomicPointer(dir,name,target) {
  if(!HEX_POINTER.test(target)) throw Error('UNSAFE_POINTER');
  const tmp=path.join(dir,'.pointer-'+randomUUID());
  await symlink(target,tmp);
  try { await rename(tmp,path.join(dir,name)); } catch(e) { await rm(tmp,{force:true}); throw e; }
}
// The lock owns both pointers. If the guard or current rename fails after
// writing previous, restore the prior rollback target (or prior absence).
export async function switchPointers(deploy,current,target,{beforeCurrent=()=>{},write=atomicPointer}={}) {
  const oldPrevious=await pointer(deploy,'previous');
  let previousChanged=false;
  try {
    if(current){await write(deploy,'previous',current);previousChanged=true;}
    await beforeCurrent();
    await write(deploy,'current',target);
  } catch(e){
    if(previousChanged) {
      try{
        if(oldPrevious) await atomicPointer(deploy,'previous',oldPrevious);
        else {
          if(await pointer(deploy,'previous')!==current)throw Error('PREVIOUS_POINTER_CHANGED');
          await rm(path.join(deploy,'previous'));
        }
      }catch{throw Error('PREVIOUS_RESTORE_FAILED');}
    }
    throw e;
  }
}
async function verifyExistingRelease(dir,digest) {
  const json=JSON.parse(await readFile(path.join(dir,BUILD_VERSION),'utf8'));
  if(json.digest!==digest || Object.keys(json).length!==1) throw Error('MARKER_MISMATCH');
  // Recompute the same hash without the marker.
  const h=hash(); for(const file of await tree(dir)) if(file!==BUILD_VERSION) await record(h,file,path.join(dir,file));
  if(h.digest('hex')!==digest) throw Error('RELEASE_DIGEST_MISMATCH');
}
// Guard the actual checkout (no mirrored source). Async watch overflow errors,
// missing filenames and watcher closures invalidate this candidate. Parent
// directory watch detects replacement of a watched directory's inode.
export async function sourceGeneration(root) {
  const controller=new AbortController(), consumers=[];
  let revision=0, failure=false, stopped=false;
  async function add(dir,recursive,accept) {
    let st;try{st=await lstat(dir);}catch(e){if(missing(e))return;throw e;}
    if(!st.isDirectory() || st.isSymbolicLink())throw Error('UNSAFE_WATCH_SOURCE');
    const iter=watch(dir,{recursive,signal:controller.signal,maxQueue:8192,overflow:'error'});
    consumers.push((async()=>{
      try {
        for await(const event of iter) {
          if(stopped)break;
          if(event.filename===null || event.filename===undefined){failure=true;continue;}
          if(accept(String(event.filename)))revision++;
        }
        if(!stopped) failure=true;
      } catch(e){if(!stopped)failure=true;}
    })());
  }
  const rootNames=new Set([...ROOT_INPUTS,...SOURCE_DIRS,'node_modules']);
  const parentNames=new Set([...PARENT_INPUTS,'node_modules',path.basename(root)]);
  const top=n=>n.split(/[\\/]/)[0];
  const dependency=n=>!['.vite','.vite-temp'].includes(top(n));
  try {
    await add(root,false,n=>rootNames.has(top(n)));
    await add(path.dirname(root),false,n=>parentNames.has(top(n)));
    for(const name of SOURCE_DIRS)await add(path.join(root,name),true,()=>true);
    await add(path.join(root,'node_modules'),true,dependency);
    await add(path.join(path.dirname(root),'node_modules'),true,dependency);
    await new Promise(r=>setImmediate(r));
    function assertUnchanged(){
      if(failure)throw Error('SOURCE_WATCH_FAILED_RETRY');
      if(revision!==0)throw Error('SOURCE_CHANGED_RETRY');
    }
    return {assertUnchanged,settle:async()=>{await new Promise(r=>setTimeout(r,30));assertUnchanged();},close:async()=>{stopped=true;controller.abort();await Promise.allSettled(consumers);}};
  }catch(e){stopped=true;controller.abort();await Promise.allSettled(consumers);throw e;}
}
async function acquire(lock){
  try{await mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw Error('BUILD_LOCK_BUSY');throw e;}
}
export function watchFailurePolicy(error,attempted,current,delay=1000){
  const transient=['BUILD_LOCK_BUSY','SOURCE_CHANGED_RETRY','SOURCE_WATCH_FAILED_RETRY'].includes(error?.message);
  return {remember:!transient && Boolean(attempted) && current===attempted,delay:transient?Math.min(10000,Math.max(1000,delay*2)):1000};
}
export function buildEnvironment(env=process.env){
  const result={NODE_ENV:'production'};
  for(const key of ['PATH','HOME','TMPDIR','TMP','TEMP','LANG','LC_ALL','TZ',...PUBLIC_ENV])if(Object.hasOwn(env,key))result[key]=env[key];
  for(const key of PUBLIC_ENV)if(Object.hasOwn(result,key))publicValue(key,result[key]);
  return result;
}
export async function cycle({root,deploy,build,validate,fingerprint=sourceDigest,generation=sourceGeneration}) {
  await safeDir(deploy); await safeDir(path.join(deploy,'releases'));
  const lock=path.join(deploy,'.writer-lock');
  await acquire(lock); // Another writer: retry later; never steal.
  let stage,guard;
  try {
    guard=await generation(root);
    const before=await fingerprint(root);
    await guard.settle();
    const current=await pointer(deploy,'current');
    stage=await mkdtemp(path.join(deploy,'.stage-'));
    await build(stage);
    await validate();
    const digest=await verifyArtifact(stage);
    if(!DIGEST.test(digest) || await fingerprint(root)!==before) throw Error('SOURCE_CHANGED_RETRY');
    await guard.settle();
    const target='releases/'+digest;
    const release=path.join(deploy,target);
    if(current===target) { await verifyExistingRelease(release,digest); return {digest,changed:false}; }
    await mkdir(path.join(stage,'_centraldark'),{mode:0o755});
    await writeFile(path.join(stage,BUILD_VERSION),JSON.stringify({digest})+'\n',{flag:'wx',mode:0o644});
    await chmod(stage,0o755); // Private during build; readable once verified.
    try { await lstat(release); await verifyExistingRelease(release,digest); }
    catch(e) { if(!missing(e)) throw e;
      // Do not prune history automatically. Stop before the bound rather than delete unknown artifacts.
      if((await readdir(path.join(deploy,'releases'))).length>=MAX_RELEASES)throw Error('RELEASE_RETENTION_LIMIT');
      await rename(stage,release); stage=undefined;
    }
    if(await fingerprint(root)!==before) throw Error('SOURCE_CHANGED_RETRY');
    await guard.settle();
    // Current is always coherent. Previous is retained independently for rollback.
    await switchPointers(deploy,current,target,{beforeCurrent:()=>guard.assertUnchanged()});
    return {digest,changed:true};
  } finally {
    try { if(guard)await guard.close(); } finally { try{if(stage)await rm(stage,{recursive:true,force:true});}finally{await rmdir(lock);} }
  }
}
export async function rollback(deploy) {
  await safeDir(deploy);
  const lock=path.join(deploy,'.writer-lock');
  await acquire(lock);
  try {
    const current=await pointer(deploy,'current');
    const previous=await pointer(deploy,'previous');
    if(!current || !previous || current===previous) throw Error('ROLLBACK_UNAVAILABLE');
    const digest=previous.slice('releases/'.length);
    await verifyExistingRelease(path.join(deploy,previous),digest);
    await switchPointers(deploy,current,previous);
    return {digest,changed:true};
  } finally { await rmdir(lock); }
}
function command(root,args) {
  return new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,args,{cwd:root,stdio:'inherit',env:buildEnvironment()});
    proc.once('error',reject); proc.once('exit',(code,signal)=>code===0?resolve():reject(Error('COMMAND_FAILED:'+String(code??signal))));
  });
}
async function verifyPublicBundle(dir,values){
  const scripts=(await tree(dir)).filter(file=>file.endsWith('.js'));
  const js=(await Promise.all(scripts.map(file=>readFile(path.join(dir,file),'utf8')))).join('\n');
  if(!js.includes(values.VITE_SUPABASE_URL)||!js.includes(values.VITE_SUPABASE_PUBLISHABLE_KEY))throw Error('PUBLIC_CONFIG_MISSING_FROM_ARTIFACT');
}
export function runner(root,requirePublic=false) {
  return {
    build: async out=>{await command(root,[path.join(root,'node_modules/vite/bin/vite.js'),'build','--outDir',out,'--sourcemap','false','--emptyOutDir']);if(requirePublic)await verifyPublicBundle(out,(await publicEnvironment(root)).values);},
    validate: async()=>{
      await command(root,[path.join(root,'node_modules/typescript/bin/tsc'),'--noEmit']);
      const tests=(await readdir(path.join(root,'test'))).filter(n=>n.endsWith('.test.ts')).sort();
      if(!tests.length) throw Error('TESTS_MISSING');
      await command(root,['--experimental-strip-types','--test',...tests.map(n=>'test/'+n)]);
    }
  };
}
export async function watchBuild({root,deploy,fingerprint=sourceDigest,requirePublic=false,interval=1000,debounce=300}) {
  // Digest polling covers renames/new files, config/lock/env, and coalesces changes.
  // Work and publication are serialized. No Vite dev listener or concurrent writes.
  const ops=runner(root,requirePublic); let previous=null, stopped=false, retryDelay=1000;
  const stop=()=>{stopped=true;}; process.once('SIGINT',stop); process.once('SIGTERM',stop);
  try {
    while(!stopped) {
      let attempted=null;
      try {
        const next=await fingerprint(root);
        if(next!==previous) {
          await new Promise(r=>setTimeout(r,debounce));
          const stable=await fingerprint(root);
          if(stable===next) {
            attempted=stable;
            const result=await cycle({root,deploy,...ops,fingerprint});
            previous=stable;retryDelay=1000;
            console.log('[build-watch]',result.changed?'published':'unchanged',result.digest);
          }
        }
      } catch(e) {
        console.error('[build-watch] candidate retained current:',e?.message||'failed');
        // A broken unchanged source is retried only when it changes (except source race).
        try {const policy=watchFailurePolicy(e,attempted,await fingerprint(root),retryDelay);if(policy.remember)previous=attempted;retryDelay=policy.delay;}catch{retryDelay=Math.min(10000,retryDelay*2);}
      }
      if(!stopped) await new Promise(r=>setTimeout(r,Math.max(interval,retryDelay)));
    }
  } finally { process.removeListener('SIGINT',stop); process.removeListener('SIGTERM',stop); }
}
if(process.argv[1] && fileURLToPath(import.meta.url)===path.resolve(process.argv[1])) {
  const args=process.argv.slice(2);
  const fixture=args.includes('--fixture'), publish=args.includes('--publish'), watch=args.includes('--watch'), restore=args.includes('--rollback'), once=args.includes('--once');
  if(fixture===publish || (watch&&restore) || (once&&(watch||restore)) || args.some(a=>!['--fixture','--publish','--watch','--rollback','--once'].includes(a)) || (publish && process.env.CENTRALDARK_WEB_DEPLOY_AUTHORIZED!=='1')) throw Error('EXPLICIT_DEPLOY_SCOPE_REQUIRED');
  const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const deploy=path.join(root,fixture?'.deploy-fixture':'.deploy');
  const fingerprint=publish?async(dir)=>{
    const {values}=await publicEnvironment(dir);
    if(values.VITE_SUPABASE_URL?.replace(/\/$/,'')!=='https://supabase.centralldark.com' || !values.VITE_SUPABASE_PUBLISHABLE_KEY) throw Error('PRODUCTION_PUBLIC_CONFIG_REQUIRED');
    return sourceDigest(dir);
  }:sourceDigest;
  if(restore) console.log('[build-watch] rollback',await rollback(deploy));
  else if(watch) await watchBuild({root,deploy,fingerprint,requirePublic:publish}); else console.log('[build-watch]', await cycle({root,deploy,...runner(root,publish),fingerprint}));
}
