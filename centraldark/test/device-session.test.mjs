import { test } from "node:test";
import assert from "node:assert/strict";
import { connectDevice, fileStorage, localNotepadArguments } from "../device-session.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REMOTE_PROTOCOL, SERVER_ORIGIN, SUPABASE_ORIGIN } from "../remote-config.mjs";

const deviceId = "11111111-2222-4333-8444-555555555555";
const pairId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const token = "t".repeat(43);
const refresh = "r".repeat(43);
const nonce = "n".repeat(32);

test("start_process local exige Windows, opt-in e somente Notepad fixo",()=>{
  const env={CENTRALDARK_CASA_WRITE_ENABLED:"true",SystemRoot:"C:\\Windows"};
  const args={command:"notepad.exe",timeout_ms:5000};
  assert.deepEqual(localNotepadArguments(args,{platform:"win32",env,consent:true}),{command:'"C:\\Windows\\System32\\notepad.exe"',timeout_ms:5000});
  assert.equal(localNotepadArguments(args,{platform:"linux",env,consent:true}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",consent:true,env:{...env,CENTRALDARK_CASA_WRITE_ENABLED:"false"}}),null);
  assert.equal(localNotepadArguments({...args,command:"notepad.exe & calc.exe"},{platform:"win32",env,consent:true}),null);
  assert.equal(localNotepadArguments({...args,shell:"powershell"},{platform:"win32",env,consent:true}),null);
  assert.equal(localNotepadArguments({...args,timeout_ms:0},{platform:"win32",env,consent:true}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",consent:true,env:{...env,SystemRoot:"relative"}}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",consent:true,env:{...env,SystemRoot:"C:\\Windows\\..\\other"}}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",consent:true,env:{...env,SystemRoot:"\\\\server\\share"}}),null);
});

test("session writer lock excludes a second connection or policy change",async()=>{
  if(!["win32","linux"].includes(process.platform))return;
  const dir=mkdtempSync(join(tmpdir(),"cd-device-lock-test-"));
  const storage=fileStorage(join(dir,"device.json"));
  let release;
  try{
    release=await storage.acquire();
    await assert.rejects(storage.acquire(),/Sessao local em uso/);
    await assert.rejects(connectDevice({storage,notepadPolicy:false,fetchImpl:()=>{throw Error("must not contact gateway");}}),/Sessao local em uso/);
    await release();release=null;
    release=await storage.acquire();
  }finally{if(release)await release();rmSync(dir,{recursive:true,force:true});}
});

test("persisted Notepad policy rejects other commands and honors revocation",()=>{
  const args={command:"notepad.exe",timeout_ms:5000};
  const env={SystemRoot:"C:\\Windows"};
  assert.ok(localNotepadArguments(args,{platform:"win32",env,consent:true}));
  assert.equal(localNotepadArguments(args,{platform:"win32",env}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",env:{...env,CENTRALDARK_CASA_WRITE_ENABLED:"true"},consent:false}),null);
  assert.equal(localNotepadArguments(args,{platform:"win32",env:{...env,CENTRALDARK_CASA_WRITE_ENABLED:"false"},consent:true}),null);
  assert.equal(localNotepadArguments({...args,command:"calc.exe"},{platform:"win32",env,consent:true}),null);
  assert.equal(localNotepadArguments(args,{platform:"linux",env,consent:true}),null);
});

test("local policy persists on authenticated device without new pairing",async()=>{
  let saved={device_id:deviceId,token,refresh_token:refresh}; let pairs=0; let saves=0; let beats=0;
  const fetchImpl=async(url,init={})=>{const p=new URL(url).pathname;
    if(p==="/api/mcp-info")return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
    if(p==="/device/heartbeat"){beats++;return Response.json({ok:true,device_id:deviceId});}
    if(p==="/device/pair/start")pairs++;return Response.json({},{status:404});};
  const storage={load:()=>({...saved}),save:x=>{saved={...x};saves++;}};
  const opts={fetchImpl,storage,notify:()=>{},maxHeartbeats:1};
  await connectDevice({...opts,notepadPolicy:true});assert.equal(saved.notepad_start_optin,true);
  await connectDevice(opts);assert.equal(saved.notepad_start_optin,true);assert.equal(saves,1);
  await connectDevice({...opts,notepadPolicy:false});assert.equal(saved.notepad_start_optin,false);
  assert.equal(pairs,0);assert.equal(saves,2);assert.equal(beats,5);
  await assert.rejects(connectDevice({...opts,notepadPolicy:true,storage:{load:()=>null,save:()=>{throw Error("unexpected save");}}}),/Sessão local não confirmada/);
  assert.equal(pairs,0);
});

function mockFetch(calls) {
  let statusPolls = 0;
  return async (url, init = {}) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, method: init.method || "GET", auth: init.headers?.Authorization || "" });
    if (u.pathname === "/api/mcp-info") return new Response(JSON.stringify({
      protocol: REMOTE_PROTOCOL, supabaseUrl: SUPABASE_ORIGIN, supabasePublishableKey: "sb_publishable_example", pairingOnly: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/pair/start") return new Response(JSON.stringify({
      ok: true, pair_id: pairId, pair_secret: "s".repeat(32), code: "ABCD-1234", expires_at: new Date(Date.now() + 120000).toISOString(),
    }), { status: 201, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/authorize") {
      const consent = new URL("/mcp-autorizar", SERVER_ORIGIN);
      consent.searchParams.set("client_id", "centraldark.remote-bridge");
      consent.searchParams.set("pair_id", pairId);
      consent.searchParams.set("pair_nonce", nonce);
      consent.searchParams.set("scope", "mcp");
      consent.searchParams.set("auth_method", "code");
      return new Response("", { status: 302, headers: { Location: consent.href } });
    }
    if (u.pathname === "/device/pair/status") {
      statusPolls++;
      if (statusPolls === 1) return new Response(JSON.stringify({ status: "pending" }), { status: 200, headers: { "Content-Type": "application/json" } });
      return new Response(JSON.stringify({ status: "approved", device_id: deviceId, token, refresh_token: refresh, token_expires_at: new Date(Date.now() + 3600000).toISOString() }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.pathname === "/device/heartbeat") {
      const ok = (init.headers?.Authorization || "").includes(token);
      return new Response(JSON.stringify(ok ? { ok: true, device_id: deviceId } : { ok: false, error: "invalid_device_token" }), { status: ok ? 200 : 401, headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  };
}

test("heartbeat não anuncia opt-in de Notepad por padrão",async()=>{
  const previous=process.env.CENTRALDARK_CASA_WRITE_ENABLED;
  delete process.env.CENTRALDARK_CASA_WRITE_ENABLED;
  let capabilities;
  const fetchImpl=async(url,init={})=>{
    const path=new URL(url).pathname;
    if(path==="/api/mcp-info") return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
    if(path==="/device/heartbeat") {capabilities=JSON.parse(init.body).capabilities;return Response.json({ok:true,device_id:deviceId});}
    return Response.json({},{status:404});
  };
  try {
    await connectDevice({fetchImpl,notify:()=>{},storage:{load:()=>({device_id:deviceId,token,refresh_token:refresh}),save:()=>{}},maxHeartbeats:1});
    assert.equal(capabilities.notepad_start_optin,false);
  } finally {
    if(previous===undefined) delete process.env.CENTRALDARK_CASA_WRITE_ENABLED;
    else process.env.CENTRALDARK_CASA_WRITE_ENABLED=previous;
  }
});

test("legacy environment cannot authorize an unapproved authenticated device", async()=>{
  const previous=process.env.CENTRALDARK_CASA_WRITE_ENABLED;
  const root=process.env.SystemRoot;
  process.env.CENTRALDARK_CASA_WRITE_ENABLED="true";process.env.SystemRoot="C:\\Windows";
  let announced;
  try{
    await connectDevice({fetchImpl:async(url,init={})=>{const p=new URL(url).pathname;
      if(p==="/api/mcp-info")return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
      if(p==="/device/heartbeat"){announced=JSON.parse(init.body).capabilities.notepad_start_optin;return Response.json({ok:true,device_id:deviceId});}
      return Response.json({},{status:404});},storage:{load:()=>({device_id:deviceId,token,refresh_token:refresh}),save:()=>{}},notify:()=>{},maxHeartbeats:1});
    assert.equal(announced,false);
  }finally{if(previous===undefined)delete process.env.CENTRALDARK_CASA_WRITE_ENABLED;else process.env.CENTRALDARK_CASA_WRITE_ENABLED=previous;if(root===undefined)delete process.env.SystemRoot;else process.env.SystemRoot=root;}
});

test("Gateway indisponível no início: a mesma sessão reconecta sem novo pareamento", async () => {
  let beats = 0;
  let pairStarts = 0;
  const saved0 = { device_id: deviceId, token, refresh_token: refresh, device_name: "SEGREDO" };
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === "/api/mcp-info") return new Response(JSON.stringify({
      protocol: REMOTE_PROTOCOL, supabaseUrl: SUPABASE_ORIGIN, supabasePublishableKey: "sb_publishable_example", pairingOnly: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/pair/start") { pairStarts++; return new Response("{}", { status: 500 }); }
    if (u.pathname === "/device/heartbeat") {
      beats++;
      if (beats <= 2) throw new TypeError("fetch failed");
      return new Response(JSON.stringify({ ok: true, device_id: deviceId }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  };
  const result = await connectDevice({
    fetchImpl, openBrowser: async () => {}, notify: () => {}, delay: async () => {},
    deviceName: "SEGREDO", storage: { load: () => saved0, save: () => {} },
    heartbeatMs: 1, maxHeartbeats: 1,
  });
  assert.equal(result.device_id, deviceId);
  assert.equal(pairStarts, 0);
  assert.ok(beats >= 3);
});

test("motor local é executado uma vez após ONLINE, sem derrubar o heartbeat", async () => {
  const notices = [];
  let engineCalls = 0;
  const saved0 = { device_id: deviceId, token, refresh_token: refresh, device_name: "SEGREDO" };
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.pathname === "/api/mcp-info") return new Response(JSON.stringify({
      protocol: REMOTE_PROTOCOL, supabaseUrl: SUPABASE_ORIGIN, supabasePublishableKey: "sb_publishable_example", pairingOnly: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/heartbeat") return new Response(JSON.stringify({ ok: true, device_id: deviceId }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response("{}", { status: 404 });
  };
  const result = await connectDevice({
    fetchImpl, openBrowser: async () => {}, notify: (msg) => notices.push(msg), delay: async () => {},
    deviceName: "SEGREDO", storage: { load: () => saved0, save: () => {} },
    heartbeatMs: 1, maxHeartbeats: 1, runEngineOnce: true,
    engineRunner: async () => { engineCalls++; return "list_processes executou neste dispositivo (3 processos)."; },
  });
  assert.equal(result.connected, true);
  assert.equal(engineCalls, 1);
  assert.ok(notices.some((msg) => msg.includes("Motor local: list_processes")));
});

test("chamada pendente do Gateway é executada no motor e devolve completed", async () => {
  const callId = "99999999-8888-4777-8666-555555555555";
  const saved0 = { device_id: deviceId, token, refresh_token: refresh, device_name: "SEGREDO" };
  const posted = [];
  const engineCalls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === "/api/mcp-info") return new Response(JSON.stringify({
      protocol: REMOTE_PROTOCOL, supabaseUrl: SUPABASE_ORIGIN, supabasePublishableKey: "sb_publishable_example", pairingOnly: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/heartbeat") return new Response(JSON.stringify({ ok: true, device_id: deviceId }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/calls/pending") return new Response(JSON.stringify({
      ok: true, calls: [{ id: callId, tool_name: "list_processes", tool_args: {}, claim_id: "claim-123" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === `/device/calls/${callId}/result`) {
      posted.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, call: { id: callId, status: "completed" } }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  };
  const result = await connectDevice({
    fetchImpl, openBrowser: async () => {}, notify: () => {}, delay: async () => {},
    deviceName: "SEGREDO", storage: { load: () => saved0, save: () => {} },
    heartbeatMs: 1, maxHeartbeats: 1, runEngineOnce: true, maxDispatchPolls: 1,
    engineSessionFactory: async () => ({
      callTool: async (name, args) => { engineCalls.push({ name, args }); return { content: [{ type: "text", text: "p1\np2" }] }; },
      close: async () => {},
    }),
  });
  assert.equal(result.connected, true);
  assert.deepEqual(engineCalls, [{ name: "list_processes", args: {} }, { name: "list_processes", args: {} }]);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].status, "completed");
  assert.equal(posted[0].claim_id, "claim-123");
});

for (const scenario of [
  {label:"retry HTTP 503 and confirm",statuses:[503,200],confirmed:true},
  {label:"retry network failure and confirm",statuses:["network",200],confirmed:true},
  {label:"duplicate call is not reexecuted",statuses:[200],confirmed:true,duplicate:true},
  {label:"exhausted HTTP retries stay unconfirmed",statuses:[503,503,503],confirmed:false},
  {label:"HTTP 403 is not confirmed",statuses:[403],confirmed:false},
  {label:"HTTP 409 is indeterminate",statuses:[409],confirmed:false},
  {label:"malformed HTTP 200 is not confirmed",statuses:[200],confirmed:false,malformed:true},
]) test("entrega: "+scenario.label,async()=>{
  const callId="99999999-8888-4777-8666-555555555555";
  const saved={device_id:deviceId,token,refresh_token:refresh,device_name:"SEGREDO"};
  const events=[],posts=[],engineCalls=[];
  const fetchImpl=async(url,init={})=>{
    const path=new URL(url).pathname;
    if(path==="/api/mcp-info") return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
    if(path==="/device/heartbeat") return Response.json({ok:true,device_id:deviceId});
    if(path==="/device/calls/pending") {
      const call={id:callId,tool_name:"list_processes",tool_args:{secret:"private"},claim_id:"claim-123"};
      return Response.json({ok:true,calls:scenario.duplicate?[call,call]:[call]});
    }
    if(path===`/device/calls/${callId}/result`){
      posts.push(JSON.parse(init.body));
      const status=scenario.statuses[posts.length-1]??500;
      if(status==="network") throw new TypeError("fetch failed with private details");
      return Response.json(status===200&&!scenario.malformed?{ok:true,call:{id:callId,status:"completed"}}:{ok:false},{status});
    }
    return Response.json({},{status:404});
  };
  await connectDevice({fetchImpl,notify:()=>{},event:x=>events.push(x),
    delay:ms=>ms===50000?new Promise(r=>setTimeout(r,40)):Promise.resolve(),
    storage:{load:()=>saved,save:()=>{}},heartbeatMs:50000,maxHeartbeats:2,
    runEngineOnce:true,engineRunner:async()=>null,maxDispatchPolls:1,
    engineSessionFactory:async()=>({callTool:async name=>{engineCalls.push(name);return {content:[{type:"text",text:"private result"}]};},close:async()=>{}})});
  assert.equal(engineCalls.length,1);
  assert.equal(posts.length,scenario.statuses.length);
  assert.ok(posts.every(p=>p.claim_id==="claim-123"&&p.status==="completed"));
  assert.equal(events.some(x=>x.includes("Gateway confirmou resultado")),scenario.confirmed);
  if(scenario.duplicate) assert.ok(events.some(x=>x.includes("duplicada ignorada")));
  assert.ok(!events.join("\n").includes(token));
  assert.ok(!events.join("\n").includes("private"));
});

test("falha no motor fecha a sessão e próxima chamada inicia outra sem repetir a primeira",async()=>{
  const first="99999999-8888-4777-8666-555555555555",second="99999999-8888-4777-8666-666666666666";
  let factories=0,closed=0;const posted=[];
  const fetchImpl=async(url,init={})=>{
    const path=new URL(url).pathname;
    if(path==="/api/mcp-info") return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
    if(path==="/device/heartbeat") return Response.json({ok:true,device_id:deviceId});
    if(path==="/device/calls/pending") return Response.json({ok:true,calls:[first,second].map(id=>({id,tool_name:"list_processes",tool_args:{},claim_id:"claim-123"}))});
    if(path.endsWith("/result")) {const body=JSON.parse(init.body);posted.push(body.status);return Response.json({ok:true,call:{id:path.split("/")[3],status:body.status}});}
    return Response.json({},{status:404});
  };
  await connectDevice({fetchImpl,notify:()=>{},event:()=>{},
    delay:ms=>ms===50000?new Promise(r=>setTimeout(r,40)):Promise.resolve(),
    storage:{load:()=>({device_id:deviceId,token,refresh_token:refresh}),save:()=>{}},
    heartbeatMs:50000,maxHeartbeats:2,runEngineOnce:true,engineRunner:async()=>null,maxDispatchPolls:1,
    engineSessionFactory:async()=>{const n=++factories;return {callTool:async()=>{if(n===1) throw Error("private");return {content:[]};},close:async()=>{closed++;}};}});
  assert.equal(factories,2);
  assert.equal(closed,2);
  assert.deepEqual(posted,["failed","completed"]);
});

test("start_process sem opt-in não inicia o motor e devolve failed",async()=>{
  const callId="99999999-8888-4777-8666-555555555555";let starts=0;const posted=[];
  const fetchImpl=async(url,init={})=>{
    const path=new URL(url).pathname;
    if(path==="/api/mcp-info") return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,supabasePublishableKey:"sb_publishable_example",pairingOnly:true});
    if(path==="/device/heartbeat") return Response.json({ok:true,device_id:deviceId});
    if(path==="/device/calls/pending") return Response.json({ok:true,calls:[{id:callId,tool_name:"start_process",tool_args:{command:"notepad.exe",timeout_ms:5000},claim_id:"claim-123"}]});
    if(path.endsWith("/result")) {const body=JSON.parse(init.body);posted.push(body);return Response.json({ok:true,call:{id:callId,status:body.status}});}
    return Response.json({},{status:404});
  };
  await connectDevice({fetchImpl,notify:()=>{},event:()=>{},
    delay:ms=>ms===50000?new Promise(r=>setTimeout(r,40)):Promise.resolve(),
    storage:{load:()=>({device_id:deviceId,token,refresh_token:refresh}),save:()=>{}},
    heartbeatMs:50000,maxHeartbeats:2,runEngineOnce:true,engineRunner:async()=>null,maxDispatchPolls:1,
    engineSessionFactory:async()=>{starts++;throw Error("must not start");}});
  assert.equal(starts,0);
  assert.equal(posted.length,1);
  assert.equal(posted[0].status,"failed");
  assert.equal(posted[0].claim_id,"claim-123");
});

test("pareamento novo confirma heartbeat e persiste a sessão sem exibir tokens", async () => {
  const calls = [];
  let saved = null;
  const notices = [];
  const result = await connectDevice({
    fetchImpl: mockFetch(calls),
    openBrowser: async () => {},
    notify: (msg) => notices.push(msg),
    delay: async () => {},
    deviceName: "SEGREDO",
    storage: { load: () => null, save: (data) => { saved = data; } },
    heartbeatMs: 1,
    maxHeartbeats: 2,
  });
  assert.equal(result.device_id, deviceId);
  assert.equal(result.heartbeats, 2);
  assert.equal(saved.device_id, deviceId);
  assert.equal(saved.token, token);
  assert.ok(calls.some((c) => c.path === "/device/heartbeat" && c.auth.includes(token)));
  assert.ok(!notices.join("\n").includes(token));
  assert.ok(notices.some((msg) => msg.includes("ONLINE")));
});

test("sessão salva reutiliza refresh quando o token expira", async () => {
  const calls = [];
  let refreshed = false;
  const saved0 = { device_id: deviceId, token: "x".repeat(43), refresh_token: refresh, device_name: "SEGREDO" };
  let saved = null;
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, auth: init.headers?.Authorization || "" });
    if (u.pathname === "/api/mcp-info") return new Response(JSON.stringify({
      protocol: REMOTE_PROTOCOL, supabaseUrl: SUPABASE_ORIGIN, supabasePublishableKey: "sb_publishable_example", pairingOnly: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/device/heartbeat") {
      const ok = (init.headers?.Authorization || "").includes(token);
      return new Response(JSON.stringify(ok ? { ok: true, device_id: deviceId } : { ok: false, error: "invalid_device_token" }), { status: ok ? 200 : 401, headers: { "Content-Type": "application/json" } });
    }
    if (u.pathname === "/device/token/refresh") {
      refreshed = true;
      return new Response(JSON.stringify({ ok: true, device_id: deviceId, token, token_expires_at: new Date(Date.now() + 3600000).toISOString() }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  };
  const result = await connectDevice({
    fetchImpl, openBrowser: async () => {}, notify: () => {}, delay: async () => {},
    deviceName: "SEGREDO", storage: { load: () => saved0, save: (data) => { saved = data; } },
    heartbeatMs: 1, maxHeartbeats: 1,
  });
  assert.equal(result.device_id, deviceId);
  assert.equal(refreshed, true);
  assert.equal(saved.token, token);
});
