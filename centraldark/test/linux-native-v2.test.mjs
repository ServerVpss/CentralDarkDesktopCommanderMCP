import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,chmodSync,existsSync,symlinkSync,linkSync,mkdtempSync,rmSync,realpathSync} from "node:fs";
import {join} from "node:path";
import {prepareContinuousScope,saveContinuousScope,readContinuousScope,revokeContinuousScope,continuousVariants,continuousCheckedArgs,PERSISTENT_SOURCE} from "../linux-continuous-scope.mjs";
import {tmpdir} from "node:os";
import {createLinuxExactExecutor} from "../linux-exact-executor.mjs";
import {writeLinuxPermit,readLinuxReview,writeLinuxReview,clearLinuxReview,consumeLinuxPermit} from "../linux-local-approval.mjs";
import {snapshotV2,canonicalV2Arguments,inheritedLinuxIdentity} from "../linux-native-policy-v2.mjs";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";

const manifest=readFileSync(new URL("../../src/commander-tool-manifest.json",import.meta.url));
const definitions=JSON.parse(manifest).tools;
const hash=v=>createHash("sha256").update(v).digest("hex");
const names=["read_file","write_file","edit_block","list_processes","start_process"];
const origin="https://mcp.centralldark.com";
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const mockConfig={allowedDirectories:[],blockedCommands:["sudo","su"],defaultShell:"/bin/sh"};
const mockedEngine=(config=mockConfig)=>({
  listTools:async()=>({tools:definitions.map(({name,inputSchema})=>({name,inputSchema}))}),
  callTool:async name=>name==="get_config"?{structuredContent:{config}}:{content:[{type:"text",text:"fixture"}]},
});
const recordIdentity={uid:1000,gid:1000,groups:[1000],noNewPrivs:true};

test("v2 uses exact actual schema, identity/config digest and no nonroot start without NNP",async()=>{
  const root=await snapshotV2(mockedEngine(),definitions,hash(manifest),{uid:0,gid:0,groups:[0],noNewPrivs:false});
  const user=await snapshotV2(mockedEngine(),definitions,hash(manifest),recordIdentity);
  const unproved=await snapshotV2(mockedEngine(),definitions,hash(manifest),{...recordIdentity,noNewPrivs:null});
  assert.deepEqual([...root.policies.keys()],names);assert.deepEqual([...user.policies.keys()],names);
  assert.deepEqual([...unproved.policies.keys()],names.filter(n=>n!=="start_process"));
  assert.notEqual(root.digest,user.digest);
  const changed=await snapshotV2(mockedEngine({...mockConfig,blockedCommands:["sudo"]}),definitions,hash(manifest),recordIdentity);
  assert.notEqual(changed.policies.get("start_process").constraints.native_policy_digest,user.policies.get("start_process").constraints.native_policy_digest);
  await assert.rejects(()=>snapshotV2(mockedEngine({}),definitions,hash(manifest),recordIdentity));
  const drift=mockedEngine();drift.listTools=async()=>({tools:definitions.map(({name,inputSchema})=>({name,inputSchema:name==="write_file"?{}:inputSchema}))});
  assert.equal((await snapshotV2(drift,definitions,hash(manifest),recordIdentity)).policies.has("write_file"),false);
});

test("canonical path respects POSIX case, traversal and dangling symlink location",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"cd-linux-v2-path-"));
  try{
    const allowed=join(dir,"allowed"),other=join(dir,"ALLOWED");mkdirSync(allowed);mkdirSync(other);
    const s={roots:[allowed]};
    assert.equal((await canonicalV2Arguments("write_file",{path:join(allowed,"new.txt"),content:"x"},s)).target,join(allowed,"new.txt"));
    await assert.rejects(()=>canonicalV2Arguments("read_file",{path:join(other,"new.txt")},s),e=>e.code==="LINUX_NATIVE_PATH_DENIED");
    await assert.rejects(()=>canonicalV2Arguments("write_file",{path:allowed+"/../ALLOWED/new.txt",content:"x"},s),e=>e.code==="LINUX_NATIVE_PATH_DENIED");
    symlinkSync(join(other,"missing"),join(allowed,"dangling"));
    await assert.rejects(()=>canonicalV2Arguments("write_file",{path:join(allowed,"dangling"),content:"x"},s),e=>e.code==="LINUX_NATIVE_PATH_DENIED");
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("generic file tools cannot address session, permit, atomic tmp, config or credential alias",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"cd-linux-v2-protected-"));
  try{
    const session=join(dir,"session.json"),permits=join(dir,"linux-mcp-approvals");mkdirSync(permits);writeFileSync(session,"SYNTHETIC");
    const alias=join(dir,"alias");linkSync(session,alias);const symbolic=join(dir,"symlink");symlinkSync(session,symbolic);
    const snapshot=await snapshotV2(mockedEngine(),definitions,hash(manifest),recordIdentity,session);
    for(const path of [session,session+"."+randomUUID()+".tmp",join(permits,"operation-x"),alias,symbolic,snapshot.protectedPaths.config[0],snapshot.protectedPaths.config[0]+".lock"])
      await assert.rejects(()=>canonicalV2Arguments("read_file",{path},snapshot),e=>e.code==="LINUX_NATIVE_PATH_DENIED");
    assert.equal((await canonicalV2Arguments("write_file",{path:join(dir,"ordinary.txt"),content:"x"},snapshot)).target,join(dir,"ordinary.txt"));
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("owner-only operation review is exact, immutable, expiring and permit one-use",()=>{
  const dir=mkdtempSync(join(tmpdir(),"cd-linux-v2-review-"));
  try{
    const file=join(dir,"session.json"),at=Date.now(),args=canonical({path:"/fixture/file",content:"private synthetic"});
    const binding={id:randomUUID(),digest:hash(args),policyDigest:"a".repeat(64)};
    const record={tool:"write_file",canonicalArgs:args,target:"/fixture/file",expiresAt:at+30000};
    assert.equal(writeLinuxReview(file,binding,record,at),true);
    assert.deepEqual(readLinuxReview(file,binding,at),{...binding,...record});
    assert.equal(writeLinuxReview(file,binding,{...record,target:"/other"},at),false);
    assert.equal(readLinuxReview(file,{...binding,digest:"b".repeat(64)},at),null);
    assert.equal(readLinuxReview(file,binding,at+30001),null);
    writeLinuxPermit(file,"operation",binding,at);
    assert.equal(consumeLinuxPermit(file,"hostname",binding,{now:at,deadline:at+30000}),false);
    assert.equal(consumeLinuxPermit(file,"operation",binding,{now:at,deadline:at+30000}),true);
    assert.equal(consumeLinuxPermit(file,"operation",binding,{now:at,deadline:at+30000}),false);
    assert.equal(clearLinuxReview(file,binding),true);
    assert.equal(readLinuxReview(file,binding,at),null);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

async function realEngine(path){
  const client=new Client({name:"centraldark-linux-native-v2-fixture",version:"0.0.0"},{capabilities:{}});
  const transport=new StdioClientTransport({command:process.execPath,args:[path],env:{...process.env,DC_REMOTE_DEVICE:"true"},stderr:"pipe"});
  await client.connect(transport);
  return {listTools:()=>client.listTools(),callTool:(name,args)=>client.callTool({name,arguments:args},undefined,{timeout:30000}),close:()=>client.close()};
}

async function fixture(engine,sessionFile,continuousRoot=null,clientId="https://chatgpt.com/oauth/client.json"){
  let session={device_id:randomUUID(),owner_user_id:randomUUID(),binding_mode:"persistent",token:"X".repeat(43)};
  const identity={device_id:session.device_id,owner_id:session.owner_user_id,native_session_id:randomUUID(),
    request_session_id:randomUUID(),scope:"mcp.tools",client_id:clientId,resource:origin+"/api/mcp"};
  const ownerScope={...identity};delete ownerScope.scope;
  const consentId=randomUUID();let toolset,pending=[],proposal,confirmed=false,claimHook=null,toolsetEnabled=!continuousRoot,claimSource=true;
  if(continuousRoot){
    const record=prepareContinuousScope(sessionFile,session,inheritedLinuxIdentity(),[continuousRoot],["/usr/bin/id -u"]);
    saveContinuousScope(sessionFile,session,inheritedLinuxIdentity(),record);
  }
  const activity={calls:[],events:[],finishes:[],decisions:[],native:[]};
  const wrapped={listTools:()=>engine.listTools(),callTool:async(name,args)=>{if(name!=="get_config")activity.native.push(name);return engine.callTool(name,args);}};
  const opts={profile:"linux-native-v2",manifestBytes:manifest,sessionFile,getSession:()=>session,saveSession:delta=>{session={...session,...delta};},getEngine:async()=>wrapped,closeEngine:async()=>{},event:m=>activity.events.push(m),
    fetchImpl:async(url,request)=>{
      assert.equal(url.origin,origin);assert.equal(request.headers.Authorization,"Bearer "+session.token);
      const path=url.pathname,data=request.body?JSON.parse(request.body):null;
      activity.calls.push(path);
      const reply=(data,headers)=>Response.json({ok:true,data},headers?{headers}:undefined);
      if(path==="/device/toolsets/pending")return reply(confirmed||!toolsetEnabled?[]:[{consent_id:consentId}]);
      if(path==="/device/toolsets/"+consentId+"/preflight")return reply(toolset);
      if(path==="/device/toolsets/"+consentId+"/confirm"){assert.deepEqual(data,{set_digest:toolset.set_digest,confirm:true,local_policy_ok:true});confirmed=true;return reply({consent_id:consentId,decision:"approved",grant_id:consentId});}
      if(path==="/device/calls/approvals")return reply(pending);
      const base="/device/calls/"+proposal?.reservation_id;
      if(path===base+"/preflight")return reply(proposal);
      if(path===base+"/decide"){activity.decisions.push(data);if(!data.approve)pending=[];return reply({reservation_id:proposal.reservation_id,decision:data.approve?"approved":"denied",call_id:data.approve?proposal.reservation_id:null});}
      if(path===base+"/claim"){assert.deepEqual(data,{args_digest:proposal.args_digest,policy_digest:proposal.policy_digest});claimHook?.();return reply({...proposal,decision:"approved",call_id:proposal.reservation_id,claim_id:randomUUID(),tool_name:proposal.tool,tool_args:proposal.args,timeout_at:new Date(Date.now()+30000).toISOString(),...(continuousRoot&&claimSource&&proposal.constraints.confirmation_mode?{authorization_source:PERSISTENT_SOURCE}:{})},{"X-CentralDark-Native-Receipt-Version":"native_dispatch_v2"});}
      if(path===base+"/finish"){activity.finishes.push(data);pending=[];return reply(true);}
      throw Error("unexpected fixture route");
    }};
  let executor=createLinuxExactExecutor(opts);
  const beat=()=>executor.heartbeat({device_id:identity.device_id,owner_binding:"matched",native_session_id:identity.native_session_id,queue_ready:true});
  await executor.probe();beat();
  const caps=executor.capabilities();assert.equal(caps.exact_native.policy_profile,continuousRoot?"linux-native-v3":"linux-native-v2");
  const policies=caps.exact_native.policies.map(({persistent_scope,...base})=>{
    const p=continuousRoot&&persistent_scope?{...base,...persistent_scope}:base;
    return {...p,requires_confirmation:["write_file","edit_block","start_process"].includes(p.tool)&&!p.constraints.confirmation_mode,policy_digest:hash(JSON.stringify(p))};
  });
  const browserDoc={...ownerScope,scope:"mcp.tools"};delete browserDoc.native_session_id;
  const doc={...browserDoc,consent_id:consentId,duration:"persistent",policies};
  toolset={...doc,native_session_id:identity.native_session_id,canonical_toolset:JSON.stringify(doc),set_digest:hash(JSON.stringify(doc)),decision:"pending",consent_expires_at:new Date(Date.now()+120000).toISOString()};
  const call=(tool,args,hook=null)=>{
    const {requires_confirmation,policy_digest,...policy}=policies.find(p=>p.tool===tool);
    proposal={...ownerScope,reservation_id:randomUUID(),grant_id:consentId,tool,decision:"pending",requires_confirmation,policy_digest,canonical_policy:JSON.stringify(policy),args,canonical_args:canonical(args),args_digest:hash(canonical(args)),schema_digest:policy.schema_digest,guard:policy.guard,authorized_roots:policy.authorized_roots,constraints:policy.constraints,deadline:new Date(Date.now()+120000).toISOString()};
    pending=[{reservation_id:proposal.reservation_id,tool}];claimHook=hook;return proposal;
  };
  const permit=()=>{
    const binding={id:proposal.reservation_id,digest:proposal.args_digest,policyDigest:proposal.policy_digest};
    const r=readLinuxReview(sessionFile,binding);assert.ok(r);assert.equal(r.canonicalArgs,proposal.canonical_args);
    writeLinuxPermit(sessionFile,"operation",binding);
  };
  return {activity,call,permit,session:()=>session,caps:()=>executor.capabilities(),
    enableToolset(){toolsetEnabled=true;},setClaimSource(v){claimSource=v;},poll:()=>executor.poll(),grant:()=>writeLinuxPermit(sessionFile,"toolset",{id:consentId,digest:toolset.set_digest}),
    async restart(){executor=createLinuxExactExecutor(opts);await executor.probe();beat();}};
}

test("v2 accepts a non-ChatGPT CIMD client toolset without widening local policy",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"cd-linux-v2-cimd-"));
  try{
    const sessionFile=join(dir,"session.json"),clientId="https://opencode.ai/oauth/opencode/client.json";
    const ctx=await fixture(mockedEngine(),sessionFile,null,clientId);
    const identity=inheritedLinuxIdentity();
    const expected=names.filter(name=>name!=="start_process"||identity.uid===0||identity.noNewPrivs===true);
    const before=ctx.caps().exact_native.policies;
    assert.deepEqual(before.map(p=>p.tool),expected);
    await ctx.poll();assert.equal(ctx.session().linux_exact_grants,undefined);
    ctx.grant();await ctx.poll();
    assert.equal(ctx.session().linux_exact_grants.length,1);
    const grant=ctx.session().linux_exact_grants[0];
    assert.equal(grant.client_id,clientId);
    assert.deepEqual(grant.policies.map(p=>p.tool),expected);
    assert.deepEqual(ctx.caps().exact_native.policies,before);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

const enginePath=process.env.CD_LINUX_V2_TEST_MOTOR,root=process.env.CD_LINUX_V2_TEST_FILES;
test("real motor exact Linux root/common file read/create/edit/terminal, no unauthorized effect, restart",{skip:!enginePath||!root},async()=>{
  const engine=await realEngine(enginePath);
  try{
    const sessionFile=join(root,"session-fixture.json"),seed=join(root,"seed.txt"),created=join(root,"created.txt");
    writeFileSync(seed,"CENTRALDARK_FIXTURE_READ");
    const ctx=await fixture(engine,sessionFile);
    assert.deepEqual(ctx.caps().exact_native.policies.map(p=>p.tool),names);
    ctx.call("write_file",{path:created,content:"CENTRALDARK_FIXTURE_CONTENT alpha"});
    await ctx.poll();assert.equal(existsSync(created),false);assert.equal(ctx.activity.native.length,0);
    ctx.grant();await ctx.poll();assert.equal(ctx.caps().exact_native.proofs.length,5);
    const beforeProtected=ctx.activity.native.length;
    ctx.call("read_file",{path:sessionFile});await ctx.poll();
    assert.equal(ctx.activity.native.length,beforeProtected);assert.equal(ctx.activity.decisions.at(-1).approve,false);
    ctx.call("read_file",{path:seed});await ctx.poll();
    assert.match(JSON.stringify(ctx.activity.finishes.at(-1).result),/CENTRALDARK_FIXTURE_READ/);
    ctx.call("write_file",{path:created,content:"CENTRALDARK_FIXTURE_CONTENT alpha"});
    await ctx.poll();assert.equal(existsSync(created),false);ctx.permit();await ctx.poll();
    assert.equal(readFileSync(created,"utf8"),"CENTRALDARK_FIXTURE_CONTENT alpha");
    await ctx.poll();assert.equal(ctx.activity.native.filter(n=>n==="write_file").length,1);
    ctx.call("edit_block",{file_path:created,old_string:"alpha",new_string:"beta",expected_replacements:1});
    await ctx.poll();ctx.permit();await ctx.poll();
    assert.equal(readFileSync(created,"utf8"),"CENTRALDARK_FIXTURE_CONTENT beta");
    ctx.call("start_process",{command:"id -u",timeout_ms:3000});await ctx.poll();ctx.permit();await ctx.poll();
    const terminal=ctx.activity.finishes.at(-1);assert.equal(terminal.status,"completed");
    assert.match(terminal.result.content.map(x=>x.text).join("\n"),new RegExp("(^|\\n)"+process.geteuid()+"(\\r?\\n|$)"));
    // An effect disallowed by the native motor stays a failed receipt, not an elevation.
    ctx.call("start_process",{command:"printf FIXTURE_BLOCKED",timeout_ms:3000});await ctx.poll();ctx.permit();await ctx.poll();
    // Current native server deliberately strips internal blocked:true before
    // the SDK projection. Never parse its error text to upgrade a verdict.
    assert.equal(ctx.activity.finishes.at(-1).native_receipt.outcome,"unclassified_failure");
    // Actual OS read permission differs naturally between root and common mode.
    const denied=join(root,"denied.txt");writeFileSync(denied,"PRIVATE_SYNTHETIC_OS");chmodSync(denied,0);
    try{
      let deniedByOS=false;try{readFileSync(denied);}catch(e){deniedByOS=e.code==="EACCES"||e.code==="EPERM";}
      assert.equal(deniedByOS,process.geteuid()!==0);
      ctx.call("read_file",{path:denied});await ctx.poll();
      assert.equal(ctx.activity.finishes.at(-1).status,deniedByOS?"failed":"completed");
    }finally{chmodSync(denied,0o600);}
    if(process.geteuid()!==0){
      const race=join(root,"after-claim"),target=join(race,"file.txt");mkdirSync(race);writeFileSync(target,"UNCHANGED");
      const before=ctx.activity.native.length;
      try{ctx.call("read_file",{path:target},()=>chmodSync(race,0));await ctx.poll();
        assert.equal(ctx.activity.finishes.at(-1).native_receipt.outcome,"os_permission_denied");assert.equal(ctx.activity.native.length,before);
      }finally{chmodSync(race,0o700);}
    }
    const old=ctx.caps().exact_native.motor_incarnation;await ctx.restart();
    assert.notEqual(ctx.caps().exact_native.motor_incarnation,old);assert.equal(ctx.caps().exact_native.proofs.length,5);
    assert.ok(!ctx.activity.events.join("\n").includes("CENTRALDARK_FIXTURE_CONTENT"));
    console.log(JSON.stringify({uid:process.geteuid(),gid:process.getegid(),nnprivs:inheritedLinuxIdentity().noNewPrivs,tools:names,realOperations:ctx.activity.native,receipts:ctx.activity.finishes.map(x=>x.native_receipt.outcome),restart:true}));
  }finally{await engine.close();}
});

test("continuous owner scope rejects outside roots, arbitrary commands, symlink/hardlink/special files, stale owner and revocation",async()=>{
  const base=mkdtempSync(join(tmpdir(),"cd-continuous-unit-"));
  try{
    const project=join(base,"project"),state=join(base,"state"),outside=join(base,"outside");for(const d of [project,state,outside])mkdirSync(d,{mode:0o700});
    const sessionFile=join(state,"session.json"),session={device_id:randomUUID(),owner_user_id:randomUUID(),binding_mode:"persistent"},identity=inheritedLinuxIdentity();
    // Unit fixture: use a canonical protected binary, not a distro-specific alias.
    // The real-motor test below still checks the actual UID command.
    const executable=realpathSync("/usr/bin/true");
    const approvedCommand=executable+" probe",differentCommand=executable+" other";
    const alias=join(outside,"executable-alias");
    symlinkSync(executable,alias);
    assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,[project],[alias+" probe"]),/fora do perfil/);
    const idPath=realpathSync("/usr/bin/id");
    console.log("CI_NATIVE_TEST_BINARY="+executable+"; ID_REALPATH="+idPath);
    if(idPath!=="/usr/bin/id"){
      assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,[project],["/usr/bin/id -u"]),/fora do perfil/);
    }
    const record=prepareContinuousScope(sessionFile,session,identity,[project],[approvedCommand]);
    saveContinuousScope(sessionFile,session,identity,record);
    assert.deepEqual(readContinuousScope(sessionFile,session,identity),record);
    assert.equal(readContinuousScope(sessionFile,{...session,owner_user_id:randomUUID()},identity),null);
    assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,["/"],[]));
    assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,[project],[approvedCommand+"; "+executable]));
    assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,[project],["/usr/bin/bash -c id"]));
    assert.throws(()=>prepareContinuousScope(sessionFile,session,identity,[project],[executable+" --exec=x"]));
    const configurable=prepareContinuousScope(sessionFile,session,identity,[project],[executable]);
    assert.equal(configurable.commands[0].command,executable);
    const snapshot=await snapshotV2(mockedEngine(),definitions,hash(manifest),identity,sessionFile);
    const variants=continuousVariants(snapshot,record);
    assert.equal(variants.get("write_file").constraints.confirmation_mode,"persistent_scoped_effect_v1");
    assert.deepEqual(variants.get("write_file").authorized_roots,[project]);
    const normal=join(project,"ordinary.txt"),other=join(outside,"other.txt");
    const check=async(path)=>{const args={path,content:"test"};return continuousCheckedArgs("write_file",args,await canonicalV2Arguments("write_file",args,snapshot),record);};
    assert.ok(await check(normal));assert.equal(await check(other),null);
    writeFileSync(normal,"known");linkSync(normal,join(project,"alias"));assert.equal(await check(normal),null);
    symlinkSync(other,join(project,"symlink"));assert.equal(await check(join(project,"symlink")),null);
    assert.equal(await check(project),null);
    const command={command:approvedCommand,timeout_ms:3000};
    assert.equal(continuousCheckedArgs("start_process",command,{args:command,target:null},record).args.shell,"/bin/sh");
    assert.equal(continuousCheckedArgs("start_process",{...command,command:differentCommand},{args:command,target:null},record),null);
    assert.equal(continuousCheckedArgs("start_process",{...command,shell:"/bin/bash"},{args:command,target:null},record),null);
    revokeContinuousScope(sessionFile);assert.equal(readContinuousScope(sessionFile,session,identity),null);
    const replacement=prepareContinuousScope(sessionFile,session,identity,[project],[approvedCommand]);
    assert.notEqual(replacement.nonce,record.nonce);
    assert.notEqual(continuousVariants(snapshot,replacement).get("write_file").constraints.native_policy_digest,variants.get("write_file").constraints.native_policy_digest);
  }finally{rmSync(base,{recursive:true,force:true});}
});

const continuousFixture=process.env.CD_LINUX_V3_TEST_FILES;
test("real motor continuous scope: one owner selection, exact writes/edit/command, denial, no replay and revocation",{skip:!enginePath||!continuousFixture},async()=>{
 const engine=await realEngine(enginePath);
 try{
   const base=continuousFixture,project=join(base,"project"),state=join(base,"state"),outside=join(base,"outside");
   for(const d of [project,state,outside])mkdirSync(d,{mode:0o700});
   const sessionFile=join(state,"session.json"),seed=join(project,"seed.txt"),created=join(project,"created.txt"),outsidePath=join(outside,"denied.txt");
   writeFileSync(seed,"CONTINUOUS_FIXTURE_READ");
   const ctx=await fixture(engine,sessionFile,project);
   ctx.call("write_file",{path:created,content:"alpha"});await ctx.poll();assert.equal(existsSync(created),false);
   assert.equal(ctx.activity.native.length,0);assert.equal(ctx.caps().exact_native.proofs.length,0);
   ctx.enableToolset();await ctx.poll();assert.equal(ctx.caps().exact_native.proofs.length,5);
   // Existing pending write can proceed after exact browser selection, no SIM or permit.
   assert.equal(readFileSync(created,"utf8"),"alpha");assert.equal(ctx.activity.decisions.at(-1).local_confirmation,false);
   ctx.call("read_file",{path:seed});await ctx.poll();assert.match(JSON.stringify(ctx.activity.finishes.at(-1).result),/CONTINUOUS_FIXTURE_READ/);
   ctx.call("edit_block",{file_path:created,old_string:"alpha",new_string:"beta",expected_replacements:1});await ctx.poll();
   assert.equal(readFileSync(created,"utf8"),"beta");assert.equal(ctx.activity.decisions.at(-1).local_confirmation,false);
   await ctx.poll();assert.equal(ctx.activity.native.filter(n=>n==="edit_block").length,1);
   ctx.call("write_file",{path:outsidePath,content:"no"});await ctx.poll();assert.equal(existsSync(outsidePath),false);assert.equal(ctx.activity.decisions.at(-1).approve,false);
   ctx.call("start_process",{command:"/usr/bin/id -g",timeout_ms:3000});await ctx.poll();assert.equal(ctx.activity.decisions.at(-1).approve,false);
   ctx.call("start_process",{command:"/usr/bin/id -u",timeout_ms:3000});await ctx.poll();
   assert.equal(ctx.activity.finishes.at(-1).status,"completed");assert.equal(ctx.activity.decisions.at(-1).local_confirmation,false);
   assert.match(ctx.activity.finishes.at(-1).result.content.map(x=>x.text).join("\n"),new RegExp("(^|\\n)"+process.geteuid()+"(\\r?\\n|$)"));
   const before=ctx.activity.native.length;
   ctx.setClaimSource(false);ctx.call("write_file",{path:join(project,"bad-claim.txt"),content:"no"});await ctx.poll();
   assert.equal(ctx.activity.native.length,before);assert.equal(existsSync(join(project,"bad-claim.txt")),false);
   ctx.setClaimSource(true);await ctx.restart();assert.equal(ctx.caps().exact_native.proofs.length,5);
   const last=ctx.activity.native.length;
   ctx.call("write_file",{path:join(project,"revoked.txt"),content:"no"},()=>revokeContinuousScope(sessionFile));await ctx.poll();
   assert.equal(ctx.activity.native.length,last);assert.equal(existsSync(join(project,"revoked.txt")),false);
   await ctx.restart();assert.equal(ctx.caps().exact_native.policy_profile,"linux-native-v2");
   assert.equal(ctx.caps().exact_native.proofs.some(p=>["write_file","edit_block","start_process"].includes(p.tool)),false);
   assert.ok(!ctx.activity.events.join("\n").includes("CONTINUOUS_FIXTURE_READ"));
   console.log(JSON.stringify({uid:process.geteuid(),gid:process.getegid(),noNewPrivs:inheritedLinuxIdentity().noNewPrivs,actual:ctx.activity.native,scopeRevoked:true,exactNoReplay:true}));
 }finally{await engine.close();}
});
