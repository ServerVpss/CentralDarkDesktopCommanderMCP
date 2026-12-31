import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {validateRemoteToolArgs} from './commander-remote-tool-policy-preflight.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('./commander-tool-manifest.json',import.meta.url),'utf8'));
type Principal={ownerId:string;sessionId:string;clientId:string;deviceId:string;grantId:string;resource:string;scopes:string[];expiresAt:number};
type Grant=Principal&{tool:string;scope:string;active:true;policyDigest?:string;schemaDigest?:string;effect?:string;guard?:string};
type Reservation={reservation_id:string;args_digest?:string;decision?:string;call_id?:string|null;status?:string;result?:unknown};
type Definition={name:string;title:string;inputSchema:Record<string,unknown>;annotations:Record<string,unknown>;policy:{remotePotential:boolean}};
type Options={
 authenticate:(token:string)=>Promise<Principal|null>;
 legacyAvailable?:(p:Principal)=>Promise<boolean>;
 legacyCall?:(token:string,p:Principal,key:string)=>Promise<unknown>;
 exactAuthority?:(token:string,p:Principal,tool:string)=>Promise<Grant|null>;
 reserve?:(accessDigest:string,tool:string,args:unknown,requestKey:string,deadline:string)=>Promise<Reservation|null>;
 inflightResult?:(grant:Grant,reservationId:string,argsDigest:string,deadline:number)=>Promise<Reservation|null>;
 projectResult?:(grant:Grant,result:unknown)=>Promise<unknown|null>;
 now?:()=>number;
};
const defs=new Map<string,Definition>(manifest.tools.filter((x:Definition)=>x.policy.remotePotential).map((x:Definition)=>[x.name,x]));
const CLIENT='https://chatgpt.com/oauth/client.json',RESOURCE='https://mcp.centralldark.com/api/mcp';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const same=(a:Principal,b:Principal)=>a.ownerId===b.ownerId&&a.sessionId===b.sessionId&&a.clientId===b.clientId&&a.deviceId===b.deviceId&&a.grantId===b.grantId&&a.resource===b.resource;
const err=(message:string)=>({isError:true,content:[{type:'text',text:message}]});
function bounded<T>(promise:Promise<T>,ms=4000):Promise<T>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('rpc_deadline')),ms);promise.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)})})}
/** Candidate server handler only. No scope issuer, approval, guard or native executor resides here.
 * exactAuthority must be an authoritative server read, not a scope inference or client declaration.
 * SQL reserve independently verifies exact grant. Native preflight/decision/claim independently checks
 * guards and human confirmation; never manufacture those proofs here.
 */
export class CommanderExactPublicTools {
 constructor(private readonly o:Options){}
 private now(){return this.o.now?.()??Date.now()}
 private async principal(token:string,session:Principal){
  const p=await bounded(this.o.authenticate(token));
  if(!p||p.clientId!==CLIENT||p.resource!==RESOURCE||!same(p,session)||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=this.now()||!Array.isArray(p.scopes)||p.scopes.length!==1)return null;
  return p;
 }
 private async exact(token:string,p:Principal,tool:string){
  if(!this.o.exactAuthority||!this.o.reserve||!this.o.inflightResult||!this.o.projectResult||!p.scopes.includes('mcp.tools'))return null;
  const g=await bounded(this.o.exactAuthority(token,p,tool));
  return g&&g.active===true&&g.tool===tool&&g.scope==='mcp.tools'&&g.ownerId===p.ownerId&&g.sessionId===p.sessionId&&g.clientId===p.clientId&&g.deviceId===p.deviceId&&g.grantId===p.grantId&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>this.now()?g:null;
 }
 async list(token:string,session:Principal){
  try{
   const p=await this.principal(token,session);if(!p)return [];
   const output=[];
   for(const d of defs.values()){
    const allowed=d.name==='list_processes'&&p.scopes[0]==='mcp.read'
      ?!!this.o.legacyCall&&!!this.o.legacyAvailable&&await bounded(this.o.legacyAvailable(p))
      :!!await this.exact(token,p,d.name);
    if(allowed)output.push({name:d.name,title:d.title,description:d.title,inputSchema:d.inputSchema,annotations:d.annotations});
   }
   return output;
  }catch{return []}
 }
 async call(token:string,session:Principal,mcpSessionId:string,requestId:string,tool:string,args:unknown){
  try{
   const d=defs.get(tool);
   if(!d||!validateRemoteToolArgs(tool,args))return err('Ferramenta ou argumentos não autorizados.');
   if(!UUID.test(mcpSessionId)||!requestId||requestId.length>160)return err('Sessão inválida.');
   const p=await this.principal(token,session);if(!p)return err('Autorização expirada ou revogada.');
   const key=hash(JSON.stringify([mcpSessionId,p.grantId,requestId]));
   if(tool==='list_processes'&&p.scopes[0]==='mcp.read'){
    if(!this.o.legacyCall||!this.o.legacyAvailable||!await bounded(this.o.legacyAvailable(p)))return err('Dispositivo autorizado indisponível.');
    return bounded(this.o.legacyCall(token,p,key),20000);
   }
   const g=await this.exact(token,p,tool);if(!g||!this.o.reserve||!this.o.inflightResult||!this.o.projectResult)return err('Permissão exata ausente.');
   const deadline=Math.min(this.now()+20000,p.expiresAt,g.expiresAt);
   if(deadline<=this.now()+1000)return err('Autorização expirada.');
   // Same request key on replay: SQL returns same reservation or rejects changed args; never enqueue here.
   const r=await bounded(this.o.reserve(hash(token),tool,args,key,new Date(deadline).toISOString()),Math.min(4000,Math.max(1,deadline-Date.now())));
   if(!r||!UUID.test(r.reservation_id)||typeof r.args_digest!=='string'||! /^[a-f0-9]{64}$/.test(r.args_digest))return err('Reserva não confirmada.');
   const waitUntil=Math.min(deadline,Date.now()+20000);
   do {
    // The initial current bearer authorized this exact reservation. A refresh may
    // rotate it while the request is in flight. Revalidate only this immutable
    // reservation via the service-role adapter, never reauthorize a new call.
    if(Date.now()>=waitUntil)break;
    const receipt=await bounded(this.o.inflightResult(g,r.reservation_id,r.args_digest,deadline),Math.min(4000,Math.max(1,waitUntil-Date.now())));
    if(!receipt||receipt.reservation_id!==r.reservation_id)return err('Recibo indisponível.');
    if(receipt.decision==='denied'||['failed','cancelled','timeout'].includes(receipt.status??''))return err('Operação não aprovada ou concluída.');
    if(receipt.status==='completed'){
     if(receipt.call_id!==r.reservation_id)return err('Recibo inválido.');
     const projected=await bounded(this.o.projectResult(g,receipt.result),Math.min(4000,Math.max(1,waitUntil-Date.now())));
     if(projected===null||projected===undefined)return err('Resultado não autorizado.');
     const text=JSON.stringify({reservation_id:r.reservation_id,result:projected});
     if(Buffer.byteLength(text)>524288)return err('Resultado fora dos limites.');
     if(Date.now()>=waitUntil)return err('Prazo de confirmação encerrado.');
     const current=await bounded(this.o.inflightResult(g,r.reservation_id,r.args_digest,deadline),Math.min(4000,Math.max(1,waitUntil-Date.now())));
     if(!current||current.status!=='completed'||current.call_id!==r.reservation_id||Date.now()>=waitUntil)return err('Autorização expirada ou revogada.');
     return {content:[{type:'text',text}]};
    }
    const remaining=waitUntil-Date.now();if(remaining<=0)break;
    await new Promise<void>(resolve=>setTimeout(resolve,Math.min(350,remaining)));
   } while(Date.now()<waitUntil);
   return {isError:true,content:[{type:'text',text:JSON.stringify({reservation_id:r.reservation_id,status:'confirmation_deadline',message:'Não houve recibo concluído dentro do prazo. Não inicie uma nova execução sem conferir o resultado anterior.'})}]};
  }catch{return err('Falha ao confirmar autorização; nenhuma execução adicional iniciada.')}
 }
}

