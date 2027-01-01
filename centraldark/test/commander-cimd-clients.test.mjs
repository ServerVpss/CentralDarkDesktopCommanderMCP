import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {CommanderResourceOAuth} from '../../dist/commander-resource-oauth.js';
import {isPublicMetadataAddress,readClientMetadata} from '../../dist/commander-oauth-client.js';
const origin='https://mcp.centralldark.com',resource=origin+'/api/mcp',upstream='https://supabase.centralldark.com';
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',device='cccccccc-cccc-4ccc-cccc-cccccccccccc',upstreamClient='dddddddd-dddd-4ddd-dddd-dddddddddddd';
const hash=x=>createHash('sha256').update(x).digest('hex'),ch=x=>createHash('sha256').update(x).digest('base64url');
const verifier='test-fixture-verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaa';
const clients=[
 {name:'OpenCode',client:'https://opencode.ai/oauth/opencode/client.json',redirect:'http://127.0.0.1:46531/callback',
  metadata:{client_id:'https://opencode.ai/oauth/opencode/client.json',redirect_uris:['http://127.0.0.1/callback','http://localhost/callback','http://127.0.0.1/mcp/oauth/callback'],grant_types:['authorization_code','refresh_token'],token_endpoint_auth_method:'none',token_endpoint_auth_methods_supported:['none']}},
 {name:'Hermes',client:'https://hermesagent.com/oauth/client-metadata.json',redirect:'http://localhost:27892/callback',
  metadata:{client_id:'https://hermesagent.com/oauth/client-metadata.json',redirect_uris:['http://127.0.0.1:27890/callback','http://localhost:27890/callback','http://127.0.0.1:27892/callback','http://localhost:27892/callback'],grant_types:['authorization_code','refresh_token'],token_endpoint_auth_method:'none'}}
];
for(const cfg of clients){
 const jwt='mock.'+Buffer.from(JSON.stringify({sub:owner,session_id:session,client_id:upstreamClient,iss:upstream+'/auth/v1',exp:Math.floor(Date.now()/1000)+300})).toString('base64url')+'.signed_fixture';
 let prepared,grant,approved=false,revoked=false,upstreamVerifierChallenge;
 const admin={async rpc(name,a){
  if(name==='mcp_commander_oauth_devices')return {data:[{id:device,name:'Casa',bindingMode:'persistent',allowedTools:['list_processes']}]};
  if(name==='mcp_commander_toolset_prepare'){assert.equal(a.p_client,cfg.client);assert.equal(a.p_redirect,cfg.redirect);assert.equal(a.p_resource,resource);assert.equal(a.p_scope,undefined);assert.deepEqual(a.p_policies.map(t=>t.tool),['get_config']);prepared=a;return{data:{consent_id:a.p_id,set_digest:'b'.repeat(64),decision:'pending',grant_id:null}}}
  if(name==='mcp_commander_toolset_status'){return{data:approved?{decision:'approved',grant_id:prepared.p_id,code_expires_at:new Date(Date.now()+60000).toISOString()}:{decision:'pending'}}}
  if(name==='mcp_commander_oauth_exchange'){if(!approved||grant||a.p_client!==cfg.client||a.p_redirect!==cfg.redirect||a.p_code_digest!==prepared.p_code_digest||a.p_challenge!==prepared.p_challenge)return{data:null};grant={ownerId:owner,sessionId:session,deviceId:device,grantId:prepared.p_id,clientId:cfg.client,resource,scopes:['mcp.tools'],expiresAt:Date.now()+300000,access:a.p_access_digest,refresh:a.p_refresh_digest};return{data:{expires_in:300,scope:'mcp.tools'}}}
  if(name==='mcp_commander_oauth_identity')return{data:!revoked&&grant?.access===a.p_access_digest?grant:null};
  if(name==='mcp_commander_oauth_refresh'){if(revoked||!grant||a.p_client!==cfg.client||a.p_scope!=='mcp.tools'||a.p_refresh_digest!==grant.refresh)return{data:null};grant.access=a.p_access_digest;grant.refresh=a.p_new_refresh_digest;return{data:{expires_in:300,scope:'mcp.tools'}}}
  if(name==='mcp_commander_oauth_revoke'){if(a.p_client!==cfg.client)return{data:false};revoked=true;return{data:true}}
  throw Error(name);
 }};
 const fetchImpl=async(url,o)=>{url=String(url);
  if(url===cfg.client)return Response.json(cfg.metadata);
  if(url===upstream+'/auth/v1/oauth/token'){assert.equal(ch(o.body.get('code_verifier')),upstreamVerifierChallenge);return Response.json({access_token:jwt,refresh_token:'NEVER_FORWARD'});}
  if(url===upstream+'/auth/v1/oauth/userinfo')return Response.json({sub:owner,email:'fixture@example.invalid',email_verified:true});
  throw Error(url);
 };
 const oauth=new CommanderResourceOAuth({admin,publicOrigin:origin,supabaseUrl:upstream,publishableKey:'fixture',upstreamClientId:upstreamClient,fetchImpl,exactToolsets:{resolvePolicySet:async()=>[{tool:'get_config',authorized_roots:[],constraints:{fixture:true}}]}});
 const server=createServer((req,res)=>{void oauth.handle(req,res,new URL(req.url,origin)).then(ok=>{if(!ok){res.statusCode=404;res.end();}}).catch(e=>{res.statusCode=500;res.end(String(e));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const get=(p,h={})=>fetch(base+p,{redirect:'manual',headers:h});
 const post=(p,params,headers={})=>fetch(base+p,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(params)});
 try{
  const params={client_id:cfg.client,redirect_uri:cfg.redirect,scope:'mcp.tools',resource,response_type:'code',state:'external-state',code_challenge:ch(verifier),code_challenge_method:'S256'};
  let r=await get('/authorize?'+new URLSearchParams({...params,redirect_uri:cfg.redirect.replace('/callback','/other')}));
  assert.equal(r.status,400);assert.equal((await r.json()).error,'invalid_client');
  r=await get('/authorize?'+new URLSearchParams(params));
  assert.equal(r.status,303);let loc=new URL(r.headers.get('location'));assert.equal(loc.origin,upstream);upstreamVerifierChallenge=loc.searchParams.get('code_challenge');
  r=await get('/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'}));
  assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0],html=await r.text();
  assert.ok(html.includes('get_config'));assert.ok(html.includes('Autorizar seu aplicativo'));assert.ok(!html.includes('Autorizar ChatGPT'));
  const ticket=html.match(/name="ticket" value="([^"]+)"/)[1],csrf=html.match(/name="csrf" value="([^"]+)"/)[1];
  r=await post('/authorize',{ticket,csrf,device,decision:'allow'},{Origin:origin,Cookie:cookie});
  assert.equal(r.status,200);assert.ok((await r.text()).includes('Aguardando'));assert.ok(prepared);
  approved=true;
  r=await get('/authorize?wait='+ticket,{Cookie:cookie});
  assert.equal(r.status,200);const done=await r.text();loc=new URL(done.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'));
  assert.equal(loc.origin,new URL(cfg.redirect).origin);assert.equal(loc.pathname,new URL(cfg.redirect).pathname);assert.equal(loc.port,new URL(cfg.redirect).port);assert.ok(!done.includes('ChatGPT'));
  const code=loc.searchParams.get('code');assert.ok(code);
  r=await post('/token',{grant_type:'authorization_code',client_id:cfg.client,redirect_uri:cfg.redirect.replace('/callback','/other'),resource:params.resource,code,code_verifier:verifier});
  assert.equal(r.status,400);assert.equal((await r.json()).error,'invalid_grant');
  r=await post('/token',{grant_type:'authorization_code',client_id:'https://chatgpt.com/oauth/client.json',redirect_uri:cfg.redirect,resource:params.resource,code,code_verifier:verifier});
  assert.equal(r.status,400);assert.equal((await r.json()).error,'invalid_grant');
  r=await post('/token',{grant_type:'authorization_code',client_id:cfg.client,redirect_uri:cfg.redirect,resource:params.resource,code,code_verifier:verifier});
  assert.equal(r.status,200);let tokens=await r.json();assert.equal(tokens.scope,'mcp.tools');assert.equal((await oauth.authenticate(tokens.access_token)).clientId,cfg.client);
  r=await post('/token',{grant_type:'authorization_code',client_id:cfg.client,redirect_uri:cfg.redirect,resource,code,code_verifier:verifier});
  assert.equal(r.status,400);
  r=await post('/token',{grant_type:'refresh_token',client_id:'https://chatgpt.com/oauth/client.json',resource,refresh_token:tokens.refresh_token});
  assert.equal(r.status,400);
  r=await post('/token',{grant_type:'refresh_token',client_id:cfg.client,resource,refresh_token:tokens.refresh_token});
  assert.equal(r.status,200);tokens=await r.json();assert.equal(tokens.scope,'mcp.tools');
  r=await post('/token/revoke',{client_id:'https://chatgpt.com/oauth/client.json',token:tokens.refresh_token});assert.equal(r.status,200);
  assert.ok(await oauth.authenticate(tokens.access_token));
  r=await post('/token/revoke',{client_id:cfg.client,token:tokens.refresh_token});assert.equal(r.status,200);
  assert.equal(await oauth.authenticate(tokens.access_token),null);
  console.log('CIMD_CLIENT_PASS '+cfg.name);
 }finally{await new Promise(r=>server.close(r))}
}
console.log('CIMD_COMPAT_PASS: OpenCode/Hermes metadata, loopback redirect, toolset consent, token, refresh, revoke');

const metadataCases={
 'https://bad.invalid/valid.json':{client_id:'https://bad.invalid/valid.json',redirect_uris:['http://127.0.0.1/callback'],grant_types:['authorization_code'],token_endpoint_auth_method:'none'},
 'https://bad.invalid/wrong-client.json':{client_id:'https://bad.invalid/other.json',redirect_uris:['http://127.0.0.1/callback'],grant_types:['authorization_code'],token_endpoint_auth_method:'none'},
 'https://bad.invalid/wrong-redirect.json':{client_id:'https://bad.invalid/wrong-redirect.json',redirect_uris:['http://127.0.0.1:9999/other'],grant_types:['authorization_code'],token_endpoint_auth_method:'none'},
 'https://bad.invalid/secret-auth.json':{client_id:'https://bad.invalid/secret-auth.json',redirect_uris:['http://127.0.0.1/callback'],grant_types:['authorization_code'],token_endpoint_auth_method:'client_secret_basic'},
 'https://bad.invalid/no-code-grant.json':{client_id:'https://bad.invalid/no-code-grant.json',redirect_uris:['http://127.0.0.1/callback'],grant_types:['refresh_token'],token_endpoint_auth_method:'none'},
 'https://bad.invalid/huge.json':{client_id:'https://bad.invalid/huge.json',redirect_uris:['http://127.0.0.1/callback'],grant_types:['authorization_code'],token_endpoint_auth_method:'none',padding:'x'.repeat(33000)}
};
{
 const fetched=[];
 const fetchImpl=async(url,options)=>{url=String(url);fetched.push(url);
  if(url==='https://bad.invalid/throw.json')throw Error('metadata unavailable');
  if(!(url in metadataCases))return new Response('not found',{status:404});
  return Response.json(metadataCases[url]);
 };
 const oauth=new CommanderResourceOAuth({admin:{},publicOrigin:origin,supabaseUrl:upstream,publishableKey:'fixture',upstreamClientId:upstreamClient,fetchImpl});
 const server=createServer((req,res)=>{void oauth.handle(req,res,new URL(req.url,origin)).then(ok=>{if(!ok){res.statusCode=404;res.end();}}).catch(e=>{res.statusCode=500;res.end(String(e));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const params={client_id:'https://bad.invalid/valid.json',redirect_uri:'http://127.0.0.1:46531/callback',scope:'mcp.read',resource,response_type:'code',state:'external-state',code_challenge:ch(verifier),code_challenge_method:'S256'};
 const check=async(over,status,error)=>{const r=await fetch(base+'/authorize?'+new URLSearchParams({...params,...over}),{redirect:'manual'});assert.equal(r.status,status);assert.equal((await r.json()).error,error);};
 try{
  await check({client_id:'http://bad.invalid/client.json'},400,'invalid_client_or_redirect');
  await check({redirect_uri:'javascript:alert(1)'},400,'invalid_client_or_redirect');
  await check({client_id:'https://bad.invalid/wrong-client.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/wrong-redirect.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/secret-auth.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/no-code-grant.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/huge.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/throw.json'},400,'invalid_client');
  await check({client_id:'https://bad.invalid/missing.json'},400,'invalid_client');
  assert.ok(fetched.length>=7);
  console.log('CIMD_REJECT_PASS: malformed client, unregistered redirect, wrong metadata, auth method, grant, oversize and fetch failure');
 }finally{await new Promise(r=>server.close(r))}
}

for(const address of ['0.0.0.0','127.0.0.1','10.1.2.3','100.64.0.1','169.254.169.254','172.16.0.1','192.168.0.1','198.18.0.1','224.0.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','2002:7f00:1::1'])
 assert.equal(isPublicMetadataAddress(address),false,address);
for(const address of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])
 assert.equal(isPublicMetadataAddress(address),true,address);
await assert.rejects(readClientMetadata('https://example.com:8443/client.json',async()=>{throw Error('must not fetch');}),/metadata port/);
await assert.rejects(readClientMetadata('https://example.com/client.json',async()=>new Response('x'.repeat(32769))),/metadata too large/);
console.log('CIMD_NETWORK_GUARD_PASS');
