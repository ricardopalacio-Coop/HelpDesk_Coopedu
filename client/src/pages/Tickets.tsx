import React, { useEffect, useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { WhatsAppPanel } from "@/components/WhatsAppPanel";
import {
  MessageSquare,
  List,
  Kanban,
  Moon,
  Sun,
  Search,
  Filter,
  MoreVertical,
  Clock,
  ChevronDown,
  Paperclip,
  Mic,
  Send,
  LayoutDashboard,
  User,
  UserPlus,
  UserX,
  History,
  CreditCard,
  X,
  XCircle,
  Smartphone,
  Zap,
  FileText,
  Receipt,
  MessageCircle,
  Trash,
  CheckSquare,
  Square,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type TicketListItem = {
  id: number;
  protocol: string;
  status: string;
  priority: "baixa" | "media" | "alta" | "urgente";
  description?: string | null;
  openedAt: string | Date;
  slaDeadline?: string | Date | null;
  cooperadoName?: string | null;
  cooperadoId?: number | null;
  contractName?: string | null;
  reasonId?: number | null;
  channel?: string | null;
  currentDepartmentId?: number | null;
  assignedTo?: number | null;
};

type TicketMessage = {
  id: number;
  ticketId: number;
  message: string;
  mediaUrl?: string | null;
  senderType: "user" | "cooperado" | "sistema" | "interno";
  createdAt: string | Date;
};

function formatDate(value?: string | Date | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("pt-BR");
}

const statusBadge = (status?: string) => {
  const normalized = (status || "").toLowerCase();
  if (normalized.includes("fechado")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (normalized.includes("aberto")) return "bg-blue-50 text-blue-700 border-blue-200";
  if (normalized.includes("aguardando")) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
};

const priorityBadge = (priority?: string) => {
  const p = (priority || "").toLowerCase();
  if (p === "urgente") return "bg-red-50 text-red-700 border-red-200";
  if (p === "alta") return "bg-orange-50 text-orange-700 border-orange-200";
  if (p === "media") return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
};

export default function Tickets() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"Chat" | "Interno" | "E-mail">("Chat");
  const [messageDraft, setMessageDraft] = useState("");
  const [isHistorySearchOpen, setIsHistorySearchOpen] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [isCooperatorModalOpen, setIsCooperatorModalOpen] = useState(false);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [isNonCooperatorModalOpen, setIsNonCooperatorModalOpen] = useState(false);
  const [isCoordinatorChatOpen, setIsCoordinatorChatOpen] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [elapsed, setElapsed] = useState<string>("-");
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reasonSearch, setReasonSearch] = useState("");
  const [isWhatsAppPanelOpen, setIsWhatsAppPanelOpen] = useState(false);

  const utils = trpc.useContext();
  const hardDeleteMany = trpc.tickets.hardDeleteMany.useMutation({
    onSuccess: async () => {
      await utils.tickets.list.invalidate();
      refetch();
      setIsSelectMode(false);
      setSelectedIds([]);
    },
    onError: (error) => {
      alert(`Erro ao excluir: ${error.message}`);
      console.error("Erro na exclusão:", error);
    }
  });

  const { data: tickets, isLoading, refetch } = trpc.tickets.list.useQuery(undefined, {
    refetchOnWindowFocus: false,
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
  });
  const reasonsQuery = trpc.attendanceReasons.list.useQuery();
  const ticketList: TicketListItem[] = (tickets as TicketListItem[]) || [];

  const filteredTickets = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return ticketList;
    return ticketList.filter((t) => {
      return (
        t.protocol?.toLowerCase().includes(term) ||
        t.cooperadoName?.toLowerCase().includes(term) ||
        t.description?.toLowerCase().includes(term)
      );
    });
  }, [ticketList, searchTerm]);

  useEffect(() => {
    if (!selectedId && filteredTickets.length > 0) {
      setSelectedId(filteredTickets[0].id);
    }
  }, [filteredTickets, selectedId]);

  const selectedTicket = filteredTickets.find((t) => t.id === selectedId) || filteredTickets[0];
  const hasTickets = filteredTickets.length > 0;

  const { data: messages, refetch: refetchMessages } = trpc.tickets.messages.list.useQuery(
    selectedTicket ? { ticketId: selectedTicket.id } : (null as any),
    { enabled: !!selectedTicket, refetchInterval: 5000, refetchIntervalInBackground: true }
  );

  useEffect(() => {
    const ticket = selectedTicket;
    const opened = ticket ? new Date(ticket.openedAt) : null;
    const isClosed = ticket?.status?.toLowerCase().includes("fechado");
    const closedAt = isClosed && (ticket as any).closedAt ? new Date((ticket as any).closedAt) : null;
    const compute = () => {
      if (!opened) {
        setElapsed("-");
        return;
      }
      const end = closedAt ?? new Date();
      const diff = Math.max(0, end.getTime() - opened.getTime());
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (v: number) => v.toString().padStart(2, "0");
      setElapsed(`${pad(h)}:${pad(m)}:${pad(s)}`);
    };
    compute();
    const id = closedAt ? undefined : setInterval(compute, 1000);
    return () => {
      if (id) clearInterval(id);
    };
  }, [selectedTicket]);

  const closeTicketMutation = trpc.tickets.closeTicket.useMutation({
    onSuccess: async () => {
      await refetch();
      await refetchMessages();
    },
  });

  const updateStatus = trpc.tickets.updateStatus.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const sendMessage = trpc.tickets.messages.create.useMutation({
    onSuccess: async () => {
      setMessageDraft("");
      await refetchMessages();
      await refetch();
    },
  });

  const updateDetails = trpc.tickets.updateDetails.useMutation({
    onSuccess: async () => {
      await refetch();
    },
  });

  const handleSend = () => {
    if (!selectedTicket || !messageDraft.trim()) return;
    sendMessage.mutate({
      ticketId: selectedTicket.id,
      message: messageDraft.trim(),
    });
    updateStatus.mutate({ id: selectedTicket.id, status: "em_andamento", comment: "Atendente iniciou atendimento" });
  };

  const historyItems = useMemo(() => {
    if (!messages) return [];
    return (messages as TicketMessage[]).map((m) => ({
      id: m.id,
      date: formatDate(m.createdAt),
      reason: m.message.slice(0, 60),
      attendant: m.senderType === "user" ? "Atendente" : m.senderType,
    }));
  }, [messages]);


  return (
    <Layout>
      <div className="flex h-screen bg-slate-50 text-slate-800 font-sans overflow-hidden">
        {/* Sidebar ícones */}
        <div className="w-16 bg-white border-r border-slate-200 flex flex-col items-center py-6 gap-6 shadow-sm z-10 hidden sm:flex">
          <div className="flex flex-col gap-4 mt-2">
            <button className="p-2 text-indigo-600 bg-indigo-50 rounded-lg shadow-sm border border-indigo-100" title="Modo de Atendimento">
              <MessageSquare size={20} />
            </button>
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Lista de Tickets">
              <List size={20} />
            </button>
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Kanban de Atendimento">
              <Kanban size={20} />
            </button>
            <button 
              className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors" 
              title="WhatsApp"
              onClick={() => setIsWhatsAppPanelOpen(true)}
            >
              <MessageCircle size={20} />
            </button>
          </div>
          <div className="mt-auto flex flex-col gap-4">
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg">
              <Moon size={20} />
            </button>
          </div>
        </div>

        {/* Conteúdo principal */}
        <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* Lista de tickets */}
          <div className="w-full md:w-[380px] lg:w-[420px] bg-white border-r border-slate-200 flex flex-col z-0 shadow-lg md:shadow-none">
            <div className="h-16 border-b border-slate-200 flex items-center justify-between px-4 bg-white shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">Tickets</span>
                <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-xs font-semibold">
                  Total ({filteredTickets.length})
                </span>
              </div>
              <div className="flex gap-2">
                <div className="relative">
                  <Search size={18} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar..."
                    className="pl-8 h-9 w-40"
                  />
                </div>
                {isSelectMode ? (
                  <>
                    <button 
                      onClick={() => {
                        if (!window.confirm(`Tem certeza que deseja excluir ${selectedIds.length} tickets definitivamente?`)) return;
                        hardDeleteMany.mutate({ ids: selectedIds });
                      }}
                      disabled={selectedIds.length === 0}
                      className="p-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-full transition-colors disabled:opacity-50" 
                      title="Excluir Selecionados"
                    >
                      <Trash size={18} />
                    </button>
                    <button 
                      onClick={() => { setIsSelectMode(false); setSelectedIds([]); }}
                      className="p-2 hover:bg-slate-100 rounded-full text-slate-500" 
                      title="Cancelar Seleção"
                    >
                      <X size={18} />
                    </button>
                  </>
                ) : (
                  <>
                    <button 
                      onClick={() => setIsSelectMode(true)}
                      className="p-2 hover:bg-slate-100 rounded-full text-slate-500 hover:text-indigo-600" 
                      title="Selecionar Tickets"
                    >
                      <CheckSquare size={18} />
                    </button>
                    <button className="p-2 hover:bg-slate-100 rounded-full text-slate-500" title="Filtros">
                      <Filter size={18} />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-slate-50/50">
              {isLoading ? (
                <p className="text-sm text-slate-500">Carregando...</p>
              ) : filteredTickets.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum ticket encontrado</p>
              ) : (
                filteredTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    onClick={() => !isSelectMode && setSelectedId(ticket.id)}
      className={cn(
                      "group relative p-3 rounded-xl border transition-all duration-200 cursor-pointer hover:shadow-md",
                      selectedTicket?.id === ticket.id
                        ? "bg-white border-indigo-500 ring-1 ring-indigo-500 shadow-sm"
                        : "bg-white border-slate-200 hover:border-indigo-300"
                    )}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-2">
                        {isSelectMode && (
                          <div 
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              setSelectedIds(prev => 
                                prev.includes(ticket.id) ? prev.filter(i => i !== ticket.id) : [...prev, ticket.id]
                              );
                            }}
                            className="text-slate-400 hover:text-indigo-600"
                          >
                            {selectedIds.includes(ticket.id) ? (
                              <CheckSquare size={16} className="text-indigo-600" />
                            ) : (
                              <Square size={16} />
                            )}
                          </div>
                        )}
                        <span className="text-xs font-bold text-indigo-600">#{ticket.protocol}</span>
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[9px] uppercase font-bold border",
                          statusBadge(ticket.status)
                        )}
                      >
                        {ticket.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="mb-2">
                      <h4 className="font-semibold text-sm text-slate-800 line-clamp-1 leading-tight">
                        {ticket.cooperadoName || "Não Cooperado"}
                      </h4>
                      <div className="flex items-center text-[11px] text-slate-400 font-medium mt-0.5 overflow-hidden">
                        <span className="truncate">
                          {ticket.cooperadoId
                            ? ticket.contractName || "Contrato não informado"
                            : "Não Cooperado"}
                        </span>
                      </div>
                    </div>
                    <div className="mb-3">
                      <label className="text-[10px] uppercase text-slate-400 font-semibold mb-1 block">Motivo de Atendimento</label>
                      <Popover open={reasonOpen} onOpenChange={setReasonOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex items-center gap-2 text-xs font-semibold rounded-md px-3 py-1.5 border transition-colors min-w-[160px] max-w-full"
                            style={{
                              backgroundColor:
                                (reasonsQuery.data as any[] | undefined)?.find((r) => r.id === ticket.reasonId)?.color ||
                                "#e2e8f0",
                              color: (reasonsQuery.data as any[] | undefined)?.find((r) => r.id === ticket.reasonId)?.color
                                ? "#fff"
                                : "#475569",
                              borderColor: (reasonsQuery.data as any[] | undefined)?.find((r) => r.id === ticket.reasonId)?.color
                                ? "transparent"
                                : "#cbd5e1",
                            }}
                          >
                            <span className="truncate">
                              {(reasonsQuery.data as any[] | undefined)?.find((r) => r.id === ticket.reasonId)?.name ||
                                "Motivo não informado"}
                            </span>
                            <ChevronDown size={12} className="opacity-80" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-2">
                          <div className="space-y-2">
                            <Input
                              placeholder="Buscar motivo..."
                              value={reasonSearch}
                              onChange={(e) => setReasonSearch(e.target.value)}
                              className="h-8 text-xs"
                            />
                            <div className="max-h-60 overflow-y-auto space-y-1">
                              <button
                                type="button"
                                className="w-full text-left text-xs px-2 py-1.5 rounded hover:bg-slate-100 flex items-center gap-2 border border-slate-200"
                                onClick={() => {
                                  updateDetails.mutate({ id: ticket.id, reasonId: undefined });
                                  setReasonOpen(false);
                                  setReasonSearch("");
                                }}
                              >
                                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 border border-white/60" />
                                Sem Motivo
                              </button>
                              {(reasonsQuery.data as any[] | undefined)
                                ?.filter((r) => r.name.toLowerCase().includes(reasonSearch.toLowerCase()))
                                .map((r) => (
                                  <button
                                    key={r.id}
                                    type="button"
                                    className="w-full text-left text-xs px-2 py-1.5 rounded flex items-center gap-2 border border-slate-200 hover:brightness-95"
                                    onClick={() => {
                                      updateDetails.mutate({ id: ticket.id, reasonId: r.id });
                                      setReasonOpen(false);
                                      setReasonSearch("");
                                    }}
                                    style={{
                                      backgroundColor: r.color || "#f8fafc",
                                      color: r.color ? "#fff" : "#0f172a",
                                      borderColor: r.color ? "transparent" : "#e2e8f0",
                                    }}
                                  >
                                    <span className="h-2.5 w-2.5 rounded-full border border-white/60" style={{ backgroundColor: r.color || "#cbd5e1" }} />
                                    <span className="truncate">{r.name}</span>
                                  </button>
                                ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-medium">
                        <Clock size={12} />
                        <span>{formatDate(ticket.openedAt)}</span>
                        {selectedTicket && selectedTicket.id === ticket.id ? (
                          <span className="text-indigo-600 font-bold ml-2">{elapsed}</span>
                        ) : null}
        </div>
        <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2">
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
                          </span>
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-bold border",
                              priorityBadge(ticket.priority)
                            )}
                          >
                            SLA
                          </span>
                        </div>
                        <button className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-cyan-50 text-cyan-700 border-cyan-200 hover:opacity-80">
                          {ticket.priority || "Normal"}
                          <ChevronDown size={10} className="opacity-50" />
                        </button>
                      </div>
                    </div>
                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="text-slate-400 hover:text-slate-600 p-1">
                        <MoreVertical size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Workspace */}
          <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-hidden relative">
            {/* Top Bar */}
            <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 shadow-sm z-10">
              <div className="flex items-center gap-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    Ticket {selectedTicket ? `#${selectedTicket.protocol}` : "--"}
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] uppercase font-bold border",
                        statusBadge(selectedTicket?.status)
                      )}
                    >
                      {selectedTicket?.status.replace(/_/g, " ")}
                    </span>
                  </h1>
                  <p className="text-xs text-slate-500 flex items-center gap-2">
                    <span className="font-semibold">{selectedTicket?.cooperadoName || "Cooperado não informado"}</span>
                    <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                    <span>{selectedTicket?.description || "Sem contrato"}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors">
                  <LayoutDashboard size={16} />
                  <span className="hidden sm:inline">Modo Dashboard</span>
                </button>
              </div>
            </header>

            {/* Conteúdo */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 relative">
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-full">
                {/* Chat */}
                <div className="xl:col-span-2 flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden h-[600px] xl:h-auto order-1 xl:order-1">
                  <div className="flex border-b border-slate-200">
                    {["Chat", "Interno", "E-mail"].map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab as any)}
                        className={cn(
                          "px-6 py-3 text-sm font-medium border-b-2 transition-colors",
                          activeTab === tab
                            ? "border-indigo-600 text-indigo-600 bg-indigo-50/50"
                            : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 p-6 overflow-y-auto space-y-6 bg-slate-50/30">
                    <div className="flex justify-center">
                  <span className="text-xs bg-slate-200 text-slate-500 px-3 py-1 rounded-full flex items-center gap-2">
                    {selectedTicket ? formatDate(selectedTicket.openedAt).split(",")[0] : ""}
                    {selectedTicket ? <span className="text-indigo-600 font-semibold">{elapsed}</span> : null}
                  </span>
                    </div>
                    {(messages as TicketMessage[] | undefined)?.map((msg) => {
                      const isOut = msg.senderType !== "cooperado";
                      return (
                        <div key={msg.id} className={cn("flex flex-col", isOut ? "items-end" : "items-start")}>
                          <div className="flex items-end gap-2 max-w-[80%]">
                            {!isOut && (
                              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-xs font-bold shrink-0">
                                C
                              </div>
                            )}
                            <div
                              className={cn(
                                "px-4 py-3 rounded-2xl shadow-sm text-sm",
                                isOut
                                  ? "bg-indigo-600 text-white rounded-br-none"
                                  : "bg-white border border-slate-200 text-slate-700 rounded-bl-none"
                              )}
                            >
                              <div className={cn("text-[10px] font-bold mb-1", isOut ? "text-indigo-200" : "text-slate-400")}>
                                {isOut ? "Atendente" : "Cooperado"}
                              </div>
                              <p>{msg.message}</p>
                              <div className={cn("text-[10px] mt-1 text-right", isOut ? "text-indigo-200" : "text-slate-400")}>
                                {formatDate(msg.createdAt).split(" ")[1]?.slice(0, 5)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-4 bg-white border-t border-slate-200">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-500 px-1">
                      <label className="flex items-center gap-2 cursor-pointer hover:text-indigo-600 transition-colors">
                        <input type="checkbox" className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" defaultChecked />
                        Multicanal: WA preferido, e-mail opcional
                      </label>
                      <span className="text-slate-400">Pressione Enter para enviar</span>
                    </div>

                    <div className="flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition-all">
                      <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors" title="Anexar arquivo">
                        <Paperclip size={20} />
                      </button>
                      <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors" title="Gravar áudio">
                        <Mic size={20} />
                      </button>
                      <Textarea
                        value={messageDraft}
                        onChange={(e) => setMessageDraft(e.target.value)}
                        placeholder="Responder (WhatsApp/e-mail)..."
                        className="flex-1 bg-transparent border-none resize-none focus-visible:ring-0 text-sm py-2 max-h-32 min-h-[44px]"
                        rows={1}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSend();
                          }
                        }}
                      />
                      <button
                        onClick={handleSend}
                        className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-sm transition-colors flex items-center gap-2 px-4"
                      >
                        <span className="font-semibold text-sm">Enviar</span>
                        <Send size={16} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-2 border-t border-slate-100">
                      <button className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 rounded-lg transition-colors" title="Demonstrativo Pagamento">
                        <Receipt size={18} />
                      </button>
                      <button className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg transition-colors" title="Declaração">
                        <FileText size={18} />
                      </button>
                      <button className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-600 border border-amber-100 rounded-lg transition-colors" title="Resposta Rápida">
                        <Zap size={18} />
                      </button>
                      <button className="p-2 bg-violet-50 hover:bg-violet-100 text-violet-600 border border-violet-100 rounded-lg transition-colors" title="Ativar APP">
                        <Smartphone size={18} />
                      </button>
                      <button
                        onClick={() => setIsBankModalOpen(true)}
                        className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-100 rounded-lg transition-colors"
                        title="Dados Bancários"
                      >
                        <CreditCard size={18} />
                      </button>
                      <div className="flex-1 min-w-[20px]" />
                      <button
                        onClick={() => selectedTicket && closeTicketMutation.mutate({ ticketId: selectedTicket.id })}
                        className="text-xs flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 rounded-lg transition-colors"
                        disabled={closeTicketMutation.isPending}
                      >
                        <XCircle size={14} />
                        <span className="font-semibold">
                          {closeTicketMutation.isPending ? "Fechando..." : "Fechar Ticket"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Painel lateral */}
                <div className="xl:col-span-1 flex flex-col gap-6 order-2 xl:order-2">
                  {/* Cooperado / Contrato */}
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="px-5 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                      <h3 className="font-semibold text-sm text-slate-700 flex items-center gap-2">
                        <User size={16} className="text-indigo-500" /> Cooperado / Contrato
                      </h3>
                    </div>
                    <div className="p-5 space-y-4">
                      <div>
                        <div className="flex justify-between items-start">
                          <div>
                            <label className="text-xs font-semibold text-slate-400 uppercase">Cooperado</label>
                            <p className="text-sm text-slate-700 font-medium">
                              {selectedTicket?.cooperadoName || "Não Cooperado"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {selectedTicket?.cooperadoId
                                ? (selectedTicket as any).contractName || "Contrato não informado"
                                : "Não Cooperado"}
                            </p>
                          </div>
                          <div className="text-right">
                            <label className="text-xs font-semibold text-slate-400 uppercase">Coordenador</label>
                            <div
                              className="flex items-center justify-end gap-1.5 cursor-pointer group"
                              onClick={() => setIsCoordinatorChatOpen(!isCoordinatorChatOpen)}
                            >
                              <p className="text-xs text-slate-700 group-hover:text-indigo-600 transition-colors">
                                {selectedTicket?.assignedTo ? `User ${selectedTicket.assignedTo}` : "Não informado"}
                              </p>
                              <div className="bg-emerald-100 text-emerald-600 p-1 rounded-full hover:bg-emerald-200 transition-colors">
                                <MessageCircle size={12} fill="currentColor" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-400 uppercase">Contrato/Origem</label>
                        <div className="flex items-center text-sm text-slate-700 mt-0.5">
                          <span>{selectedTicket?.description || "Contrato não informado"}</span>
                          <span className="mx-1">-</span>
                          <span className="px-2 py-0.5 rounded text-[9px] font-semibold bg-amber-100 text-amber-700">
                            {selectedTicket?.channel || "Pendente"}
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <Button
                          onClick={() => setIsCooperatorModalOpen(true)}
                          className="col-span-2 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                        >
                          Ver Cooperados
          </Button>
                        <Button
                          onClick={() => setIsMergeModalOpen(true)}
                          className={cn(
                            "flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium border rounded-lg transition-colors",
                            "bg-white text-blue-600 border-blue-200 hover:bg-blue-50"
                          )}
                        >
                          <UserPlus size={14} /> Mesclar
                        </Button>
                        <Button
                          onClick={() => setIsNonCooperatorModalOpen(true)}
                          className="flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium border rounded-lg transition-colors bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        >
                          <UserX size={14} /> Não Coop.
          </Button>
                      </div>
        </div>
      </div>

                  {/* Histórico */}
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex-1 flex flex-col min-h-[300px]">
                    <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <h3 className="font-semibold text-sm text-slate-700 flex items-center gap-2">
                        <History size={16} className="text-slate-400" /> Histórico
                      </h3>
                      <button
                        onClick={() => setIsHistorySearchOpen(!isHistorySearchOpen)}
                        className={cn(
                          "p-1.5 rounded-lg transition-colors",
                          isHistorySearchOpen ? "bg-indigo-100 text-indigo-600" : "hover:bg-slate-200 text-slate-400"
                        )}
                      >
                        <Search size={14} />
                      </button>
                    </div>

                    {isHistorySearchOpen && (
                      <div className="px-4 py-2 border-b border-slate-100 bg-white">
                        <Input
                          type="text"
                          placeholder="Buscar por data, motivo..."
                          value={historySearchQuery}
                          onChange={(e) => setHistorySearchQuery(e.target.value)}
                          className="w-full text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                    )}

                    <div className="flex-1 overflow-y-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 sticky top-0">
                          <tr>
                            <th className="px-4 py-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Ticket / Data</th>
                            <th className="px-4 py-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Motivo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {historyItems
                            .filter((h) => {
                              const q = historySearchQuery.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                h.id.toString().includes(q) ||
                                h.reason.toLowerCase().includes(q) ||
                                h.date.toLowerCase().includes(q) ||
                                h.attendant.toLowerCase().includes(q)
                              );
                            })
                            .map((log) => (
                              <tr key={log.id} className="hover:bg-indigo-50/50 cursor-pointer transition-colors group">
                                <td className="px-4 py-2">
                                  <div className="font-bold text-xs text-indigo-600">#{log.id}</div>
                                  <div className="text-[10px] text-slate-400">{log.date}</div>
                                </td>
                                <td className="px-4 py-2">
                                  <div className="text-xs font-medium text-slate-700 line-clamp-1">{log.reason}</div>
                                  <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                    <User size={10} /> {log.attendant}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          {historyItems.length === 0 && (
                            <tr>
                              <td colSpan={2} className="px-4 py-8 text-center text-xs text-slate-400 italic">
                                Nenhum histórico encontrado.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Dados Bancários */}
        {isBankModalOpen && (
          <div className="absolute inset-0 z-50 bg-slate-900/20 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  <CreditCard className="text-emerald-500" size={20} /> Dados Bancários
                </h3>
                <button onClick={() => setIsBankModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-4 text-sm text-slate-500">
                <p>Simulação de campos bancários...</p>
              </div>
              <div className="px-6 py-4 bg-slate-50 rounded-b-xl border-t border-slate-100 flex justify-end gap-3">
                <button onClick={() => setIsBankModalOpen(false)} className="px-4 py-2 text-sm text-slate-600">
                  Cancelar
                </button>
                <button onClick={() => setIsBankModalOpen(false)} className="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg">
                  Salvar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Cooperado */}
        {isCooperatorModalOpen && (
          <div className="absolute inset-0 z-50 bg-slate-900/20 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  <User className="text-indigo-500" size={20} /> Dados do Cooperado
                </h3>
                <button onClick={() => setIsCooperatorModalOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="text-xs text-slate-500 uppercase">Nome</label>
                  <p className="font-medium">{selectedTicket?.cooperadoName || "Cooperado não informado"}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 uppercase">Contrato</label>
                  <p className="font-medium">{selectedTicket?.description || "Contrato não informado"}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 uppercase">Status</label>
                  <span className="ml-2 px-2 py-0.5 rounded text-[9px] font-semibold bg-amber-100 text-amber-700">
                    {selectedTicket?.status || "Pendente"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Mesclar */}
        {isMergeModalOpen && (
          <div className="absolute inset-0 z-50 bg-slate-900/20 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  <UserPlus className="text-blue-500" size={20} /> Mesclar Contato
                </h3>
                <button onClick={() => setIsMergeModalOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-3 text-sm">
                <label className="font-medium text-slate-700">Pesquisar Cooperado (Nome ou CPF)</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="Digite para buscar..." className="flex-1 px-3 py-2 border rounded-lg text-sm" />
                  <button className="p-2 bg-slate-100 rounded-lg">
                    <Search size={18} />
                  </button>
                </div>
                <div className="mt-2 p-3 bg-slate-50 rounded border border-slate-100 text-xs text-slate-500 text-center">
                  Digite acima para localizar um cooperado e vincular ao ticket.
                </div>
              </div>
              <div className="px-6 py-4 bg-slate-50 rounded-b-xl border-t border-slate-100 flex justify-end gap-3">
                <button onClick={() => setIsMergeModalOpen(false)} className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg">
                  Vincular
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Não Cooperado */}
        {isNonCooperatorModalOpen && (
          <div className="absolute inset-0 z-50 bg-slate-900/20 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  <UserX className="text-slate-500" size={20} /> Cadastrar Não Cooperado
                </h3>
                <button onClick={() => setIsNonCooperatorModalOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="text-xs text-slate-500 uppercase">Nome</label>
                  <input type="text" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 uppercase">Número</label>
                  <input
                    type="text"
                    value={selectedTicket?.channel || ""}
                    disabled
                    className="w-full px-3 py-2 border rounded-lg text-sm bg-slate-100"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500 uppercase">Descrição</label>
                  <textarea className="w-full px-3 py-2 border rounded-lg text-sm" rows={3}></textarea>
                </div>
              </div>
              <div className="px-6 py-4 bg-slate-50 rounded-b-xl border-t border-slate-100 flex justify-end gap-3">
                <button onClick={() => setIsNonCooperatorModalOpen(false)} className="px-4 py-2 text-sm text-white bg-slate-700 rounded-lg">
                  Salvar como Não Cooperado
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mini chat coordenador */}
        {isCoordinatorChatOpen && (
          <div className="absolute bottom-4 right-4 z-50 w-80 bg-white rounded-xl shadow-2xl border border-indigo-200 animate-in slide-in-from-bottom-5 duration-200 flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-indigo-600 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">C</div>
                <div>
                  <h4 className="font-bold text-sm leading-tight">
                    {selectedTicket?.assignedTo ? `User ${selectedTicket.assignedTo}` : "Coordenador"}
                  </h4>
                  <span className="text-[10px] opacity-80">Coordenador</span>
                </div>
              </div>
              <button onClick={() => setIsCoordinatorChatOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="h-64 bg-slate-50 p-4 overflow-y-auto">
              <div className="text-center text-xs text-slate-400 mb-4">Hoje</div>
              <div className="flex justify-end mb-2">
                <div className="bg-indigo-100 text-indigo-800 text-xs px-3 py-2 rounded-lg rounded-br-none max-w-[80%]">
                  Olá, preciso de ajuda com este ticket.
                </div>
              </div>
            </div>
            <div className="p-2 bg-white border-t border-slate-100 flex gap-2">
              <input type="text" placeholder="Digite..." className="flex-1 px-3 py-1.5 text-sm border rounded-full focus:ring-1 focus:ring-indigo-500" />
              <button className="p-1.5 bg-indigo-600 text-white rounded-full">
                <Send size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Painel WhatsApp Embarcado */}
      <WhatsAppPanel
        isOpen={isWhatsAppPanelOpen}
        onClose={() => setIsWhatsAppPanelOpen(false)}
        ticketId={selectedTicket?.id}
        cooperadoName={selectedTicket?.cooperadoName}
        cooperadoId={selectedTicket?.cooperadoId}
        contractName={selectedTicket?.contractName}
        ticketDescription={selectedTicket?.description}
      />
    </Layout>
  );
}
