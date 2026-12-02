import React from "react";
import { createRoot } from "react-dom/client";
import Auth from "./routes/auth";
import Consent from "./routes/mcp-autorizar";
import Callback from "./routes/auth.callback";
import Reset from "./routes/reset-password";
import { configReady, supabase } from "./integrations/supabase/client";
import "./styles.css";
function Home() {
  const [signedIn, setSignedIn] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({data})=>{if(active)setSignedIn(Boolean(data.session));}).catch(()=>{});
    const {data} = supabase.auth.onAuthStateChange((_, session)=>setSignedIn(Boolean(session)));
    return ()=>{ active=false; data.subscription.unsubscribe(); };
  },[]);
  return <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 sm:px-10">
    <header className="flex items-center justify-between gap-4 border-b border-border py-6">
      <a href="/" className="font-mono text-xs tracking-widest text-gold">CENTRALDARK · MCP</a>
      <span className="text-xs text-muted-foreground">CentralDark OS</span>
    </header>
    <section className="flex flex-1 flex-col items-center justify-center gap-10 py-14 sm:py-20">
      <div className="max-w-2xl space-y-5 text-center">
        <p className="font-mono text-xs tracking-widest text-gold">CENTRALDARK COMMANDER</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Conecte seus dispositivos e agentes.</h1>
        <p className="mx-auto max-w-xl text-base leading-relaxed text-muted-foreground">Uma interface CentralDark para autenticar sua conta e autorizar a conexão de clientes MCP e dispositivos compatíveis.</p>
      </div>
      <div className="panel-gold w-full max-w-lg space-y-5 p-6 sm:p-8">
        <h2 className="text-xl font-semibold">Conectar dispositivo</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">Inicie o pareamento pelo cliente CentralDark autorizado e confirme o código exibido no terminal.</p>
        {signedIn ? <><p role="status" className="text-sm">Sessão da conta iniciada. Aguardando solicitação de pareamento.</p><button className="text-gold underline" onClick={()=>void supabase.auth.signOut({scope:"local"}).then(({error})=>{if(error)window.alert("Não foi possível sair.");})}>Sair</button></> : <a className="block rounded-md bg-primary text-primary-foreground px-4 py-3 text-center font-medium" href="/auth">Entrar na CentralDark</a>}
      </div>
      <ol className="grid w-full max-w-3xl gap-5 text-sm sm:grid-cols-3">
        {[
          ["01", "Inicie no cliente", "Abra a conexão no seu aplicativo compatível."],
          ["02", "Entre na sua conta", "Use a autenticação CentralDark existente."],
          ["03", "Autorize a conexão", "Confira o pedido e confirme a autorização."]
        ].map(([number, title, detail]) => <li key={number} className="border-t border-border pt-4"><span className="font-mono text-xs text-gold">{number}</span><h2 className="mt-2 font-medium">{title}</h2><p className="mt-1 leading-relaxed text-muted-foreground">{detail}</p></li>)}
      </ol>
    </section>
    <footer className="border-t border-border py-5 text-center text-xs text-muted-foreground">CentralDark OS · Model Context Protocol</footer>
  </main>;
}
function App() {
  if (!configReady()) return <main className="grid min-h-dvh place-items-center px-4"><section className="panel-gold max-w-md p-7" role="alert"><h1 className="text-xl font-semibold text-gold">CentralDark · MCP</h1><p className="mt-3">Publicação em preparação. A autenticação ainda não foi configurada neste ambiente.</p></section></main>;
  switch(window.location.pathname) {
    case "/auth": return <Auth />;
    case "/auth/callback": return <Callback />;
    case "/reset-password": return <Reset />;
    case "/mcp-autorizar": return <Consent />;
    case "/": return <Home />;
    default: return <main className="grid min-h-dvh place-items-center"><a className="text-gold" href="/">Página não encontrada. Voltar.</a></main>;
  }
}
createRoot(document.getElementById("root")!).render(<App />);
