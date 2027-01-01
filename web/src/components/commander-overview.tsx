import React from "react";
import { Activity, ArrowDownUp, Database, Eye, FilePenLine, FolderSearch, MessagesSquare, Monitor, MousePointer2, ShieldCheck, Terminal, RefreshCw, LockKeyhole, ChevronRight } from "lucide-react";
import manifest from "@/lib/commander-tool-manifest.json";
import { CATALOG_PATH,readCatalog,receiptLabel,toolStatus,toolStatusReason,type CatalogSnapshot } from "@/lib/commander-catalog";
import "./commander-overview.css";
const catalog = manifest.tools.filter(t=>t.policy.remotePotential===true);
const expectedTools=catalog.map(t=>({name:t.name,effect:t.policy.effect,guard:t.policy.guard}));
const remotePotential = catalog.filter(t=>t.policy.remotePotential===true).length;

const labels: Record<string,string> = { files:"Arquivos e diretórios", search:"Pesquisas", process:"Terminal e processos", config:"Configurações", visual:"Interface e janelas", usage:"Histórico, diagnóstico e feedback" };
type Device = { device_id: string; device_name: string; binding_mode?: "lease" | "persistent" | "unknown"; status: "online" | "offline" | "unknown" };
type Gateway = (userId: string, path: string, body?:object, signal?:AbortSignal) => Promise<{devices?: unknown}>;
const layers = ["Auth e Refresh", "Realtime", "Fila persistente", "Contas e dispositivos", "Permissões", "Recibos e auditoria"];
const functions = [
  { label: "Buscar", icon: FolderSearch }, { label: "Executar", icon: Terminal },
  { label: "Editar", icon: FilePenLine }, { label: "Monitores", icon: Monitor },
  { label: "CUA", icon: MousePointer2 }, { label: "Halo", icon: Eye },
];
export function CommanderOverview({userId, accountGateway}: {userId: string; accountGateway: Gateway}) {
  const [devices, setDevices] = React.useState<Device[] | null>(null);
  const [busy,setBusy] = React.useState(true);
  const [failed,setFailed] = React.useState(false);
  const [checked,setChecked] = React.useState<string | null>(null);
  const seq=React.useRef(0);
  const refresh=React.useCallback(async()=>{
    const id=++seq.current; setBusy(true); setFailed(false); setDevices(null); setChecked(null);
    try {
      const payload=await accountGateway(userId,"/device/account/devices");
      if(!Array.isArray(payload.devices)||!payload.devices.every((d:Device)=>typeof d?.device_id==="string"&&typeof d.device_name==="string"&&["online","offline","unknown"].includes(d.status))) throw Error("invalid");
      if(id===seq.current){setDevices(payload.devices);setChecked(new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}));}
    }catch{if(id===seq.current)setFailed(true);}
    finally{if(id===seq.current)setBusy(false);}
  },[userId,accountGateway]);
  React.useEffect(()=>{void refresh();return()=>{++seq.current};},[refresh]);
  const numOnline=devices?.filter(d=>d.status==="online").length;
  const [snapshot,setSnapshot]=React.useState<CatalogSnapshot|null>(null);
  const [catalogBusy,setCatalogBusy]=React.useState(true);
  const [catalogFailed,setCatalogFailed]=React.useState(false);
  const [selectedId,setSelectedId]=React.useState("");
  const activeRequest=React.useRef<AbortController|null>(null);
  const catalogSeq=React.useRef(0);
  const refreshCatalog=React.useCallback(async()=>{
    if(activeRequest.current)return;
    const controller=new AbortController(),id=++catalogSeq.current;
    activeRequest.current=controller;setCatalogBusy(true);setCatalogFailed(false);
    try{
      const payload=readCatalog(await accountGateway(userId,CATALOG_PATH,undefined,controller.signal),expectedTools);
      if(id!==catalogSeq.current||controller.signal.aborted)return;
      setSnapshot(payload);
      setSelectedId(old=>payload.devices.some(d=>d.device_id===old)?old:(payload.devices[0]?.device_id??""));
    }catch{
      if(id===catalogSeq.current&&!controller.signal.aborted){setSnapshot(null);setCatalogFailed(true);}
    }finally{
      if(id===catalogSeq.current){activeRequest.current=null;setCatalogBusy(false);}
    }
  },[userId,accountGateway]);
  React.useEffect(()=>{
    const visibleRefresh=()=>{if(document.visibilityState==="visible")void refreshCatalog();};
    void refreshCatalog();
    const interval=window.setInterval(visibleRefresh,30000);
    window.addEventListener("focus",visibleRefresh);
    document.addEventListener("visibilitychange",visibleRefresh);
    return ()=>{
      ++catalogSeq.current;activeRequest.current?.abort();activeRequest.current=null;
      window.clearInterval(interval);window.removeEventListener("focus",visibleRefresh);
      document.removeEventListener("visibilitychange",visibleRefresh);
    };
  },[refreshCatalog]);
  const selectedDevice=snapshot?.devices.find(d=>d.device_id===selectedId);
  const currentTools=new Map(selectedDevice?.tools.map(t=>[t.name,t])??[]);
  const formatDate=(date:string)=>new Date(date).toLocaleString("pt-BR",{timeZone:"America/Bahia",dateStyle:"short",timeStyle:"short"});

  return <section className="cd-commander-overview" aria-label="Visão geral do Commander">
    <div className="cd-commander-hero">
      <div className="cd-commander-eyebrow"><ShieldCheck size={15}/> CENTRALDARK · DESKTOP COMMANDER</div>
      <div className="cd-commander-hero-title"><div><h2>Seu universo conectado.</h2><p>Uma única conexão entre sua inteligência artificial e seu computador.</p></div><span className="cd-commander-emblem"><Activity size={27}/></span></div>
      <div className="cd-commander-metrics">
        <article><small>Dispositivos vinculados</small><strong>{devices?.length ?? "—"}</strong><span>{busy?"Consultando":failed?"Não confirmado":"Nesta conta"}</span></article>
        <article><small>Dispositivos online</small><strong>{numOnline ?? "—"}</strong><span>{busy?"Consultando":failed?"Não confirmado":"Presença registrada"}</span></article>
        <article><small>Itens do catálogo</small><strong>{catalog.length}</strong><span>Capacidades remotas potenciais · catálogo v{manifest.motor.version}</span></article>
      </div>
    </div>
    <section className="cd-commander-map" aria-labelledby="commander-map-title">
      <div className="cd-commander-heading"><div><span className="cd-commander-eyebrow">ARQUITETURA</span><h3 id="commander-map-title">Da inteligência à ação</h3><p>O caminho da solicitação, do vínculo e do retorno.</p></div><span className="cd-commander-badge"><ShieldCheck size={13}/> Sessão autenticada</span></div>
      <div className="cd-commander-flow">
        <div className="cd-commander-node clients"><MessagesSquare size={24}/><h4>ChatGPT · Hermes · OpenCode</h4><p>Clientes MCP autorizados</p><small>Conectores compatíveis, sujeitos a autorização.</small></div>
        <div className="cd-commander-link" aria-hidden="true"><ArrowDownUp size={17}/></div>
        <div className="cd-commander-node broker"><Activity size={24}/><h4>CentralDark Commander</h4><p>Descoberta das ferramentas · Chamadas · Resultados</p><small>O mesmo serviço comercial.</small></div>
        <div className="cd-commander-link" aria-hidden="true"><ArrowDownUp size={17}/></div>
        <div className="cd-commander-node supabase"><div className="cd-commander-node-title"><Database size={23}/><h4>Supabase</h4></div><div className="cd-commander-layer">{layers.map(label=><span key={label}>{label}</span>)}</div></div>
        <div className="cd-commander-link"><ArrowDownUp size={17}/><span>Conexão autenticada · Recuperação de sessão</span></div>
        <div className="cd-commander-node casa"><Monitor size={25}/><h4>Segredo Agente Remoto</h4><p>Casa · Motor local existente</p><div className="cd-commander-capabilities">{functions.map(({label,icon:Icon})=><div key={label}><Icon size={21}/><span>{label}</span></div>)}</div><small>Capacidades do produto, não indicação de liberação remota.</small></div>
      </div>
    </section>
    <section className="cd-commander-map"><div className="cd-commander-heading"><div><span className="cd-commander-eyebrow">DISPOSITIVOS</span><h3>Conexões da sua conta</h3><p aria-live="polite">{busy?"Consultando presença…":failed?"Não foi possível confirmar a presença.":checked?"Conferido às "+checked:"Aguardando consulta."}</p></div><button type="button" className="cd-account-btn cd-account-btn-outline" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Atualizar</button></div>
      {devices?.map(d=><div key={d.device_id} className="cd-commander-device"><Monitor size={20}/><strong>{d.device_name}<small className="cd-commander-device-binding">{d.binding_mode==="persistent"?"Vínculo permanente":d.binding_mode==="lease"?"Vínculo temporário":"Tipo de vínculo não confirmado"}</small></strong><span data-status={d.status}>{d.status==="online"?"Online":d.status==="offline"?"Offline":"Desconhecido"}</span></div>)}
      {devices?.length===0&&<p className="cd-account-muted">Nenhum dispositivo vinculado.</p>}
      <a className="cd-commander-manage" href="/conta#dispositivos">Gerenciar dispositivos <ChevronRight size={16}/></a>
    </section>
    <section className="cd-commander-map"><div className="cd-commander-heading"><div><span className="cd-commander-eyebrow">CATÁLOGO</span><h3>Ferramentas e permissões</h3><p>{remotePotential} capacidades remotas · Acesso depende do vínculo e da autorização vigente.</p></div><LockKeyhole size={22}/></div>
      <div className="cd-commander-catalog-controls">
        <label htmlFor="commander-catalog-device">Dispositivo</label>
        <select id="commander-catalog-device" value={selectedId} disabled={!snapshot?.devices.length} onChange={event=>setSelectedId(event.target.value)}>
          {!snapshot?.devices.length&&<option value="">{catalogBusy?"Consultando…":"Nenhum dispositivo confirmado"}</option>}
          {snapshot?.devices.map(d=><option key={d.device_id} value={d.device_id}>{d.device_name}</option>)}
        </select>
        <button type="button" className="cd-account-btn cd-account-btn-outline" disabled={catalogBusy} onClick={()=>void refreshCatalog()}><RefreshCw size={15}/> Atualizar ferramentas</button>
      </div>
      <p role="status" className="cd-account-muted cd-commander-catalog-receipt">{catalogFailed?"Não foi possível confirmar o catálogo.":catalogBusy?"Consultando ferramentas; situação atual pendente.":snapshot?("Conferido às "+formatDate(snapshot.as_of)+" · Bahia. Consulta a cada 30 s enquanto a página está visível."):"Aguardando consulta."}</p>
      {selectedDevice&&<p className="cd-account-muted cd-commander-catalog-receipt">Presença do dispositivo: {selectedDevice.presence==="online"?"Online":selectedDevice.presence==="offline"?"Offline":"Não confirmada"}</p>}
      <div className="cd-commander-catalog">{Object.entries(labels).map(([key,label])=><details key={key} className="cd-commander-catalog-group">
        <summary><strong>{label}</strong><span>{catalog.filter(t=>t.policy.category===key).length}</span></summary>
        {catalog.filter(t=>t.policy.category===key).map(t=>{
          const tool=currentTools.get(t.name);
          const current=catalogBusy?undefined:tool;
          const status=toolStatus(current,selectedDevice?.presence);
          return <div className="cd-commander-tool cd-commander-tool-state" key={t.name}>
            <div className="cd-commander-tool-top"><code>{t.name}</code><strong data-catalog-state={status}>{status}</strong></div>
            <small>{toolStatusReason(current,selectedDevice?.presence)}</small>
            <small>{receiptLabel(tool)}{tool?.receipt_at?" · "+formatDate(tool.receipt_at):""}</small>
            {tool?.last_success_at&&<small>Último sucesso registrado: {formatDate(tool.last_success_at)}</small>}
          </div>;
        })}
      </details>)}</div>
      <p className="cd-account-muted">ON: disponível e verificada. OFF: indisponibilidade confirmada. BLOQUEADO: autorização ausente. PENDENTE: prova ou prontidão não confirmada. QUEBRADO exige regressão comprovada, não apenas erro de chamada.</p>
      <p className="cd-account-muted">Feedback com consentimento e busca privada do Bloco de Notas são recursos adicionais, fora das {remotePotential} ferramentas remotas. O catálogo não concede permissões nem executa ferramentas.</p>
    </section>
  </section>;
}