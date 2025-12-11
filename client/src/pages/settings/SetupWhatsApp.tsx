import { useEffect, useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Plug,
  RefreshCw,
  ShieldCheck,
  Phone,
  Globe,
  LockKeyhole,
  Power,
  PowerOff,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type FormState = {
  phoneNumberId: string;
  businessAccountId: string;
  phoneNumber: string;
  appId: string;
  webhookUrl: string;
  accessToken: string;
  verifyToken: string;
  appSecret: string;
};

const statusStyles: Record<
  string,
  { label: string; color: string; icon: typeof CheckCircle2 }
> = {
  connected: { label: "Conectado", color: "bg-green-100 text-green-800", icon: CheckCircle2 },
  disabled: { label: "Desabilitado", color: "bg-gray-100 text-gray-800", icon: AlertCircle },
  not_configured: { label: "Não configurado", color: "bg-orange-100 text-orange-800", icon: AlertCircle },
  disconnected: { label: "Desconectado", color: "bg-red-100 text-red-800", icon: AlertCircle },
  error: { label: "Erro", color: "bg-red-100 text-red-800", icon: AlertCircle },
  qr_ready: { label: "Aguardando QR", color: "bg-yellow-100 text-yellow-800", icon: AlertCircle },
};

function formatDate(value?: string | null) {
  if (!value) return "Nunca";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

export default function SetupWhatsApp() {
  const { data: config, isLoading, refetch } = trpc.whatsapp.getConfig.useQuery();
  const { data: status, refetch: refetchStatus } = trpc.whatsapp.getStatus.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const { data: modeData, refetch: refetchMode } = trpc.whatsapp.getMode.useQuery();
  const qrStatus = status?.qr;
  const cloudStatus = status?.cloud;
  const qrHealth = status?.qrHealth;
  const qrDepsOk = qrHealth?.ok !== false;

  const saveMutation = trpc.whatsapp.saveConfig.useMutation({
    onSuccess: () => {
      toast.success("Configurações salvas com sucesso");
      setForm((prev) => ({ ...prev, accessToken: "", verifyToken: "", appSecret: "" }));
      refetch();
      refetchStatus();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao salvar configurações");
    },
  });

  const testMutation = trpc.whatsapp.testConnection.useMutation({
    onSuccess: (result) => {
      if (result.ok) {
        toast.success("Conexão validada com sucesso");
      } else {
        toast.error(result.error || "Falha ao testar conexão");
      }
      refetchStatus();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao testar conexão");
    },
  });

  const setModeMutation = trpc.whatsapp.setMode.useMutation({
    onSuccess: () => {
      toast.success("Modo atualizado");
      refetchMode();
      refetchStatus();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao alterar modo");
    },
  });

  const initQrMutation = trpc.whatsapp.initializeQr.useMutation({
    onSuccess: () => {
      toast.success("Sessão QR iniciada");
      refetchStatus();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao iniciar QR");
    },
  });

  const disconnectQrMutation = trpc.whatsapp.disconnectQr.useMutation({
    onSuccess: () => {
      toast.success("Sessão QR desconectada");
      refetchStatus();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao desconectar QR");
    },
  });

  const [form, setForm] = useState<FormState>({
    phoneNumberId: "",
    businessAccountId: "",
    phoneNumber: "",
    appId: "",
    webhookUrl: "",
    accessToken: "",
    verifyToken: "",
    appSecret: "",
  });

  useEffect(() => {
    if (!config) return;
    setForm((prev) => ({
      ...prev,
      phoneNumberId: config.phoneNumberId || "",
      businessAccountId: config.businessAccountId || "",
      phoneNumber: config.phoneNumber || "",
      appId: config.appId || "",
      webhookUrl: config.webhookUrl || "",
    }));
  }, [config]);

  const activeMode = modeData?.mode || "cloud_api";
  const currentStatus = useMemo(() => {
    if (activeMode === "qr") {
      return qrStatus?.status || "disconnected";
    }
    return cloudStatus?.status || config?.status || "not_configured";
  }, [activeMode, cloudStatus?.status, config?.status, qrStatus?.status]);
  const statusInfo = statusStyles[currentStatus] || statusStyles["not_configured"];
  const StatusIcon = statusInfo.icon;

  const handleChange = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    if (!form.phoneNumberId.trim()) {
      toast.error("Informe o phone_number_id");
      return;
    }
    saveMutation.mutate({
      phoneNumberId: form.phoneNumberId.trim(),
      businessAccountId: form.businessAccountId.trim() || undefined,
      phoneNumber: form.phoneNumber.trim() || undefined,
      appId: form.appId.trim() || undefined,
      webhookUrl: form.webhookUrl.trim() || undefined,
      accessToken: form.accessToken.trim() || undefined,
      verifyToken: form.verifyToken.trim() || undefined,
      appSecret: form.appSecret.trim() || undefined,
    });
  };

  const handleTestConnection = () => {
    testMutation.mutate();
  };

  const handleSetMode = (mode: "cloud_api" | "qr") => {
    setModeMutation.mutate({ mode });
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <Plug className="h-6 w-6 text-primary" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Setup WhatsApp</h1>
              <p className="text-muted-foreground">
                Configure a integração oficial do WhatsApp Cloud API e valide a conexão
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Badge className={statusInfo.color}>
                <StatusIcon className="mr-1 h-4 w-4" />
                {statusInfo.label}
              </Badge>
              <Button variant="outline" onClick={handleTestConnection} disabled={testMutation.isPending}>
                {testMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Testando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Testar conexão
                  </>
                )}
              </Button>
            </div>
          </div>
          {(activeMode === "qr" ? qrStatus?.lastError : cloudStatus?.lastError) && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro recente</AlertTitle>
              <AlertDescription>
                {activeMode === "qr" ? qrStatus?.lastError : cloudStatus?.lastError}
              </AlertDescription>
            </Alert>
          )}
          {activeMode === "qr" && !qrDepsOk && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Dependência ausente</AlertTitle>
              <AlertDescription className="text-sm">
                {qrHealth?.message ??
                  "Chromium não encontrado. Instale chromium ou defina PUPPETEER_EXECUTABLE_PATH para o binário."}
              </AlertDescription>
            </Alert>
          )}
        </div>

        {/* Seletor de Modo */}
        <Card>
          <CardHeader>
            <CardTitle>Modo de Integração</CardTitle>
            <CardDescription>Escolha qual integração usar (apenas uma ativa por vez).</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              <Button
                variant={activeMode === "cloud_api" ? "default" : "outline"}
                onClick={() => handleSetMode("cloud_api")}
                disabled={setModeMutation.isPending}
              >
                {activeMode === "cloud_api" && <CheckCircle2 className="h-4 w-4 mr-2" />}
                Tipo 1: Cloud API
              </Button>
              <Button
                variant={activeMode === "qr" ? "default" : "outline"}
                onClick={() => handleSetMode("qr")}
                disabled={setModeMutation.isPending}
              >
                {activeMode === "qr" && <CheckCircle2 className="h-4 w-4 mr-2" />}
                Tipo 2: QR Code (WhatsApp Web)
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Tipo 1 usa token oficial (Cloud API). Tipo 2 usa sessão via QR (sujeito a reconexão e dependente de navegador headless).
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Credenciais e IDs</CardTitle>
            <CardDescription>
              Use valores fornecidos pelo Meta Business Manager. Campos de segredo não são exibidos após salvos.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Phone Number ID (phone_number_id)
              </Label>
              <Input
                placeholder="Ex: 123456789012345"
                value={form.phoneNumberId}
                onChange={(e) => handleChange("phoneNumberId", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Business Account ID</Label>
              <Input
                placeholder="Ex: 987654321"
                value={form.businessAccountId}
                onChange={(e) => handleChange("businessAccountId", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Número do WhatsApp (visualização)</Label>
              <Input
                placeholder="Ex: +55 11 99999-9999"
                value={form.phoneNumber}
                onChange={(e) => handleChange("phoneNumber", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>App ID</Label>
              <Input
                placeholder="ID do aplicativo do Meta"
                value={form.appId}
                onChange={(e) => handleChange("appId", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Globe className="h-4 w-4" />
                URL do Webhook
              </Label>
              <Input
                placeholder="https://seu-dominio.com/api/webhooks/whatsapp"
                value={form.webhookUrl}
                onChange={(e) => handleChange("webhookUrl", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" />
                Access Token (permanente)
              </Label>
              <Input
                type="password"
                placeholder={config?.hasAccessToken ? "Token já configurado (não exibido)" : "Cole o token"}
                value={form.accessToken}
                onChange={(e) => handleChange("accessToken", e.target.value)}
              />
              {config?.hasAccessToken && (
                <p className="text-xs text-muted-foreground">
                  Origem: {config.source.accessToken === "env" ? "variável de ambiente" : "salvo de forma segura"}{" "}
                  {config.accessTokenHint ? `(${config.accessTokenHint})` : ""}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" />
                Verify Token (webhook)
              </Label>
              <Input
                type="password"
                placeholder={config?.hasVerifyToken ? "Token já configurado (não exibido)" : "Defina um verify token"}
                value={form.verifyToken}
                onChange={(e) => handleChange("verifyToken", e.target.value)}
              />
              {config?.hasVerifyToken && (
                <p className="text-xs text-muted-foreground">
                  Guardado de forma segura {config.verifyTokenHint ? `(${config.verifyTokenHint})` : ""}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <LockKeyhole className="h-4 w-4" />
                App Secret (validação de assinatura)
              </Label>
              <Input
                type="password"
                placeholder={config?.hasAppSecret ? "App secret configurado" : "Opcional, recomendado"}
                value={form.appSecret}
                onChange={(e) => handleChange("appSecret", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button onClick={handleSave} disabled={saveMutation.isPending || isLoading}>
            {saveMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" />
                Salvar configurações
              </>
            )}
          </Button>
          <Button variant="outline" onClick={handleTestConnection} disabled={testMutation.isPending}>
            {testMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Testando...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Testar conexão
              </>
            )}
          </Button>
        </div>

        {/* Painel QR Code */}
        <Card>
          <CardHeader>
            <CardTitle>Tipo 2 – QR Code (WhatsApp Web)</CardTitle>
            <CardDescription>Gerencie sessão via QR. Ative o modo “QR Code” para usar este tipo.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={statusInfo.color}>
                <StatusIcon className="mr-1 h-4 w-4" />
                {statusInfo.label}
              </Badge>
              {qrStatus?.connectedPhone && (
                <span className="text-sm text-muted-foreground">
                  Número conectado: {qrStatus.connectedPhone}
                </span>
              )}
              {qrStatus?.lastError && (
                <Alert variant="destructive" className="w-full md:w-auto">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Erro</AlertTitle>
                  <AlertDescription className="text-xs">{qrStatus.lastError}</AlertDescription>
                </Alert>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => initQrMutation.mutate()}
                disabled={activeMode !== "qr" || initQrMutation.isPending || !qrDepsOk}
              >
                {initQrMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Inicializando...
                  </>
                ) : (
                  <>
                    <Power className="mr-2 h-4 w-4" />
                    Gerar/Recarregar QR
                  </>
                )}
              </Button>
              <Button
                variant="destructive"
                onClick={() => disconnectQrMutation.mutate()}
                disabled={activeMode !== "qr" || disconnectQrMutation.isPending}
              >
                {disconnectQrMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Desconectando...
                  </>
                ) : (
                  <>
                    <PowerOff className="mr-2 h-4 w-4" />
                    Desconectar sessão
                  </>
                )}
              </Button>
            </div>

            {activeMode === "qr" && qrStatus?.status === "qr_ready" && qrStatus?.qrCode && (
              <div className="flex flex-col items-center gap-2">
                <img
                  src={qrStatus.qrCode}
                  alt="QR Code WhatsApp"
                  className="h-64 w-64 border-4 border-primary rounded-lg p-2"
                />
                <p className="text-sm text-muted-foreground">
                  Escaneie com o WhatsApp do seu celular (Aparelhos Conectados).
                </p>
              </div>
            )}

            {activeMode === "qr" && qrStatus?.status === "connected" && (
              <Alert>
                <CheckCircle2 className="h-4 w-4" />
                <AlertTitle>Sessão conectada</AlertTitle>
                <AlertDescription>
                  WhatsApp Web conectado. Para reautenticar, gere um novo QR ou desconecte a sessão.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status da Integração</CardTitle>
            <CardDescription>Saúde, última sincronização e eventos recentes</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Último teste</p>
              <p className="text-base font-semibold">{formatDate(cloudStatus?.lastTestAt || config?.lastTestAt)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Último webhook</p>
              <p className="text-base font-semibold">{formatDate(cloudStatus?.lastWebhookAt || config?.lastWebhookAt)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Origem das credenciais</p>
              <p className="text-base font-semibold">
                Token: {config?.source.accessToken === "env" ? "ambiente" : config?.source.accessToken === "db" ? "armazenado" : "indefinido"}
              </p>
              <p className="text-sm text-muted-foreground">
                Verify token: {config?.source.verifyToken === "env" ? "ambiente" : config?.source.verifyToken === "db" ? "armazenado" : "indefinido"}
              </p>
            </div>
            {config?.webhookUrl && (
              <div className="md:col-span-3 rounded-lg border p-4 bg-muted/40">
                <p className="text-sm text-muted-foreground">URL configurada no Meta</p>
                <p className="font-mono text-sm break-all">{config.webhookUrl}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Segurança</AlertTitle>
          <AlertDescription>
            A Coopedu, atenta à segurança, realiza a máscara dos tokens, os quais não são retornados pela API após o envio.
          </AlertDescription>
        </Alert>
      </div>
    </Layout>
  );
}

