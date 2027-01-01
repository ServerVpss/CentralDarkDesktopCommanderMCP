// Isolated stage-2 contract model. Backend remains the authority for admin identity,
// validation, version CAS and all execution grants. These records are commercial metadata only.
export type Currency = "USD" | "BRL";
export type Renewal = "month" | "year" | "lifetime" | "none";
export type LimitMode = "unknown" | "limited" | "unlimited";
export type PlanDocument = {
  slug:string; name:string; description:string; active:boolean;
  currency:Currency; price_minor:number|null; renewal:Renewal;
  monthly_limit_mode:LimitMode; monthly_call_limit:number|null; tool_names:string[];
};
export type Plan = PlanDocument & {plan_id:string;revision:number;changed_at:string};
export type ToolMetadata = {tool_name:string;effect:string;guard:string;schema_digest:string};
export type Catalog = {plans:Plan[];tools:ToolMetadata[]};
export type Assignment = {user_id:string;revision:number;plan_id:string|null;plan_revision:number|null;changed_at:string};
export type AssignmentsPage = {assignments:Assignment[];has_more:boolean};
export type SavePlanRequest = {plan_id:string|null;expected_revision:number;document:PlanDocument};
export type SaveAssignmentRequest = {target_user_id:string;expected_revision:number;plan_id:string|null;plan_revision:number|null};
export type PlanDraft = {
  slug:string; name:string; description:string; active:boolean; currency:Currency|"";
  price:string; renewal:Renewal; monthly_limit_mode:LimitMode; monthly_call_limit:string; tool_names:string[];
};
type Row=Record<string,unknown>;
const record=(v:unknown):v is Row=>!!v&&typeof v==="object"&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const validUserId=uuid;
const integer=(v:unknown,min=0):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=2147483647;
const str=(v:unknown,max=4096):v is string=>typeof v==="string"&&v.length<=max;
const timestamp=(v:unknown):v is string=>typeof v==="string"&&v.length<=80&&Number.isFinite(Date.parse(v));
const currency=(v:unknown):v is Currency=>v==="USD"||v==="BRL";
const renewal=(v:unknown):v is Renewal=>v==="month"||v==="year"||v==="lifetime"||v==="none";
const mode=(v:unknown):v is LimitMode=>v==="unknown"||v==="limited"||v==="unlimited";
const names=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=100&&v.every(n=>typeof n==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(n))&&new Set(v).size===v.length;
const invalid=()=>{throw new Error("INVALID_RESPONSE");};
function planOf(v:unknown):Plan{
  if(!record(v)||!uuid(v.plan_id)||!integer(v.revision,1)||!str(v.slug,63)||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(v.slug)||
    !str(v.name,120)||!v.name.trim()||!str(v.description,2000)||typeof v.active!=="boolean"||
    !currency(v.currency)||!(v.price_minor===null||integer(v.price_minor))||!renewal(v.renewal)||
    !mode(v.monthly_limit_mode)||!(v.monthly_limit_mode==="limited"?integer(v.monthly_call_limit,1):v.monthly_call_limit===null)||
    !names(v.tool_names)||!timestamp(v.changed_at))return invalid();
  return {plan_id:v.plan_id,revision:v.revision,slug:v.slug,name:v.name,description:v.description,active:v.active,
    currency:v.currency,price_minor:v.price_minor,renewal:v.renewal,monthly_limit_mode:v.monthly_limit_mode,
    monthly_call_limit:v.monthly_call_limit as number|null,tool_names:[...v.tool_names],changed_at:v.changed_at};
}
function toolOf(v:unknown):ToolMetadata{
  if(!record(v)||!names([v.tool_name])||!str(v.effect,64)||!str(v.guard,64)||typeof v.schema_digest!=="string"||
    !/^[a-f0-9]{64}$/i.test(v.schema_digest))return invalid();
  return {tool_name:v.tool_name as string,effect:v.effect,guard:v.guard,schema_digest:v.schema_digest};
}
function assignmentOf(v:unknown):Assignment{
  if(!record(v)||!uuid(v.user_id)||!integer(v.revision,1)||!timestamp(v.changed_at)||
    !(v.plan_id===null&&v.plan_revision===null||uuid(v.plan_id)&&integer(v.plan_revision,1)))return invalid();
  return {user_id:v.user_id,revision:v.revision,plan_id:v.plan_id as string|null,plan_revision:v.plan_revision as number|null,changed_at:v.changed_at};
}
export function readCatalog(v:unknown):Catalog{
  if(!record(v)||!Array.isArray(v.plans)||!Array.isArray(v.tools)||v.plans.length>1000||v.tools.length>100)return invalid();
  const plans=v.plans.map(planOf),tools=v.tools.map(toolOf);
  if(new Set(plans.map(p=>p.plan_id)).size!==plans.length||new Set(tools.map(t=>t.tool_name)).size!==tools.length)return invalid();
  const known=new Set(tools.map(t=>t.tool_name));
  if(plans.some(p=>p.tool_names.some(t=>!known.has(t))))return invalid();
  return {plans,tools};
}
export function readAssignments(v:unknown):AssignmentsPage{
  if(!record(v)||!Array.isArray(v.assignments)||v.assignments.length>100||typeof v.has_more!=="boolean")return invalid();
  const assignments=v.assignments.map(assignmentOf);
  if(new Set(assignments.map(a=>a.user_id)).size!==assignments.length||(v.has_more&&!assignments.length))return invalid();
  return {assignments,has_more:v.has_more};
}
export function readSavedPlan(v:unknown,request:SavePlanRequest):Plan{
  if(!record(v))return invalid();
  const p=planOf(v.plan);
  if(request.plan_id!==null&&request.plan_id!==p.plan_id||p.revision!==request.expected_revision+1)return invalid();
  const d=request.document;
  if(p.slug!==d.slug||p.name!==d.name||p.description!==d.description||p.active!==d.active||
    p.currency!==d.currency||p.price_minor!==d.price_minor||p.renewal!==d.renewal||
    p.monthly_limit_mode!==d.monthly_limit_mode||p.monthly_call_limit!==d.monthly_call_limit||
    JSON.stringify([...p.tool_names].sort())!==JSON.stringify([...d.tool_names].sort()))return invalid();
  return p;
}
export function readSavedAssignment(v:unknown,request:SaveAssignmentRequest):Assignment{
  if(!record(v))return invalid();
  const a=assignmentOf(v.assignment);
  if(a.user_id!==request.target_user_id||a.revision!==request.expected_revision+1||a.plan_id!==request.plan_id||a.plan_revision!==request.plan_revision)return invalid();
  return a;
}
export const emptyDraft=():PlanDraft=>({slug:"",name:"",description:"",active:false,currency:"",price:"",renewal:"none",
  monthly_limit_mode:"unknown",monthly_call_limit:"",tool_names:[]});
export function draftOf(p:Plan):PlanDraft{
  return {slug:p.slug,name:p.name,description:p.description,active:p.active,currency:p.currency,
    price:p.price_minor===null?"":(Math.floor(p.price_minor/100)+"."+String(p.price_minor%100).padStart(2,"0")).replace(".",","),
    renewal:p.renewal,monthly_limit_mode:p.monthly_limit_mode,
    monthly_call_limit:p.monthly_call_limit===null?"":String(p.monthly_call_limit),tool_names:[...p.tool_names]};
}
// Decimal parsing is exact; no floating point conversion or inferred default price.
export function parsePrice(value:string):number|null{
  const text=value.trim();if(!text)return null;
  const m=/^([0-9]+)(?:[,.]([0-9]{1,2}))?$/.exec(text);
  if(!m)throw new Error("Preço inválido. Use até duas casas decimais.");
  const n=Number(m[1])*100+Number((m[2]||"").padEnd(2,"0"));
  if(!integer(n))throw new Error("Preço fora do intervalo aceito.");
  return n;
}
export function planDocument(d:PlanDraft,tools:readonly ToolMetadata[]):PlanDocument{
  const slug=d.slug.trim(),name=d.name.trim(),description=d.description.trim();
  if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)||!name||name.length>120||description.length>2000)throw new Error("Informe um identificador de até 63 caracteres minúsculos, números ou hífens e um nome de até 120 caracteres.");
  if(!currency(d.currency)||!renewal(d.renewal)||!mode(d.monthly_limit_mode))throw new Error("Selecione moeda, renovação e limite.");
  let limit:number|null=null;
  if(d.monthly_limit_mode==="limited"){
    if(!/^[0-9]+$/.test(d.monthly_call_limit.trim())||!integer(Number(d.monthly_call_limit),1))throw new Error("Informe um limite mensal inteiro positivo.");
    limit=Number(d.monthly_call_limit);
  }
  const allowed=new Set(tools.map(t=>t.tool_name));
  if(!names(d.tool_names)||d.tool_names.some(t=>!allowed.has(t)))throw new Error("Selecione apenas ferramentas disponíveis no catálogo.");
  return {slug,name,description,active:d.active,currency:d.currency,price_minor:parsePrice(d.price),renewal:d.renewal,
    monthly_limit_mode:d.monthly_limit_mode,monthly_call_limit:limit,tool_names:[...d.tool_names].sort()};
}
export function assignmentDocument(userId:string,existing:Assignment|null,plan:Plan|null):SaveAssignmentRequest{
  if(!uuid(userId)||existing&&existing.user_id!==userId||plan&&!plan.active)throw new Error("Conta ou plano não confirmado.");
  if(!existing&&!plan)throw new Error("Nenhum vínculo existente para remover.");
  return {target_user_id:userId,expected_revision:existing?.revision??0,plan_id:plan?.plan_id??null,plan_revision:plan?.revision??null};
}
export const formatPrice=(p:Plan)=>p.price_minor===null?"Preço não definido":new Intl.NumberFormat("pt-BR",{style:"currency",currency:p.currency}).format(p.price_minor/100);
export const formatLimit=(p:Plan)=>p.monthly_limit_mode==="unlimited"?"Sem limite mensal":p.monthly_limit_mode==="limited"?new Intl.NumberFormat("pt-BR").format(p.monthly_call_limit!)+" chamadas/mês":"Limite não confirmado";
export type HistoryTarget={plan_id:string;target_user_id:null}|{plan_id:null;target_user_id:string};
export type HistoryItem=Plan|Assignment;
export function readHistory(v:unknown,target:HistoryTarget):HistoryItem[]{
  if(!record(v)||!Array.isArray(v.history)||v.history.length>100||!(uuid(target.plan_id)&&target.target_user_id===null||target.plan_id===null&&uuid(target.target_user_id)))return invalid();
  let previous=Infinity;
  return v.history.map(row=>{
    if(!record(row))return invalid();
    const item=target.plan_id?planOf(row):assignmentOf(row);
    if(item.revision>=previous||target.plan_id&&("plan_id" in item?item.plan_id!==target.plan_id:true)||target.target_user_id&&("user_id" in item?item.user_id!==target.target_user_id:true))return invalid();
    previous=item.revision;
    return item;
  });
}
export type AccountPlan={assignment:Assignment|null;plan:Plan|null;role:string;limit_mode:LimitMode};
export function readAccountPlan(v:unknown,owner:string):AccountPlan{
  if(!record(v)||v.ok!==true||!uuid(owner)||!str(v.role,64)||!v.role||!mode(v.limit_mode))return invalid();
  const assignment=v.assignment===null?null:assignmentOf(v.assignment);
  const plan=v.plan===null?null:planOf(v.plan);
  if(assignment&&assignment.user_id.toLowerCase()!==owner.toLowerCase())return invalid();
  if(plan?(!assignment||plan.plan_id!==assignment.plan_id||plan.revision!==assignment.plan_revision):!!assignment?.plan_id)return invalid();
  if(v.role==="admin"&&v.limit_mode!=="unlimited")return invalid();
  if(v.role!=="admin"&&!plan&&v.limit_mode!=="unknown")return invalid();
  return {assignment,plan,role:v.role,limit_mode:v.limit_mode};
}
