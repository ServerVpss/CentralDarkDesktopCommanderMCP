import React from "react";
import {Button} from "@/components/ui/button";
import {CreditCard,Users,Wrench,History,ShieldCheck,RefreshCw} from "lucide-react";
import {
  type Catalog,type Plan,type PlanDraft,type Assignment,type SavePlanRequest,type SaveAssignmentRequest,
  type HistoryTarget,type HistoryItem,readCatalog,readAssignments,readSavedPlan,readSavedAssignment,
  readHistory,emptyDraft,draftOf,planDocument,assignmentDocument,formatLimit,formatPrice,validUserId
} from "./commander-admin-console-model";

// The existing account route supplies the authenticated adapter. No network
// endpoint, credentials, roles, pricing defaults or permission changes here.
export type CommanderAdminApi={
  catalog:()=>Promise<unknown>;
  assignments:(afterUserId:string|null,limit:number)=>Promise<unknown>;
  savePlan?:(request:SavePlanRequest)=>Promise<unknown>;
  saveAssignment?:(request:SaveAssignmentRequest)=>Promise<unknown>;
  history?:(target:HistoryTarget,beforeRevision:number|null,limit:number)=>Promise<unknown>;
};
type Props={ownerId:string;adminConfirmed:boolean;api:CommanderAdminApi;section?:Tab;onSectionChange?:(section:Tab)=>void;onNavigationBlockedChange?:(blocked:boolean)=>void};
type Tab="plans"|"users"|"tools"|"audit";
type Pending={kind:"plan";request:SavePlanRequest;label:string}|{kind:"assignment";request:SaveAssignmentRequest;label:string};
const tabs=[{id:"plans",label:"Planos e preços",description:"Valores e condições registrados no Commander.",icon:CreditCard},
  {id:"users",label:"Usuários e assinaturas",description:"Vínculos comerciais da conta.",icon:Users},
  {id:"tools",label:"Ferramentas MCP",description:"Catálogo e disponibilidade prevista nos planos.",icon:Wrench},
  {id:"audit",label:"Auditoria",description:"Histórico de alterações administrativas.",icon:History}] as const;
const formatDate=(v:string)=>new Date(v).toLocaleString("pt-BR");
const errorLabel=(e:unknown)=>{
  const text=e instanceof Error?e.message:"";
  if(text==="HTTP_409"||text==="STALE_REVISION"||text==="CONFLICT")return "O registro mudou. Atualize antes de tentar novamente.";
  if(text==="HTTP_401"||text==="HTTP_403"||text==="AUTH_REQUIRED")return "A autorização administrativa não foi confirmada.";
  if(text==="HTTP_400"||text==="HTTP_422")return "O servidor recusou os dados informados.";
  return "Não foi possível confirmar a resposta. Atualize antes de repetir.";
};
function Card({children}:{children:React.ReactNode}){return <section className="cd-account-card">{children}</section>}
function Action({children,onClick,disabled=false,primary=false,danger=false}:{children:React.ReactNode;onClick:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean}){
  return <Button type="button" variant={danger?"destructive":primary?"default":"outline"} className={"cd-account-btn "+(primary?"cd-account-btn-primary":danger?"":"cd-account-btn-outline")} disabled={disabled} onClick={onClick}>{children}</Button>;
}
const inputClass="w-full min-w-0 rounded-md border border-border bg-background px-3 py-2 text-foreground text-sm";
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="grid min-w-0 gap-1 text-sm"><span>{label}</span>{children}</label>}
function StateMessage({loading,error,empty}:{loading:boolean;error:string;empty?:string}){
  return loading?<p role="status" className="cd-account-muted">Consultando…</p>:error?<p role="alert" className="cd-account-muted">{error} Estado desconhecido (UNKNOWN).</p>:empty?<p role="status" className="cd-account-muted">{empty}</p>:null;
}
export function CommanderAdminConsole(props:Props){
  if(!props.adminConfirmed||!validUserId(props.ownerId))return <Card><h2>Acesso administrativo não confirmado</h2><p className="cd-account-muted">Somente contas autorizadas podem acessar esta área.</p></Card>;
  // Keys invalidate all displayed data if the verified identity changes.
  return <AdminSession key={props.ownerId} {...props}/>;
}
function AdminSession({api,section,onSectionChange,onNavigationBlockedChange}:Props){
  const [internalTab,setInternalTab]=React.useState<Tab>("plans");
  const tab=section??internalTab;
  const setTab=(next:Tab)=>{if(section)onSectionChange?.(next);else setInternalTab(next);};
  const [catalog,setCatalog]=React.useState<Catalog|null>(null);
  const [assignments,setAssignments]=React.useState<Assignment[]|null>(null);
  const [more,setMore]=React.useState(false);
  const [catalogLoading,setCatalogLoading]=React.useState(false);
  const [assignLoading,setAssignLoading]=React.useState(false);
  const [catalogError,setCatalogError]=React.useState("");
  const [assignError,setAssignError]=React.useState("");
  const [notice,setNotice]=React.useState("");
  const [editor,setEditor]=React.useState<{plan:Plan|null;draft:PlanDraft}|null>(null);
  const [target,setTarget]=React.useState("");
  const [chosen,setChosen]=React.useState("");
  // A manual UUID is explicitly confirmed by the administrator. Only the backend
  // may verify that it corresponds to an eligible account; CAS 0 cannot overwrite.
  const [manualTarget,setManualTarget]=React.useState(false);
  const [pending,setPending]=React.useState<Pending|null>(null);
  const [saving,setSaving]=React.useState(false);
  const [auditTarget,setAuditTarget]=React.useState<HistoryTarget|null>(null);
  const [audit,setAudit]=React.useState<HistoryItem[]|null>(null);
  const [auditLoading,setAuditLoading]=React.useState(false);
  const [auditMore,setAuditMore]=React.useState(false);
  const [auditError,setAuditError]=React.useState("");
  const dialog=React.useRef<HTMLDialogElement>(null);
  const cancel=React.useRef<HTMLButtonElement>(null);
  const noticeRef=React.useRef<HTMLParagraphElement>(null);
  const generation=React.useRef(0);
  const catalogGate=React.useRef(false),assignGate=React.useRef(false),saveGate=React.useRef(false),auditGate=React.useRef(false);
  const live=React.useRef(false);
  const auditRevision=React.useRef(0);
  const apiRef=React.useRef(api);
  apiRef.current=api;
  React.useEffect(()=>{
    live.current=true;
    return ()=>{live.current=false;++generation.current;++auditRevision.current;};
  },[]);
  const readCatalogNow=React.useCallback(async()=>{
    if(!live.current||catalogGate.current||saveGate.current)return;
    catalogGate.current=true;const g=generation.current;
    setCatalogLoading(true);setCatalogError("");
    try{const next=readCatalog(await apiRef.current.catalog());if(live.current&&g===generation.current)setCatalog(next);}
    catch(e){if(live.current&&g===generation.current){setCatalog(null);setCatalogError(errorLabel(e));}}
    finally{catalogGate.current=false;if(live.current&&g===generation.current)setCatalogLoading(false);}
  },[]);
  const readAssignmentsNow=React.useCallback(async(after:string|null)=>{
    if(!live.current||assignGate.current||saveGate.current)return;
    assignGate.current=true;const g=generation.current;
    setAssignLoading(true);setAssignError("");
    try{
      const next=readAssignments(await apiRef.current.assignments(after,50));
      if(after&&next.assignments.some(a=>a.user_id.toLowerCase()<=after.toLowerCase()))throw new Error("INVALID_RESPONSE");
      if(live.current&&g===generation.current){
        setAssignments(prev=>{
          if(!after)return next.assignments;
          const unique=new Map((prev||[]).map(a=>[a.user_id,a]));
          for(const a of next.assignments)unique.set(a.user_id,a);
          return [...unique.values()];
        });
        setMore(next.has_more);
      }
    }catch(e){if(live.current&&g===generation.current){setAssignments(null);setMore(false);setAssignError(errorLabel(e));}}
    finally{assignGate.current=false;if(live.current&&g===generation.current)setAssignLoading(false);}
  },[]);
  React.useEffect(()=>{
    // Defer one tick so React development strict-mode cleanup cannot suppress
    // the initial request or cause a stale result to populate the new scope.
    const id=window.setTimeout(()=>{void readCatalogNow();},0);
    return ()=>window.clearTimeout(id);
  },[readCatalogNow]);
  React.useEffect(()=>{if(tab==="users"&&!assignments&&!assignError){void readAssignmentsNow(null)}},[tab,assignments,assignError,readAssignmentsNow]);
  const readAudit=async(t:HistoryTarget,before:number|null)=>{
    const method=apiRef.current.history;
    if(!method||auditGate.current||saveGate.current)return;
    auditGate.current=true;const g=generation.current,r=++auditRevision.current;
    setAuditLoading(true);setAuditError("");
    if(!before)setAudit(null);
    try{
      const list=readHistory(await method(t,before,50),t);
      if(before!==null&&list.some(item=>item.revision>=before))throw new Error("INVALID_RESPONSE");
      if(live.current&&g===generation.current&&r===auditRevision.current){setAudit(prev=>before?[...(prev||[]),...list]:list);setAuditMore(list.length===50);}
    }catch(e){if(live.current&&g===generation.current&&r===auditRevision.current){setAudit(null);setAuditMore(false);setAuditError(errorLabel(e));}}
    finally{auditGate.current=false;if(live.current&&g===generation.current&&r===auditRevision.current)setAuditLoading(false);}
  };
  const selectAudit=(t:HistoryTarget)=>{
    if(navigationBlocked||auditGate.current)return;
    setAuditTarget(t);setTab("audit");void readAudit(t,null);
  };
  const close=()=>{setPending(null);if(dialog.current?.open)dialog.current.close();};
  React.useEffect(()=>{if(pending&&dialog.current&&!dialog.current.open){dialog.current.showModal();cancel.current?.focus();}},[pending]);
  const requestPlan=()=>{
    if(!editor||!catalog||!apiRef.current.savePlan||saveGate.current||catalogGate.current||assignGate.current||auditGate.current)return;
    try{
      const document=planDocument(editor.draft,catalog.tools),p=editor.plan;
      if(p&&(catalog.plans.find(x=>x.plan_id===p.plan_id)?.revision!==p.revision||document.slug!==p.slug))
        throw new Error("A revisão ou o identificador do plano mudou. Atualize antes de editar.");
      setNotice("");setPending({kind:"plan",request:{plan_id:p?.plan_id??null,expected_revision:p?.revision??0,document},label:document.name});
    }catch(e){setNotice(e instanceof Error?e.message:"Dados inválidos.");}
  };
  const existing=assignments?.find(a=>a.user_id===target)||null;
  const requestAssignment=(remove:boolean)=>{
    if(!catalog||!assignments||!apiRef.current.saveAssignment||saveGate.current||catalogGate.current||assignGate.current||auditGate.current)return;
    try{
      // Existing rows must be selected; manual entry is only a new revision 0.
      if(!existing&&!manualTarget)throw new Error("Selecione uma conta registrada ou informe explicitamente seu identificador.");
      const plan=remove?null:catalog.plans.find(p=>p.plan_id===chosen)||null;
      if(!remove&&!plan)throw new Error("Selecione um plano ativo.");
      const request=assignmentDocument(target,existing,plan);
      setNotice("");setPending({kind:"assignment",request,label:plan?plan.name:"Sem plano atribuído"});
    }catch(e){setNotice(e instanceof Error?e.message:"Dados inválidos.");}
  };
  const confirm=async()=>{
    const action=pending;
    if(!action||saveGate.current||catalogGate.current||assignGate.current||auditGate.current)return;
    const g=generation.current;
    // Snapshot recheck before any mutation; backend still enforces CAS/role/subject.
    if(action.kind==="plan"&&action.request.plan_id!==null&&catalog?.plans.find(p=>p.plan_id===action.request.plan_id)?.revision!==action.request.expected_revision){
      close();setNotice("O plano mudou. Atualize antes de confirmar.");return;
    }
    if(action.kind==="assignment"){
      const req=action.request;
      const current=assignments?.find(a=>a.user_id===req.target_user_id);
      const p=catalog?.plans.find(x=>x.plan_id===req.plan_id);
      if((current?.revision??0)!==req.expected_revision||req.plan_id!==null&&(!p?.active||p.revision!==req.plan_revision)){
        close();setNotice("O vínculo ou plano mudou. Atualize antes de confirmar.");return;
      }
    }
    const api=apiRef.current;
    if(action.kind==="plan"&&!api.savePlan||action.kind==="assignment"&&!api.saveAssignment){close();return;}
    saveGate.current=true;setSaving(true);setNotice("");close();
    let confirmed=false;
    try{
      if(action.kind==="plan")readSavedPlan(await api.savePlan!(action.request),action.request);
      else readSavedAssignment(await api.saveAssignment!(action.request),action.request);
      confirmed=true;
      if(live.current&&g===generation.current){
        setEditor(null);setChosen("");setManualTarget(false);setTarget("");
        setAudit(null);setAuditTarget(null);setAuditMore(false);
      }
    }catch(e){
      if(live.current&&g===generation.current){
        if(action.kind==="plan"){setCatalog(null);setCatalogError(errorLabel(e));}
        else {setAssignments(null);setAssignError(errorLabel(e));setMore(false);clearAssignmentDraft();}
        setEditor(null);setNotice("Alteração não confirmada. Atualize antes de repetir.");
      }
    }finally{
      saveGate.current=false;
      if(live.current&&g===generation.current)setSaving(false);
    }
    if(confirmed&&live.current&&g===generation.current){
      // Read back current authority, never optimistic row replacement.
      try{
        if(action.kind==="plan")await readCatalogNow();
        else await readAssignmentsNow(null);
      }finally{
        if(live.current&&g===generation.current){
          setNotice("Servidor confirmou a alteração. Confira a consulta atual.");
          noticeRef.current?.focus();
        }
      }
    }
  };
  const busy=saving||catalogLoading||assignLoading||auditLoading||!!pending;
  const assignmentDraft=manualTarget||!!target||!!chosen;
  const navigationBlocked=busy||!!editor||assignmentDraft;
  const navigationCallback=React.useRef(onNavigationBlockedChange);
  navigationCallback.current=onNavigationBlockedChange;
  React.useLayoutEffect(()=>{navigationCallback.current?.(navigationBlocked);},[navigationBlocked,onNavigationBlockedChange]);
  React.useLayoutEffect(()=>()=>{navigationCallback.current?.(false);},[]);
  const clearAssignmentDraft=()=>{setTarget("");setChosen("");setManualTarget(false);};
  const updateDraft=(patch:Partial<PlanDraft>)=>setEditor(e=>e?{...e,draft:{...e.draft,...patch}}:null);
  const newPlan=()=>{setNotice("");setEditor({plan:null,draft:emptyDraft()});};
  const editPlan=(p:Plan)=>{setNotice("");setEditor({plan:p,draft:draftOf(p)});};
  const openTab=(next:Tab)=>{if(navigationBlocked)return;setNotice("");setTab(next);};
  return <>
    {!section&&<Card>
      <div className="cd-account-card-heading"><div><h2>Administração do Commander</h2><p>Configurações comerciais e histórico, separados da autorização de ferramentas.</p></div><span className="cd-account-session"><ShieldCheck size={18}/> Administrador</span></div>
      <div className="grid gap-2 mt-4" role="group" aria-label="Áreas administrativas">
        {tabs.map(({id,label,description,icon:Icon})=><button key={id} type="button" disabled={navigationBlocked} aria-pressed={tab===id} onClick={()=>openTab(id)} className={"flex items-center gap-3 text-left rounded-lg border border-border p-3 hover:bg-secondary min-w-0 "+(tab===id?"text-primary":"text-foreground")}><span className="cd-account-client-icon" aria-hidden="true"><Icon size={18}/></span><span className="min-w-0"><strong>{label}</strong><small className="block cd-account-muted">{description}</small></span></button>)}
      </div>
    </Card>}
    {notice&&<p ref={noticeRef} tabIndex={-1} role="status" className="cd-account-muted">{notice}</p>}
    {tab==="plans"&&<Card>
      <div className="cd-account-card-heading flex-wrap"><div><h2>Planos e preços</h2><p>Valores registrados, sem cobrança ou aplicação automática de limites.</p></div><div className="flex flex-wrap gap-2"><Action disabled={navigationBlocked} onClick={()=>void readCatalogNow()}><RefreshCw size={15}/> Atualizar</Action>{api.savePlan&&<Action primary disabled={navigationBlocked||!catalog} onClick={newPlan}>Criar plano</Action>}</div></div>
      <StateMessage loading={catalogLoading} error={catalogError} empty={catalog?.plans.length===0?"Nenhum plano registrado.":undefined}/>
      {!api.savePlan&&<p className="cd-account-muted">Edição indisponível nesta integração; somente leitura.</p>}
      {catalog?.plans.map(p=><div key={p.plan_id} className="flex flex-wrap justify-between items-center gap-2 border-t border-border py-3">
        <div className="min-w-0"><strong className="break-all">{p.name}</strong><p className="cd-account-muted">{formatPrice(p)} · {formatLimit(p)} · {p.active?"Ativo":"Inativo"} · Revisão {p.revision}</p></div>
        <div className="flex flex-wrap gap-2">{api.savePlan&&<Action disabled={navigationBlocked} onClick={()=>editPlan(p)}>Editar</Action>}{api.history&&<Action disabled={navigationBlocked} onClick={()=>selectAudit({plan_id:p.plan_id,target_user_id:null})}>Histórico</Action>}</div>
      </div>)}
      {editor&&catalog&&<div className="cd-account-instructions mt-4 grid gap-3">
        <h3>{editor.plan?"Editar plano":"Criar plano"}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Identificador único"><input className={inputClass} disabled={busy||!!editor.plan} maxLength={63} value={editor.draft.slug} onChange={e=>updateDraft({slug:e.target.value})}/></Field>
          <Field label="Nome"><input className={inputClass} disabled={busy} maxLength={120} value={editor.draft.name} onChange={e=>updateDraft({name:e.target.value})}/></Field>
          <Field label="Moeda"><select className={inputClass} disabled={busy} value={editor.draft.currency} onChange={e=>updateDraft({currency:e.target.value as PlanDraft["currency"]})}><option value="">Selecionar</option><option value="BRL">BRL</option><option value="USD">USD</option></select></Field>
          <Field label="Preço de referência (vazio = não definido)"><input className={inputClass} disabled={busy} inputMode="decimal" value={editor.draft.price} onChange={e=>updateDraft({price:e.target.value})}/></Field>
          <Field label="Renovação de referência"><select className={inputClass} disabled={busy} value={editor.draft.renewal} onChange={e=>updateDraft({renewal:e.target.value as PlanDraft["renewal"]})}><option value="none">Não definida</option><option value="month">Mensal</option><option value="year">Anual</option><option value="lifetime">Vitalícia</option></select></Field>
          <Field label="Limite mensal de referência"><select className={inputClass} disabled={busy} value={editor.draft.monthly_limit_mode} onChange={e=>updateDraft({monthly_limit_mode:e.target.value as PlanDraft["monthly_limit_mode"],monthly_call_limit:""})}><option value="unknown">Não confirmado</option><option value="limited">Limitado</option><option value="unlimited">Ilimitado</option></select></Field>
          {editor.draft.monthly_limit_mode==="limited"&&<Field label="Chamadas por mês"><input className={inputClass} disabled={busy} inputMode="numeric" value={editor.draft.monthly_call_limit} onChange={e=>updateDraft({monthly_call_limit:e.target.value})}/></Field>}
          <Field label="Disponibilidade do plano"><select className={inputClass} disabled={busy} value={editor.draft.active?"active":"inactive"} onChange={e=>updateDraft({active:e.target.value==="active"})}><option value="inactive">Inativo</option><option value="active">Ativo</option></select></Field>
        </div>
        <Field label="Descrição"><textarea className={inputClass} disabled={busy} maxLength={2000} value={editor.draft.description} onChange={e=>updateDraft({description:e.target.value})}/></Field>
        <fieldset disabled={busy} className="grid gap-2 min-w-0"><legend>Ferramentas previstas no plano (metadados)</legend><p className="cd-account-muted">Esta seleção não concede permissão, nem autoriza execução.</p>{catalog.tools.map(t=><label key={t.tool_name} className="flex items-center gap-2 break-all text-sm"><input type="checkbox" checked={editor.draft.tool_names.includes(t.tool_name)} onChange={e=>updateDraft({tool_names:e.target.checked?[...editor.draft.tool_names,t.tool_name]:editor.draft.tool_names.filter(x=>x!==t.tool_name)})}/>{t.tool_name}</label>)}</fieldset>
        <div className="flex flex-wrap gap-2"><Action disabled={busy} onClick={()=>setEditor(null)}>Cancelar</Action><Action primary disabled={busy||!api.savePlan} onClick={requestPlan}>Revisar alteração</Action></div>
      </div>}
    </Card>}
    {tab==="users"&&<Card>
      <div className="cd-account-card-heading"><div><h2>Usuários e assinaturas</h2><p>Vínculos comerciais registrados. Não é uma lista de todas as contas nem de pagamentos.</p></div><Action disabled={navigationBlocked} onClick={()=>void readAssignmentsNow(null)}><RefreshCw size={15}/> Atualizar</Action></div>
      <StateMessage loading={assignLoading} error={assignError} empty={assignments?.length===0?"Nenhum vínculo comercial registrado.":undefined}/>
      {assignments?.map(a=><div key={a.user_id} className="flex flex-wrap justify-between items-center gap-2 border-t border-border py-3">
        <div className="min-w-0"><strong className="break-all">{a.user_id}</strong><p className="cd-account-muted">{a.plan_id?(catalog?.plans.find(p=>p.plan_id===a.plan_id)?.name||"Plano registrado"):"Sem plano atribuído"} · Revisão {a.revision}</p></div>
        <div className="flex flex-wrap gap-2">{api.saveAssignment&&<Action disabled={navigationBlocked} onClick={()=>{setTarget(a.user_id);setManualTarget(false);setChosen(a.plan_id||"");}}>Selecionar</Action>}{api.history&&<Action disabled={navigationBlocked} onClick={()=>selectAudit({plan_id:null,target_user_id:a.user_id})}>Histórico</Action>}</div>
      </div>)}
      {more&&assignments?.length&&<Action disabled={navigationBlocked} onClick={()=>void readAssignmentsNow(assignments.at(-1)!.user_id)}>Mais registros</Action>}
      {!api.saveAssignment&&<p className="cd-account-muted">Alterar vínculos indisponível nesta integração; somente leitura.</p>}
      {api.saveAssignment&&catalog&&assignments&&<>
        <div className="cd-account-instructions mt-4 grid gap-3"><h3>Vincular plano a uma conta</h3>
          <p>Selecione um registro ou informe o identificador da conta já verificado por você. O servidor confere a identidade e a revisão; nenhum plano será aplicado à execução.</p>
          {!manualTarget&&<Action disabled={navigationBlocked} onClick={()=>{setManualTarget(true);setTarget("");setChosen("");}}>Informar outro ID</Action>}
          <Field label="Identificador da conta (UUID)"><input className={inputClass} disabled={busy||!manualTarget} value={target} maxLength={36} onChange={e=>setTarget(e.target.value.trim())}/></Field>
          <Field label="Plano ativo e revisão atual"><select className={inputClass} disabled={busy} value={chosen} onChange={e=>setChosen(e.target.value)}><option value="">Selecionar plano</option>{catalog.plans.filter(p=>p.active).map(p=><option key={p.plan_id} value={p.plan_id}>{p.name} · Revisão {p.revision}</option>)}</select></Field>
          <div className="flex gap-2 flex-wrap">{assignmentDraft&&<Action disabled={busy} onClick={clearAssignmentDraft}>Cancelar seleção</Action>}<Action primary disabled={busy||!validUserId(target)||!chosen} onClick={()=>requestAssignment(false)}>Revisar vínculo</Action>{existing?.plan_id&&<Action danger disabled={busy} onClick={()=>requestAssignment(true)}>Remover plano</Action>}</div>
        </div>
      </>}
    </Card>}
    {tab==="tools"&&<Card>
      <div className="cd-account-card-heading"><div><h2>Ferramentas MCP</h2><p>Catálogo de metadados. Disponibilidade prevista em plano não é concessão de acesso.</p></div><Action disabled={navigationBlocked} onClick={()=>void readCatalogNow()}><RefreshCw size={15}/> Atualizar</Action></div>
      <StateMessage loading={catalogLoading} error={catalogError} empty={catalog?.tools.length===0?"Nenhuma ferramenta registrada.":undefined}/>
      {catalog?.tools.map(t=><div key={t.tool_name} className="border-t border-border py-3 min-w-0"><code className="break-all">{t.tool_name}</code><p className="cd-account-muted">Efeito: {t.effect} · Controle: {t.guard}</p><p className="cd-account-muted">Planos que referenciam: {catalog.plans.filter(p=>p.tool_names.includes(t.tool_name)).map(p=>p.name).join(", ")||"Nenhum"}</p></div>)}
    </Card>}
    {tab==="audit"&&<Card>
      <div className="cd-account-card-heading"><div><h2>Auditoria</h2><p>Histórico de revisões por plano ou vínculo, sem credenciais, argumentos ou resultados de execução.</p></div></div>
      {!api.history?<p className="cd-account-muted">Histórico indisponível nesta integração.</p>:<>
        {!auditTarget?<p className="cd-account-muted">Escolha Histórico no plano ou registro de conta que deseja consultar.</p>:<>
          <p className="cd-account-muted break-all">{auditTarget.plan_id?"Plano: "+auditTarget.plan_id:"Conta: "+auditTarget.target_user_id}</p>
          <Action disabled={busy} onClick={()=>void readAudit(auditTarget,null)}><RefreshCw size={15}/> Atualizar histórico</Action>
          <StateMessage loading={auditLoading} error={auditError} empty={audit?.length===0?"Nenhum registro de alteração.":undefined}/>
          {audit?.map(item=><div key={item.revision} className="border-t border-border py-3"><strong>Revisão {item.revision}</strong><p className="cd-account-muted">{formatDate(item.changed_at)}</p>{"name" in item?<p className="cd-account-muted">{item.name} · {formatPrice(item)} · {formatLimit(item)} · {item.active?"Ativo":"Inativo"}</p>:<p className="cd-account-muted">{item.plan_id?"Plano "+item.plan_id+" · revisão "+item.plan_revision:"Sem plano atribuído"}</p>}</div>)}
          {auditMore&&!!audit?.length&&<Action disabled={busy} onClick={()=>void readAudit(auditTarget,audit.at(-1)!.revision)}>Mais revisões</Action>}
        </>}
      </>}
    </Card>}
    <dialog ref={dialog} data-centraldark-pending-action={saving||pending?"true":undefined} className="cd-account-dialog cd-account-card" aria-labelledby="cd-admin-confirm-title" aria-describedby="cd-admin-confirm-description" onCancel={e=>{e.preventDefault();close();}} onClose={()=>setPending(null)}>
      {pending&&<><div className="cd-account-dialog-symbol" aria-hidden="true"><ShieldCheck size={24}/></div><h2 id="cd-admin-confirm-title">Confirmar alteração administrativa?</h2>
        <p id="cd-admin-confirm-description">{pending.kind==="plan"?<>Plano <strong>{pending.label}</strong> · {pending.request.document.active?"Ativo":"Inativo"}. {pending.request.plan_id?"Nova revisão do plano existente.":"Criar novo plano."}</>:<>Conta <strong className="break-all">{pending.request.target_user_id}</strong> · {pending.label}.</>} Esta alteração registra somente configuração comercial; não cobra, não aplica limites e não concede permissões de execução.</p>
        <div className="cd-account-dialog-actions"><Button ref={cancel} type="button" variant="outline" className="cd-account-btn cd-account-btn-outline" onClick={close}>Cancelar</Button><Action primary disabled={saving} onClick={()=>void confirm()}>Confirmar</Action></div></>}
    </dialog>
  </>;
}