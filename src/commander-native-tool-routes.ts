import {CommanderObservability,nativeRouteFailure} from './commander-observability.js';
import {createHash} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {SupabaseClient} from '@supabase/supabase-js';
import {nativeDispatchReceipt} from './commander-native-receipt.js';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const HEX=/^[a-f0-9]{64}$/;
const OPAQUE=/^[A-Za-z0-9_-]{32,128}$/;
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
type Body=Record<string,unknown>;
function response(res:ServerResponse,status:number,body:unknown){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(body));}
function exactKeys(b:Body,keys:string[]){return Object.keys(b).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k));}
function hex(v:unknown):v is string{return typeof v==='string'&&HEX.test(v);}
function id(v:unknown):v is string{return typeof v==='string'&&UUID.test(v);}
function bool(v:unknown):v is boolean{return typeof v==='boolean';}
async function body(req:IncomingMessage,max:number):Promise<Body>{
 if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']??'')))throw Error('invalid_body');
 if(Number(req.headers['content-length']??0)>max)throw Error('body_too_large');
 return new Promise((resolve,reject)=>{
  const parts:Buffer[]=[];let total=0,done=false;
  const finish=(error?:Error,value?:Body)=>{if(done)return;done=true;clearTimeout(timer);req.removeListener('data',data);req.removeListener('end',end);req.removeListener('error',abort);req.removeListener('aborted',abort);if(error){req.resume();reject(error);}else resolve(value!);};
  const data=(chunk:Buffer)=>{const b=Buffer.from(chunk);total+=b.length;if(total>max){finish(Error('body_too_large'));return;}parts.push(b);};
  const end=()=>{try{const value:unknown=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_body');finish(undefined,value as Body);}catch(e){finish(e instanceof Error?e:Error('invalid_body'));}};
  const abort=()=>finish(Error('invalid_body'));
  const timer=setTimeout(()=>finish(Error('invalid_body')),4000);
  req.on('data',data);req.once('end',end);req.once('error',abort);req.once('aborted',abort);
 });
}
/** Native-only ingress. The SQL owner verifies the same opaque device identity,
 * immutable consent/reservation, session, deadlines, decision and one-use claim.
 * This route never accepts a caller-selected RPC, owner, token digest or result error. */
export async function handleNativeToolRoutes(req:IncomingMessage,res:ServerResponse,url:URL,admin:Pick<SupabaseClient,'rpc'>|null,enabled:boolean,receiptV2Enabled=false,observability?:CommanderObservability):Promise<boolean>{
 const toolset=/^\/device\/toolsets\/([^/]+)\/(preflight|confirm)$/.exec(url.pathname);
 const call=/^\/device\/calls\/([^/]+)\/(preflight|decide|claim|finish)$/.exec(url.pathname);
 const pendingSets=url.pathname==='/device/toolsets/pending';
 const pendingCalls=url.pathname==='/device/calls/approvals';
 if(!toolset&&!call&&!pendingSets&&!pendingCalls)return false;
 const started=Date.now();let observedIdentity:{ownerId:string;deviceId:string}|null=null;
 const action=toolset?.[2]??call?.[2]??'pending';
 const target=toolset?.[1]??call?.[1];
 const fail=async(s:number,error:string,sqlState?:string)=>{if(observability){const f=nativeRouteFailure(action,error,s);if(sqlState&&/^[0-9A-Z]{5}$/.test(sqlState))f.code='NATIVE_'+action.toUpperCase()+'_SQLSTATE_'+sqlState;void observability.error('native_gateway',f,observedIdentity,null,target??null,s,Date.now()-started);}response(res,s,{ok:false,error});return true;};
 if(url.search||req.headers.origin!==undefined)return fail(400,'invalid_native_request');
 const bearer=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
 if(!bearer||!OPAQUE.test(bearer))return fail(401,'unauthorized');
 if(!enabled||!admin)return fail(503,'native_exact_tools_not_ready');
 const wantGet=action==='pending'||action==='preflight';
 if(req.method!==(wantGet?'GET':'POST'))return fail(405,'method_not_allowed');
 if(target&&!id(target))return fail(400,'invalid_identifier');
 const p_native_digest=digest(bearer);
 try{
  // Finish payloads are bounded and validated before any RPC. Older clients
  // keep the exact six-argument RPC; only a valid versioned receipt adds arg 7.
  let terminal:Body|undefined;
  if(action==='finish'){
   const b=await body(req,600000),hasReceipt=Object.prototype.hasOwnProperty.call(b,'native_receipt');
   const keys=hasReceipt?['claim_id','status','result','native_receipt']:['claim_id','status','result'];
   if(!exactKeys(b,keys)||!id(b.claim_id)||(b.status!=='completed'&&b.status!=='failed')
    ||(b.status==='completed'&&(b.result===null||b.result===undefined||Buffer.byteLength(JSON.stringify(b.result))>524288))
    ||(b.status==='failed'&&b.result!==null)||(hasReceipt&&!nativeDispatchReceipt(b.native_receipt,b.status,b.result,receiptV2Enabled)))return fail(400,'invalid_terminal_receipt');
   terminal=b;
  }
  const identity=await admin.rpc('mcp_commander_native_device_identity',{p_access_digest:p_native_digest});
  if(identity.error||!identity.data)return fail(401,'unauthorized');
  if(id(identity.data.user_id)&&id(identity.data.device_id))observedIdentity={ownerId:identity.data.user_id,deviceId:identity.data.device_id};
  let name:string;let args:Body={p_native_digest};
  if(pendingSets)name='mcp_commander_toolset_pending';
  else if(pendingCalls)name='mcp_commander_tool_pending_approvals';
  else if(toolset){args={...args,p_id:target};name=action==='preflight'?'mcp_commander_toolset_preflight':'mcp_commander_toolset_confirm';
   if(action==='confirm'){const b=await body(req,4096);if(!exactKeys(b,['set_digest','confirm','local_policy_ok'])||!hex(b.set_digest)||!bool(b.confirm)||!bool(b.local_policy_ok))return fail(400,'invalid_consent');args={...args,p_set_digest:b.set_digest,p_confirm:b.confirm,p_local_policy_ok:b.local_policy_ok};}
  }else{
   args={...args,p_reservation:target};name='mcp_commander_tool_'+action;
   if(action==='decide'||action==='claim'){const b=await body(req,4096);const keys=action==='decide'?['args_digest','policy_digest','approve','guard_ok','local_confirmation']:['args_digest','policy_digest'];if(!exactKeys(b,keys)||!hex(b.args_digest)||!hex(b.policy_digest))return fail(400,'invalid_claim');args={...args,p_args_digest:b.args_digest,p_policy_digest:b.policy_digest};
    if(action==='decide'){if(!bool(b.approve)||!bool(b.guard_ok)||!bool(b.local_confirmation))return fail(400,'invalid_decision');args={...args,p_approve:b.approve,p_guard_ok:b.guard_ok,p_local_confirmation:b.local_confirmation};}
   }else if(action==='finish'){
    const b=terminal!;
    args={...args,p_claim:b.claim_id,p_status:b.status,p_result:b.result,p_error:b.status==='failed'?'LOCAL_EXECUTION_FAILED':null};
    if(Object.prototype.hasOwnProperty.call(b,'native_receipt'))args.p_native_receipt=b.native_receipt;
   }
  }
  const result=await admin.rpc(name,args);
  if(result.error)return fail(result.error.code==='42501'?403:result.error.code==='22023'?400:503,'native_exact_request_denied',result.error.code);
  if(action==='finish'&&result.data!==true)return fail(409,'terminal_receipt_conflict');
  if(action!=='claim'&&result.data===null)return fail(409,'native_exact_receipt_missing');
  // Negotiate only on the authenticated native claim. Existing JSON remains exact.
  if(action==='claim'&&receiptV2Enabled&&result.data&&id(result.data.claim_id)&&result.data.call_id===target)res.setHeader('X-CentralDark-Native-Receipt-Version','native_dispatch_v2');
  response(res,200,{ok:true,data:result.data});return true;
 }catch(e){return fail(e instanceof SyntaxError||e instanceof Error&&['invalid_body','body_too_large'].includes(e.message)?400:503,'native_exact_request_failed');}
}
