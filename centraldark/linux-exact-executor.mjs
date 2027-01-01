import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { consumeLinuxPermit, digestPattern, uuidPattern, writeLinuxReview, clearLinuxReview } from "./linux-local-approval.mjs";
import { LINUX_NATIVE_V1, LINUX_NATIVE_V2, inheritedLinuxIdentity, snapshotV2, canonicalV2Arguments } from "./linux-native-policy-v2.mjs";
import { LINUX_NATIVE_V3, PERSISTENT_MODE, PERSISTENT_SOURCE, readContinuousScope, continuousVariants, continuousCheckedArgs } from "./linux-continuous-scope.mjs";
import { validateLinuxNativeToolArgs } from "../dist/commander-remote-tool-policy-preflight.mjs";
import { SERVER_ORIGIN } from "./remote-config.mjs";

const runtimeType = "node-linux-headless";
const protocol = "centraldark-native-tools-v1";
const resource = SERVER_ORIGIN + "/api/mcp";
const hostnameFile = "/etc/hostname";
const hostnameCommand = "/usr/bin/hostname";
const maxLocalGrants = 8;
const tools = {
  list_processes: {guard:"device",effect:"read",restriction:"no-arguments"},
  read_file: {guard:"path-or-network",effect:"read",restriction:"/etc/hostname:first-line"},
  start_process: {guard:"native-command-policy",effect:"execute",restriction:"/usr/bin/hostname:no-arguments:explicit-one-use-local-approval"},
};
const sha256 = text => createHash("sha256").update(text).digest("hex");
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const uuid = value => typeof value === "string" && uuidPattern.test(value);
const hex = value => typeof value === "string" && digestPattern.test(value);
// Same CIMD public-client identity rule as src/commander-oauth-client.ts,
// kept local so the installed Linux agent does not require a newer dist bundle.
function clientMetadataUrl(value) {
  if (typeof value !== "string" || value.length > 512) return false;
  let u;
  try { u = new URL(value); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || u.href !== value) return false;
  const host = u.hostname;
  if (host === "localhost" || /^[0-9.]+$/.test(host) || host.startsWith("[") || !host.includes(".")) return false;
  return u.pathname.length > 1 && /^\/[A-Za-z0-9._~%!$&'()*+,;=:@/-]+$/.test(u.pathname);
}
const fieldKeys = (value, allowed) => object(value) && Object.keys(value).every(key => allowed.includes(key));

function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (object(value)) return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
  return JSON.stringify(value);
}
const equals = (left,right) => canonical(left) === canonical(right);

function validDocument(text,digest,expected) {
  if (typeof text !== "string" || text.length > 65536 || !hex(digest) || sha256(text) !== digest) return false;
  try { return equals(JSON.parse(text),expected); }
  catch { return false; }
}

function fresh(value,now,windowMs = 125000) {
  const time = Date.parse(value);
  return Number.isFinite(time) && time > now && time <= now + windowMs;
}

function trustedHostnameFile() {
  try {
    const stat = lstatSync(hostnameFile);
    return stat.isFile() && stat.uid === 0 && (stat.mode & 0o022) === 0 && stat.size > 0 && stat.size <= 256;
  } catch { return false; }
}

function terminalToolArgs(name,args,fileGuard) {
  if (name === "list_processes" && fieldKeys(args,[])) return {};
  if (name === "read_file" && fieldKeys(args,["path","isUrl","offset","length"]) &&
      args.path === hostnameFile && (args.isUrl === undefined || args.isUrl === false) &&
      (args.offset === undefined || args.offset === 0) &&
      (args.length === undefined || args.length === 1) && fileGuard())
    return {path:hostnameFile,isUrl:false,offset:0,length:1};
  if (name === "start_process" && fieldKeys(args,["command","timeout_ms"]) &&
      ["hostname",hostnameCommand].includes(args.command) && Number.isInteger(args.timeout_ms) &&
      args.timeout_ms >= 1000 && args.timeout_ms <= 10000)
    return {command:hostnameCommand,shell:"/bin/sh",timeout_ms:args.timeout_ms};
  return null;
}

function policyRecord(value) {
  return { tool:value.tool,schema_digest:value.schema_digest,guard:value.guard,
    authorized_roots:value.authorized_roots,constraints:value.constraints };
}

function toolsetDocument(value) {
  return {consent_id:value.consent_id,owner_id:value.owner_id,request_session_id:value.request_session_id,
    device_id:value.device_id,client_id:value.client_id,resource:value.resource,scope:value.scope,
    duration:value.duration,policies:value.policies};
}

const processRow = /^PID: (\d{1,10}), Command: (.+), CPU: (n\/a|\d{1,5}(?:\.\d{1,3})?%?), Memory: (n\/a|\d{1,12}(?:[.,]\d{1,3})*(?:\s?[KMGTP]%?)?|)$/i;

function boundedResult(result, name, localHostname) {
  if (!object(result) || result.isError === true || !Array.isArray(result.content) ||
      result.content.length < 1 || result.content.length > 16) return null;
  const content = result.content.map(item => item?.type === "text" && typeof item.text === "string"
    ? {type:"text",text:item.text} : null);
  if (content.includes(null) || Buffer.byteLength(JSON.stringify(content)) > 512000) return null;
  if (content.length !== 1) return null;
  const text = content[0].text;
  if (name === "start_process") {
    // The existing motor deliberately projects its process facts as text.
    const lines = text.split(/\r?\n/);
    const pid = /^Process started with PID ([1-9]\d{0,9}) \(shell: \/bin\/sh\)$/.exec(lines[0])?.[1];
    const host = localHostname();
    if (!pid || lines[1] !== "Initial output:" || !/^[A-Za-z0-9_.-]{1,253}$/.test(host) ||
        !lines.slice(2).includes(host) || !lines.slice(2).some(line => line.endsWith("Process " + pid + " has finished execution"))) return null;
    return {content:[{type:"text",text:"hostname → " + host + " (PID " + pid + ", concluído)"}]};
  }
  if (name === "read_file") {
    const match = /^(?:\[Reading 1 lines from start(?: \(total: \d{1,5} lines, \d{1,5} remaining\))?\]\r?\n\r?\n)?([A-Za-z0-9_.-]{1,253})\r?\n?$/.exec(text);
    return match ? {content:[{type:"text",text:hostnameFile + " → " + match[1]}]} : null;
  }
  // ps includes argv. Keep only the executable basename before data leaves
  // the agent, using the existing API process projection's text envelope.
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const item = processRow.exec(line);
    if (!item) continue;
    const basename = item[2].trim().split(/\s+/)[0]?.split("/").at(-1) ?? "";
    const executable = /^[A-Za-z0-9_.+-]{1,128}$/.test(basename) ? basename : "[nome omitido]";
    rows.push("PID: " + item[1] + ", Command: " + executable + ", CPU: " + item[3] + ", Memory: " + item[4]);
    if (rows.length >= 5000) break;
  }
  return rows.length || !text.trim() ? {content:[{type:"text",text:rows.join("\n")}]} : null;
}

// Existing boundedResult deliberately redacts argv and can return a subset.
// A v2 verified_result is stricter: every nonblank source row was understood,
// no truncation or duplicate PID, and the redacted result contains all rows.
// Read only normal success content; never classify an error from its text.
function verifiedProcessResult(raw,projected) {
  if (!object(raw) || (raw.isError !== undefined && raw.isError !== false) ||
      !Array.isArray(raw.content) || raw.content.length !== 1 ||
      raw.content[0]?.type !== "text" || typeof raw.content[0].text !== "string" ||
      !projected || projected.content?.length !== 1) return false;
  const rows = raw.content[0].text.split(/\r?\n/).filter(line=>line.trim()!=="");
  if (!rows.length || rows.length > 5000) return false;
  const pids = new Set();
  for (const line of rows) {
    const match = processRow.exec(line);
    if (!match || !/^[1-9]\d{0,9}$/.test(match[1]) || pids.has(match[1])) return false;
    pids.add(match[1]);
  }
  return projected.content[0].text.split("\n").length === rows.length;
}

function dispatchReceipt(version,status,measured,outcome) {
  const ms = Math.round(measured);
  if (version === "native_dispatch_v2") {
    return {version,terminal:status,native_dispatch_elapsed_ms:
      Number.isFinite(measured) && measured >= 0 && ms <= 45000 ? ms : null,outcome};
  }
  // Legacy wire stays byte-compatible, including its pre-existing timing bound.
  return {version:"native_dispatch_v1",terminal:status,
    native_dispatch_elapsed_ms:Math.max(0,Math.min(30000,ms))};
}

function boundedV2Result(result,name,localHostname){
  if(name==="list_processes")return boundedResult(result,name,localHostname);
  if(!object(result)||(result.isError!==undefined&&result.isError!==false)||
      !Array.isArray(result.content)||result.content.length<1||result.content.length>16)return null;
  const content=result.content.map(item=>item?.type==="text"&&typeof item.text==="string"?{type:"text",text:item.text}:null);
  if(content.includes(null)||Buffer.byteLength(JSON.stringify(content))>512000)return null;
  // Do not simulate a file result or infer process completion. Existing
  // native handlers own operation output; only bounded text is projected.
  return {content};
}

const defaultManifest = () => readFileSync(new URL("../dist/commander-tool-manifest.json",import.meta.url));

export function createLinuxExactExecutor({
  fetchImpl, getSession, saveSession, getEngine, closeEngine, sessionFile, event = () => {},
  now = Date.now, elapsed = () => performance.now(), manifestBytes = defaultManifest(),
  fileGuard = trustedHostnameFile, permit = (kind,binding,limits) => consumeLinuxPermit(sessionFile,kind,binding,limits),
  localHostname = hostname, profile = LINUX_NATIVE_V2, identity = inheritedLinuxIdentity,
  review = (binding,record,clock) => writeLinuxReview(sessionFile,binding,record,clock),
  clearReview = binding => clearLinuxReview(sessionFile,binding),
}) {
  if (![LINUX_NATIVE_V1,LINUX_NATIVE_V2].includes(profile)) throw Error("LINUX_NATIVE_PROFILE_INVALID");
  const v2=profile===LINUX_NATIVE_V2;
  const pin = sha256(manifestBytes);
  const definitions = JSON.parse(manifestBytes).tools;
  if (!Array.isArray(definitions)) throw new Error("LINUX_MOTOR_MANIFEST_INVALID");
  const legacyPolicies = new Map(Object.entries(tools).map(([name,rule]) => {
    const match = definitions.filter(item => item?.name === name && item.policy?.remotePotential === true &&
      item.policy.guard === rule.guard && item.policy.effect === rule.effect && object(item.inputSchema));
    if (match.length !== 1) throw new Error("LINUX_MOTOR_MANIFEST_INVALID");
    return [name,{tool:name,schema_digest:sha256(canonical(match[0].inputSchema)),guard:rule.guard,authorized_roots:[],
      constraints:{access_boundary:"native_local_machine",native_policy_digest:sha256(canonical({pin,rule}))}}];
  }));
  let policies=v2?new Map():legacyPolicies;
  let nativeSnapshot=null;
  const announced = new Set();
  let incarnation = null;
  let boundSession = null;
  let queueReady = false;
  let activeWork=false;

  const isEffect=name=>v2 ? ["write_file","edit_block","start_process"].includes(name) : name==="start_process";
  const scopedPolicy=p=>p?.constraints?.confirmation_mode===PERSISTENT_MODE;
  const requiresConfirmation=(name,policy)=>isEffect(name)&&!scopedPolicy(policy);
  function policyMatches(p){
    return object(p)&&policies.has(p.tool)&&(equals(policies.get(p.tool),policyRecord(p))||
      !!nativeSnapshot?.variants.get(p.tool)&&equals(nativeSnapshot.variants.get(p.tool),policyRecord(p)));
  }
  function advertised(snapshot){
    return [...snapshot.policies.values()].map(p=>{
      const variant=snapshot.variants.get(p.tool);
      return variant?{...p,persistent_scope:{authorized_roots:variant.authorized_roots,constraints:variant.constraints}}:p;
    });
  }
  async function nativePolicy(){
    const currentIdentity=identity(),snapshot=await snapshotV2(await getEngine(),definitions,pin,currentIdentity,sessionFile);
    const scope=readContinuousScope(sessionFile,getSession(),currentIdentity),variants=continuousVariants(snapshot,scope);
    return {...snapshot,scope,variants};
  }
  async function currentNativePolicy(){
    if(!v2)return true;
    try{
      const snapshot=await nativePolicy();
      if(!nativeSnapshot||snapshot.digest!==nativeSnapshot.digest||
         !equals(advertised(snapshot),advertised(nativeSnapshot)))throw Error("LINUX_NATIVE_POLICY_CHANGED");
      return true;
    }catch{
      incarnation=null;queueReady=false;policies=new Map();nativeSnapshot=null;
      await closeEngine();
      event("Política local Linux não confirmada; autorização anterior não foi ampliada.");
      return false;
    }
  }
  async function validatedArgs(name,args,policy){
    if(!v2){const legacy=terminalToolArgs(name,args,fileGuard);return legacy?{args:legacy,target:null}:null;}
    if(!nativeSnapshot||!validateLinuxNativeToolArgs(name,args,profile))return {rejection:"input_rejected"};
    try{
      const checked=await canonicalV2Arguments(name,args,nativeSnapshot);
      if(scopedPolicy(policy)){
        const restricted=continuousCheckedArgs(name,args,checked,nativeSnapshot.scope);
        return restricted||{rejection:"local_policy_rejected"};
      }
      return checked;
    }
    catch(error){
      const code=error?.code;
      return {rejection:code==="LINUX_NATIVE_PATH_DENIED"?"local_policy_rejected":
        code==="EACCES"||code==="EPERM"?"os_permission_denied":
        ["ENOENT","ENOTDIR","ELOOP"].includes(code)?"target_unavailable":"unclassified_failure"};
    }
  }
  function validOwner(value) {
    const session = getSession();
    return !!session && value.owner_id === session.owner_user_id && value.device_id === session.device_id &&
      value.native_session_id === boundSession && clientMetadataUrl(value.client_id) && value.resource === resource;
  }

  function toolsetValid(value,id) {
    return object(value) && validOwner(value) && value.consent_id === id && uuid(value.request_session_id) &&
      value.scope === "mcp.tools" && value.duration === "persistent" &&
      getSession().binding_mode === "persistent" && Array.isArray(value.policies) &&
      value.policies.length > 0 && value.policies.length <= policies.size &&
      new Set(value.policies.map(p => p?.tool)).size === value.policies.length &&
      value.policies.every(p => policyMatches(p) && hex(p.policy_digest) &&
        p.requires_confirmation === requiresConfirmation(p.tool,p)) &&
      validDocument(value.canonical_toolset,value.set_digest,toolsetDocument(value));
  }

  function storedGrantRecords(){
    const records=getSession()?.linux_exact_grants;
    return Array.isArray(records)&&records.length<=16?records.filter(grant=>object(grant)&&validOwner(grant)&&
      uuid(grant.grant_id)&&grant.grant_id===grant.consent_id).slice(-maxLocalGrants):[];
  }
  function localReceipts() {
    return storedGrantRecords().filter(grant=>toolsetValid(grant,grant.consent_id));
  }

  function deviceProofs() {
    return localReceipts().flatMap(grant => grant.policies.map(p => ({
      grant_id:grant.grant_id,tool:p.tool,policy_digest:p.policy_digest,schema_digest:p.schema_digest,
      guard:p.guard,native_policy_digest:p.constraints.native_policy_digest,
    })));
  }

  function capabilities() {
    return {runtime:runtimeType,remote_execution:"not_verified",notepad_start_optin:false,
      motor_handshake_verified:!!incarnation,tools_list_verified:!!incarnation,queue_consumer_ready:!!incarnation && !!boundSession,
      ...(incarnation && boundSession ? {...(policies.has("list_processes")?{granted_tool:"list_processes"}:{}),exact_native:{
        protocol,...(v2?{policy_profile:nativeSnapshot?.variants.size?LINUX_NATIVE_V3:profile}:{}),motor_manifest_sha256:pin,channel_verified:true,motor_incarnation:incarnation,
        native_session_id:boundSession,policies:v2?advertised(nativeSnapshot):[...policies.values()],proofs:deviceProofs(),
      }} : {})};
  }

  async function probe() {
    if(activeWork)return;
    activeWork=true;
    try {
      if(incarnation){if(v2)await currentNativePolicy();return;}
      const engine = await getEngine();
      if(v2){
        nativeSnapshot=await nativePolicy();
        policies=nativeSnapshot.policies;
      }else{
        const listed = await engine.listTools();
        if (!Array.isArray(listed?.tools) || [...policies.keys()].some(name => !listed.tools.some(entry => entry?.name === name)))
          throw new Error("LINUX_MOTOR_TOOLS_MISSING");
      }
      incarnation = randomUUID();
    } catch {
      incarnation = null;
      queueReady = false;
      await closeEngine();
      if(v2){policies=new Map();nativeSnapshot=null;}
      event("Executor Linux sem confirmação do catálogo local.");
    }finally{activeWork=false;}
  }

  function heartbeat(result) {
    const session = getSession();
    if (!session || result?.device_id !== session.device_id || result.owner_binding !== "matched" ||
        !uuid(result.native_session_id)) {
      boundSession = null;
      queueReady = false;
      return;
    }
    boundSession = result.native_session_id;
    queueReady = result.queue_ready === true && !!incarnation;
  }

  async function request(path, body, signal, claimReceiptVersion = false) {
    const session = getSession();
    if (signal?.aborted || !session?.token) return null;
    const timeout = AbortSignal.timeout(5000);
    const response = await fetchImpl(new URL(path,SERVER_ORIGIN),{
      method:body === undefined ? "GET" : "POST",redirect:"error",
      signal:signal ? AbortSignal.any([signal,timeout]) : timeout,
      headers:{Accept:"application/json",Authorization:"Bearer "+session.token,
        ...(body === undefined ? {} : {"Content-Type":"application/json"})},
      ...(body === undefined ? {} : {body:JSON.stringify(body)}),
    });
    if (!response.ok) return null;
    const reply = await response.json();
    if (reply?.ok !== true) return null;
    // Only a successful authenticated claim response can advertise v2.
    return claimReceiptVersion ? {data:reply.data,receiptVersion:
      response.headers.get("X-CentralDark-Native-Receipt-Version")==="native_dispatch_v2"?
        "native_dispatch_v2":"native_dispatch_v1"} : reply.data;
  }

  function localApproval(kind,binding,deadline,details) {
    if (permit(kind,binding,{now:now(),deadline:Date.parse(deadline)})) return true;
    const key = kind + ":" + binding.id;
    if (!announced.has(key)) {
      if (announced.size >= 64) announced.clear();
      announced.add(key);
      const helper = fileURLToPath(new URL("./linux-local-approval.mjs",import.meta.url));
      const quote = value => "'" + value.replaceAll("'","'\\''") + "'";
      event("Autorização local necessária para " + details + ". Como usuário do serviço, execute: " +
        "CENTRALDARK_DEVICE_SESSION_FILE=" + quote(resolve(sessionFile)) + " " +
        quote(process.execPath) + " " + quote(helper) + " " + kind + " " +
        [binding.id,binding.digest,binding.policyDigest].filter(Boolean).join(" "));
    }
    return false;
  }

  async function processToolset(signal) {
    const intent = getSession()?.linux_exact_intent;
    const pending = intent ? [{consent_id:intent.consent_id}] : await request("/device/toolsets/pending",undefined,signal);
    if (!Array.isArray(pending) || pending.length > 4) return;
    for (const item of pending) {
      const id = item?.consent_id;
      if (!uuid(id)) continue;
      const path = "/device/toolsets/" + id;
      const proposal = await request(path+"/preflight",undefined,signal);
      if(v2&&!await currentNativePolicy())return;
      if (!toolsetValid(proposal,id) || !fresh(proposal.consent_expires_at,now()) ||
          !["approved","pending"].includes(proposal.decision)) {
        if (intent && Number.isFinite(Date.parse(intent.expires_at)) && Date.parse(intent.expires_at) <= now())
          saveSession({linux_exact_intent:null});
        continue;
      }
      if (intent && (intent.consent_id !== id || intent.set_digest !== proposal.set_digest ||
          intent.native_session_id !== boundSession)) continue;
      // Automatic native confirmation is truthful only after prior owner
      // scope selection AND the same owner's exact browser toolset selection.
      const priorScope=proposal.policies.some(scopedPolicy)&&proposal.policies.every(p=>!isEffect(p.tool)||scopedPolicy(p));
      const source=priorScope?PERSISTENT_SOURCE:null;
      if(intent&&(intent.authorization_source??null)!==source)continue;
      if (!intent) {
        if (proposal.decision !== "pending" || (!priorScope&&!localApproval("toolset",{id,digest:proposal.set_digest},
          proposal.consent_expires_at,proposal.policies.map(p => p.tool).join(", ")))) continue;
        saveSession({linux_exact_intent:{consent_id:id,set_digest:proposal.set_digest,native_session_id:boundSession,
          expires_at:proposal.consent_expires_at,...(source?{authorization_source:source}:{})}});
      }
      if(v2&&!await currentNativePolicy())return;
      const result = await request(path+"/confirm",{set_digest:proposal.set_digest,confirm:true,local_policy_ok:true},signal);
      if (result?.decision !== "approved" || result.consent_id !== id || result.grant_id !== id) continue;
      const receipt = {...toolsetDocument(proposal),native_session_id:boundSession,
        canonical_toolset:proposal.canonical_toolset,set_digest:proposal.set_digest,grant_id:result.grant_id};
      saveSession({linux_exact_intent:null,linux_exact_grants:[...storedGrantRecords().filter(old => old.grant_id !== id),receipt].slice(-maxLocalGrants)});
      event("Conjunto Linux autorizado: " + id + ".");
      return;
    }
  }

  function preflightValid(proposal,id,expectedTool,decision) {
    if (!object(proposal) || !validOwner(proposal) || proposal.reservation_id !== id ||
        proposal.tool !== expectedTool || proposal.decision !== decision || !fresh(proposal.deadline,now())) return false;
    const grant = localReceipts().find(record => record.grant_id === proposal.grant_id &&
      record.request_session_id === proposal.request_session_id);
    const policy = grant?.policies.find(p => p.tool === proposal.tool);
    return !!policy && proposal.requires_confirmation === policy.requires_confirmation &&
      policy.policy_digest === proposal.policy_digest && equals(policyRecord(policy),policyRecord(proposal)) &&
      validDocument(proposal.canonical_policy,proposal.policy_digest,policyRecord(proposal)) &&
      validDocument(proposal.canonical_args,proposal.args_digest,proposal.args);
  }

  async function processCall(signal) {
    const pending = await request("/device/calls/approvals",undefined,signal);
    if (!Array.isArray(pending) || pending.length > 16) return;
    for (const item of pending) {
      const id = item?.reservation_id;
      const name = item?.tool;
      if (signal?.aborted || !queueReady || !uuid(id) || !policies.has(name)) continue;
      const path = "/device/calls/" + id;
      const proposal = await request(path+"/preflight",undefined,signal);
      if(v2&&!await currentNativePolicy())return;
      if (!preflightValid(proposal,id,name,"pending")) continue;
      const digests = {args_digest:proposal.args_digest,policy_digest:proposal.policy_digest};
      const preflight=await validatedArgs(name,proposal.args,proposal);
      if (!preflight||preflight.rejection) {
        await request(path+"/decide",{...digests,approve:false,guard_ok:false,local_confirmation:false},signal);
        event("Escopo Linux recusado para " + name + ", reserva " + id + ".");
        continue;
      }
      const effect = proposal.requires_confirmation;
      const scoped=scopedPolicy(proposal);
      const binding={id,digest:proposal.args_digest,policyDigest:proposal.policy_digest};
      if(effect){
        if(v2){
          // Keep exact request preview local, never write raw args to events.
          if(!review(binding,{tool:name,canonicalArgs:proposal.canonical_args,target:preflight.target,
             expiresAt:Date.parse(proposal.deadline)},now())){
            event("Revisão local Linux não confirmada para "+name+".");
            continue;
          }
          if(!localApproval("operation",binding,proposal.deadline,"a operação exata "+name))continue;
          clearReview(binding);
        }else if(!localApproval("hostname",binding,proposal.deadline,"uma execução de /usr/bin/hostname"))continue;
      }
      // No scope consent is converted to a fake one-use local confirmation.
      if(v2&&!await currentNativePolicy())return;
      const rechecked=await validatedArgs(name,proposal.args,proposal);
      if(!rechecked||rechecked.rejection||rechecked.target!==preflight.target)continue;
      const decision = await request(path+"/decide",{...digests,approve:true,guard_ok:true,local_confirmation:effect},signal);
      if (decision?.reservation_id !== id || decision.decision !== "approved" || decision.call_id !== id) continue;
      const claimEnvelope = await request(path+"/claim",digests,signal,true);
      const claim = claimEnvelope?.data;
      if (!preflightValid(claim,id,name,"approved") || (scoped&&claim.authorization_source!==PERSISTENT_SOURCE) || !uuid(claim.claim_id) || claim.call_id !== id ||
          claim.tool_name !== name || !equals(claim.tool_args,proposal.args) || !equals(claim.args,proposal.args) ||
          claim.canonical_args !== proposal.canonical_args || claim.canonical_policy !== proposal.canonical_policy ||
          claim.args_digest !== digests.args_digest || claim.policy_digest !== digests.policy_digest ||
          claim.grant_id !== proposal.grant_id || claim.deadline !== proposal.deadline ||
          !fresh(claim.timeout_at,now(),35000) || Date.parse(claim.timeout_at) > Date.parse(claim.deadline)) continue;
      let result = null;
      let outcome = "unclassified_failure";
      const started = elapsed();
      try {
        const policyCurrent=!v2||await currentNativePolicy();
        const checked=policyCurrent?await validatedArgs(name,claim.tool_args,claim):null;
        if(checked&&!checked.rejection&&(!v2||checked.target===preflight.target)&&queueReady&&!signal?.aborted&&Date.parse(claim.timeout_at)>now()) {
          const raw = await (await getEngine()).callTool(name,checked.args);
          result = v2?boundedV2Result(raw,name,localHostname):boundedResult(raw,name,localHostname);
          if (result) outcome = name === "list_processes" && verifiedProcessResult(raw,result)
            ? "verified_result" : "unverified_result";
          else if(v2&&name==="start_process"&&raw?.isError===true&&raw?.structuredContent?.blocked===true)
            outcome="local_policy_rejected";
        }else if(v2&&policyCurrent&&checked?.rejection){
          outcome=checked.rejection;
        }else if(v2&&policyCurrent&&checked&&checked.target!==preflight.target){
          outcome="target_unavailable";
        }else if(v2&&!policyCurrent){
          outcome="device_unavailable";
        }
      } catch {
        incarnation = null;
        queueReady = false;
        await closeEngine();
      }
      const status = result ? "completed" : "failed";
      const receipt = {claim_id:claim.claim_id,status,result,
        native_receipt:dispatchReceipt(claimEnvelope.receiptVersion,status,elapsed()-started,outcome)};
      // A claimed operation gets its bounded receipt even during shutdown.
      const confirmed = await request(path+"/finish",receipt);
      if (confirmed === true) event("Gateway confirmou " + status + " para " + name + ", reserva " + id + ".");
      else event("Recibo Linux não confirmado para a reserva " + id + ".");
      return;
    }
  }

  return {probe,heartbeat,capabilities,suspend(){queueReady=false;},async poll(signal){
    if (!queueReady || signal?.aborted || activeWork) return;
    activeWork=true;
    try{
      await processToolset(signal);
      if(queueReady)await processCall(signal);
    }finally{activeWork=false;}
  }};
}
