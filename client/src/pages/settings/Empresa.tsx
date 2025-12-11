import { useEffect, useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Loader2, Briefcase, Building, Image as ImageIcon, FileText, Sparkles, Clock3, CalendarDays, Trash2, Plus, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";

type CooperativaForm = {
  name: string;
  cnpj: string;
  email: string;
  phone: string;
  whatsapp: string;
  street: string;
  addressNumber: string;
  neighborhood: string;
  complement: string;
  city: string;
  state: string;
  zipCode: string;
};

function formatDigits(value: string) {
  return value.replace(/\D+/g, "");
}

function formatCNPJ(value: string) {
  const digits = formatDigits(value).slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function formatPhone(value: string) {
  const digits = formatDigits(value).slice(0, 13);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 8) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatZip(value: string) {
  const digits = formatDigits(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

const weekDays = [
  { label: "Domingo", value: 0 },
  { label: "Segunda-feira", value: 1 },
  { label: "Terça-feira", value: 2 },
  { label: "Quarta-feira", value: 3 },
  { label: "Quinta-feira", value: 4 },
  { label: "Sexta-feira", value: 5 },
  { label: "Sábado", value: 6 },
];

const defaultHours = [
  { weekday: 0, openTime: "09:00", closeTime: "13:00", isClosed: true },
  { weekday: 1, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 2, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 3, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 4, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 5, openTime: "08:00", closeTime: "17:00", isClosed: false },
  { weekday: 6, openTime: "09:00", closeTime: "13:00", isClosed: true },
];

const emptyHoliday = { name: "", date: "", isNational: false, isRecurring: false };

export default function Cooperativa() {
  const utils = trpc.useUtils();
  const { data: cooperativas, isLoading } = trpc.cooperativa.list.useQuery();
  const { data: stats, isLoading: loadingStats } = trpc.cooperativa.stats.useQuery();

  const cooperativa = cooperativas?.[0] ?? null;
  const [selectedContractId, setSelectedContractId] = useState<number | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [hoursForm, setHoursForm] = useState(defaultHours);
  const [holidayForm, setHolidayForm] = useState(emptyHoliday);
  const [editingHolidayId, setEditingHolidayId] = useState<number | null>(null);

  const [form, setForm] = useState<CooperativaForm>({
    name: "",
    cnpj: "",
    email: "",
    phone: "",
    whatsapp: "",
    street: "",
    addressNumber: "",
    neighborhood: "",
    complement: "",
    city: "",
    state: "",
    zipCode: "",
  });

  useEffect(() => {
    if (cooperativa) {
      setForm({
        name: cooperativa.name || "",
        cnpj: cooperativa.cnpj || "",
        email: cooperativa.email || "",
        phone: cooperativa.phone || "",
        whatsapp: cooperativa.whatsapp || "",
        street: cooperativa.street || "",
        addressNumber: cooperativa.addressNumber || "",
        neighborhood: cooperativa.neighborhood || "",
        complement: cooperativa.complement || "",
        city: cooperativa.city || "",
        state: cooperativa.state || "",
        zipCode: cooperativa.zipCode || "",
      });
    }
  }, [cooperativa]);

  useEffect(() => {
    if (!stats?.contracts?.length) return;
    if (selectedContractId === null) {
      setSelectedContractId(stats.contracts[0].contractId);
    }
  }, [stats?.contracts, selectedContractId]);

  const createMutation = trpc.cooperativa.create.useMutation({
    onSuccess: async () => {
      toast.success("Cooperativa criada com sucesso");
      await utils.cooperativa.list.invalidate();
      await utils.cooperativa.stats.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const updateMutation = trpc.cooperativa.update.useMutation({
    onSuccess: async () => {
      toast.success("Cooperativa atualizada com sucesso");
      await utils.cooperativa.list.invalidate();
      await utils.cooperativa.stats.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const uploadLogoMutation = trpc.cooperativa.uploadLogo.useMutation({
    onSuccess: async () => {
      toast.success("Logomarca atualizada");
      await utils.cooperativa.list.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const handleChange = (field: keyof CooperativaForm, value: string) => {
    if (field === "cnpj") {
      setForm((prev) => ({ ...prev, cnpj: formatCNPJ(value) }));
      return;
    }
    if (field === "phone" || field === "whatsapp") {
      setForm((prev) => ({ ...prev, [field]: formatPhone(value) }));
      return;
    }
    if (field === "zipCode") {
      setForm((prev) => ({ ...prev, zipCode: formatZip(value) }));
      return;
    }
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.cnpj) {
      toast.error("Nome e CNPJ são obrigatórios");
      return;
    }

    if (cooperativa?.id) {
      updateMutation.mutate({ id: cooperativa.id, ...form });
    } else {
      createMutation.mutate({ ...form });
    }
  };

  const handleHourChange = (weekday: number, field: "openTime" | "closeTime" | "isClosed", value: string | boolean) => {
    setHoursForm((prev) =>
      prev.map((h) => (h.weekday === weekday ? { ...h, [field]: value } : h))
    );
  };

  const handleSaveHours = () => {
    if (!cooperativa?.id) {
      toast.error("Cadastre a cooperativa antes de salvar horários");
      return;
    }
    saveHours.mutate({
      cooperativaId: cooperativa.id,
      items: hoursForm,
    });
  };

  const handleHolidaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayForm.name || !holidayForm.date) {
      toast.error("Nome e data são obrigatórios");
      return;
    }
    if (editingHolidayId) {
      updateHoliday.mutate({ id: editingHolidayId, ...holidayForm, cooperativaId: cooperativa?.id });
    } else {
      createHoliday.mutate({ ...holidayForm, cooperativaId: cooperativa?.id });
    }
  };

  const startEditHoliday = (holiday: any) => {
    setEditingHolidayId(holiday.id);
    setHolidayForm({
      name: holiday.name || "",
      date: (holiday.date instanceof Date ? holiday.date.toISOString().slice(0, 10) : (holiday.date ?? "")).slice(0, 10),
      isNational: !!holiday.isNational,
      isRecurring: !!holiday.isRecurring,
    });
  };

  const handleLogoUpload = async (file?: File | null) => {
    if (!file) return;
    if (!cooperativa?.id) {
      toast.error("Crie a cooperativa antes de enviar a logomarca.");
      return;
    }
    setLogoUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result?.toString() || "";
      uploadLogoMutation.mutate({
        cooperativaId: cooperativa.id,
        fileBase64: base64,
        fileName: file.name,
        mimeType: file.type || "image/png",
      }, {
        onSettled: () => setLogoUploading(false),
      });
    };
    reader.readAsDataURL(file);
  };

  const selectedContract = useMemo(
    () => stats?.contracts.find((c) => c.contractId === selectedContractId),
    [stats?.contracts, selectedContractId]
  );

  const hoursQuery = trpc.cooperativa.businessHours.list.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (hoursQuery.data?.length) {
      setHoursForm(
        weekDays.map((day) => {
          const found = hoursQuery.data?.find((h: any) => h.weekday === day.value);
          return {
            weekday: day.value,
            openTime: found?.openTime || defaultHours[day.value].openTime,
            closeTime: found?.closeTime || defaultHours[day.value].closeTime,
            isClosed: found?.isClosed ?? defaultHours[day.value].isClosed,
          };
        })
      );
    }
  }, [hoursQuery.data]);

  const saveHours = trpc.cooperativa.businessHours.save.useMutation({
    onSuccess: async () => {
      toast.success("Horários salvos");
      await hoursQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const holidaysQuery = trpc.cooperativa.holidays.list.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  const holidays = holidaysQuery.data ?? [];

  const createHoliday = trpc.cooperativa.holidays.create.useMutation({
    onSuccess: async () => {
      toast.success("Feriado adicionado");
      setHolidayForm(emptyHoliday);
      setEditingHolidayId(null);
      await holidaysQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateHoliday = trpc.cooperativa.holidays.update.useMutation({
    onSuccess: async () => {
      toast.success("Feriado atualizado");
      setHolidayForm(emptyHoliday);
      setEditingHolidayId(null);
      await holidaysQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteHoliday = trpc.cooperativa.holidays.delete.useMutation({
    onSuccess: async () => {
      toast.success("Feriado removido");
      await holidaysQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <Layout>
      <div className="space-y-6">
        <Card className="border-0 bg-gradient-to-r from-[#0c2856] via-[#005487] to-[#00b7ff] text-white shadow-xl">
          <CardContent className="py-6 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm">
                <Sparkles className="h-4 w-4" />
                Configurações · Cooperativa
              </div>
              <h1 className="text-3xl font-bold tracking-tight">Cooperativa</h1>
              <p className="text-white/80 text-sm md:text-base">
                Gerencie dados institucionais, logomarca e indicadores de vínculos.
              </p>
            </div>
            {cooperativa?.logoUrl ? (
              <img
                src={cooperativa.logoUrl}
                alt="Logomarca"
                className="h-16 w-auto rounded-md border border-white/30 bg-white/20 object-contain p-2 shadow-lg"
              />
            ) : null}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2 shadow-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                Dados da Cooperativa
              </CardTitle>
              <CardDescription>Cadastro completo da cooperativa (nome, CNPJ, contato e endereço)</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={handleSubmit}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Nome</Label>
                    <Input value={form.name} onChange={(e) => handleChange("name", e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label>CNPJ</Label>
                    <Input value={form.cnpj} onChange={(e) => handleChange("cnpj", e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label>E-mail</Label>
                    <Input type="email" value={form.email} onChange={(e) => handleChange("email", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Telefone</Label>
                    <Input value={form.phone} onChange={(e) => handleChange("phone", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>WhatsApp</Label>
                    <Input value={form.whatsapp} onChange={(e) => handleChange("whatsapp", e.target.value)} />
                  </div>
                </div>

                <Separator />

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Rua</Label>
                    <Input value={form.street} onChange={(e) => handleChange("street", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Número</Label>
                    <Input value={form.addressNumber} onChange={(e) => handleChange("addressNumber", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Bairro</Label>
                    <Input value={form.neighborhood} onChange={(e) => handleChange("neighborhood", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Complemento</Label>
                    <Input value={form.complement} onChange={(e) => handleChange("complement", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Cidade</Label>
                    <Input value={form.city} onChange={(e) => handleChange("city", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>UF</Label>
                    <Input value={form.state} onChange={(e) => handleChange("state", e.target.value)} maxLength={2} />
                  </div>
                  <div className="space-y-2">
                    <Label>CEP</Label>
                    <Input value={form.zipCode} onChange={(e) => handleChange("zipCode", e.target.value)} />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="submit" disabled={isSaving}>
                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="shadow-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ImageIcon className="h-5 w-5" />
                Logomarca
              </CardTitle>
              <CardDescription>Envie a logomarca da cooperativa (PNG/JPG)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3">
                <label className={cn(
                  "inline-flex items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-medium cursor-pointer bg-white hover:bg-slate-50 transition",
                  (!cooperativa?.id || logoUploading) && "opacity-60 cursor-not-allowed"
                )}>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                    disabled={logoUploading || !cooperativa?.id}
                  />
                  <ImageIcon className="h-4 w-4" />
                  Selecionar logomarca
                </label>
                {!cooperativa?.id && (
                  <p className="text-xs text-muted-foreground">Salve a cooperativa para habilitar o upload.</p>
                )}
              </div>
              {logoUploading || uploadLogoMutation.isPending ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enviando logomarca...
                </div>
              ) : null}
              {cooperativa?.logoUrl && (
                <div className="rounded-md border p-3 bg-white">
                  <img
                    src={cooperativa.logoUrl}
                    alt="Logomarca"
                    className="mx-auto h-24 object-contain"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock3 className="h-5 w-5" />
              Horário de Funcionamento
            </CardTitle>
            <CardDescription>Defina horários por dia da semana (default: Atendimento)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dia</TableHead>
                    <TableHead className="w-32">Fechado</TableHead>
                    <TableHead className="w-32">Abre</TableHead>
                    <TableHead className="w-32">Fecha</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(hoursQuery.isLoading ? defaultHours : hoursForm).map((item) => {
                    const day = weekDays.find((d) => d.value === item.weekday)!;
                    const closed = item.isClosed;
                    return (
                      <TableRow key={item.weekday}>
                        <TableCell className="font-medium">{day.label}</TableCell>
                        <TableCell>
                          <Switch
                            checked={!!closed}
                            onCheckedChange={(val) => handleHourChange(item.weekday, "isClosed", val)}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="time"
                            value={item.openTime || ""}
                            onChange={(e) => handleHourChange(item.weekday, "openTime", e.target.value)}
                            disabled={closed}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="time"
                            value={item.closeTime || ""}
                            onChange={(e) => handleHourChange(item.weekday, "closeTime", e.target.value)}
                            disabled={closed}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSaveHours} disabled={saveHours.isPending || hoursQuery.isLoading}>
                {saveHours.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Salvar horários
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5" />
              Feriados da Cooperativa
            </CardTitle>
            <CardDescription>Inclui feriados nacionais automaticamente; adicione/exclua conforme necessidade.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="grid gap-4 md:grid-cols-4 items-end" onSubmit={handleHolidaySubmit}>
              <div className="md:col-span-2 space-y-2">
                <Label>Nome do feriado</Label>
                <Input
                  value={holidayForm.name}
                  onChange={(e) => setHolidayForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex.: Corpus Christi"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input
                  type="date"
                  value={holidayForm.date}
                  onChange={(e) => setHolidayForm((p) => ({ ...p, date: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Marcar</Label>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={holidayForm.isNational}
                      onCheckedChange={(v) => setHolidayForm((p) => ({ ...p, isNational: v }))}
                    />
                    <span className="text-sm text-muted-foreground">Nacional</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={holidayForm.isRecurring}
                      onCheckedChange={(v) => setHolidayForm((p) => ({ ...p, isRecurring: v }))}
                    />
                    <span className="text-sm text-muted-foreground">Recorrente</span>
                  </div>
                </div>
              </div>
              <div className="flex md:justify-end">
                <Button type="submit" disabled={createHoliday.isPending || updateHoliday.isPending}>
                  {(createHoliday.isPending || updateHoliday.isPending) ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                  {editingHolidayId ? "Salvar edição" : "Adicionar"}
                </Button>
              </div>
            </form>

            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead className="w-48">Tags</TableHead>
                    <TableHead className="w-24 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidaysQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Carregando...
                      </TableCell>
                    </TableRow>
                  ) : holidays.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Nenhum feriado cadastrado
                      </TableCell>
                    </TableRow>
                  ) : (
                    holidays.map((holiday: any) => {
                      const dateStr =
                        holiday.date instanceof Date
                          ? holiday.date.toISOString().slice(0, 10)
                          : (holiday.date ?? "").slice(0, 10);
                      return (
                        <TableRow key={holiday.id}>
                          <TableCell className="font-mono">{dateStr}</TableCell>
                          <TableCell>{holiday.name}</TableCell>
                          <TableCell className="space-x-2">
                            {holiday.isNational ? (
                              <Badge variant="outline" className="border-primary/40 text-primary">
                                Nacional
                              </Badge>
                            ) : null}
                            {holiday.isRecurring ? (
                              <Badge variant="secondary">Recorrente</Badge>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right space-x-2">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => startEditHoliday(holiday)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteHoliday.mutate({ id: holiday.id })}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              Totais da Cooperativa
            </CardTitle>
            <CardDescription>Resumo automático de cooperados e contratos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { label: "Total de Cooperados", value: stats?.totals.cooperados ?? 0 },
                { label: "Cooperados Ativos", value: stats?.totals.cooperadosAtivos ?? 0 },
                { label: "Total de Contratos", value: stats?.totals.contratos ?? 0 },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border p-4 shadow-sm bg-card">
                  <p className="text-sm text-muted-foreground">{item.label}</p>
                  <p className="text-2xl font-bold mt-1">{loadingStats ? "..." : item.value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Contratos e Vínculos
            </CardTitle>
            <CardDescription>Selecione um contrato para ver detalhes de cooperados vinculados</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contrato</TableHead>
                    <TableHead className="w-32 text-right">Cooperados</TableHead>
                    <TableHead className="w-40 text-right">Ativos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingStats ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        Carregando...
                      </TableCell>
                    </TableRow>
                  ) : (stats?.contracts?.length ?? 0) === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        Nenhum contrato cadastrado
                      </TableCell>
                    </TableRow>
                  ) : (
                    stats?.contracts.map((contract) => {
                      const isSelected = selectedContractId === contract.contractId;
                      return (
                        <TableRow
                          key={contract.contractId}
                          className={isSelected ? "bg-accent/50 cursor-pointer" : "cursor-pointer"}
                          onClick={() => setSelectedContractId(contract.contractId)}
                        >
                          <TableCell className="font-medium">{contract.name}</TableCell>
                          <TableCell className="text-right">{contract.totalCooperados}</TableCell>
                          <TableCell className="text-right">
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                              {contract.totalAtivos}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {selectedContract ? (
              <div className="rounded-lg border p-4 bg-card shadow-sm">
                <p className="text-sm text-muted-foreground mb-1">Resumo do contrato selecionado</p>
                <h3 className="text-lg font-semibold">{selectedContract.name}</h3>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border p-3">
                    <p className="text-sm text-muted-foreground">Cooperados vinculados</p>
                    <p className="text-xl font-bold">{selectedContract.totalCooperados}</p>
                  </div>
                  <div className="rounded-md border p-3">
                    <p className="text-sm text-muted-foreground">Cooperados ativos</p>
                    <p className="text-xl font-bold text-emerald-700">{selectedContract.totalAtivos}</p>
                  </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
