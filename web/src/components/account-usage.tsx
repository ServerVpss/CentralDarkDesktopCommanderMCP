import React from "react";
import {ArrowUpRight, RefreshCw, ShieldCheck} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {formatCurrencyMicros, METERING_PATH, microsInput, parseAdminSimulation, parseRateMicros, parseReferenceCalls, parseSimulation, referenceUsage, saveSimulationOnce, usageBarHeight, usageMonthLabel, usageMonthLongLabel, USAGE_TIMEZONE, type SimulationReference, type SimulationWrite, type UsageState} from "@/lib/account-usage";

const number=(value:number)=>new Intl.NumberFormat("pt-BR",{maximumFractionDigits:0}).format(value);
const Card=({children,className=""}:{children:React.ReactNode;className?:string})=><section className={"cd-account-card "+className}>{children}</section>;
const Action=({children,onClick,disabled,primary=false,type="button",className=""}:{children:React.ReactNode;onClick?:()=>void;disabled?:boolean;primary?:boolean;className?:string;type?:"button"|"submit"})=><Button type={type} variant={primary?"default":"outline"} className={"cd-account-btn "+(primary?"cd-account-btn-primary":"cd-account-btn-outline")+" "+className} onClick={onClick} disabled={disabled}>{children}</Button>;
const currentText=(state:UsageState)=>state.data?.comparison?number(state.data.comparison.monthly_calls):"—";
const quotaText=(state:UsageState)=>state.data?.quota.mode==="unlimited"?"Ilimitado":state.data?"Limite não confirmado":"Limite desconhecido";
const isBusy=(state:UsageState)=>state.phase==="loading"||state.phase==="refreshing";
function observation(state:UsageState){
  if(state.phase==="refreshing"&&state.data)return "Atualizando… últimos dados verificados.";
  if(state.phase==="loading")return "Consultando dados de uso…";
  if(!state.data)return "Uso não confirmado (UNKNOWN).";
  return "Atualizado em "+new Date(state.data.as_of).toLocaleString("pt-BR",{timeZone:USAGE_TIMEZONE})+" · Bahia. Consulta automática a cada 30 s com a página visível."
}
function ReferenceDetails({state,compact=false}:{state:UsageState;compact?:boolean}){
  const config=state.data?.simulation??null;
  const ref=state.data?.comparison&&config?referenceUsage(state.data.comparison.monthly_calls,config):null;
  if(!config)return <p className="cd-account-muted">Referência simulada não confirmada.</p>;
  if(!config.enabled)return <p className="cd-account-muted">Simulação desativada.</p>;
  if(!ref)return <p className="cd-account-muted">Comparação não confirmada (UNKNOWN). Nenhum custo estimado.</p>;
  if(compact)return <div className="cd-account-usage-reference cd-account-usage-reference-compact">
    <div className="cd-account-usage-section">
      <strong>Referência mensal</strong>
      <span className="cd-account-muted">{number(config.reference_calls)} chamadas</span>
      <strong className="cd-account-usage-percent">{ref.percentText}</strong>
      <div className="cd-account-track cd-account-sim-track" role="progressbar" aria-label="Comparação simulada, não é limite da conta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ref.barPercent} aria-valuetext={ref.percentText+" da referência simulada"}><span style={{width:ref.barPercent+"%"}}/></div>
    </div>
    <div className="cd-account-usage-section">
      <div className="cd-account-usage-value"><strong>Valor de referência</strong><span>{formatCurrencyMicros(config.currency,ref.micros)}</span></div>
      <span className="cd-account-muted">{formatCurrencyMicros(config.currency,BigInt(config.reference_rate_micros))}/chamada</span>
      <small className="cd-account-usage-no-charge">Sem cobrança</small>
      <small className="cd-account-muted">Apenas comparação, não é limite da conta.</small>
    </div>
  </div>;
  const label="Referência simulada: "+number(config.reference_calls)+" chamadas · "+formatCurrencyMicros(config.currency,BigInt(config.reference_rate_micros))+"/chamada · sem cobrança";
  return <div className="cd-account-usage-reference">
    <p className="cd-account-muted">{label}</p>
    <div className="cd-account-usage-ref-summary"><strong>{ref.percentText}</strong><span>{formatCurrencyMicros(config.currency,ref.micros)}</span></div>
    <div className="cd-account-track cd-account-sim-track" role="progressbar" aria-label="Comparação simulada, não é limite da conta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ref.barPercent} aria-valuetext={ref.percentText+" da referência simulada"}><span style={{width:ref.barPercent+"%"}}/></div>
    {!compact&&<small className="cd-account-muted">Estimativa dos retornos confirmados no mês UTC; subconjunto de registros, não representa cobrança ou saldo.</small>}
  </div>;
}
export function SidebarUsage({state}:{state:UsageState}){
  return <div className="cd-account-quota cd-account-usage-summary">
    <div className="cd-account-usage-count"><strong>Chamadas comparáveis · UTC</strong><span>{currentText(state)}</span></div>
    <p className="cd-account-usage-quota-label">{quotaText(state)}{state.phase==="refreshing"?" · Atualizando…":""}</p>
    <div className="cd-account-usage-local"><span>Registros locais · Bahia</span><strong>{state.data?number(state.data.monthly_calls):"—"}</strong></div>
    <ReferenceDetails state={state} compact/>
    <a href="/conta#uso" className="cd-account-plan-link">Ver uso <ArrowUpRight size={15}/></a></div>;
}
export function UsageView({state,onRefresh}:{state:UsageState;onRefresh:()=>void}){
  const data=state.data;
  const comparison=data?.comparison??null;
  const max=comparison?Math.max(0,...comparison.history.map(row=>row.calls)):0;
  const chartText=comparison?"Chamadas comparáveis confirmadas nos últimos seis meses UTC":"Gráfico sem comparação confirmada";
  return <>
    <div className="cd-account-usage-heading"><span role="status" className="cd-account-muted">{observation(state)}</span>
      <Action className="cd-account-device-refresh" disabled={isBusy(state)} onClick={onRefresh}><RefreshCw size={15} data-refreshing={isBusy(state)} aria-hidden="true"/> {isBusy(state)?"Consultando":"Atualizar"}</Action></div>
    <div className="cd-account-stats">
      <Card><p>Chamadas comparáveis · mês UTC</p><div className="cd-account-number">{currentText(state)}</div><small>Limite real: {quotaText(state)} · subconjunto confirmado</small>{comparison&&comparison.monthly_unclassified_failed>0&&<p className="cd-account-muted">{number(comparison.monthly_unclassified_failed)} falhas sem classificação, fora da simulação.</p>}</Card>
      <Card><p>Registros remotos · mês Bahia</p><div className="cd-account-number">{data?number(data.monthly_calls):"—"}</div><small>{data?number(data.monthly_completed):"—"} concluídas · registros mantidos</small></Card>
    </div>
    <p className="cd-account-muted">O mês UTC começa às 21h do último dia do mês anterior na Bahia. A comparação conta apenas retornos elegíveis confirmados, excluindo timeouts, falhas sem classificação e ferramentas isentas. Os números têm períodos e critérios diferentes.</p>
    <Card><div className="cd-account-card-heading"><div><h2>Custo estimado</h2><p>Comparação oficial simulada — mês UTC · sem cobrança.</p></div></div><ReferenceDetails state={state}/></Card>
    <Card><div className="cd-account-card-heading"><div><h2>Chamadas comparáveis ao longo do tempo</h2><p>Últimos 6 meses UTC · somente retornos confirmados.</p></div></div>
      <div className="cd-account-chart cd-account-usage-chart" role="group" aria-label={chartText}><div className="cd-account-chart-grid"><span/><span/><span/><span/>
        {comparison?<div className="cd-account-usage-plot">{comparison.history.map(row=><div key={row.month} className="cd-account-usage-bar-slot" tabIndex={0} role="img" aria-label={usageMonthLongLabel(row.month)+": "+number(row.calls)+" confirmadas, "+number(row.unclassified_failed)+" falhas sem classificação"}>
          <span className="cd-account-usage-bar" aria-hidden="true" style={{height:usageBarHeight(row.calls,max)+"%"}}/>
          <span className="cd-account-usage-tooltip" aria-hidden="true"><strong>{usageMonthLongLabel(row.month)}</strong><span>{number(row.calls)} confirmadas</span><span>{number(row.unclassified_failed)} falhas sem classificação</span></span>
        </div>)}</div>:<div className="cd-account-chart-empty">{isBusy(state)?"Consultando dados de uso":"Comparação não confirmada (UNKNOWN)"}</div>}
      </div>{comparison&&<div className="cd-account-months" aria-hidden="true">{comparison.history.map(row=><span key={row.month}>{usageMonthLabel(row.month)}</span>)}</div>}</div>
      {comparison&&max===0&&<p className="cd-account-muted">Nenhum retorno confirmado nos seis meses consultados.</p>}
      {data&&<details className="cd-account-faq"><summary>Histórico de registros mantidos · Bahia</summary>{data.history.map(row=><p key={row.month}>{usageMonthLongLabel(row.month)}: {number(row.calls)} registradas · {number(row.completed)} concluídas</p>)}</details>}
    </Card>
  </>;
}

type Gateway=(owner:string,path:string,body?:object,signal?:AbortSignal)=>Promise<unknown>;
export function SimulationAdmin({owner,accountGateway,onSaved,onNavigationBlockedChange}:{owner:string;accountGateway:Gateway;onSaved:()=>void;onNavigationBlockedChange?:(blocked:boolean)=>void}){
  const [phase,setPhase]=React.useState<"loading"|"ready"|"error"|"saving">("loading");
  const [config,setConfig]=React.useState<SimulationReference|null>(null);
  const [editing,setEditing]=React.useState(false);
  const [calls,setCalls]=React.useState("");
  const [rate,setRate]=React.useState("");
  const [currency,setCurrency]=React.useState<""|"USD"|"BRL">("");
  const [enabled,setEnabled]=React.useState(false);
  const [notice,setNotice]=React.useState("");
  const [pending,setPending]=React.useState<SimulationWrite|null>(null);
  const generation=React.useRef(0);
  const writing=React.useRef(false);
  const readAbort=React.useRef<AbortController|null>(null);
  const dialog=React.useRef<HTMLDialogElement>(null);
  const cancel=React.useRef<HTMLButtonElement>(null);
  const navigationBlocked=phase==='loading'||phase==='saving'||editing||!!pending;
  React.useLayoutEffect(()=>{onNavigationBlockedChange?.(navigationBlocked);return()=>onNavigationBlockedChange?.(false);},[navigationBlocked,onNavigationBlockedChange]);
  const read=React.useCallback(async()=>{
    if(writing.current)return;
    const epoch=++generation.current;
    readAbort.current?.abort();
    const controller=new AbortController();readAbort.current=controller;
    setPhase("loading");setConfig(null);setEditing(false);setNotice("");
    try{
      const value=parseAdminSimulation(await accountGateway(owner,METERING_PATH,undefined,controller.signal));
      if(epoch===generation.current){setConfig(value);setPhase("ready");}
    }catch{if(epoch===generation.current){setConfig(null);setPhase("error");setNotice("Configuração não confirmada (UNKNOWN). Consulte novamente.");}}
    finally{if(readAbort.current===controller)readAbort.current=null;}
  },[owner,accountGateway]);
  React.useEffect(()=>{void read();return()=>{++generation.current;readAbort.current?.abort();};},[read]);
  const begin=()=>{
    if(phase!=="ready"||writing.current)return;
    setCalls(config?String(config.reference_calls):"");
    setRate(config?microsInput(config.reference_rate_micros):"");
    setCurrency(config?.currency??"");
    setEnabled(config?.enabled??false);
    setNotice("");setEditing(true);
  };
  const refCalls=parseReferenceCalls(calls),refRate=parseRateMicros(rate);
  const valid=phase==="ready"&&refCalls!==null&&refRate!==null&&currency!==""&&(config?.version??0)<=2147483646;
  const close=()=>{setPending(null);if(dialog.current?.open)dialog.current.close();};
  React.useEffect(()=>{if(pending&&dialog.current&&!dialog.current.open){dialog.current.showModal();cancel.current?.focus();}},[pending]);
  const propose=(event:React.FormEvent)=>{
    event.preventDefault();if(!valid||writing.current||refCalls===null||refRate===null||!currency)return;
    setPending({expected_version:config?.version??0,enabled,reference_calls:refCalls,reference_rate_micros:refRate,currency});
  };
  const save=async()=>{
    if(!pending||writing.current||phase!=="ready")return;
    const body=pending,epoch=++generation.current;
    writing.current=true;close();setPhase("saving");setNotice("");
    try{
      const verified=await saveSimulationOnce(body,
        payload=>accountGateway(owner,METERING_PATH,payload),
        ()=>{if(epoch!==generation.current)throw Error("ABORTED");return accountGateway(owner,METERING_PATH);});
      if(epoch===generation.current){setConfig(verified);setPhase("ready");setEditing(false);setNotice("Referência salva e conferida.");onSaved();}
    }catch{
      if(epoch===generation.current){setConfig(null);setEditing(false);setPhase("error");setNotice("Alteração não confirmada. Consulte a configuração antes de tentar novamente.");}
    }finally{writing.current=false;}
  };
  return <Card className="cd-account-metering"><div className="cd-account-card-heading"><div><h2>Consumo e limites</h2><p>Referência de simulação. Não altera cobrança, acesso ou limite real.</p></div><ShieldCheck size={18}/></div>
    {notice&&<p role="status" className="cd-account-muted">{notice}</p>}
    {phase==="loading"?<p role="status">Consultando configuração…</p>:phase==="error"?<Action onClick={()=>void read()}>Atualizar configuração</Action>:null}
    {phase==="saving"&&<p role="status" data-centraldark-pending-action="true">Salvando e conferindo a referência…</p>}
    {phase==="ready"&&!editing&&<>
      {config?<dl className="cd-account-metering-values"><div><dt>Simulação</dt><dd>{config.enabled?"Ativada":"Desativada"}</dd></div><div><dt>Chamadas de referência</dt><dd>{number(config.reference_calls)}</dd></div><div><dt>Valor por chamada</dt><dd>{formatCurrencyMicros(config.currency,BigInt(config.reference_rate_micros))}</dd></div><div><dt>Moeda</dt><dd>{config.currency}</dd></div><div><dt>Atualizado em</dt><dd>{new Date(config.updated_at).toLocaleString("pt-BR",{timeZone:USAGE_TIMEZONE})}</dd></div></dl>:<p className="cd-account-muted">Nenhuma referência cadastrada.</p>}
      <Action onClick={begin}>{config?"Editar referência":"Configurar referência"}</Action>
    </>}
    {phase==="ready"&&editing&&<form className="cd-account-metering-form" onSubmit={propose}>
      <label className="cd-account-metering-check"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Ativar referência simulada</label>
      <label>Chamadas de referência<Input value={calls} inputMode="numeric" onChange={e=>setCalls(e.target.value)} required/></label>
      <label>Moeda<select className="cd-account-metering-select" value={currency} onChange={e=>setCurrency(e.target.value as ""|"USD"|"BRL")} required><option value="">Selecione a moeda</option><option value="USD">USD · Dólar</option><option value="BRL">BRL · Real</option></select></label>
      <label>Valor de referência por chamada<Input value={rate} inputMode="decimal" onChange={e=>setRate(e.target.value)} required/></label>
      <p className="cd-account-muted">Esta configuração só altera a simulação exibida. Não cria cobrança nem limite de execução.</p>
      <div className="cd-account-dialog-actions"><Action onClick={()=>setEditing(false)}>Cancelar</Action><Action primary type="submit" disabled={!valid}>Salvar referência</Action></div>
    </form>}
    <dialog ref={dialog} className="cd-account-dialog cd-account-card cd-account-metering-dialog" aria-labelledby="cd-metering-title" onCancel={e=>{e.preventDefault();close();}} onClose={()=>setPending(null)}>
      {pending&&<><div className="cd-account-dialog-symbol" aria-hidden="true"><ShieldCheck size={24}/></div><h2 id="cd-metering-title">Confirmar referência?</h2><p>{number(pending.reference_calls)} chamadas · {formatCurrencyMicros(pending.currency,BigInt(pending.reference_rate_micros))}/chamada · {pending.enabled?"Ativa":"Desativada"}. Sem cobrança.</p>
        <div className="cd-account-dialog-actions"><Button ref={cancel} type="button" variant="outline" className="cd-account-btn cd-account-btn-outline" onClick={close}>Cancelar</Button><Action primary onClick={()=>void save()}>Confirmar</Action></div></>}
    </dialog>
  </Card>;
}

export function CommercialSettings({state,openReference,openPlans}:{state:UsageState;openReference:()=>void;openPlans:()=>void}){
  const config=state.data?.simulation??null;
  return <Card><div className="cd-account-card-heading"><div><h2>Configurações comerciais</h2><p>Referência configurada e regras registradas nos planos, sem cobrança automática.</p></div></div>
    <dl className="cd-account-metering-values"><div><dt>Moeda de referência</dt><dd>{config?.currency??"Não confirmada"}</dd></div><div><dt>Simulação</dt><dd>{config?(config.enabled?"Ativada":"Desativada"):"Não confirmada"}</dd></div><div><dt>Cobrança automática</dt><dd>Não habilitada nesta integração</dd></div></dl>
    <div className="cd-account-dialog-actions"><Action onClick={openReference}>Gerenciar referência</Action><Action onClick={openPlans}>Consultar planos e renovação</Action></div>
  </Card>;
}
export function SimulationHistory({owner,accountGateway}:{owner:string;accountGateway:Gateway}){
  const [rows,setRows]=React.useState<SimulationReference[]|null>(null);
  const [cursor,setCursor]=React.useState<number|null>(null);
  const [loading,setLoading]=React.useState(true);
  const [notice,setNotice]=React.useState("");
  const generation=React.useRef(0),inflight=React.useRef(false);
  const read=React.useCallback(async(before:number|null=null)=>{
    if(inflight.current)return;
    inflight.current=true;const epoch=++generation.current;setLoading(true);setNotice("");
    if(before===null){setRows(null);setCursor(null);}
    try{
      const raw=await accountGateway(owner,"/admin/commander/history",{config:true,plan_id:null,target_user_id:null,before_revision:before,limit:50});
      if(!raw||typeof raw!=="object"||!("ok" in raw)||raw.ok!==true||!("history" in raw)||!Array.isArray(raw.history)||raw.history.length>50||!("next_before_revision" in raw))throw Error("INVALID_HISTORY");
      const next:SimulationReference[]=[];let last=before??2147483648;
      for(const item of raw.history){const config=parseSimulation(item);if(!config||config.version>=last)throw Error("INVALID_HISTORY");last=config.version;next.push(config);}
      const more=raw.next_before_revision;if(more!==null&&(typeof more!=="number"||!Number.isSafeInteger(more)||more<=0||next.length===0||more!==last))throw Error("INVALID_HISTORY");
      if(epoch===generation.current){setRows(old=>before===null?next:[...(old??[]),...next]);setCursor(more as number|null);}
    }catch{if(epoch===generation.current){setRows(null);setCursor(null);setNotice("Histórico da referência não confirmado (UNKNOWN).");}}
    finally{inflight.current=false;if(epoch===generation.current)setLoading(false);}
  },[owner,accountGateway]);
  React.useEffect(()=>{const timer=window.setTimeout(()=>void read(),0);return()=>{window.clearTimeout(timer);++generation.current;};},[read]);
  return <Card><div className="cd-account-card-heading"><div><h2>Histórico da referência</h2><p>Alterações administrativas registradas, sem faturamento.</p></div><Action disabled={loading} onClick={()=>void read()}>Atualizar</Action></div>
    {notice&&<p role="status" className="cd-account-muted">{notice}</p>}
    {rows===null&&loading&&<p className="cd-account-muted">Consultando histórico…</p>}
    {rows?.length===0&&<p className="cd-account-muted">Nenhuma alteração registrada.</p>}
    {rows?.map(row=><dl key={row.version} className="cd-account-metering-values"><div><dt>Revisão {row.version}</dt><dd>{row.enabled?"Ativada":"Desativada"}</dd></div><div><dt>{number(row.reference_calls)} chamadas</dt><dd>{formatCurrencyMicros(row.currency,BigInt(row.reference_rate_micros))}/chamada</dd></div><div><dt>Atualizada</dt><dd>{new Date(row.updated_at).toLocaleString("pt-BR",{timeZone:USAGE_TIMEZONE})}</dd></div></dl>)}
    {cursor!==null&&<Action disabled={loading} onClick={()=>void read(cursor)}>Mais registros</Action>}
  </Card>;
}
