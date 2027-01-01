import { finishAuth } from "@/lib/return-to";
import { useEffect, useState } from "react";
import { AuthBrand } from "@/components/auth-brand";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";



export default function Redefinir() {
  const [senha, setSenha] = useState("");
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "PASSWORD_RECOVERY") setPronto(true);
    });
    async function prepararRecuperacao() {
      const codigo = new URLSearchParams(window.location.search).get("code");
      if (codigo) {
        const { error } = await supabase.auth.exchangeCodeForSession(codigo);
        if (error) {
          if (ativo) setErro("O link de recuperação expirou ou já foi utilizado.");
          return;
        }
      }
      const { data: sessao } = await supabase.auth.getSession();
      if (ativo && (sessao.session || window.location.hash.includes("type=recovery"))) {
        setPronto(true);
      }
    }
    void prepararRecuperacao();
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) {
      setErro(error.message);
      return;
    }
    finishAuth();
  }

  return (
    <main className="cd-auth-shell">
      <section className="cd-auth-card">
        <AuthBrand/>
        <h1 className="mt-4 text-center text-2xl font-semibold">Nova senha</h1>
        {!pronto ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Abra esta página pelo link enviado ao seu e-mail.
          </p>
        ) : (
          <form onSubmit={salvar} className="mt-6 space-y-4">
            <Input
              type="password" name="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Nova senha"
              aria-label="Nova senha"
            />
            {erro ? (
              <p role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            ) : null}
            <Button type="submit" className="w-full">
              Salvar nova senha
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}
