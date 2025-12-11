import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { trpc } from "@/lib/trpc";
import { Loader2 } from "lucide-react";

export default function ValidarAcesso() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [loading, setLoading] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const code = params.get("code") || params.get("token_hash");
  const type = params.get("type");
  const name = params.get("name") || "Usuário";
  const profile = params.get("profile") || "Perfil";

  const verifyEmailMutation = trpc.auth.verifyEmail.useMutation();

  useEffect(() => {
    (async () => {
      if (!code) {
        setLoading(false);
        toast({
          title: "Link inválido",
          description: "Token de confirmação ausente ou inválido.",
          variant: "destructive",
        });
        return;
      }
      try {
        // Troca o code por sessão
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
        if (!data.session) throw new Error("Sessão não criada");
        setSessionReady(true);
      } catch (err: any) {
        console.error(err);
        toast({
          title: "Não foi possível validar",
          description: err?.message ?? "Verifique o link ou solicite novo acesso.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [code, toast]);

  const handleSave = async () => {
    if (!password || password.length < 6) {
      toast({
        title: "Senha muito curta",
        description: "Use ao menos 6 caracteres.",
        variant: "destructive",
      });
      return;
    }
    if (password !== passwordConfirm) {
      toast({
        title: "Senhas diferentes",
        description: "Confirmação não confere.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await verifyEmailMutation.mutateAsync();
      toast({
        title: "Acesso validado",
        description: "Senha definida com sucesso.",
      });
      setLocation("/home");
    } catch (err: any) {
      toast({
        title: "Erro ao salvar",
        description: err?.message ?? "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!sessionReady) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="max-w-md w-full shadow-lg">
          <CardHeader>
            <CardTitle>Validação de acesso</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Não foi possível validar este link. Solicite um novo convite.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 px-4">
      <Card className="w-full max-w-lg shadow-xl">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-slate-900">
            Validar Acesso ao Help Desk Coopedu
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-2">
            Bem-vindo, {name}. Seu perfil é <strong>{profile}</strong>.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Senha</label>
            <Input
              type="password"
              placeholder="Crie sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Confirmar senha</label>
            <Input
              type="password"
              placeholder="Repita a senha"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="mt-1"
            />
          </div>
          <Button className="w-full" onClick={handleSave} disabled={submitting}>
            {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Salvar e acessar
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}



