import { useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ESTADOS_BRASIL } from "@shared/brasil";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronsUpDown, FileSpreadsheet, FileText, Pencil, Plus, Search, Trash2, X } from "lucide-react";

type CooperadoLite = { id: number; name: string; status?: string | null };

type Contract = {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
  status: "ativo" | "inativo" | string;
  validityDate: string | null;
  isSpecial: boolean;
  createdAt: Date;
  coordinatorCooperadoId?: number | null;
  coordinatorName?: string | null;
};

function formatPrimeiroUltimoNome(fullName?: string | null) {
  const raw = (fullName ?? "").trim();
  if (!raw) return "";
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return raw;
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

export default function Contratos() {
  const { data: contracts, isLoading } = trpc.contracts.list.useQuery();
  // Não filtra por "ativo" aqui: contrato pode ter coordenador inativo/desligado e, na prática,
  // muitos cadastros ficam com status vazio. Preferimos listar todos e sinalizar no label.
  const cooperadosQuery = trpc.cooperados.list.useQuery({ page: 1, pageSize: 200 });
  const cooperados = useMemo<CooperadoLite[]>(
    () => ((cooperadosQuery.data ?? []) as Array<any>).map((c) => ({ id: c.id, name: c.name, status: c.status })),
    [cooperadosQuery.data]
  );
  const contractsList = useMemo(() => (contracts ?? []) as Contract[], [contracts]);

  // Estados para modal de criação
  const [openCreate, setOpenCreate] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [validityDate, setValidityDate] = useState("");
  const [coordinatorOpen, setCoordinatorOpen] = useState(false);
  const [coordinatorId, setCoordinatorId] = useState<string>("");

  // Estados para modal de edição
  const [openEdit, setOpenEdit] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [editName, setEditName] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editValidityDate, setEditValidityDate] = useState("");
  const [editStatus, setEditStatus] = useState<"ativo" | "inativo">("ativo");
  const [editCoordinatorOpen, setEditCoordinatorOpen] = useState(false);
  const [editCoordinatorId, setEditCoordinatorId] = useState<string>("");

  // Estados para exclusão
  const [openDelete, setOpenDelete] = useState(false);
  const [deletingContract, setDeletingContract] = useState<Contract | null>(null);

  // Estados para filtros
  const [filterName, setFilterName] = useState("");
  const [filterStatus, setFilterStatus] = useState<"todos" | "ativo" | "inativo">("todos");

  // Estados para ordenação
  const [sortColumn, setSortColumn] = useState<keyof Contract | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  const utils = trpc.useUtils();

  const cooperadoOptions = useMemo(() => {
    const list = (cooperados ?? []).map((c) => ({
      value: String(c.id),
      label:
        `${formatPrimeiroUltimoNome(c.name) || c.name}` +
        (c.status && c.status !== "ativo" ? ` (${String(c.status).toUpperCase()})` : ""),
      rawName: c.name,
    }));
    return list.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [cooperados]);

  const resolveCoordinatorLabel = (idStr?: string) => {
    if (!idStr) return "";
    return cooperadoOptions.find((c) => c.value === idStr)?.label ?? "";
  };

  // Mutation para criar contrato
  const createMutation = trpc.contracts.create.useMutation({
    onSuccess: () => {
      toast.success("Contrato criado com sucesso!");
      setOpenCreate(false);
      setName("");
      setCity("");
      setState("");
      setValidityDate("");
      setCoordinatorId("");
      setCoordinatorOpen(false);
      utils.contracts.list.invalidate();
    },
    onError: (error) => {
      toast.error(`Erro ao criar contrato: ${error.message}`);
    },
  });

  // Mutation para atualizar contrato
  const updateMutation = trpc.contracts.update.useMutation({
    onSuccess: () => {
      toast.success("Contrato atualizado com sucesso!");
      setOpenEdit(false);
      setEditingContract(null);
      setEditCoordinatorOpen(false);
      utils.contracts.list.invalidate();
    },
    onError: (error) => {
      toast.error(`Erro ao atualizar contrato: ${error.message}`);
    },
  });

  // Mutation para excluir contrato permanentemente
  const deleteMutation = trpc.contracts.delete.useMutation({
    onSuccess: () => {
      toast.success("Contrato excluído com sucesso!");
      setOpenDelete(false);
      setDeletingContract(null);
      utils.contracts.list.invalidate();
    },
    onError: (error) => {
      toast.error(`Erro ao excluir contrato: ${error.message}`);
    },
  });

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const parsedCoordinator = coordinatorId ? Number(coordinatorId) : null;
    const safeCoordinator = coordinatorId && Number.isFinite(parsedCoordinator) ? parsedCoordinator : null;

    createMutation.mutate({
      name,
      city,
      state,
      status: "ativo",
      validityDate: validityDate || undefined,
      coordinatorCooperadoId: safeCoordinator,
    });
  };

  const handleEdit = (contract: Contract) => {
    setEditingContract(contract);
    setEditName(contract.name);
    setEditCity(contract.city || "");
    setEditState(contract.state || "");

    // Tratar validityDate que pode ser string ou null
    let formattedDate = "";
    if (contract.validityDate) {
      const dateStr = String(contract.validityDate);
      formattedDate = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr;
    }
    setEditValidityDate(formattedDate);

    setEditStatus(contract.status as "ativo" | "inativo");
    setEditCoordinatorId(contract.coordinatorCooperadoId ? String(contract.coordinatorCooperadoId) : "");
    setOpenEdit(true);
  };

  const handleUpdate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingContract) return;

    const parsedCoordinator = editCoordinatorId ? Number(editCoordinatorId) : null;
    const safeCoordinator = editCoordinatorId && Number.isFinite(parsedCoordinator) ? parsedCoordinator : null;

    updateMutation.mutate({
      id: editingContract.id,
      name: editName,
      city: editCity,
      state: editState,
      status: editStatus,
      validityDate: editValidityDate && editValidityDate.trim() !== "" ? editValidityDate : undefined,
      coordinatorCooperadoId: safeCoordinator,
    });
  };

  const handleDelete = (contract: Contract) => {
    setDeletingContract(contract);
    setOpenDelete(true);
  };

  const confirmDelete = () => {
    if (!deletingContract) return;
    deleteMutation.mutate({ id: deletingContract.id });
  };

  // Filtrar e ordenar contratos
  const filteredContracts = useMemo(() => {
    if (!contractsList.length) return [];

    let filtered = contractsList.filter((contract) => {
      const matchName = filterName === "" || String(contract.name ?? "").toLowerCase().includes(filterName.toLowerCase());
      const matchStatus = filterStatus === "todos" || String(contract.status) === filterStatus;
      return matchName && matchStatus;
    });

    if (sortColumn) {
      filtered = [...filtered].sort((a, b) => {
        const aValue = a[sortColumn];
        const bValue = b[sortColumn];

        if (aValue === null && bValue === null) return 0;
        if (aValue === null || aValue === undefined) return sortDirection === "asc" ? 1 : -1;
        if (bValue === null || bValue === undefined) return sortDirection === "asc" ? -1 : 1;

        let comparison = 0;
        if (typeof aValue === "string" && typeof bValue === "string") {
          comparison = aValue.localeCompare(bValue);
        } else if (typeof aValue === "number" && typeof bValue === "number") {
          comparison = aValue - bValue;
        } else if (aValue instanceof Date && bValue instanceof Date) {
          comparison = aValue.getTime() - bValue.getTime();
        } else {
          comparison = String(aValue).localeCompare(String(bValue));
        }

        return sortDirection === "asc" ? comparison : -comparison;
      });
    }

    return filtered;
  }, [contractsList, filterName, filterStatus, sortColumn, sortDirection]);

  const handleSort = (column: keyof Contract) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const exportToXLS = () => {
    if (!filteredContracts || filteredContracts.length === 0) {
      toast.error("Nenhum contrato para exportar");
      return;
    }

    const data = filteredContracts.map((contract) => ({
      ID: contract.id,
      Nome: contract.name,
      Coordenador: contract.coordinatorName ? formatPrimeiroUltimoNome(contract.coordinatorName) : "SEM COORDENADOR",
      Cidade: contract.city || "-",
      UF: contract.state || "-",
      Status: contract.status,
      Validade: contract.validityDate ? new Date(contract.validityDate).toLocaleDateString("pt-BR") : "-",
      Especial: contract.isSpecial ? "Sim" : "NAO",
      "Criado em": new Date(contract.createdAt).toLocaleDateString("pt-BR"),
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Contratos");
    XLSX.writeFile(wb, `contratos_${new Date().toISOString().split("T")[0]}.xlsx`);

    toast.success("Arquivo XLS exportado com sucesso!");
  };

  const exportToCSV = () => {
    if (!filteredContracts || filteredContracts.length === 0) {
      toast.error("Nenhum contrato para exportar");
      return;
    }

    const headers = ["ID", "Nome", "Coordenador", "Cidade", "UF", "Status", "Validade", "Especial", "Criado em"];
    const rows = filteredContracts.map((contract) => [
      contract.id,
      contract.name,
      contract.coordinatorName ? formatPrimeiroUltimoNome(contract.coordinatorName) : "SEM COORDENADOR",
      contract.city || "-",
      contract.state || "-",
      contract.status,
      contract.validityDate ? new Date(contract.validityDate).toLocaleDateString("pt-BR") : "-",
      contract.isSpecial ? "Sim" : "NAO",
      new Date(contract.createdAt).toLocaleDateString("pt-BR"),
    ]);

    const csvContent = [headers.join(","), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `contratos_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();

    toast.success("Arquivo CSV exportado com sucesso!");
  };

  const getStatusBadge = (status: string) => {
    return status === "ativo" ? (
      <Badge variant="default">ATIVO</Badge>
    ) : (
      <Badge variant="destructive">INATIVO</Badge>
    );
  };

  return (
    <Layout>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Contratos</CardTitle>
                <CardDescription>Gerencie os contratos do sistema</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={exportToXLS}>
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Exportar XLS
                </Button>
                <Button variant="outline" size="sm" onClick={exportToCSV}>
                  <FileText className="h-4 w-4 mr-2" />
                  Exportar CSV
                </Button>

                <Dialog open={openCreate} onOpenChange={setOpenCreate}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-2" onClick={() => {
                      setName("");
                      setCity("");
                      setState("");
                      setValidityDate("");
                      setCoordinatorId("");
                      setCoordinatorOpen(false);
                    }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Novo Contrato
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                      <DialogTitle>Novo Contrato</DialogTitle>
                      <DialogDescription>Preencha os dados do contrato</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCreate} className="space-y-5">
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-sm font-medium">Informações do contrato</h3>
                          <p className="text-xs text-muted-foreground">Dados básicos para identificação e localização.</p>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-4">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2 md:col-span-2">
                              <Label htmlFor="name">Nome do Contrato *</Label>
                              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Contrato Matriz - SE" required />
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="city">Cidade *</Label>
                              <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ex.: Aracaju" required />
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="state">UF *</Label>
                              <Select value={state} onValueChange={setState} required>
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione o estado" />
                                </SelectTrigger>
                                <SelectContent>
                                  {ESTADOS_BRASIL.map((estado) => (
                                    <SelectItem key={estado.sigla} value={estado.sigla}>
                                      {estado.sigla} - {estado.nome}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>

                        <Separator />

                        <div>
                          <h3 className="text-sm font-medium">Configurações</h3>
                          <p className="text-xs text-muted-foreground">Defina coordenador e validade (opcional).</p>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-4">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2 md:col-span-1">
                              <div className="flex items-center justify-between">
                                <Label>Coordenador</Label>
                                {cooperadosQuery.isLoading && (
                                  <span className="text-xs text-muted-foreground">Carregando…</span>
                                )}
                                {cooperadosQuery.isError && (
                                  <span className="text-xs text-destructive">Erro ao carregar</span>
                                )}
                              </div>
                              <Popover open={coordinatorOpen} onOpenChange={setCoordinatorOpen}>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={coordinatorOpen}
                                    className="w-full justify-between"
                                    disabled={cooperadosQuery.isLoading || cooperadosQuery.isError}
                                  >
                                    {coordinatorId ? resolveCoordinatorLabel(coordinatorId) || "Cooperado não encontrado" : "Selecionar coordenador…"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                  <Command>
                                    <CommandInput placeholder="Buscar cooperado…" />
                                    <CommandList className="max-h-64 overflow-auto">
                                      <CommandEmpty>
                                        Nenhum cooperado encontrado. Cadastre em “Cooperados”.
                                      </CommandEmpty>
                                      <CommandGroup>
                                        <CommandItem
                                          value="SEM COORDENADOR"
                                          onSelect={() => {
                                            setCoordinatorId("");
                                            setCoordinatorOpen(false);
                                          }}
                                        >
                                          <Check className={cn("mr-2 h-4 w-4", coordinatorId === "" ? "opacity-100" : "opacity-0")} />
                                          Sem coordenador
                                        </CommandItem>
                                        {cooperadoOptions.map((c) => (
                                          <CommandItem
                                            key={c.value}
                                            value={`${c.label} ${c.rawName} ${c.value}`}
                                            onSelect={() => {
                                              setCoordinatorId(c.value);
                                              setCoordinatorOpen(false);
                                            }}
                                          >
                                            <Check className={cn("mr-2 h-4 w-4", coordinatorId === c.value ? "opacity-100" : "opacity-0")} />
                                            {c.label}
                                          </CommandItem>
                                        ))}
                                      </CommandGroup>
                                    </CommandList>
                                  </Command>
                                </PopoverContent>
                              </Popover>
                            </div>

                            <div className="space-y-2 md:col-span-1">
                              <Label htmlFor="validityDate">Data de Validade</Label>
                              <Input id="validityDate" type="date" value={validityDate} onChange={(e) => setValidityDate(e.target.value)} />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={createMutation.isPending}>
                          {createMutation.isPending ? "Criando..." : "Criar Contrato"}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {/* Filtros */}
            <Card className="mb-6 border-2">
              <CardHeader>
                <CardTitle className="text-lg">Filtros</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="filterName" className="mb-2 block">
                      Buscar por Nome
                    </Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="filterName"
                        placeholder="Digite para buscar..."
                        value={filterName}
                        onChange={(e) => setFilterName(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="filterStatus" className="mb-2 block">
                      Status
                    </Label>
                    <Select value={filterStatus} onValueChange={(value) => setFilterStatus(value as "todos" | "ativo" | "inativo")}>
                      <SelectTrigger id="filterStatus">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todos">Todos</SelectItem>
                        <SelectItem value="ativo">Ativo</SelectItem>
                        <SelectItem value="inativo">Inativo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {(filterName || filterStatus !== "todos") && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Mostrando {filteredContracts?.length || 0} de {contractsList.length || 0} contratos
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setFilterName("");
                        setFilterStatus("todos");
                      }}
                    >
                      <X className="h-4 w-4 mr-2" />
                      Limpar Filtros
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Tabela */}
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("id")}>
                        <div className="flex items-center">
                          ID
                          {sortColumn === "id" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("name")}>
                        <div className="flex items-center">
                          Nome
                          {sortColumn === "name" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead>Coordenador</TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("city")}>
                        <div className="flex items-center">
                          Cidade
                          {sortColumn === "city" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("state")}>
                        <div className="flex items-center">
                          UF
                          {sortColumn === "state" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("status")}>
                        <div className="flex items-center">
                          Status
                          {sortColumn === "status" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("validityDate")}>
                        <div className="flex items-center">
                          Validade
                          {sortColumn === "validityDate" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("isSpecial")}>
                        <div className="flex items-center">
                          Especial
                          {sortColumn === "isSpecial" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="cursor-pointer" onClick={() => handleSort("createdAt")}>
                        <div className="flex items-center">
                          Criado em
                          {sortColumn === "createdAt" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-4 w-4 ml-2" /> : <ArrowDown className="h-4 w-4 ml-2" />
                          ) : (
                            <ArrowUpDown className="h-4 w-4 ml-2 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredContracts && filteredContracts.length > 0 ? (
                      filteredContracts.map((contract) => (
                        <TableRow key={contract.id}>
                          <TableCell className="font-medium">{contract.id}</TableCell>
                          <TableCell>{contract.name}</TableCell>
                          <TableCell>
                            {contract.coordinatorName ? formatPrimeiroUltimoNome(contract.coordinatorName) : "SEM COORDENADOR"}
                          </TableCell>
                          <TableCell>{contract.city || "-"}</TableCell>
                          <TableCell>{contract.state || "-"}</TableCell>
                          <TableCell>{getStatusBadge(String(contract.status))}</TableCell>
                          <TableCell>{contract.validityDate ? new Date(contract.validityDate).toLocaleDateString("pt-BR") : "-"}</TableCell>
                          <TableCell>
                            {contract.isSpecial ? (
                              <Badge variant="secondary">Sim</Badge>
                            ) : (
                              <Badge variant="outline">NAO</Badge>
                            )}
                          </TableCell>
                          <TableCell>{new Date(contract.createdAt).toLocaleDateString("pt-BR")}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button variant="ghost" size="sm" disabled={contract.isSpecial} onClick={() => handleEdit(contract)} title="Editar Contrato">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" disabled={contract.isSpecial} onClick={() => handleDelete(contract)} title="Excluir Contrato">
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                          Nenhum contrato encontrado
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Modal de Edição */}
        <Dialog open={openEdit} onOpenChange={setOpenEdit}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Editar Contrato</DialogTitle>
              <DialogDescription>Atualize os dados do contrato</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleUpdate} className="space-y-6">
              <div className="rounded-lg border bg-muted/20 p-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="editName">Nome do Contrato *</Label>
                    <Input id="editName" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Ex.: Contrato Matriz - SE" required />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="editCity">Cidade *</Label>
                    <Input id="editCity" value={editCity} onChange={(e) => setEditCity(e.target.value)} placeholder="Ex.: Aracaju" required />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="editState">UF *</Label>
                    <Select value={editState} onValueChange={setEditState} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o estado" />
                      </SelectTrigger>
                      <SelectContent>
                        {ESTADOS_BRASIL.map((estado) => (
                          <SelectItem key={estado.sigla} value={estado.sigla}>
                            {estado.sigla} - {estado.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label>Coordenador</Label>
                      {cooperadosQuery.isLoading && (
                        <span className="text-xs text-muted-foreground">Carregando cooperados…</span>
                      )}
                      {cooperadosQuery.isError && (
                        <span className="text-xs text-destructive">Erro ao carregar cooperados</span>
                      )}
                    </div>
                    <Popover open={editCoordinatorOpen} onOpenChange={setEditCoordinatorOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={editCoordinatorOpen}
                          className="w-full justify-between"
                          disabled={cooperadosQuery.isLoading || cooperadosQuery.isError}
                        >
                          {editCoordinatorId ? resolveCoordinatorLabel(editCoordinatorId) || "Cooperado não encontrado" : "Selecionar coordenador…"}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Buscar cooperado…" />
                          <CommandList className="max-h-64 overflow-auto">
                            <CommandEmpty>Nenhum cooperado encontrado</CommandEmpty>
                            <CommandGroup>
                              <CommandItem
                                value="SEM COORDENADOR"
                                onSelect={() => {
                                  setEditCoordinatorId("");
                                  setEditCoordinatorOpen(false);
                                }}
                              >
                                <Check className={cn("mr-2 h-4 w-4", editCoordinatorId === "" ? "opacity-100" : "opacity-0")} />
                                Sem coordenador
                              </CommandItem>
                              {cooperadoOptions.map((c) => (
                                <CommandItem
                                  key={c.value}
                                  value={`${c.label} ${c.rawName} ${c.value}`}
                                  onSelect={() => {
                                    setEditCoordinatorId(c.value);
                                    setEditCoordinatorOpen(false);
                                  }}
                                >
                                  <Check className={cn("mr-2 h-4 w-4", editCoordinatorId === c.value ? "opacity-100" : "opacity-0")} />
                                  {c.label}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="editValidityDate">Data de Validade</Label>
                    <Input id="editValidityDate" type="date" value={editValidityDate} onChange={(e) => setEditValidityDate(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between space-x-2 rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label htmlFor="editStatus">Status do Contrato</Label>
                  <p className="text-sm text-muted-foreground">{editStatus === "ativo" ? "Contrato ativo no sistema" : "Contrato inativo"}</p>
                </div>
                <Switch id="editStatus" checked={editStatus === "ativo"} onCheckedChange={(checked) => setEditStatus(checked ? "ativo" : "inativo")} />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpenEdit(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Dialog de Confirmação de Exclusão */}
        <AlertDialog open={openDelete} onOpenChange={setOpenDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>⚠️ Confirmar Exclusão Permanente</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-2">
                  <p>
                    Tem certeza que deseja <strong>excluir permanentemente</strong> o contrato:
                  </p>
                  <p className="font-semibold text-foreground">{deletingContract?.name}</p>
                  <p className="text-destructive font-medium">⚠️ Esta ação não pode ser desfeita! O contrato será removido do banco de dados.</p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {deleteMutation.isPending ? "Excluindo..." : "Sim, Excluir Permanentemente"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Layout>
  );
}
