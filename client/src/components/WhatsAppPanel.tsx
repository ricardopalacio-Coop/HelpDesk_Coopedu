import React, { useEffect, useRef, useState } from "react";
import { X, Search, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import { WhatsAppChatSection } from "./WhatsAppChatSection";
import { CooperadoInfoSection } from "./CooperadoInfoSection";
import { HistoricoSection } from "./HistoricoSection";

interface WhatsAppPanelProps {
  isOpen: boolean;
  onClose: () => void;
  ticketId?: number;
  cooperadoName?: string | null;
  cooperadoId?: number | null;
  contractName?: string | null;
  ticketDescription?: string | null;
}

type Ticket = {
  id: number;
  protocol: string;
  cooperadoName?: string | null;
  contractName?: string | null;
  status: string;
  openedAt: Date | string;
  description?: string | null;
};

function formatDate(value?: string | Date | null) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function formatTime(value?: string | Date | null) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function WhatsAppPanel({
  isOpen,
  onClose,
  ticketId: initialTicketId,
  cooperadoName: initialCooperadoName,
  cooperadoId,
  contractName,
  ticketDescription,
}: WhatsAppPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [selectedTicketId, setSelectedTicketId] = useState<number | undefined>(initialTicketId);

  // Buscar lista de tickets
  const { data: ticketsData } = trpc.tickets.list.useQuery(
    { search: searchTerm, status: statusFilter === "todos" ? undefined : statusFilter },
    { refetchInterval: 10000 }
  );

  const tickets = (ticketsData as Ticket[] | undefined) || [];
  const selectedTicket = tickets.find((t) => t.id === selectedTicketId);

  // Atualizar ticket selecionado quando initialTicketId mudar
  useEffect(() => {
    if (initialTicketId) {
      setSelectedTicketId(initialTicketId);
    }
  }, [initialTicketId]);

  // Fechar com ESC
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  // Prevenir scroll do body quando painel aberto
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className={cn(
          "fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity duration-300",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />

      {/* Painel Tela Cheia */}
      <div
        ref={panelRef}
        className={cn(
          "fixed inset-0 top-16 z-50", // top-16 para começar abaixo da linha dos ícones
          "bg-slate-50",
          "transform transition-transform duration-300 ease-in-out",
          "flex flex-col",
          isOpen ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* Header */}
        <div className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white font-bold shadow-md">
              W
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">WhatsApp</h2>
              <p className="text-xs text-slate-500">COOPEDU</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-500 hover:text-slate-700"
            title="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Layout de 3 Colunas */}
        <div className="flex-1 flex overflow-hidden">
          {/* COLUNA 1: Lista de Tickets (Esquerda) */}
          <div className="w-[320px] bg-white border-r border-slate-200 flex flex-col">
            {/* Busca e Filtros */}
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Pesquisar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              {/* Filtros de Status */}
              <div className="flex gap-2 flex-wrap">
                {["todos", "aberto", "em_andamento", "fechado"].map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      "px-3 py-1 text-xs font-medium rounded-full transition-colors",
                      statusFilter === status
                        ? "bg-indigo-100 text-indigo-700 border border-indigo-200"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    )}
                  >
                    {status === "todos" ? "Todos" : status === "aberto" ? "Abertos" : status === "em_andamento" ? "Em Andamento" : "Fechados"}
                  </button>
                ))}
              </div>
            </div>

            {/* Lista de Tickets */}
            <div className="flex-1 overflow-y-auto">
              {tickets.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">
                  Nenhum ticket encontrado
                </div>
              ) : (
                tickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    onClick={() => setSelectedTicketId(ticket.id)}
                    className={cn(
                      "p-4 border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50",
                      selectedTicketId === ticket.id && "bg-indigo-50 border-l-4 border-l-indigo-600"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white text-xs font-bold">
                          {ticket.cooperadoName?.charAt(0).toUpperCase() || "T"}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-800 line-clamp-1">
                            {ticket.cooperadoName || "Cooperado"}
                          </p>
                          <p className="text-xs text-slate-500">#{ticket.protocol}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-400">{formatDate(ticket.openedAt)}</p>
                        <p className="text-xs text-slate-400">{formatTime(ticket.openedAt)}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {ticket.description || "Sem descrição"}
                    </p>
                    <div className="mt-2">
                      <span className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full font-medium",
                        ticket.status === "aberto" && "bg-blue-100 text-blue-700",
                        ticket.status === "em_andamento" && "bg-yellow-100 text-yellow-700",
                        ticket.status === "fechado" && "bg-green-100 text-green-700"
                      )}>
                        {ticket.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* COLUNA 2: Chat (Centro) */}
          <div className="flex-1 flex flex-col bg-slate-50 p-4">
            {selectedTicketId ? (
              <WhatsAppChatSection ticketId={selectedTicketId} />
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-slate-400">Selecione um ticket para iniciar o chat</p>
              </div>
            )}
          </div>

          {/* COLUNA 3: Cooperado + Histórico (Direita) */}
          <div className="w-[340px] bg-slate-50 border-l border-slate-200 flex flex-col gap-4 p-4 overflow-y-auto">
            {selectedTicket ? (
              <>
                <CooperadoInfoSection
                  cooperadoName={selectedTicket.cooperadoName}
                  cooperadoId={cooperadoId}
                  contractName={selectedTicket.contractName}
                  ticketDescription={selectedTicket.description}
                />
                <HistoricoSection ticketId={selectedTicketId!} />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-sm text-slate-400">Selecione um ticket</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
