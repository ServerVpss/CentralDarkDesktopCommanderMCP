// #OBSERVACOES# Owner: Commander Web; doc_ref: ../README.md.
// VISUAL_ONLY for devices, usage and billing until the account-scoped backend is wired.
// #OBSERVACOES# Commander Web, 2026-12-18: menu admin reuses user_roles and read-only provider bridge. DEV candidate; no new identity or deployment.
// Reuse the existing account session, eye and visual tokens; no additional login or token store.
import React from "react";
import { CommanderOverview } from "@/components/commander-overview";
import type { User } from "@supabase/supabase-js";
import { Activity, ArrowLeft, ArrowUpRight, BarChart3, Check, ChevronDown, CircleHelp, Copy, CreditCard, KeyRound, LogOut, Monitor, Moon, Plus, RefreshCw, Settings, ShieldCheck, Sun, Users, Wrench, History } from "lucide-react";
import { CentralDarkEyeFrame } from "@/components/centraldark-eye";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { accountDevicePresence } from "@/lib/account-device-presence";
import { activeAccountApplications, type AccountApplication } from "@/lib/account-app-revoke";
import { createUsageLoader, emptyUsageState, USAGE_PATH, type UsageState } from "@/lib/account-usage";
import { SidebarUsage, UsageView, SimulationAdmin, SimulationHistory, CommercialSettings } from "@/components/account-usage";
import { CommanderAdminConsole, type CommanderAdminApi } from "@/components/commander-admin-console";
import { readAccountPlan, formatPrice, formatLimit } from "@/components/commander-admin-console-model";

const ENDPOINT = "https://mcp.centralldark.com/api/mcp";
const items = [
  { id: "visao-geral", label: "Visão geral", icon: Activity },
  { id: "dispositivos", label: "Dispositivos", icon: Monitor },
  { id: "uso", label: "Uso", icon: BarChart3 },
  { id: "planos", label: "Planos e cobrança", icon: CreditCard },
  { id: "configuracoes", label: "Configurações", icon: Settings },
  { id: "ajuda", label: "Central de ajuda", icon: CircleHelp },
] as const;
type Section = typeof items[number]["id"] | "administracao";
type Appearance = "dark" | "light";
const sectionTitles: Record<Section, [string, string]> = {
  "visao-geral": ["Visão geral", "O circuito do Commander, suas capacidades e os dispositivos da sua conta."],
  administracao: ["Administração", "Gerencie as capacidades e integrações do MCP CentralDark."],
  dispositivos: ["Dispositivos", "Gerencie os computadores que seus agentes de IA podem acessar pelo MCP CentralDark."],
  uso: ["Uso", "Acompanhe as chamadas de ferramentas da sua conta."],
  planos: ["Planos e cobrança", "Gerencie seu plano, os limites de uso e a cobrança da sua conta."],
  configuracoes: ["Configurações", "Conta, segurança e aparência."],
  ajuda: ["Central de ajuda", "Encontre respostas sobre sua conta, dispositivos e conexão MCP."],
};
function currentSection(): Section {
  const value = window.location.hash.slice(1);
  return value === "administracao" || items.some((item) => item.id === value) ? value as Section : "visao-geral";
}
function readAppearance(): Appearance {
  try { return localStorage.getItem("centraldark.commander.account.appearance") === "light" ? "light" : "dark"; }
  catch { return "dark"; }
}
function Card({children, className = ""}: {children: React.ReactNode; className?: string}) {
  return <section className={"cd-account-card " + className}>{children}</section>;
}
function AccountButton({children, onClick, disabled, primary = false, className = ""}: {children: React.ReactNode; onClick?: () => void; disabled?: boolean; primary?: boolean; className?: string}) {
  return <Button type="button" variant={primary ? "default" : "outline"} disabled={disabled} onClick={onClick} className={"cd-account-btn " + (primary ? "cd-account-btn-primary" : "cd-account-btn-outline") + " " + className}>{children}</Button>;
}
function Endpoint() {
  const [copied, setCopied] = React.useState(false);
  return <div className="cd-account-endpoint"><code>{ENDPOINT}</code><AccountButton onClick={() => {
    void navigator.clipboard?.writeText(ENDPOINT).then(() => setCopied(true)).catch(() => setCopied(false));
  }}>{copied ? <Check/> : <Copy/>}{copied ? "Copiado" : "Copiar"}</AccountButton></div>;
}

type AccountDevice = { device_id: string; device_name: string; surface: string; last_heartbeat: string | null; paired_at: string; status: "online" | "offline" | "unknown" };
function gatewayError(error: unknown): string {
  return error instanceof Error && /^(?:HTTP_[1-5][0-9]{2}|AUTH_REQUIRED|INVALID_RESPONSE|TIMEOUT|NETWORK_ERROR)$/.test(error.message) ? error.message : "UNKNOWN";
}
async function accountGateway(userId: string, path: string, body?: object, signal?: AbortSignal) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token || data.session.user.id !== userId) throw new Error("AUTH_REQUIRED");
  let response: Response;
  try {
    response = await fetch("https://mcp.centralldark.com" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: "Bearer " + data.session.access_token, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000), cache: "no-store", redirect: "error",
    });
  } catch (cause) {
    throw new Error(cause instanceof Error && ["TimeoutError", "AbortError"].includes(cause.name) ? "TIMEOUT" : "NETWORK_ERROR");
  }
  if (!response.ok) throw new Error("HTTP_" + response.status);
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("INVALID_RESPONSE");
  const payload = await response.json().catch(() => null);
  if (payload?.ok !== true) throw new Error("INVALID_RESPONSE");
  return payload;
}
function ApplicationAccess({user}: {user: User}) {
  const [apps,setApps]=React.useState<AccountApplication[]|null>(null);
  const [busy,setBusy]=React.useState(false);
  const [notice,setNotice]=React.useState("");
  const generation=React.useRef(0);
  const inFlight=React.useRef(false);
  const refresh=React.useCallback(async()=>{
    const current=++generation.current;
    setBusy(true);setNotice("");
    try {
      const result=await accountGateway(user.id,"/device/account/authorizations");
      const rows=activeAccountApplications(result.authorizations);
      if(current===generation.current)setApps(rows);
    } catch(error) {
      if(current===generation.current){setApps(null);setNotice("Autorizações não confirmadas: "+gatewayError(error));}
    } finally {if(current===generation.current)setBusy(false);}
  },[user.id]);
  React.useEffect(()=>{void refresh();return()=>{++generation.current;};},[refresh]);
  const revoke=async(app:AccountApplication)=>{
    if(busy || inFlight.current || !window.confirm(`Revogar ${app.client_id} em ${app.device_name}? Outros aplicativos e o vínculo do dispositivo serão preservados. Uma chamada já iniciada pode terminar.`))return;
    inFlight.current=true;setBusy(true);setNotice("");
    const current=++generation.current;
    try {
      const response=await accountGateway(user.id,"/device/account/applications/revoke",{device_id:app.device_id,client_id:app.client_id});
      if(!Number.isSafeInteger(response.revoked_count)||response.revoked_count<0)throw new Error("INVALID_RESPONSE");
      if(current===generation.current) await refresh();
    } catch(error) {
      if(current===generation.current){setApps(null);setNotice("Revogação não confirmada: "+gatewayError(error)+". Atualize antes de repetir.");setBusy(false);}
    } finally {inFlight.current=false;}
  };
  return <Card className="cd-account-device-panel"><div className="cd-account-device-heading"><h2>Acessos por aplicativo</h2><AccountButton disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Atualizar</AccountButton></div>
    <p className="cd-account-muted">Revogue um aplicativo em um dispositivo sem remover o vínculo ou alterar outros aplicativos.</p>
    {notice&&<p role="status">{notice}</p>}
    {apps===null?<p role="status">{busy?"Consultando autorizações…":"Estado das autorizações desconhecido."}</p>:apps.length===0?<p>Nenhuma autorização ativa registrada.</p>:apps.map(app=><div className="cd-account-device-row" key={JSON.stringify([app.client_id,app.device_id])}>
      <div className="cd-account-device-identity"><strong>{app.client_id}</strong><p>{app.device_name}</p></div>
      <AccountButton className="cd-account-device-danger" disabled={busy} onClick={()=>void revoke(app)}>Revogar aplicativo</AccountButton>
    </div>)}
  </Card>;
}
function Devices({ user }: { user: User }) {
  const [adding, setAdding] = React.useState(false);
  const [devices, setDevices] = React.useState<AccountDevice[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [notice, setNotice] = React.useState("");
  const generation = React.useRef(0);
  const [pendingRevoke, setPendingRevoke] = React.useState<{ownerId:string; deviceId?:string; label:string; ids:string[]}|null>(null);
  const revokeDialog = React.useRef<HTMLDialogElement>(null);
  const cancelRevokeButton = React.useRef<HTMLButtonElement>(null);
  const devicesHeading = React.useRef<HTMLHeadingElement>(null);
  const revokeInFlight = React.useRef(false);
  const refresh = React.useCallback(async (successNotice = "") => {
    const id = ++generation.current;
    setBusy(true); setRefreshing(true); setNotice("");
    try {
      const data = await accountGateway(user.id, "/device/account/devices");
      if (!Array.isArray(data.devices) || !data.devices.every((d: AccountDevice) =>
        typeof d?.device_id === "string" && typeof d.device_name === "string" &&
        ["online", "offline", "unknown"].includes(d.status))) throw new Error("INVALID_RESPONSE");
      if (id === generation.current) { setDevices(data.devices); setNotice(successNotice); }
    } catch (error) {
      if (id === generation.current) { setDevices(null); setNotice("Dispositivos: " + gatewayError(error)); }
    } finally { if (id === generation.current) { setRefreshing(false); setBusy(false); } }
  }, [user.id]);
  React.useEffect(() => { void refresh(); return () => { ++generation.current; }; }, [refresh]);
  const presence = devices === null ? null : accountDevicePresence(devices);
  const closeRevoke = () => {
    setPendingRevoke(null);
    if (revokeDialog.current?.open) revokeDialog.current.close();
  };
  React.useEffect(() => {
    if (!pendingRevoke) return;
    const dialog = revokeDialog.current;
    if (dialog && !dialog.open) { dialog.showModal(); cancelRevokeButton.current?.focus(); }
  }, [pendingRevoke]);
  const requestRevoke = (device?: AccountDevice) => {
    if (busy || revokeInFlight.current || !presence?.devices.length) return;
    setPendingRevoke({ownerId:user.id, deviceId:device?.device_id, label:device?presence.labelFor(device):"", ids:presence.devices.map(item=>item.device_id).sort()});
  };
  const confirmRevoke = async () => {
    if (busy || revokeInFlight.current || !pendingRevoke) return;
    const target = pendingRevoke;
    const currentIds = presence?.devices.map(item=>item.device_id).sort() ?? [];
    if(target.ownerId!==user.id || !currentIds.length || (target.deviceId ? !currentIds.includes(target.deviceId) : JSON.stringify(currentIds)!==JSON.stringify(target.ids))) {
      closeRevoke(); setNotice("Lista de vínculos alterada. Atualize antes de confirmar."); return;
    }
    revokeInFlight.current=true; closeRevoke(); setBusy(true); setNotice("");
    const id = ++generation.current;
    try {
      await accountGateway(user.id, "/device/account/devices/revoke", target.deviceId ? { device_id: target.deviceId } : { all: true });
      if (id === generation.current) { await refresh(target.deviceId?"Acesso revogado e registro removido.":"Acesso revogado e registros removidos."); devicesHeading.current?.focus(); }
    } catch (error) {
      if (id === generation.current) { setDevices(null); setNotice("Revogação não confirmada: " + gatewayError(error) + ". Atualize antes de repetir."); setBusy(false); }
    } finally { revokeInFlight.current=false; }
  };
  return <>
    <div className="cd-account-device-add"><AccountButton primary onClick={() => setAdding(v => !v)}><Plus/> Adicionar dispositivo</AccountButton></div>
      {adding && <div className="cd-account-instructions" role="region" aria-label="Adicionar dispositivo">
        <h3>Conectar um dispositivo</h3>
        <ol><li>Abra o Segredo GSM Server — Agente Remoto no computador.</li><li>Entre com a sua conta CentralDark.</li><li>Inicie o pareamento e confirme a solicitação apresentada pelo cliente.</li></ol>
        <p>Para reconectar, inicie um novo pareamento no dispositivo. O registro anterior não será revogado automaticamente. O pareamento não substitui a autorização de execução remota.</p>
        <AccountButton onClick={() => setAdding(false)}>Fechar</AccountButton>
      </div>}
    <Card className="cd-account-device-panel">
      <div className="cd-account-device-heading"><h2 ref={devicesHeading} tabIndex={-1}>Seus dispositivos</h2><div className="cd-account-device-controls"><AccountButton className="cd-account-device-refresh" disabled={busy} onClick={() => void refresh()}><RefreshCw size={15} data-refreshing={refreshing} aria-hidden="true"/> Atualizar</AccountButton><AccountButton className="cd-account-device-danger" disabled={busy || !devices?.length} onClick={() => requestRevoke()}>Revogar todos</AccountButton></div></div>
      {notice && <p role="status" className="cd-account-muted">{notice}</p>}
      {presence && <p role="status" className="cd-account-device-summary">{refreshing && "Atualizando… Últimos dados verificados · "}Vínculos: {presence.total} · Online: {presence.online} · Offline: {presence.offline} · Desconhecidos: {presence.unknown}</p>}
      {devices === null ? <p className="cd-account-muted">{busy ? "Consultando servidor…" : "Estado desconhecido (UNKNOWN). Nenhum dispositivo foi presumido offline."}</p>
      : devices.length === 0 ? <div className="cd-account-empty"><Monitor size={27}/><h3>Nenhum dispositivo vinculado</h3><p>Adicione um dispositivo para começar.</p></div>
      : presence!.devices.map(device => <div className="cd-account-device-row" key={device.device_id}>
        <div className="cd-account-device-identity"><span className="cd-account-device-name" data-status={device.status}><span className="cd-account-status-dot" aria-hidden="true"/><strong>{presence!.labelFor(device)}</strong></span><p className="cd-account-muted">{device.last_heartbeat && Number.isFinite(Date.parse(device.last_heartbeat)) ? <span className="cd-text-shimmer">{"Última conexão: " + new Date(device.last_heartbeat).toLocaleString("pt-BR")}</span> : "Última conexão não comprovada"}</p></div>
        <div className="cd-account-device-actions"><span data-status={device.status} className="cd-account-device-status">{device.status === "online" ? "Online" : device.status === "offline" ? "Offline" : "Desconhecido"}</span>
        {device.status !== "online" && <AccountButton disabled={busy} onClick={() => setAdding(true)}>Reconectar</AccountButton>}
        <AccountButton className="cd-account-device-danger" disabled={busy} onClick={() => requestRevoke(device)}>{device.status === "online" ? "Revogar" : "Remover vínculo"}</AccountButton></div>
      </div>)}
    </Card>
    <dialog ref={revokeDialog} data-centraldark-pending-action={busy?"true":undefined} className="cd-account-dialog cd-account-card" aria-labelledby="cd-revoke-title" aria-describedby="cd-revoke-description" onCancel={event=>{event.preventDefault();closeRevoke();}} onClose={()=>setPendingRevoke(null)}>
      {pendingRevoke&&<>
        <div className="cd-account-dialog-symbol" aria-hidden="true"><ShieldCheck size={24}/></div>
        <h2 id="cd-revoke-title">{pendingRevoke.deviceId?"Revogar acesso?":"Revogar todos os vínculos?"}</h2>
        <p id="cd-revoke-description">{pendingRevoke.deviceId?<>O acesso remoto de <strong className="break-all">{pendingRevoke.label}</strong> será revogado e o registro removido. Para reconectar, será necessário um novo pareamento.</>:<>O acesso remoto de <strong>{pendingRevoke.ids.length} {pendingRevoke.ids.length===1?"dispositivo":"dispositivos"}</strong> será revogado e os registros removidos. Cada dispositivo precisará de um novo pareamento.</>}</p>
        <div className="cd-account-dialog-actions"><Button ref={cancelRevokeButton} type="button" variant="outline" className="cd-account-btn cd-account-btn-outline" onClick={closeRevoke}>Cancelar</Button><Button type="button" variant="destructive" className="cd-account-btn" disabled={busy} onClick={()=>void confirmRevoke()}>{pendingRevoke.deviceId?"Revogar e remover":"Revogar todos"}</Button></div>
      </>}
    </dialog>
    <ApplicationAccess user={user}/>
    <Card className="cd-account-integrations"><div className="cd-account-card-heading"><div><h2>Onde você usa</h2><p>Conecte seus clientes ao mesmo endpoint MCP CentralDark.</p></div></div>
      {[
        ["ChatGPT","openai","Conecte o MCP CentralDark no ChatGPT."],
        ["Hermes","hermesagent","Configure o MCP CentralDark no Gateway do Hermes."],
        ["Claude","claude-color","Use o endpoint no conector MCP do Claude."],
        ["Codex","codex-color","Configure o servidor MCP no Codex."],
        ["Gemini","gemini-color","Use a configuração de conector MCP, quando disponível no cliente."],
        ["Lovable","lovable-color","Use o endpoint CentralDark em um conector MCP compatível."],
        ["Muse","muse-color","Use o endpoint CentralDark em um conector MCP compatível."],
        ["Qualquer cliente MCP","mcp","Use clientes compatíveis com MCP remoto e autorização OAuth."],
      ].map(([name, icon, desc]) => <details className="cd-account-client" key={name} data-brand={icon}><summary><span className="cd-account-client-icon"><img src={"/icons/clients/"+icon+".svg"} className={icon.endsWith("-color") ? "cd-account-brand-color" : "cd-account-brand-mono"} alt="" aria-hidden="true" width="25" height="25" /></span><span className="cd-account-client-text"><strong>{name}</strong><small>{desc}</small></span><span className="cd-account-client-action">Configurar <ChevronDown size={15} aria-hidden="true"/></span></summary><div className="cd-account-client-details"><p>Use o endereço abaixo e conclua a autorização no cliente. A conexão depende das permissões da sua conta.</p><Endpoint/></div></details>)}
    </Card>
  </>;
}
function Billing({user}:{user:User}) {
  const [snapshot,setSnapshot]=React.useState<ReturnType<typeof readAccountPlan>|null>(null);
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState(false);
  const generation=React.useRef(0),active=React.useRef<AbortController|null>(null);
  const refresh=React.useCallback(async()=>{
    if(active.current)return;
    const epoch=++generation.current,controller=new AbortController();active.current=controller;
    setLoading(true);setError(false);
    try{
      const data=readAccountPlan(await accountGateway(user.id,"/device/account/plan",undefined,controller.signal),user.id);
      if(epoch===generation.current)setSnapshot(data);
    }catch{if(epoch===generation.current){setSnapshot(null);setError(true);}}
    finally{if(active.current===controller)active.current=null;if(epoch===generation.current)setLoading(false);}
  },[user.id]);
  React.useEffect(()=>{void refresh();return()=>{++generation.current;active.current?.abort();active.current=null;};},[refresh]);
  const plan=snapshot?.plan??null;
  const renewal=plan?({month:"Mensal",year:"Anual",lifetime:"Vitalícia",none:"Não definida"}[plan.renewal]):"—";
  const limit=snapshot?.limit_mode==="unlimited"?"Ilimitado":snapshot?.limit_mode==="limited"&&plan?formatLimit(plan):"Não confirmado";
  return <>
    <Card><div className="cd-account-card-heading"><div><h2>Plano da conta</h2><p>Dados comerciais informados pelo servidor.</p></div><AccountButton disabled={loading} onClick={()=>void refresh()}><RefreshCw size={15}/> {loading?"Consultando":"Atualizar"}</AccountButton></div>
      {error?<p role="status" className="cd-account-muted">Plano não confirmado (UNKNOWN). Atualize para consultar.</p>:loading&&!snapshot?<p role="status" className="cd-account-muted">Consultando plano…</p>:snapshot&&<>
        {loading&&<p role="status" className="cd-account-muted">Atualizando… último registro confirmado.</p>}
        <h3>{plan?.name??"Sem plano confirmado"}</h3>
        <p className="cd-account-muted">Acesso mensal informado: <strong>{limit}</strong>.</p>
        {plan&&<><div className="cd-account-number">{formatPrice(plan)}</div><p className="cd-account-muted">Preço de referência registrado · {renewal}</p>
          <dl className="cd-account-metering-values"><div><dt>Disponibilidade do plano</dt><dd>{plan.active?"Ativo":"Inativo"}</dd></div><div><dt>Limite de referência</dt><dd>{formatLimit(plan)}</dd></div><div><dt>Ferramentas previstas</dt><dd>{plan.tool_names.length}</dd></div></dl>
          {plan.description&&<p>{plan.description}</p>}
        </>}
      </>}
    </Card>
    <Card><h2>Planos e cobrança</h2><p className="cd-account-muted">Os valores e limites aqui informados são registros comerciais. Nenhuma contratação, cobrança ou aplicação automática de limite é realizada neste painel. A execução continua sujeita às autorizações existentes.</p></Card>
  </>;
}
function Preferences({user, appearance, setAppearance, onSignOut, busy}: {user: User; appearance: Appearance; setAppearance: (value: Appearance) => void; onSignOut: () => void; busy: boolean}) {
  const provider = user.app_metadata?.provider;
  const providerLabel = provider === "google" ? "Conectado com Google" : provider === "email" ? "Conectado com e-mail" : "Sessão da conta CentralDark";
  return <>
    <Card><div className="cd-account-card-heading"><div><h2>Perfil</h2><p><span className="cd-text-shimmer">Dados da sua sessão atual.</span></p></div></div><div className="cd-account-profile"><span className="cd-account-avatar">{(user.email || "CD").slice(0,2).toUpperCase()}</span><div><strong>{user.email || "Conta CentralDark"}</strong><p><span className="cd-text-shimmer">{providerLabel}</span></p></div><AccountButton disabled={busy} onClick={onSignOut}><LogOut/> Sair da conta</AccountButton></div></Card>
    <Card><div className="cd-account-card-heading"><div><h2>Alterar senha</h2><p><span className="cd-text-shimmer">Atualize a senha utilizada para entrar.</span></p></div><Button asChild variant="outline" className="cd-account-btn cd-account-btn-outline"><a href="/reset-password"><KeyRound/> Alterar senha</a></Button></div></Card>
    <Card><div className="cd-account-card-heading"><div><h2>Aparência</h2><p><span className="cd-text-shimmer">Escolha a aparência do painel da sua conta.</span></p></div><div className="cd-account-switch" role="group" aria-label="Aparência"><button type="button" aria-pressed={appearance==="dark"} onClick={()=>setAppearance("dark")}><Moon size={16}/> Escuro</button><button type="button" aria-pressed={appearance==="light"} onClick={()=>setAppearance("light")}><Sun size={16}/> Claro</button></div></div></Card>
  </>;
}
function Help() {
  return <Card><h2>Perguntas frequentes</h2>{[
    ["Como adicionar um dispositivo?","Abra o Agente Remoto, entre com sua conta CentralDark e confirme a solicitação de pareamento apresentada pelo aplicativo."],
    ["Como conectar meus agentes de IA?","Configure o cliente MCP com o endpoint CentralDark e conclua a autorização quando solicitada."],
    ["O pareamento já permite executar ferramentas?","Não necessariamente. O servidor precisa autorizar o cliente, o dispositivo e a operação solicitada."],
    ["Como acesso minha conta?","Use o login CentralDark existente. Em Configurações, você pode consultar o perfil, alterar a senha e sair."],
  ].map(([q,a])=><details className="cd-account-faq" key={q}><summary>{q}<ChevronDown size={16}/></summary><p>{a}</p></details>)}<div className="cd-account-help-endpoint"><h3>Endpoint MCP</h3><Endpoint/></div></Card>;
}

type ProviderCapability = { provider: string; capability: string; status: string };
type ProviderFields = Record<string, Record<string, "CONFIGURED" | "MISSING">>;

type AdminArea="overview"|"plans"|"metering"|"users"|"tools"|"audit"|"commercial";
const adminAreas=[
  {id:"plans",label:"Planos e preços",description:"Criar, editar e ativar ou desativar planos.",icon:CreditCard},
  {id:"metering",label:"Consumo e limites",description:"Chamadas comparáveis e valor de referência.",icon:BarChart3},
  {id:"users",label:"Usuários e assinaturas",description:"Vínculos comerciais por conta.",icon:Users},
  {id:"tools",label:"Ferramentas MCP",description:"Catálogo e disponibilidade prevista por plano.",icon:Wrench},
  {id:"audit",label:"Auditoria",description:"Histórico de alterações administrativas.",icon:History},
  {id:"commercial",label:"Configurações comerciais",description:"Moeda, renovação e referência registrada.",icon:Settings},
] as const;
function Administration({ user, usage, onUsageSaved }: { user: User; usage:UsageState; onUsageSaved:()=>void }) {
  const [adminArea,setAdminArea]=React.useState<AdminArea>("overview");
  const [moduleBlocked,setModuleBlocked]=React.useState(false);
  const [meteringBlocked,setMeteringBlocked]=React.useState(false);
  const areaRef=React.useRef<HTMLElement>(null);
  const navigationBlocked=moduleBlocked||meteringBlocked;
  const adminApi=React.useMemo<CommanderAdminApi>(()=>({
    catalog:()=>accountGateway(user.id,"/admin/commander/plans"),
    assignments:(after_user_id,limit)=>accountGateway(user.id,"/admin/commander/assignments",{after_user_id,limit}),
    savePlan:request=>accountGateway(user.id,"/admin/commander/plans/save",request),
    saveAssignment:request=>accountGateway(user.id,"/admin/commander/assignments/save",request),
    history:(target,before_revision,limit)=>accountGateway(user.id,"/admin/commander/history",{...target,before_revision,limit}),
  }),[user.id]);
  const moduleSection=adminArea==="plans"||adminArea==="users"||adminArea==="tools"||adminArea==="audit"?adminArea:null;
  const selectArea=(area:AdminArea)=>{if(navigationBlocked)return;setAdminArea(area);if(area!=="overview")window.requestAnimationFrame(()=>areaRef.current?.focus());};
  const [catalog, setCatalog] = React.useState<ProviderCapability[] | null>(null);
  const [fields, setFields] = React.useState<ProviderFields | null>(null);
  const [provider, setProvider] = React.useState("contabo");
  const [loading, setLoading] = React.useState(true);
  const [notice, setNotice] = React.useState("");
  const generation = React.useRef(0);
  const refresh = React.useCallback(async () => {
    const id = ++generation.current;
    setLoading(true); setNotice(""); setCatalog(null); setFields(null);
    try {
      const read = (tool: "provider_capabilities" | "provider_credentials_status") =>
        accountGateway(user.id, "/admin/provider/read", { tool, input: {} });
      const [capabilities, credentials] = await Promise.allSettled([read("provider_capabilities"), read("provider_credentials_status")]);
      if (id !== generation.current) return;
      if (capabilities.status === "fulfilled" && Array.isArray(capabilities.value.capabilities)) {
        setCatalog(capabilities.value.capabilities.filter((item: ProviderCapability) =>
          item && typeof item.provider === "string" && typeof item.capability === "string" && typeof item.status === "string"));
      }
      if (credentials.status === "fulfilled" && credentials.value.credentials && typeof credentials.value.credentials === "object") {
        const clean: ProviderFields = Object.create(null);
        for (const [name, row] of Object.entries(credentials.value.credentials)) {
          if (!row || typeof row !== "object" || Array.isArray(row)) continue;
          const entries = Object.entries(row).filter(([, value]) => value === "CONFIGURED" || value === "MISSING");
          clean[name] = Object.fromEntries(entries) as ProviderFields[string];
        }
        setFields(clean);
      }
      const errors: string[] = [];
      if (capabilities.status === "rejected") errors.push("Capacidades: " + gatewayError(capabilities.reason));
      else if (!Array.isArray(capabilities.value.capabilities)) errors.push("Capacidades: INVALID_RESPONSE");
      if (credentials.status === "rejected") errors.push("Credenciais: " + gatewayError(credentials.reason));
      else if (!credentials.value.credentials || typeof credentials.value.credentials !== "object") errors.push("Credenciais: INVALID_RESPONSE");
      setNotice(errors.join(" · "));
    } catch (error) {
      if (id === generation.current) setNotice("Gateway: " + gatewayError(error));
    } finally {
      if (id === generation.current) setLoading(false);
    }
  }, [user.id]);
  React.useEffect(() => { void refresh(); return () => { ++generation.current; }; }, [refresh]);
  const providers = Array.from(new Set(["contabo", "cloudflare", ...(catalog || []).map(item => item.provider), ...Object.keys(fields || {})]));
  const rows = Object.entries(fields?.[provider] || {});
  const capabilities = catalog?.filter(item => item.provider === provider);
  return <>
    <Card>
      <div className="cd-account-card-heading"><div><h2>Conta administrativa</h2><p>{user.email || "Conta CentralDark"}</p></div><span className="cd-account-session"><ShieldCheck size={18}/> Administrador</span></div>
      <p className="cd-account-muted">Papel reconhecido na conta. O Gateway confirma a autorização de cada consulta.</p>
    </Card>
    <Card className="cd-account-admin-menu">
      <div className="cd-account-card-heading"><div><h2>Administração do Commander</h2><p>Gerencie os registros comerciais e suas referências.</p></div><ShieldCheck size={22}/></div>
      <div className="cd-account-admin-areas" role="group" aria-label="Áreas administrativas">
        {adminAreas.map(({id,label,description,icon:Icon})=><button key={id} type="button" aria-pressed={adminArea===id} aria-controls="cd-account-admin-area" disabled={navigationBlocked} onClick={()=>selectArea(id)}><span className="cd-account-client-icon" aria-hidden="true"><Icon size={22}/></span><span><strong>{label}</strong><small>{description}</small></span></button>)}
      </div>
      {navigationBlocked&&<p className="cd-account-muted" role="status">Conclua ou cancele a edição atual antes de trocar de área.</p>}
    </Card>
    {adminArea!=="overview"&&<section id="cd-account-admin-area" ref={areaRef} tabIndex={-1} aria-label={adminAreas.find(item=>item.id===adminArea)?.label} className="cd-account-admin-content">
      {moduleSection&&<CommanderAdminConsole ownerId={user.id} adminConfirmed api={adminApi} section={moduleSection} onSectionChange={setAdminArea} onNavigationBlockedChange={setModuleBlocked}/>}
      {adminArea==="metering"&&<SimulationAdmin owner={user.id} accountGateway={accountGateway} onSaved={onUsageSaved} onNavigationBlockedChange={setMeteringBlocked}/>}
      {adminArea==="audit"&&<SimulationHistory owner={user.id} accountGateway={accountGateway}/>}
      {adminArea==="commercial"&&<CommercialSettings state={usage} openReference={()=>selectArea("metering")} openPlans={()=>selectArea("plans")}/>}
    </section>}
    <Card>
      <div className="cd-account-card-heading"><div><h2>Catálogo MCP e provedores</h2><p>Controlador existente · somente leitura.</p></div><AccountButton disabled={loading} onClick={() => void refresh()}><RefreshCw size={16}/> {loading ? "Consultando" : "Atualizar"}</AccountButton></div>
      {notice && <p role="status" className="cd-account-muted">{notice}</p>}
      <div className="cd-account-switch mt-4 flex-wrap" role="group" aria-label="Provedores">{providers.map(name => <button key={name} type="button" aria-pressed={provider === name} onClick={() => setProvider(name)}>{name === "contabo" ? "Contabo" : name === "cloudflare" ? "Cloudflare" : name}</button>)}</div>
      <div className="cd-account-card-heading mt-5"><div><h3>Credenciais</h3><p>{fields === null ? (loading ? "Consultando…" : "Estado desconhecido (UNKNOWN)") : rows.length ? rows.filter(([, value]) => value === "CONFIGURED").length + "/" + rows.length + " configuradas" : "Nenhum campo retornado."}</p></div><KeyRound size={18}/></div>
      {rows.map(([name,value]) => <div key={name} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-3 text-sm"><code className="break-all">{name}</code><span className="cd-account-muted">{value === "CONFIGURED" ? "Configurada" : "Ausente"}</span></div>)}
      <div className="cd-account-card-heading mt-5"><div><h3>Capacidades</h3><p>{capabilities ? capabilities.length + " retornadas pelo Gateway" : loading ? "Consultando…" : "Estado desconhecido (UNKNOWN)"}</p></div></div>
      {capabilities?.map(item => <div key={item.capability} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-3 text-sm"><code className="break-all">{item.capability}</code><span className="cd-account-muted">{item.status}</span></div>)}
    </Card>
    <Card><h2>Usuários, permissões e auditoria</h2><p className="cd-account-muted">A administração global permanece no CentralDark Harness OS. Este portal reutiliza a identidade e o Gateway existentes, sem exibir segredos.</p></Card>
  </>;
}

export default function Account() {
  const [section,setSection] = React.useState<Section>(currentSection);
  const [navOpen,setNavOpen] = React.useState(false);
  const [mobileNav,setMobileNav]=React.useState(()=>typeof window!=="undefined"&&window.matchMedia("(max-width:850px)").matches);
  React.useEffect(()=>{
    const query=window.matchMedia("(max-width:850px)");
    const sync=()=>{setMobileNav(query.matches);if(!query.matches)setNavOpen(false);};
    sync();query.addEventListener("change",sync);
    return ()=>query.removeEventListener("change",sync);
  },[]);
  const sidebar = React.useRef<HTMLElement>(null);
  const menuButton = React.useRef<HTMLButtonElement>(null);
  const [appearance,setAppearance] = React.useState<Appearance>(readAppearance);
  const [user,setUser] = React.useState<User|null>(null);
  const [state,setState] = React.useState<"loading"|"ready"|"signed-out"|"error">("loading");
  const [busy,setBusy] = React.useState(false);
  const [error,setError] = React.useState("");
  const [adminUserId, setAdminUserId] = React.useState<string | null>(null);
  const usageOwner=state==="ready" ? user?.id??null : null;
  const [usageState,setUsageState]=React.useState<UsageState>(emptyUsageState(null));
  const usageLoader=React.useMemo(()=>createUsageLoader(
    (owner,signal)=>accountGateway(owner,USAGE_PATH,undefined,signal),setUsageState),[]);
  React.useEffect(()=>{
    usageLoader.setOwner(usageOwner);
    if(!usageOwner)return;
    void usageLoader.refresh(true);
    const refreshVisible=()=>{if(document.visibilityState==="visible")void usageLoader.refresh();};
    const timer=window.setInterval(refreshVisible,30000);
    document.addEventListener("visibilitychange",refreshVisible);
    window.addEventListener("focus",refreshVisible);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refreshVisible);window.removeEventListener("focus",refreshVisible);usageLoader.invalidate();};
  },[usageOwner,usageLoader]);
  const usage=usageState.owner===usageOwner?usageState:emptyUsageState(usageOwner);
  React.useEffect(() => {
    let active = true;
    setAdminUserId(null);
    if (state === "ready" && user) {
      const id = user.id;
      void (async () => {
        try {
          const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", id).eq("role", "admin").maybeSingle<{ role: string }>();
          if (active && !error && data?.role === "admin") setAdminUserId(id);
        } catch { /* Fail closed when the role cannot be confirmed. */ }
      })();
    }
    return () => { active = false; };
  }, [state, user?.id]);
  const generation = React.useRef(0);
  const sessionOwner = React.useRef<string | null>(null);
  const verify = React.useCallback(async () => {
    const id=++generation.current;
    setState("loading"); setError("");
    try {
      const {data: session,error: sessionError}=await supabase.auth.getSession();
      if(id!==generation.current) return;
      if(sessionError) {sessionOwner.current=null;setUser(null);setState("error");return;}
      if(!session.session) {sessionOwner.current=null;setUser(null);setState("signed-out");return;}
      sessionOwner.current=session.session.user.id;
      const {data,error: authError}=await supabase.auth.getUser();
      if(id!==generation.current) return;
      if(authError || !data.user || data.user.id!==session.session.user.id) {sessionOwner.current=null;setUser(null);setState("error");return;}
      setUser(data.user);setState("ready");
    } catch { if(id===generation.current) {sessionOwner.current=null;setUser(null);setState("error");} }
  },[]);
  React.useEffect(()=>{
    document.documentElement.lang="pt-BR";
    void verify();
    let reverifyTimer: number | undefined;
    const {data}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT" || (event==="INITIAL_SESSION" && !session)){
        window.clearTimeout(reverifyTimer);sessionOwner.current=null;
        ++generation.current;setUser(null);setState("signed-out");
      } else if ((event==="SIGNED_IN" || event==="TOKEN_REFRESHED") && session && sessionOwner.current && session.user.id!==sessionOwner.current) {
        sessionOwner.current=session.user.id;
        ++generation.current;setUser(null);setState("loading");
        window.clearTimeout(reverifyTimer);
        reverifyTimer=window.setTimeout(()=>{reverifyTimer=undefined;void verify();},0);
      }
    });
    return ()=>{++generation.current;window.clearTimeout(reverifyTimer);data.subscription.unsubscribe();};
  },[verify]);
  React.useEffect(()=>{
    const change=()=>{setSection(currentSection());setNavOpen(false);};
    window.addEventListener("hashchange",change);
    return ()=>window.removeEventListener("hashchange",change);
  },[]);
  React.useEffect(()=>{
    if(!navOpen) return;
    const closeOutside=(event:PointerEvent)=>{if(event.target instanceof Node && !sidebar.current?.contains(event.target)) setNavOpen(false);};
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setNavOpen(false);menuButton.current?.focus();}};
    document.addEventListener("pointerdown",closeOutside);
    document.addEventListener("keydown",closeOnEscape);
    return ()=>{document.removeEventListener("pointerdown",closeOutside);document.removeEventListener("keydown",closeOnEscape);};
  },[navOpen]);
  React.useEffect(()=>{try{localStorage.setItem("centraldark.commander.account.appearance",appearance);}catch{}},[appearance]);
  const signOut=async()=>{
    setBusy(true);setError("");
    try{
      const {error: e}=await supabase.auth.signOut({scope:"local"});
      if(e) {setError("Não foi possível sair. Tente novamente.");return;}
      window.location.replace("/");
    }catch{setError("Não foi possível sair. Tente novamente.");}
    finally{setBusy(false);}
  };
  if(state!=="ready" || !user) return <main className="grid min-h-dvh place-items-center px-4"><section className="panel-gold w-full max-w-md p-7"><CentralDarkEyeFrame/><h1 className="mt-5 text-2xl font-semibold">Minha conta</h1><p className="mt-3 text-sm text-muted-foreground">{state==="loading"?"Verificando a sessão da sua conta…":state==="signed-out"?"Entre com sua conta CentralDark para continuar.":"Não foi possível confirmar sua sessão. Tente novamente."}</p><div className="mt-6 flex gap-2">{state!=="loading"&&<Button asChild><a href="/auth">Entrar</a></Button>}{state==="error"&&<AccountButton onClick={()=>void verify()}><RefreshCw/> Tentar novamente</AccountButton>}<Button asChild variant="outline"><a href="/">Voltar ao site</a></Button></div></section></main>;
  const isAdmin = adminUserId === user.id;
  const [title,description] = sectionTitles[section];
  return <div className="cd-account" data-appearance={appearance}>
    <aside className="cd-account-sidebar" ref={sidebar} data-nav-open={navOpen}>
      <a className="cd-account-brand" href="/conta"><CentralDarkEyeFrame/><div><strong>CENTRALDARK</strong><small>Commander MCP</small></div></a>
      <button type="button" className="cd-account-mobile-menu" ref={menuButton} aria-expanded={navOpen} aria-controls="cd-account-navigation" aria-label={navOpen?"Fechar menu":"Abrir menu"} onClick={()=>setNavOpen(v=>!v)}><span className="cd-account-menu-glyph" aria-hidden="true"><span/><span/><span/></span></button>
      <nav aria-label="Minha conta" id="cd-account-navigation" className="cd-account-nav" inert={mobileNav && !navOpen}>{items.map(({id,label,icon:Icon})=><a key={id} href={"/conta#"+id} onClick={()=>setNavOpen(false)} aria-current={id===section?"page":undefined}><Icon size={18}/><span>{label}</span></a>)}{isAdmin && <a href="/conta#administracao" onClick={()=>setNavOpen(false)} aria-current={section === "administracao" ? "page" : undefined}><ShieldCheck size={18}/><span>Administração</span></a>}</nav>
      <div className="cd-account-sidebar-bottom"><SidebarUsage state={usage}/><div className="cd-account-sidebar-profile"><span className="cd-account-avatar">{(user.email||"CD").slice(0,2).toUpperCase()}</span><div><strong title={user.email||"Conta CentralDark"}>{user.email||"Conta CentralDark"}</strong><small><ShieldCheck size={12}/><span className="cd-text-shimmer">Sessão autenticada</span></small></div></div><a className="cd-account-back" href="/"><ArrowLeft size={15}/> Voltar ao site</a></div>
    </aside>
    <div className="cd-account-drawer-backdrop" aria-hidden="true"/>
    <main className="cd-account-main" id="account-main">
      <div className="cd-account-top"><span>Minha conta <span className="cd-account-sep">/</span> {title}</span><span className="cd-account-session"><ShieldCheck size={15}/> Conta autenticada</span></div>
      <div className="cd-account-content"><header className="cd-account-page-heading"><h1>{title}</h1><p>{description}</p></header>
        {error&&<p role="alert" className="text-destructive">{error}</p>}
        {section==="visao-geral"&&<CommanderOverview key={user.id} userId={user.id} accountGateway={accountGateway}/>}{section==="dispositivos"&&<Devices key={user.id} user={user}/> }{section==="uso"&&<UsageView state={usage} onRefresh={()=>void usageLoader.refresh(true)}/>}{section==="planos"&&<Billing key={user.id} user={user}/>}{section==="configuracoes"&&<Preferences user={user} appearance={appearance} setAppearance={setAppearance} onSignOut={()=>void signOut()} busy={busy}/>}
        {section==="ajuda"&&<Help/>}
        {section === "administracao" && (isAdmin ? <Administration key={user.id} user={user} usage={usage} onUsageSaved={()=>void usageLoader.refreshAfterMutation()}/> : <Card><h2>Acesso administrativo não confirmado</h2><p className="cd-account-muted">Somente contas autorizadas podem acessar esta área.</p></Card>)}
      </div>
    </main>
  </div>;
}
