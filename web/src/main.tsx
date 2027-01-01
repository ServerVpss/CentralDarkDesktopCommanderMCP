import React from "react";
import { createRoot } from "react-dom/client";
import Auth from "./routes/auth";
import Account from "./routes/account";
import Landing from "./routes/landing";
import Consent from "./routes/mcp-autorizar";
import HeadlessConsent from "./routes/mcp-autorizar-headless";
import Callback from "./routes/auth.callback";
import Reset from "./routes/reset-password";
import { configReady, supabase } from "./integrations/supabase/client";
import "./styles.css";
import { installBuildLiveReload } from "./lib/live-reload";
function Home() {
  const [signedIn, setSignedIn] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({data})=>{if(active)setSignedIn(Boolean(data.session));}).catch(()=>{});
    const {data} = supabase.auth.onAuthStateChange((_, session)=>setSignedIn(Boolean(session)));
    return ()=>{ active=false; data.subscription.unsubscribe(); };
  },[]);
  React.useEffect(() => { if (signedIn && window.location.hash === "#conectar") window.location.replace("/conta"); }, [signedIn]);
  return <Landing signedIn={signedIn} onSignOut={async()=>{const {error}=await supabase.auth.signOut({scope:"local"});return !error;}} />;
}
function App() {
  if (!configReady()) return <main className="grid min-h-dvh place-items-center px-4"><section className="panel-gold max-w-md p-7" role="alert"><h1 className="text-xl font-semibold text-gold">CentralDark · MCP</h1><p className="mt-3">Publicação em preparação. A autenticação ainda não foi configurada neste ambiente.</p></section></main>;
  switch(window.location.pathname) {
    case "/conta": return <Account />;
    case "/auth": return <Auth />;
    case "/auth/callback": return <Callback />;
    case "/reset-password": return <Reset />;
    case "/mcp-autorizar": return new URLSearchParams(window.location.search).has("headless_pair") ? <HeadlessConsent /> : <Consent />;
    case "/": return <Home />;
    default: return <main className="grid min-h-dvh place-items-center"><a className="text-gold" href="/">Página não encontrada. Voltar.</a></main>;
  }
}
createRoot(document.getElementById("root")!).render(<App />);
installBuildLiveReload();
