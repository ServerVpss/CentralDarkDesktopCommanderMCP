import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rememberPairing, safePairingPath } from "@/lib/return-to";
import { Button } from "@/components/ui/button";
import { AuthBrand } from "@/components/auth-brand";
import { ShieldCheck } from "lucide-react";

export default function HeadlessConsent() {
  const path = safePairingPath(window.location.pathname + window.location.search + window.location.hash);
  const pair = path && new URLSearchParams(path.split("?")[1]).get("headless_pair");
  const [device, setDevice] = useState("");
  const [code, setCode] = useState("");
  const [persistent, setPersistent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pair || !path) return;
    const controller = new AbortController();
    async function inspect() {
      try {
        const {data} = await supabase.auth.getSession();
        if (controller.signal.aborted) return;
        if (!data.session && path) {
          rememberPairing(path);
          window.location.replace("/auth");
          return;
        }
        const reply = await fetch("/device/headless/inspect", {
          method:"POST",redirect:"error",cache:"no-store",signal:controller.signal,
          headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session?.access_token},
          body:JSON.stringify({pair_id:pair}),
        });
        const info = await reply.json();
        if (!reply.ok || typeof info.device_name !== "string") throw new Error();
        if (!controller.signal.aborted) setDevice(info.device_name);
      } catch {
        if (!controller.signal.aborted) setError("Não foi possível localizar o dispositivo. Confira se o código ainda está válido.");
      }
    }
    void inspect();
    return () => controller.abort();
  }, [pair, path]);

  async function approve(event: FormEvent) {
    event.preventDefault();
    if (!pair || !device || busy || done || !/^[A-F0-9]{4}-[A-F0-9]{4}$/.test(code)) return;
    setBusy(true);
    setError("");
    try {
      const {data} = await supabase.auth.getSession();
      if (!data.session) throw new Error("Entre novamente na sua conta CentralDark.");
      const reply = await fetch("/device/headless/approve", {
        method:"POST",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},
        body:JSON.stringify({pair_id:pair,user_code:code,binding_mode:persistent?"persistent":"lease"}),
      });
      const result = await reply.json();
      if (!reply.ok || result.ok !== true) {
        throw new Error(result.error === "invalid_user_code" ? "O código não confere com o terminal." :
          "A conta não conseguiu autorizar este dispositivo ou o código expirou.");
      }
      setDone(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Não foi possível autorizar o dispositivo.");
    } finally { setBusy(false); }
  }

  return <main className="cd-auth-shell">
    <section className="cd-auth-card">
      <AuthBrand/>
      <h1 className="text-center text-2xl font-semibold">Autorizar servidor Linux</h1>
      {!pair && <p role="alert">Link de pareamento inválido.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {pair&&!device&&!error&&<p role="status" className="mt-4 text-sm text-muted-foreground">Consultando dispositivo…</p>}
      {done ? <p role="status" className="mt-4 text-center"><ShieldCheck aria-hidden="true" className="mx-auto mb-2 size-8 text-neon-green"/>Autorização confirmada. Volte ao terminal de {device} para acompanhar a conexão.</p> :
        device && <form onSubmit={approve} className="mt-4 grid gap-4">
          <p className="cd-auth-device text-sm">Dispositivo: <strong>{device}</strong></p>
          <label className="grid gap-2">Código exibido no terminal
            <input type="text" name="user_code" className="rounded border border-input bg-background p-2 font-mono tracking-widest" autoComplete="off" spellCheck={false} maxLength={9}
              value={code} onChange={event => setCode(event.target.value.toUpperCase())} required />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={persistent} onChange={event => setPersistent(event.target.checked)} />
            Manter o vínculo após esta sessão
          </label>
          <Button type="submit" disabled={busy || !/^[A-F0-9]{4}-[A-F0-9]{4}$/.test(code)}>{busy?"Autorizando…":"Autorizar dispositivo"}</Button>
        </form>}
    </section>
  </main>;
}
