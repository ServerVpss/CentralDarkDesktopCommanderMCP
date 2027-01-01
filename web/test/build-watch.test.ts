import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readlink, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { cycle, rollback, sourceDigest, verifyArtifact, watchFailurePolicy, buildEnvironment, switchPointers } from '../scripts/build-watch.mjs';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixtures=path.join(root,'.deploy-fixture');
async function bench(t) {
  await mkdir(fixtures,{recursive:true});
  const dir=await mkdtemp(path.join(fixtures,'test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=path.join(dir,'source'),deploy=path.join(dir,'deploy');
  await mkdir(source);await mkdir(path.join(source,'src'));
  const input=path.join(source,'src','main.js'); await writeFile(input,'first');
  const artifact=async(out:string,label='first')=>{
    await mkdir(path.join(out,'assets'));
    await writeFile(path.join(out,'index.html'),'<script type="module" src="/assets/index-12345678.js"></script>');
    await writeFile(path.join(out,'assets/index-12345678.js'),label);
  };
  return {source,deploy,input,artifact};
}
const marker=async(dir:string)=>JSON.parse(await readFile(path.join(dir,'current/_centraldark/build-version.json'),'utf8')).digest;
test('atomic publication, no-op replay, retained previous assets, and rollback',async t=>{
  const b=await bench(t);
  const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  const one=await cycle(opts);
  assert.equal(one.changed,true);assert.equal(await marker(b.deploy),one.digest);
  assert.equal(await readlink(path.join(b.deploy,'current')),'releases/'+one.digest);
  assert.equal((await cycle(opts)).changed,false);
  assert.equal(await marker(b.deploy),one.digest);
  await writeFile(b.input,'second');
  const two=await cycle({...opts,build:out=>b.artifact(out,'second')});
  assert.notEqual(two.digest,one.digest);assert.equal(await marker(b.deploy),two.digest);
  assert.equal(await readlink(path.join(b.deploy,'previous')),'releases/'+one.digest);
  assert.equal(await readFile(path.join(b.deploy,'releases',one.digest,'assets/index-12345678.js'),'utf8'),'first');
  assert.equal((await rollback(b.deploy)).digest,one.digest);
  assert.equal(await marker(b.deploy),one.digest);
  assert.equal(await readlink(path.join(b.deploy,'previous')),'releases/'+two.digest);
});
test('build/test/asset failure and source mutation retain exact current',async t=>{
  const b=await bench(t);
  const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  const first=await cycle(opts);
  const unchanged=async()=>{
    assert.equal(await marker(b.deploy),first.digest);
    assert.equal(await readlink(path.join(b.deploy,'current')),'releases/'+first.digest);
    assert.equal((await readdir(b.deploy)).some(n=>n.startsWith('.stage-')||n==='.writer-lock'),false);
  };
  await assert.rejects(cycle({...opts,build:async()=>{throw Error('mock build failed');}}),/mock build failed/);await unchanged();
  await assert.rejects(cycle({...opts,validate:async()=>{throw Error('mock test failed');}}),/mock test failed/);await unchanged();
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out,'bad');await rm(path.join(out,'assets/index-12345678.js'));}}),/INDEX_ASSET_MISSING/);await unchanged();
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out,'stale');await writeFile(b.input,'changed during build');}}),/SOURCE_CHANGED_RETRY/);await unchanged();
  assert.equal((await cycle({...opts,build:out=>b.artifact(out,'new stable')})).changed,true);
});
test('one writer, malformed symlink, sourcemap and dev markers fail closed',async t=>{
  const b=await bench(t);
  const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  await cycle(opts);const initial=await marker(b.deploy);
  const lock=path.join(b.deploy,'.writer-lock');await mkdir(lock);
  await assert.rejects(cycle(opts),/BUILD_LOCK_BUSY/); await rm(lock,{recursive:true});
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out);await writeFile(path.join(out,'index.html'),'<script src="/@vite/client"></script>');}}),/DEV_INDEX/);
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out);await writeFile(path.join(out,'assets/index.js.map'),'{}');}}),/FORBIDDEN_ARTIFACT/);
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out);await writeFile(path.join(out,'assets/index-12345678.js'),'const x=1;//# sourceMappingURL=demo.map');}}),/DEV_OR_SOURCEMAP_ARTIFACT/);
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out);await writeFile(path.join(out,'.env'),'secret');}}),/FORBIDDEN_ARTIFACT/);
  await assert.rejects(cycle({...opts,build:async out=>{await b.artifact(out);await symlink(path.join(b.source,'src','main.js'),path.join(out,'assets','external.js'));}}),/UNSAFE_TREE_ENTRY/);
  assert.equal(await marker(b.deploy),initial);
});
test('source fingerprint covers config/env and rejects non-public definitions',async t=>{
  const b=await bench(t);const initial=await sourceDigest(b.source);
  await writeFile(path.join(b.source,'vite.config.ts'),'export default {}');
  assert.notEqual(await sourceDigest(b.source),initial);
  await writeFile(path.join(b.source,'.env'),'VITE_SUPABASE_URL=https://example.invalid\n');
  const publicDigest=await sourceDigest(b.source);
  await writeFile(path.join(b.source,'.env'),'VITE_SUPABASE_URL=https://another.invalid\n');
  assert.notEqual(await sourceDigest(b.source),publicDigest);
  await writeFile(path.join(b.source,'.env'),'VITE_UNAPPROVED_TOKEN=fixture-only\n');
  await assert.rejects(sourceDigest(b.source),/UNAPPROVED_ENV_DEFINITION/);
  await writeFile(path.join(b.source,'.env'),'VITE_SUPABASE_PUBLISHABLE_KEY=sb_secret_fixture\n');
  await assert.rejects(sourceDigest(b.source),/NOT_A_PUBLIC_SUPABASE_KEY/);
});

test('ABA input change and revert invalidates candidate, even when fingerprint returns original',async t=>{
  const b=await bench(t);
  const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  const one=await cycle(opts);
  const before=await sourceDigest(b.source);
  await assert.rejects(cycle({...opts,build:async out=>{
    await b.artifact(out,'intermediate');
    await writeFile(b.input,'temporary edit');
    await new Promise(r=>setTimeout(r,20));
    await writeFile(b.input,'first');
    assert.equal(await sourceDigest(b.source),before);
  }}),/SOURCE_CHANGED_RETRY/);
  assert.equal(await marker(b.deploy),one.digest);
});
test('lock/transient retry is bounded and not memoized; child env excludes unrelated credentials',()=>{
  const lock=new Error('BUILD_LOCK_BUSY');
  assert.deepEqual(watchFailurePolicy(lock,'same','same',1000),{remember:false,delay:2000});
  assert.deepEqual(watchFailurePolicy(lock,'same','same',8000),{remember:false,delay:10000});
  assert.equal(watchFailurePolicy(new Error('SOURCE_WATCH_FAILED_RETRY'),'same','same').remember,false);
  assert.equal(watchFailurePolicy(new Error('COMMAND_FAILED:1'),'same','same').remember,true);
  assert.equal(watchFailurePolicy(new Error('COMMAND_FAILED:1'),'old','next').remember,false);
  const env=buildEnvironment({PATH:'/bin',HOME:'/home/build',VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',GH_TOKEN:'private fixture',SUPABASE_SERVICE_ROLE_KEY:'private fixture',NODE_OPTIONS:'--require malicious',LD_PRELOAD:'bad'});
  assert.deepEqual(Object.keys(env).sort(),['HOME','NODE_ENV','PATH','VITE_SUPABASE_PUBLISHABLE_KEY','VITE_SUPABASE_URL'].sort());
  assert.equal(env.NODE_ENV,'production');
});
test('bounded retention never deletes old or foreign releases',async t=>{
  const b=await bench(t);const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  const one=await cycle(opts);
  const releases=path.join(b.deploy,'releases');
  for(let i=0;i<7;i++)await mkdir(path.join(releases,'historical-'+i));
  await assert.rejects(cycle({...opts,build:out=>b.artifact(out,'new')}),/RELEASE_RETENTION_LIMIT/);
  assert.equal(await marker(b.deploy),one.digest);
  assert.equal((await readdir(releases)).length,8);
});

test('failed guard/current rename restores prior previous pointer and preserves current',async t=>{
  const b=await bench(t);
  const opts={root:b.source,deploy:b.deploy,build:b.artifact,validate:async()=>{}};
  const one=await cycle(opts);
  const failGeneration=async()=>({settle:async()=>{},assertUnchanged(){throw Error('SOURCE_CHANGED_RETRY');},close:async()=>{}});
  // First attempt after initial publication must restore absence of previous.
  await assert.rejects(cycle({...opts,build:out=>b.artifact(out,'failed next'),generation:failGeneration}),/SOURCE_CHANGED_RETRY/);
  assert.equal(await marker(b.deploy),one.digest);
  await assert.rejects(readlink(path.join(b.deploy,'previous')),{code:'ENOENT'});
  const two=await cycle({...opts,build:out=>b.artifact(out,'second')});
  const previous='releases/'+one.digest,current='releases/'+two.digest;
  assert.equal(await readlink(path.join(b.deploy,'previous')),previous);
  await assert.rejects(cycle({...opts,build:out=>b.artifact(out,'third'),generation:failGeneration}),/SOURCE_CHANGED_RETRY/);
  assert.equal(await readlink(path.join(b.deploy,'previous')),previous);
  assert.equal(await readlink(path.join(b.deploy,'current')),current);
  // Simulate a current rename failure after real, atomic previous assignment.
  const writer=async(dir:string,name:string,target:string)=>{
    if(name==='current')throw Error('MOCK_CURRENT_RENAME_FAILED');
    const tmp=path.join(dir,'.test-previous-pointer');
    await symlink(target,tmp);await rename(tmp,path.join(dir,name));
  };
  await assert.rejects(switchPointers(b.deploy,current,previous,{write:writer}),/MOCK_CURRENT_RENAME_FAILED/);
  assert.equal(await readlink(path.join(b.deploy,'previous')),previous);
  assert.equal(await readlink(path.join(b.deploy,'current')),current);
});
