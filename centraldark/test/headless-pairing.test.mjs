import { test } from "node:test";
import assert from "node:assert/strict";
import { connectDevice, pairHeadless } from "../device-session.mjs";
import { SERVER_ORIGIN, SUPABASE_ORIGIN, REMOTE_PROTOCOL } from "../remote-config.mjs";

const pairId = "30b5a59a-587e-4c74-a610-e33381df75bb";
const deviceId = "06e15734-6af1-4a14-8809-348f32fe3b6c";
const ownerId = "6471e620-3e20-47f8-9c62-e55fa82085dc";
const consent = SERVER_ORIGIN + "/mcp-autorizar?headless_pair=" + pairId;
const expire = new Date(Date.now()+60000).toISOString();
const challenge = {pair_id:pairId,device_code:"d".repeat(43),user_code:"AB12-CD34",verification_uri:consent,interval:2,expires_in:120};
const grant = {token_type:"Bearer",access_token:"a".repeat(43),refresh_token:"r".repeat(43),device_id:deviceId,
  owner_user_id:ownerId,binding_mode:"persistent",token_expires_at:expire};

test("pareamento Linux entrega só link e código e aceita credencial de dispositivo depois do consentimento", async () => {
  const messages = [];
  const saves = [];
  let polls = 0;
  let clock = 0;
  const result = await connectDevice({headless:true,deviceName:"vps-linux",maxHeartbeats:1,
    monotonicNow:()=>clock,delay:async ms=>{clock+=ms;},notify:v=>messages.push(v),
    openBrowser:()=>assert.fail("O cliente Linux não deve abrir navegador"),
    storage:{load:()=>null,save:session=>saves.push(session)},
    fetchImpl:async (url, init)=>{
      const body=init.body ? JSON.parse(init.body) : null;
      if (url.pathname==="/api/mcp-info") return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,
        supabasePublishableKey:"sb_publishable_test",pairingOnly:false,deviceQueue:true,headlessPairing:true});
      if (url.pathname==="/device/headless/code") {
        assert.deepEqual(body,{device_name:"vps-linux"});
        assert.equal(init.headers.Authorization,undefined);
        return Response.json(challenge);
      }
      if (url.pathname==="/device/headless/token") {
        assert.deepEqual(body,{pair_id:pairId,device_code:challenge.device_code});
        assert.equal(init.headers.Authorization,undefined);
        if (++polls===1) return Response.json({error:"authorization_pending"},{status:400});
        return Response.json(grant);
      }
      assert.equal(url.pathname,"/device/heartbeat");
      assert.equal(init.headers.Authorization,"Bearer "+grant.access_token);
      assert.equal(body.expected_owner_user_id,ownerId);
      assert.equal(body.device_id,deviceId);
      return Response.json({ok:true,device_id:deviceId,queue_ready:false});
    }
  });
  assert.equal(result.device_id,deviceId);
  assert.equal(polls,2);
  assert.equal(saves.length,1);
  assert.equal(saves[0].refresh_token,grant.refresh_token);
  assert.match(messages.join("\n"),/AB12-CD34/);
  assert.ok(messages.some(message=>message.includes(consent)));
  for (const secret of [challenge.device_code,grant.access_token,grant.refresh_token]) {
    assert.ok(messages.every(message=>!message.includes(secret)));
  }
});

test("Linux rejeita endereços de consentimento adulterados antes de mostrar o link", async () => {
  for (const verification_uri of ["https://example.org/mcp-autorizar?headless_pair="+pairId,
    consent+"&redirect_uri=https://example.org",consent+"#token=secret"]) {
    await assert.rejects(()=>pairHeadless({deviceName:"vps",fetchImpl:async()=>Response.json({...challenge,verification_uri}),
      notify:()=>assert.fail("Endereço inválido nunca será exibido")}),/inválida/);
  }
});

test("reinício automático sem sessão não abre novo pareamento", async () => {
  await assert.rejects(()=>connectDevice({headless:true,allowPairing:false,
    storage:{load:()=>null},notify:()=>assert.fail("Não deve abrir pareamento"),
    fetchImpl:async url=>{
      assert.equal(url.pathname,"/api/mcp-info");
      return Response.json({protocol:REMOTE_PROTOCOL,supabaseUrl:SUPABASE_ORIGIN,
        supabasePublishableKey:"sb_publishable_test",pairingOnly:false,deviceQueue:true,headlessPairing:true});
    }}),{code:"PAIRING_REQUIRED"});
});
