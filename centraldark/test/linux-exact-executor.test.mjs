import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLinuxExactExecutor } from "../linux-exact-executor.mjs";
import { consumeLinuxPermit, writeLinuxPermit } from "../linux-local-approval.mjs";

const origin = "https://mcp.centralldark.com";
const names = ["list_processes","read_file","start_process"];
const fixtureHostname = "vmi3790535-fixture";
const sha256 = data => createHash("sha256").update(data).digest("hex");
const manifest = readFileSync(new URL("../../src/commander-tool-manifest.json",import.meta.url));

async function fixture({receiptVersion,rawResult,elapsed,clientId}={}) {
  let session = {device_id:randomUUID(),owner_user_id:randomUUID(),binding_mode:"persistent",token:"X".repeat(43)};
  const identity = {device_id:session.device_id,owner_id:session.owner_user_id,native_session_id:randomUUID(),
    request_session_id:randomUUID(),scope:"mcp.tools",client_id:clientId??"https://chatgpt.com/oauth/client.json",resource:origin+"/api/mcp"};
  const consentId = randomUUID();
  const clock = Date.now();
  const deadline = new Date(clock+30000).toISOString();
  const approvals = new Set();
  const activity = {calls:[],events:[],finishes:[],engine:[],decisions:[],closes:0};
  let proposal;
  let toolset;
  let toolsetConfirmed = false;
  let alteredClaim = false;
  let pending = [];
  const executor = createLinuxExactExecutor({
    profile:"linux-native-v1",manifestBytes:manifest,...(elapsed?{elapsed}:{}),sessionFile:join(tmpdir(),"custom XDG config","device.json"),now:()=>clock,localHostname:()=>fixtureHostname,
    getSession:()=>session,saveSession:delta=>{session={...session,...delta};},
    fileGuard:()=>true,event:message=>activity.events.push(message),
    permit:(kind,binding)=>approvals.delete(kind+":"+binding.id+":"+binding.digest+":"+(binding.policyDigest??"")),
    getEngine:async()=>({
      listTools:async()=>({tools:names.map(name=>({name}))}),
      callTool:async (name,args)=>{
        activity.engine.push([name,args]);
        const text = name==="list_processes" ? "PID: 4, Command: /usr/bin/node PRIVATE_ARG, CPU: 0.1, Memory: 1.3"
          : name==="read_file" ? "[Reading 1 lines from start (total: 1 lines, 0 remaining)]\n\n"+fixtureHostname
          : "Process started with PID 7 (shell: /bin/sh)\nInitial output:\n"+fixtureHostname+"\n\n✅ Process 7 has finished execution";
        return rawResult ? rawResult(name,text) : {content:[{type:"text",text}]};
      }
    }),
    closeEngine:async()=>{activity.closes++;},
    fetchImpl:async (url,request)=>{
      assert.equal(url.origin,origin);
      assert.equal(request.redirect,"error");
      assert.equal(request.headers.Authorization,"Bearer "+session.token);
      const {pathname:p} = url;
      const data = request.body ? JSON.parse(request.body) : null;
      activity.calls.push({path:p,data});
      const reply = result=>Response.json({ok:true,data:result});
      if(p==="/device/toolsets/pending") return reply(toolsetConfirmed ? [] : [{consent_id:consentId}]);
      if(p==="/device/toolsets/"+consentId+"/preflight") return reply(toolset);
      if(p==="/device/toolsets/"+consentId+"/confirm") {
        assert.deepEqual(data,{set_digest:toolset.set_digest,confirm:true,local_policy_ok:true});
        assert.equal(session.linux_exact_intent.consent_id,consentId);
        toolsetConfirmed=true;
        return reply({consent_id:consentId,decision:"approved",grant_id:consentId});
      }
      if(p==="/device/calls/approvals") return reply(pending);
      const callBase="/device/calls/"+proposal?.reservation_id;
      if(p===callBase+"/preflight") return reply(proposal);
      if(p===callBase+"/decide") {
        activity.decisions.push(data);
        return reply({reservation_id:proposal.reservation_id,decision:data.approve?"approved":"denied",call_id:data.approve?proposal.reservation_id:null});
      }
      if(p===callBase+"/claim") {
        assert.deepEqual(data,{args_digest:proposal.args_digest,policy_digest:proposal.policy_digest});
        return Response.json({ok:true,data:{...proposal,decision:"approved",call_id:proposal.reservation_id,claim_id:randomUUID(),
          tool_name:proposal.tool,tool_args:alteredClaim ? {command:"different command"} : proposal.args,timeout_at:deadline}},
          receiptVersion?{headers:{"X-CentralDark-Native-Receipt-Version":receiptVersion}}:undefined);
      }
      if(p===callBase+"/finish") {
        activity.finishes.push(data);
        pending=[];
        return reply(true);
      }
      throw new Error("Unrecognized fixture route " + p);
    }
  });
  const before = executor.capabilities();
  assert.equal(before.runtime,"node-linux-headless");
  assert.equal(before.queue_consumer_ready,false);
  await executor.probe();
  assert.equal(executor.capabilities().queue_consumer_ready,false);
  executor.heartbeat({device_id:identity.device_id,owner_binding:"matched",native_session_id:identity.native_session_id,queue_ready:true});
  const ready = executor.capabilities();
  assert.equal(ready.exact_native.protocol,"centraldark-native-tools-v1");
  assert.equal(ready.exact_native.motor_manifest_sha256,sha256(manifest));
  assert.equal(ready.exact_native.native_session_id,identity.native_session_id);
  const policies = ready.exact_native.policies.map(policy=>({...policy,requires_confirmation:policy.tool==="start_process",policy_digest:sha256(JSON.stringify(policy))}));
  const {native_session_id,...browserDoc}=identity;
  const document={...browserDoc,consent_id:consentId,duration:"persistent",policies};
  toolset={...document,native_session_id,canonical_toolset:JSON.stringify(document),set_digest:sha256(JSON.stringify(document)),
    decision:"pending",consent_expires_at:deadline};
  function grantPermit() { approvals.add("toolset:"+consentId+":"+toolset.set_digest+":"); }
  function call(tool,args,{owner=identity.owner_id,alter=false}={}) {
    const {requires_confirmation,policy_digest,...policy}=policies.find(item=>item.tool===tool);
    const {scope,...affiliation}=identity;
    proposal = {...affiliation,owner_id:owner,reservation_id:randomUUID(),grant_id:consentId,tool,decision:"pending",
      requires_confirmation,policy_digest,canonical_policy:JSON.stringify(policy),args,canonical_args:JSON.stringify(args),
      args_digest:sha256(JSON.stringify(args)),schema_digest:policy.schema_digest,guard:policy.guard,
      authorized_roots:policy.authorized_roots,constraints:policy.constraints,deadline};
    pending=[{reservation_id:proposal.reservation_id,tool}];
    alteredClaim=alter;
    return proposal;
  }
  function approveHostname() {
    approvals.add("hostname:"+proposal.reservation_id+":"+proposal.args_digest+":"+proposal.policy_digest);
  }
  return {activity,executor,grantPermit,call,approveHostname,session:()=>session};
}

test("Linux confirms local toolset then claims, executes and finishes exactly three authorized operations",async()=>{
  const ctx = await fixture();
  await ctx.executor.poll();
  assert.equal(ctx.session().linux_exact_grants,undefined);
  assert.match(ctx.activity.events.join("\n"),/CENTRALDARK_DEVICE_SESSION_FILE='[^'\n]+custom XDG config[^'\n]+device\.json'/);
  ctx.grantPermit();
  await ctx.executor.poll();
  assert.equal(ctx.session().linux_exact_grants.length,1);
  assert.equal(ctx.executor.capabilities().exact_native.proofs.length,3);

  ctx.call("list_processes",{});
  await ctx.executor.poll();
  ctx.call("read_file",{path:"/etc/hostname"});
  await ctx.executor.poll();
  ctx.call("start_process",{command:"hostname",timeout_ms:3000});
  await ctx.executor.poll();
  assert.equal(ctx.activity.engine.length,2);
  assert.equal(ctx.activity.finishes.length,2);
  ctx.approveHostname();
  await ctx.executor.poll();
  await ctx.executor.poll();

  assert.deepEqual(ctx.activity.engine,[["list_processes",{}],["read_file",{path:"/etc/hostname",isUrl:false,offset:0,length:1}],
    ["start_process",{command:"/usr/bin/hostname",shell:"/bin/sh",timeout_ms:3000}]]);
  assert.deepEqual(ctx.activity.decisions.map(value=>value.local_confirmation),[false,false,true]);
  assert.equal(ctx.activity.finishes.length,3);
  const receipts=JSON.stringify(ctx.activity.finishes);
  assert.ok(receipts.includes(fixtureHostname));
  assert.ok(!receipts.includes("PRIVATE_ARG"));
  for(const receipt of ctx.activity.finishes) {
    assert.equal(receipt.status,"completed");
    assert.equal(receipt.native_receipt.terminal,"completed");
    assert.ok(receipt.claim_id.length===36);
  }
});

test("Linux toolset accepts OpenCode/Hermes CIMD clients and rejects non-metadata client IDs",async()=>{
  for(const clientId of ["https://opencode.ai/oauth/opencode/client.json","https://hermesagent.com/oauth/client-metadata.json"]) {
    const ctx=await fixture({clientId});
    await ctx.executor.poll();
    assert.equal(ctx.session().linux_exact_grants,undefined);
    assert.match(ctx.activity.events.join("\n"),/Autorização local necessária/);
    ctx.grantPermit();
    await ctx.executor.poll();
    assert.equal(ctx.session().linux_exact_grants.length,1);
    assert.equal(ctx.session().linux_exact_grants[0].client_id,clientId);
  }
  for(const clientId of ["https://opencode.ai/oauth/opencode/client.json?x=1","http://opencode.ai/oauth/client.json","https://localhost/client.json"]) {
    const ctx=await fixture({clientId});
    await ctx.executor.poll();
    ctx.grantPermit();
    await ctx.executor.poll();
    assert.equal(ctx.session().linux_exact_grants,undefined);
  }
});

test("Linux rejects unsafe path, command, wrong device owner, altered claim and missing permit",async()=>{
  const ctx=await fixture();
  ctx.grantPermit();
  await ctx.executor.poll();
  for(const [name,args] of [["read_file",{path:"/etc/passwd"}],["read_file",{path:"/etc/hostname",isUrl:true}],
    ["start_process",{command:"hostname && printf X",timeout_ms:1000}],
    ["start_process",{command:"hostname",timeout_ms:1000,shell:"/bin/bash"}]]) {
    ctx.call(name,args);
    await ctx.executor.poll();
    assert.equal(ctx.activity.decisions.at(-1).approve,false);
  }
  const previousDecisions=ctx.activity.decisions.length;
  ctx.call("list_processes",{},{owner:randomUUID()});
  await ctx.executor.poll();
  assert.equal(ctx.activity.decisions.length,previousDecisions);
  ctx.call("start_process",{command:"hostname",timeout_ms:1000},{alter:true});
  await ctx.executor.poll();
  assert.equal(ctx.activity.decisions.length,previousDecisions);
  ctx.approveHostname();
  await ctx.executor.poll();
  await ctx.executor.poll();
  assert.equal(ctx.activity.decisions.length,previousDecisions+1);
  assert.equal(ctx.activity.engine.length,0);
  assert.equal(ctx.activity.finishes.length,0);
});

test("Linux owner-only permit is exact, one-use and rejects symlinks", {skip:process.platform!=="linux"}, ()=>{
  const dir=mkdtempSync(join(tmpdir(),"cd-linux-approval-"));
  try {
    const session=join(dir,"session.json");
    const binding={id:randomUUID(),digest:"a".repeat(64),policyDigest:"b".repeat(64)};
    writeLinuxPermit(session,"hostname",binding);
    assert.equal(consumeLinuxPermit(session,"hostname",{...binding,digest:"c".repeat(64)}),false);
    assert.equal(consumeLinuxPermit(session,"hostname",binding),true);
    assert.equal(consumeLinuxPermit(session,"hostname",binding),false);
    symlinkSync("/etc/hostname",join(dir,"linux-mcp-approvals","hostname-"+binding.id));
    assert.equal(consumeLinuxPermit(session,"hostname",binding),false);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});


test("native receipt v2 negotiated only by exact claim header; redacted complete process result verified",async()=>{
  for(const receiptVersion of [undefined,"native_dispatch_v9","native_dispatch_v2"]){
    const ctx=await fixture({receiptVersion});
    ctx.grantPermit();await ctx.executor.poll();ctx.call("list_processes",{});await ctx.executor.poll();
    const [r]=ctx.activity.finishes;
    assert.equal(ctx.activity.engine.length,1);
    assert.equal(r.status,"completed");
    assert.equal(r.native_receipt.version,receiptVersion==="native_dispatch_v2"?"native_dispatch_v2":"native_dispatch_v1");
    assert.equal(r.native_receipt.outcome,receiptVersion==="native_dispatch_v2"?"verified_result":undefined);
    assert.ok(!JSON.stringify(r).includes("PRIVATE_ARG"));
  }
});
test("v2 never verifies partial/malformed/duplicate/empty results or generic errors",async()=>{
  for(const variant of ["partial","duplicate","empty","error","throw","truncated"]){
    const ctx=await fixture({receiptVersion:"native_dispatch_v2",rawResult:(name,text)=>{
      if(variant==="throw")throw Error("private unexplained error");
      if(variant==="error")return {isError:true,content:[{type:"text",text:"private error"}]};
      const payload=variant==="partial"?text+"\nmalformed":
        variant==="duplicate"?text+"\n"+text:variant==="empty"?"":
        Array.from({length:5001},(_,i)=>"PID: "+(i+1)+", Command: node, CPU: 0, Memory: 0").join("\n");
      return {content:[{type:"text",text:payload}]};
    }});
    ctx.grantPermit();await ctx.executor.poll();ctx.call("list_processes",{});await ctx.executor.poll();
    const [r]=ctx.activity.finishes;
    assert.equal(ctx.activity.engine.length,1);
    assert.equal(r.native_receipt.outcome,r.status==="completed"?"unverified_result":"unclassified_failure");
    assert.notEqual(r.native_receipt.outcome,"verified_result");
    assert.ok(!JSON.stringify(r).includes("private error"));
  }
});
test("unsupported measured timing is null, no fake exact duration; other tools remain unverified",async()=>{
  let clock=0;
  const ctx=await fixture({receiptVersion:"native_dispatch_v2",elapsed:()=>{clock+=50001;return clock;}});
  ctx.grantPermit();await ctx.executor.poll();ctx.call("read_file",{path:"/etc/hostname"});await ctx.executor.poll();
  const [r]=ctx.activity.finishes;
  assert.equal(r.status,"completed");
  assert.deepEqual(r.native_receipt,{version:"native_dispatch_v2",terminal:"completed",outcome:"unverified_result",native_dispatch_elapsed_ms:null});
});
