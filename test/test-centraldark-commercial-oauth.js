import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {CommanderResourceOAuth} from '../dist/commander-resource-oauth.js';
const origin='https://mcp.centralldark.com',resource=origin+'/api/mcp',upstream='https://supabase.centralldark.com',client='https://chatgpt.com/oauth/client.json',redirect='https://chatgpt.com/connector_platform_oauth_redirect';
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',device='cccccccc-cccc-4ccc-cccc-cccccccccccc',upstreamClient='dddddddd-dddd-4ddd-dddd-dddddddddddd';
const hash=x=>createHash('sha256').update(x).digest('hex'),ch=x=>createHash('sha256').update(x).digest('base64url');
const jwt='mock.'+Buffer.from(JSON.stringify({sub:owner,session_id:session,client_id:upstreamClient,iss:upstream+'/auth/v1',exp:Math.floor(Date.now()/1000)+300})).toString('base64url')+'.signed_fixture';
const calls=[];let grant,identity,denyUserInfo=false,mode='persistent'; let fixtureNow=Date.now();
const admin={async rpc(name,a){calls.push(name);
 if(name==='mcp_commander_oauth_devices'){assert.equal(a.p_user,owner);assert.equal(a.p_session,session);return {data:[{id:device,name:'Casa <fixture>',bindingMode:mode,allowedTools:['list_processes']}]};}
 if(name==='mcp_commander_oauth_issue'||name==='mcp_commander_oauth_issue_persistent'){assert.equal(name==='mcp_commander_oauth_issue_persistent',mode==='persistent');assert.equal(a.p_device,device);assert.equal(a.p_scope,'mcp.read');grant={...a,duration:mode,grantExpires:mode==='persistent'?Infinity:fixtureNow+600000};return {data:a.p_id};}
 if(name==='mcp_commander_oauth_exchange'){if(!grant||grant.used||a.p_code_digest!==grant.p_code_digest||a.p_challenge!==grant.p_challenge)return{data:null};grant.used=true;identity={ownerId:owner,sessionId:session,clientId:client,resource,scopes:['mcp.read'],grantId:grant.p_id,expiresAt:fixtureNow+300000,deviceId:device,access:a.p_access_digest,refresh:a.p_refresh_digest};return{data:{expires_in:300,scope:'mcp.read'}};}
 if(name==='mcp_commander_oauth_identity')return{data:identity?.access===a.p_access_digest?identity:null};
 if(name==='mcp_commander_oauth_refresh'){if(!identity||identity.refresh!==a.p_refresh_digest||fixtureNow>=grant.grantExpires)return{data:null};identity.access=a.p_access_digest;identity.refresh=a.p_new_refresh_digest;identity.expiresAt=fixtureNow+300000;return{data:{expires_in:300,scope:'mcp.read'}};}
 if(name==='mcp_commander_oauth_revoke'){if(identity&&(identity.access===a.p_digest||identity.refresh===a.p_digest))identity=null;return{data:true};}
 throw Error('unexpected RPC');}};
let upstreamVerifierChallenge='';
const fetchImpl=async (url,o)=>{url=String(url);
 if(url===client)return Response.json({client_id:client,redirect_uris:[redirect],token_endpoint_auth_methods_supported:['none','private_key_jwt'],grant_types:['authorization_code']});
 if(url===upstream+'/auth/v1/oauth/token'){assert.equal(o.body.get('client_id'),upstreamClient);assert.equal(ch(o.body.get('code_verifier')),upstreamVerifierChallenge);return Response.json({access_token:jwt,refresh_token:'NEVER_DELIVER_UPSTREAM_REFRESH'});}
 if(url===upstream+'/auth/v1/oauth/userinfo'){assert.equal(o.headers.Authorization,'Bearer '+jwt);return denyUserInfo?Response.json({error:'bad'}, {status:403}):Response.json({sub:owner,email:'fixture@example.invalid',email_verified:true});}
 throw Error('unexpected fetch');};
const oauth=new CommanderResourceOAuth({admin,publicOrigin:origin,supabaseUrl:upstream,publishableKey:'fixture-public',upstreamClientId:upstreamClient,fetchImpl,now:()=>fixtureNow});
const server=createServer((req,res)=>{void oauth.handle(req,res,new URL(req.url,origin)).then(ok=>{if(!ok){res.statusCode=404;res.end('legacy');}}).catch(e=>{res.statusCode=500;res.end(String(e));});});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
const get=path=>fetch(base+path,{redirect:'manual'}),post=(path,params,headers={})=>fetch(base+path,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(params)});
try{
 let r=await get('/.well-known/oauth-protected-resource/api/mcp');assert.equal((await r.json()).resource,resource);
 r=await get('/.well-known/oauth-authorization-server');const meta=await r.json();assert.equal(meta.issuer,origin);assert.deepEqual(meta.code_challenge_methods_supported,['S256']);assert.equal(meta.client_id_metadata_document_supported,true);
 const verifier='test-fixture-verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaa';
 const params={client_id:client,redirect_uri:redirect,scope:'mcp.read',resource,response_type:'code',state:'external-state',code_challenge:ch(verifier),code_challenge_method:'S256'};
 r=await get('/authorize?'+new URLSearchParams({...params,redirect_uri:'https://other.invalid'}));assert.equal(r.status,400);assert.equal(r.headers.get('location'),null);
 r=await get('/authorize?'+new URLSearchParams({...params,resource:'https://other.invalid'}));assert.equal(new URL(r.headers.get('location')).searchParams.get('error'),'invalid_request');
 r=await get('/authorize?'+new URLSearchParams(params));assert.equal(r.status,303);
 let loc=new URL(r.headers.get('location'));assert.equal(loc.origin,upstream);assert.notEqual(loc.searchParams.get('state'),params.state);assert.equal(loc.searchParams.get('scope'),'email');upstreamVerifierChallenge=loc.searchParams.get('code_challenge');
 denyUserInfo=true;r=await get('/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'}));assert.equal(new URL(r.headers.get('location')).searchParams.get('error'),'access_denied');assert.equal(calls.length,0);
 denyUserInfo=false;r=await get('/authorize?'+new URLSearchParams(params));loc=new URL(r.headers.get('location'));upstreamVerifierChallenge=loc.searchParams.get('code_challenge');
 r=await get('/oauth/callback?'+new URLSearchParams({state:loc.searchParams.get('state'),code:'fixture'}));assert.equal(r.status,200);assert.equal(r.headers.get('referrer-policy'),'strict-origin');
 const cookie=r.headers.get('set-cookie').split(';')[0];const html=await r.text();assert.ok(html.includes('Casa &lt;fixture&gt;'));assert.ok(html.includes('Até eu revogar ou sair da conta'));assert.ok(html.includes('name="capability"'));assert.ok(!html.includes(jwt));assert.ok(!html.includes('NEVER_DELIVER'));
 const ticket=html.match(/name="ticket" value="([^"]+)"/)[1],csrf=html.match(/name="csrf" value="([^"]+)"/)[1];
 r=await post('/authorize',{ticket,csrf:'invalid',device,decision:'allow',duration:'persistent',capability:'list_processes'},{Origin:origin,Cookie:cookie});assert.equal(r.status,403);
 r=await post('/authorize',{ticket,csrf,device,decision:'allow',duration:'persistent',capability:'list_processes'},{Origin:'null',Cookie:cookie});assert.equal(r.status,403);
 r=await post('/authorize',{ticket,csrf,device,decision:'allow',duration:'persistent',capability:'list_processes'},{Origin:origin,Cookie:cookie});assert.equal(r.status,200);assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.ok(r.headers.get('content-security-policy').includes("form-action 'none'"));const completed=await r.text();assert.ok(completed.includes('http-equiv="refresh"'));const exact=completed.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&');loc=new URL(exact);assert.equal(loc.origin,'https://chatgpt.com');assert.equal(loc.searchParams.get('iss'),origin);assert.equal(loc.searchParams.get('state'),params.state);
 const code=loc.searchParams.get('code');assert.ok(code);assert.notEqual(code,jwt);assert.equal(grant.p_code_digest,hash(code));
 const exchange={grant_type:'authorization_code',client_id:client,redirect_uri:redirect,resource,code,code_verifier:verifier};
 r=await post('/token',{...exchange,resource:'https://other.invalid'});assert.equal(r.status,400);
 r=await post('/token',{...exchange,code_verifier:'b'.repeat(43)});assert.equal(r.status,400);
 r=await post('/token',exchange);assert.equal(r.status,200);const tokens=await r.json();assert.equal(tokens.scope,'mcp.read');assert.notEqual(tokens.access_token,jwt);assert.notEqual(tokens.refresh_token,'NEVER_DELIVER_UPSTREAM_REFRESH');
 r=await post('/token',exchange);assert.equal(r.status,400);assert.equal((await oauth.authenticate(tokens.access_token)).deviceId,device);assert.equal(await oauth.authenticate(jwt),null);
 fixtureNow+=660000;assert.equal(await oauth.authenticate(tokens.access_token),null);
 r=await post('/token',{grant_type:'refresh_token',client_id:client,resource,refresh_token:tokens.refresh_token});assert.equal(r.status,200);const rotated=await r.json();assert.equal(await oauth.authenticate(tokens.access_token),null);
 r=await post('/token/revoke',{client_id:client,token:rotated.refresh_token});assert.equal(r.status,200);assert.equal(await oauth.authenticate(rotated.access_token),null);
 r=await post('/token',{grant_type:'refresh_token',client_id:client,resource,refresh_token:rotated.refresh_token});assert.equal(r.status,400);
 fixtureNow=Date.now();mode='lease';
 async function consentForLease(){
  let response=await get('/authorize?'+new URLSearchParams(params));const upstreamLoc=new URL(response.headers.get('location'));upstreamVerifierChallenge=upstreamLoc.searchParams.get('code_challenge');
  response=await get('/oauth/callback?'+new URLSearchParams({state:upstreamLoc.searchParams.get('state'),code:'fixture'}));
  const content=await response.text();assert.equal(response.status,200);assert.ok(!content.includes('Até eu revogar ou sair da conta (somente dispositivos'));
  return {ticket:content.match(/name="ticket" value="([^"]+)"/)[1],csrf:content.match(/name="csrf" value="([^"]+)"/)[1],cookie:response.headers.get('set-cookie').split(';')[0]};
 }
 for(const tampered of [{duration:'persistent',capability:'list_processes'},{duration:'lease',capability:'start_process'},{duration:'lease',capability:'list_processes',scope:'mcp.write'}]){
  const c=await consentForLease();const before=calls.filter(x=>x.startsWith('mcp_commander_oauth_issue')).length;
  const denied=await post('/authorize',{ticket:c.ticket,csrf:c.csrf,device,decision:'allow',...tampered},{Origin:origin,Cookie:c.cookie});
  assert.ok((await denied.text()).includes('access_denied'));
  assert.equal(calls.filter(x=>x.startsWith('mcp_commander_oauth_issue')).length,before);
 }
 const c=await consentForLease();r=await post('/authorize',{ticket:c.ticket,csrf:c.csrf,device,decision:'allow',duration:'lease',capability:'list_processes'},{Origin:origin,Cookie:c.cookie});
 const leaseBody=await r.text();assert.ok(leaseBody.includes('code='));assert.equal(calls.at(-1),'mcp_commander_oauth_issue');
 const leaseLoc=new URL(leaseBody.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'));
 const leaseExchange={...exchange,code:leaseLoc.searchParams.get('code')};
 r=await post('/token',leaseExchange);assert.equal(r.status,200);const leaseTokens=await r.json();
 fixtureNow+=660000;r=await post('/token',{grant_type:'refresh_token',client_id:client,resource,refresh_token:leaseTokens.refresh_token});assert.equal(r.status,400);
 console.log('OAUTH_PERSISTENT_HTTP_CANDIDATE_PASS (>10min mock refresh): discovery, CIMD, upstream authority, CSRF, explicit device, PKCE, resource, replay, rotation, revocation');
}finally{await new Promise(resolve=>server.close(resolve));}
