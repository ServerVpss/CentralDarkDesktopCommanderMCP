import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { RemoteHttpBackend } from "../../dist/remote-http-backend.js";

const owner = "6471e620-3e20-47f8-9c62-e55fa82085dc";
const session = "1276536e-ea6d-4391-bd00-fd96ad9825a6";
const jwt = "fixture."+Buffer.from(JSON.stringify({sub:owner,session_id:session})).toString("base64url")+".fixture";
const hash = value => createHash("sha256").update(value).digest("hex");
const manifest = JSON.parse(readFileSync(new URL("../../dist/commander-tool-manifest.json",import.meta.url),"utf8"));
const canonical = value => Array.isArray(value)?"["+value.map(canonical).join(",")+"]":
  value!==null&&typeof value==="object"?"{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}":JSON.stringify(value);
const pin = "b".repeat(64);

test("HTTP headless: dono confirma código; só o cliente recebe sessão vinculada", async t => {
  let clock = Date.now();
  let started;
  let approved;
  let heartbeat;
  let revoked = false;
  const upstream = createServer(async (req,res) => {
    const input = [];
    for await (const chunk of req) input.push(chunk);
    const body = JSON.parse(Buffer.concat(input).toString() || "{}");
    const rpc = req.url.split("/").at(-1);
    let result;
    if (rpc === "mcp_commander_native_pair_start") {
      started = body;
      result = body.p_pair;
    } else if (rpc === "mcp_commander_headless_pair_approve") {
      approved = body;
      result = {ok:true,owner_binding:"matched",device_id:body.p_device,token_expires_at:new Date(clock+300000).toISOString()};
    } else if (rpc === "mcp_commander_native_device_identity") {
      result = !revoked && approved?.p_access_digest === body.p_access_digest
        ? {user_id:owner,session_id:session,device_id:approved.p_device,executor_kind:"linux-headless"} : null;
    } else if (rpc === "mcp_commander_heartbeat") {
      heartbeat = body;
      result = true;
    } else {
      res.statusCode=404;
    }
    res.setHeader("Content-Type","application/json");
    res.end(JSON.stringify(result ?? null));
  });
  upstream.listen(0,"127.0.0.1");
  await once(upstream,"listening");
  t.after(()=>upstream.close());
  const backend = new RemoteHttpBackend({headlessPairingEnabled:true,headlessMotorManifestSha256:pin,now:()=>clock,
    supabaseUrl:"http://127.0.0.1:"+upstream.address().port,publishableKey:"fixture",serviceRoleKey:"fixture",
    fetchImpl:async (_url,init)=>init.headers.Authorization==="Bearer "+jwt
      ? Response.json({id:owner}) : Response.json({}, {status:401})});
  const http = backend.listen(0,"127.0.0.1");
  await once(http,"listening");
  t.after(()=>http.close());
  const base = "http://127.0.0.1:"+http.address().port;
  const post = (route,body,authenticated=false)=>fetch(base+"/device/headless/"+route,{method:"POST",
    headers:{"Content-Type":"application/json",...(authenticated?{Authorization:"Bearer "+jwt}:{})},body:JSON.stringify(body)});
  assert.equal((await (await fetch(base+"/api/mcp-info")).json()).headlessPairing,true);
  const pair = await (await post("code",{device_name:"Linux de teste"})).json();
  const request = {pair_id:pair.pair_id,device_code:pair.device_code};
  assert.equal((await (await post("token",request)).json()).error,"slow_down");
  clock += 2000;
  assert.equal((await (await post("token",request)).json()).error,"authorization_pending");
  const authorization = {pair_id:pair.pair_id,user_code:pair.user_code,binding_mode:"persistent"};
  assert.equal((await post("approve",authorization)).status,401);
  assert.equal((await post("approve",{...authorization,user_code:"FFFF-0000"},true)).status,403);
  assert.equal(started,undefined);
  assert.deepEqual(await (await post("inspect",{pair_id:pair.pair_id},true)).json(),{device_name:"Linux de teste"});
  const result = await (await post("approve",authorization,true)).json();
  assert.deepEqual(result,{ok:true,device_id:approved.p_device});
  assert.equal(started.p_user,owner);
  assert.equal(started.p_session,session);
  assert.equal(approved.p_binding_mode,"persistent");
  assert.equal(started.p_secret_digest,hash(pair.device_code));
  assert.equal((await post("approve",authorization,true)).status,409);
  clock += 2000;
  assert.equal((await post("token",{...request,device_code:"X".repeat(43)})).status,400);
  const grant = await (await post("token",request)).json();
  assert.equal(hash(grant.access_token),approved.p_access_digest);
  assert.equal(hash(grant.refresh_token),approved.p_refresh_digest);
  assert.equal(grant.device_id,approved.p_device);

  const ready = {runtime:"node-linux-headless",motor_handshake_verified:true, tools_list_verified:true,queue_consumer_ready:true,
    exact_native:{protocol:"centraldark-native-tools-v1",channel_verified:true,motor_manifest_sha256:pin,
      native_session_id:session,motor_incarnation:owner,proofs:[],
      policies:["list_processes","read_file","start_process"].map(name=>{
        const tool=manifest.tools.find(x=>x.name===name);
        return {tool:name,schema_digest:hash(canonical(tool.inputSchema)),guard:tool.policy.guard,authorized_roots:[],
          constraints:{access_boundary:"native_local_machine",native_policy_digest:"a".repeat(64)}};
      })}};
  const beat = capabilities=>fetch(base+"/device/heartbeat",{method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+grant.access_token},
    body:JSON.stringify({expected_owner_user_id:owner,device_id:grant.device_id,capabilities})});
  assert.equal((await (await beat(ready)).json()).queue_ready,true);
  assert.equal(heartbeat.p_ready,true);
  assert.equal(heartbeat.p_capabilities.runtime,"node-linux-headless");
  for (const invalid of [{...ready,runtime:"tauri-rust",granted_tool:"list_processes"},
    {...ready,exact_native:{...ready.exact_native,native_session_id:owner}},
    {...ready,exact_native:{...ready.exact_native,motor_manifest_sha256:"a".repeat(64)}},
    {...ready,exact_native:{...ready.exact_native,policies:[...ready.exact_native.policies,{tool:"kill_process"}]}}]) {
    assert.equal((await (await beat(invalid)).json()).queue_ready,false);
    assert.deepEqual(heartbeat.p_capabilities,{runtime:"node-linux-headless"});
  }
  revoked = true;
  clock += 2000;
  assert.equal((await post("token",request)).status,403);
  clock += 120000;
  assert.equal((await (await post("token",request)).json()).error,"expired_token");
});
