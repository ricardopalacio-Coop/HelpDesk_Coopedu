import React, { useEffect, useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { trpc } from "@/lib/trpc";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Search, Send, Smile, MessageSquare, Zap, Mic, Loader2, XCircle, CheckCircle, Paperclip, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const renderTime = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
};

const formatPhone = (digits?: string | null) => {
  if (!digits) return undefined;
  const just = digits.replace(/\D/g, "");
  if (just.length >= 13) {
    const cc = just.slice(0, 2);
    const ddd = just.slice(2, 4);
    const rest = just.slice(4);
    return `+${cc} (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
  }
  if (just.length === 11) {
    return `+55 (${just.slice(0, 2)}) ${just.slice(2, 7)}-${just.slice(7)}`;
  }
  if (just.length === 10) {
    return `+55 (${just.slice(0, 2)}) ${just.slice(2, 6)}-${just.slice(6)}`;
  }
  return `+${just}`;
};

const maskCooperadoName = (name?: string | null) => {
  if (!name) return undefined;
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 3) return name.trim();
  return `${parts[0]} ${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
};

const extractPhoneFromDescription = (desc?: string | null) => {
  if (!desc) return undefined;
  const wa = desc.match(/wa_id:(\d{10,15})/i);
  if (wa) return wa[1];
  const tel = desc.match(/tel:(\d{10,15})/i);
  return tel ? tel[1] : undefined;
};

const extractDisplayPhone = (desc?: string | null) => {
  if (!desc) return undefined;
  const dp = desc.match(/display:([+\d\-\s\(\)]{6,})/i);
  if (dp) return dp[1].replace(/[^\d]/g, "");
  return undefined;
};

const extractVerifiedName = (desc?: string | null) => {
  if (!desc) return undefined;
  const vn = desc.match(/verified:([^-\|]+?)(?:-|$)/i);
  return vn ? vn[1].trim() : undefined;
};

type Conversation = {
  id: number;
  title: string;
  ticketLine?: string;
  phoneLine?: string;
  statusLine?: string;
  displayPhoneLine?: string;
  verifiedLine?: string;
  updatedAt?: string;
  status?: string;
  cooperadoName?: string | null;
  cooperadoWhatsApp?: string | null;
  cooperadoId?: number | null;
  description?: string | null;
  phoneRaw?: string | null;
  phoneFromDesc?: string | null;
  protocol?: string | null;
  displayPhone?: string | null;
  verifiedName?: string | null;
};

export default function WhatsAppChat() {
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [message, setMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showQuickMessages, setShowQuickMessages] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"abertos" | "fechados" | "todos" | "aguardando">("abertos");
  const [showDebug, setShowDebug] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [audioChunks, setAudioChunks] = useState<Blob[]>([]);

  const renderTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  };

  const formatPhone = (digits?: string | null) => {
    if (!digits) return undefined;
    const just = digits.replace(/\D/g, "");
    if (just.length >= 13) {
      const cc = just.slice(0, 2);
      const ddd = just.slice(2, 4);
      const rest = just.slice(4);
      return `+${cc} (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
    }
    if (just.length === 11) {
      return `+55 (${just.slice(0, 2)}) ${just.slice(2, 7)}-${just.slice(7)}`;
    }
    if (just.length === 10) {
      return `+55 (${just.slice(0, 2)}) ${just.slice(2, 6)}-${just.slice(6)}`;
    }
    return `+${just}`;
  };

  // Tickets como conversas
  const ticketsQuery = trpc.tickets.list.useQuery(
    { onlyOpen: showAll ? undefined : true },
    {
      refetchOnWindowFocus: true,
      refetchInterval: 4000,
    }
  );

  const quickMessagesQuery = trpc.quickMessages.list.useQuery();

  // Mensagens do ticket selecionado
  const messagesQuery = trpc.tickets.messages.list.useQuery(
    selectedConversation ? { ticketId: selectedConversation.id } : undefined as any,
    { enabled: Boolean(selectedConversation), refetchInterval: 4000 }
  );

  const sendMessageMutation = trpc.whatsapp.sendMessage.useMutation({
    onSuccess: () => {
      setMessage("");
      messagesQuery.refetch();
    },
    onError: (error) => {
      toast.error(error.message || "Falha ao enviar mensagem");
    },
  });

  const closeChatMutation = trpc.tickets.closeChat.useMutation({
    onSuccess: () => {
      ticketsQuery.refetch();
      messagesQuery.refetch();
    },
    onError: (error) => toast.error(error.message || "Falha ao encerrar chat"),
  });

  const closeTicketMutation = trpc.tickets.closeTicket.useMutation({
    onSuccess: () => {
      ticketsQuery.refetch();
      messagesQuery.refetch();
    },
    onError: (error) => toast.error(error.message || "Falha ao fechar ticket"),
  });

  const sendMediaMutation = trpc.whatsapp.sendMedia.useMutation({
    onSuccess: () => {
      toast.success("Arquivo enviado");
      messagesQuery.refetch();
    },
    onError: (error) => {
      toast.error(error.message || "Falha ao enviar arquivo");
    },
  });

  const handleUploadFile = async (file: File) => {
    if (!selectedConversation) return;
    if (!file) return;
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      toast.error("Arquivo excede 10MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string)?.split(",")[1];
      if (!base64) {
        toast.error("Falha ao ler arquivo");
        return;
      }
      sendMediaMutation.mutate({
        ticketId: selectedConversation.id,
        mimeType: file.type || "application/octet-stream",
        base64,
        fileName: file.name,
      });
    };
    reader.onerror = () => toast.error("Falha ao ler arquivo");
    reader.readAsDataURL(file);
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      mediaRecorder?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setMediaRecorder(null);
        setAudioChunks([]);
        if (!selectedConversation) return;
        const blob = new Blob(chunks, { type: "audio/ogg" });
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string)?.split(",")[1];
          if (!base64) {
            toast.error("Falha ao processar áudio");
            return;
          }
          sendMediaMutation.mutate({
            ticketId: selectedConversation.id,
            mimeType: "audio/ogg",
            base64,
            fileName: `audio-${Date.now()}.ogg`,
          });
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setMediaRecorder(recorder);
      setAudioChunks(chunks);
      setIsRecording(true);
    } catch (error) {
      toast.error("Não foi possível iniciar gravação de áudio");
    }
  };

  const filteredConversations = useMemo(() => {
    const items =
      ticketsQuery.data?.map((t: any) => {
        const rawName = t.cooperadoName?.trim();
        const masked = maskCooperadoName(rawName);
        const name = rawName?.startsWith("WhatsApp ") ? undefined : masked;
        const phoneRaw = (t.cooperadoPhonePreferred ?? t.cooperadoWhatsApp)?.trim();
        const phoneFromDesc = extractPhoneFromDescription(t.description);
        const displayPhoneDesc = extractDisplayPhone(t.description);
        const verifiedNameDesc = extractVerifiedName(t.description);
        const phone = phoneFromDesc || phoneRaw || displayPhoneDesc;
        const phoneFormatted = phone ? formatPhone(phone) : undefined;
        const displayPhoneFormatted = displayPhoneDesc ? formatPhone(displayPhoneDesc) : undefined;
        const display = verifiedNameDesc || name || phoneFormatted || (t.protocol ? `Ticket ${t.protocol}` : `Ticket #${t.id}`);
        const ticketLine = t.protocol ? `NrºTicket: ${t.protocol}` : "";
        const phoneLine = phoneFormatted ?? "";
        const statusLine = t.status ? `Status: ${t.status}` : "";
        const verifiedLine = verifiedNameDesc ? `Verificado: ${verifiedNameDesc}` : "";
        const displayPhoneLine = displayPhoneFormatted ? `Número verificado: ${displayPhoneFormatted}` : "";

        return {
          id: t.id,
          title: display,
          ticketLine,
          phoneLine,
          displayPhoneLine,
          verifiedLine,
          statusLine,
          updatedAt: t.updatedAt,
          status: t.status,
          cooperadoName: name,
          cooperadoWhatsApp: phoneFormatted ?? phone,
          cooperadoId: t.cooperadoId ?? null,
          description: t.description,
          phoneRaw: phoneRaw ?? null,
          phoneFromDesc: phoneFromDesc ?? null,
          protocol: t.protocol ?? null,
          displayPhone: displayPhoneFormatted ?? null,
          verifiedName: verifiedNameDesc ?? null,
        };
      }) ?? [];

    // filtro por status
    const applyStatus = (c: Conversation) => {
      if (filterStatus === "todos") return true;
      if (filterStatus === "abertos") return c.status !== "fechado" && c.status !== "fechado_sem_interacao";
      if (filterStatus === "fechados") return c.status === "fechado" || c.status === "fechado_sem_interacao";
      if (filterStatus === "aguardando") return c.status === "aguardando_cooperado" || c.status === "aguardando_departamento";
      return true;
    };

    let filtered = items.filter(applyStatus);

    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter((c) => {
      return (
        c.title.toLowerCase().includes(q) ||
        (c.ticketLine ?? "").toLowerCase().includes(q) ||
        (c.phoneLine ?? "").toLowerCase().includes(q) ||
        (c.cooperadoWhatsApp ?? "").toLowerCase().includes(q)
      );
    });
    return filtered;
  }, [ticketsQuery.data, searchQuery, filterStatus]);

  useEffect(() => {
    if (!selectedConversation && filteredConversations.length > 0) {
      setSelectedConversation(filteredConversations[0]);
    }
  }, [filteredConversations, selectedConversation]);

  const handleSendMessage = () => {
    if (!selectedConversation) return;
    if (!message.trim()) return;
    if (
      ["fechado", "fechado_sem_interacao", "aguardando_cooperado"].includes(
        selectedConversation.status || ""
      )
    )
      return;
    sendMessageMutation.mutate({ ticketId: selectedConversation.id, message: message.trim() });
  };

  const handleCloseChat = () => {
    if (!selectedConversation) return;
    closeChatMutation.mutate({ ticketId: selectedConversation.id });
  };

  const handleCloseTicket = () => {
    if (!selectedConversation) return;
    closeTicketMutation.mutate({ ticketId: selectedConversation.id });
  };

  const msgs = useMemo(
    () =>
      (messagesQuery.data ?? []).sort(
        (a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [messagesQuery.data]
  );

  return (
    <Layout>
      <div className="flex flex-col md:flex-row h-[calc(100vh-2rem)] bg-background">
        {/* Lista de Conversas */}
        <div className="w-full md:w-[360px] border-r md:border-b-0 border-b flex flex-col bg-white max-h-[40vh] md:max-h-none">
          <div className="p-4 border-b bg-[#3f3d9b]">
            <h2 className="text-lg font-semibold text-white mb-2">Conversas</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por ticket/protocolo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-white/90 text-sm"
                aria-label="Buscar por ticket, protocolo, nome ou telefone"
              />
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-white/80">
              <input
                id="show-all"
                type="checkbox"
                className="h-4 w-4"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
                aria-label="Mostrar tickets fechados"
              />
              <label htmlFor="show-all">Mostrar tickets fechados</label>
            </div>
            <div className="mt-3 flex gap-2 flex-wrap text-xs text-white/90">
              {[
                { key: "abertos", label: "Abertos" },
                { key: "aguardando", label: "Aguardando" },
                { key: "fechados", label: "Fechados" },
                { key: "todos", label: "Todos" },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFilterStatus(f.key as any)}
                  className={cn(
                    "px-3 py-1 rounded-full border text-[11px] transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-white/70",
                    filterStatus === f.key
                      ? "bg-white text-[#005487] border-white"
                      : "bg-white/10 text-white border-white/30 hover:bg-white/20"
                  )}
                  aria-pressed={filterStatus === f.key}
                  aria-label={`Filtrar conversas ${f.label}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <ScrollArea className="flex-1">
            {ticketsQuery.isLoading && (
              <div className="p-4 text-sm text-muted-foreground">Carregando tickets...</div>
            )}
            {ticketsQuery.error && (
              <div className="p-4 text-sm text-destructive">Erro ao carregar tickets</div>
            )}
            {filteredConversations.map((conversation) => (
              <div
                key={conversation.id}
                onClick={() => setSelectedConversation(conversation)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedConversation(conversation);
                  }
                }}
                role="button"
                tabIndex={0}
                className={cn(
                  "flex items-center gap-3 p-4 cursor-pointer hover:bg-accent transition-colors border-b",
                  selectedConversation?.id === conversation.id && "bg-accent"
                )}
              >
                <Avatar className="h-10 w-10 flex-shrink-0">
                  <AvatarFallback className="bg-[#00b7ff] text-white font-semibold">
                    {conversation.title.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <h3 className="font-semibold text-sm truncate">{conversation.title}</h3>
                    <span className="text-xs text-muted-foreground flex-shrink-0 ml-2">
                      {renderTime(conversation.updatedAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{conversation.ticketLine}</p>
                  <p className="text-xs text-muted-foreground truncate">{conversation.phoneLine}</p>
                  {conversation.displayPhoneLine && (
                    <p className="text-[11px] text-muted-foreground truncate">{conversation.displayPhoneLine}</p>
                  )}
                  {conversation.verifiedLine && (
                    <p className="text-[11px] text-muted-foreground truncate">{conversation.verifiedLine}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground truncate">{conversation.statusLine}</p>
                  {!conversation.cooperadoId && (
                    <div className="mt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          toast.info("Cadastrar/Mesclar cooperado em desenvolvimento.");
                        }}
                      >
                        Cadastrar/Mesclar
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {!ticketsQuery.isLoading && filteredConversations.length === 0 && (
              <div className="p-4 text-sm text-muted-foreground">Nenhum ticket encontrado.</div>
            )}
          </ScrollArea>
        </div>

        {/* Área de Chat */}
        {selectedConversation ? (
          <div className="flex-1 flex flex-col">
            <div className="p-4 border-b bg-[#3f3d9b] flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="bg-[#00b7ff] text-white font-semibold">
                    {selectedConversation.title.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-white">{selectedConversation.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] text-white/90">
                      {selectedConversation.status || "sem status"}
                    </span>
                  </div>
                  <p className="text-xs text-white/85">{selectedConversation.ticketLine}</p>
                  <p className="text-xs text-white/85 flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" aria-label="online status"></span>
                    {selectedConversation.phoneLine}
                  </p>
                  {selectedConversation.displayPhoneLine && (
                    <p className="text-[11px] text-white/80">{selectedConversation.displayPhoneLine}</p>
                  )}
                  {selectedConversation.verifiedLine && (
                    <p className="text-[11px] text-white/80">{selectedConversation.verifiedLine}</p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-white/70">
                    <button
                      type="button"
                      onClick={() => setShowDebug((prev) => !prev)}
                      className="underline underline-offset-2 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60 px-1 rounded"
                      aria-pressed={showDebug}
                      aria-label="Alternar informações de debug"
                    >
                      {showDebug ? "Esconder debug" : "Mostrar debug"}
                    </button>
                    <span className="text-white/60">{renderTime(selectedConversation.updatedAt)}</span>
                  </div>
                  {showDebug && (
                    <p className="text-[10px] text-white/70 mt-1">
                      Debug: fromDesc={selectedConversation.phoneFromDesc ?? "n/d"} | fromRaw={selectedConversation.phoneRaw ?? "n/d"} | display={selectedConversation.displayPhone ?? "n/d"} | verified={selectedConversation.verifiedName ?? "n/d"} | proto={selectedConversation.protocol ?? "n/d"}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 p-4 bg-[#f4f5fb]">
              {messagesQuery.isLoading && (
                <div className="text-sm text-muted-foreground">Carregando mensagens...</div>
              )}
              {messagesQuery.error && (
                <div className="text-sm text-destructive">Erro ao carregar mensagens</div>
              )}
              <div className="space-y-3">
                {msgs.map((msg: any) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex",
                      msg.senderType === "atendente" ? "justify-end" : "justify-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[80%] rounded-full p-3 shadow-sm",
                        msg.senderType === "atendente"
                          ? "bg-[#3f3d9b] text-white"
                          : "bg-[#dfe3fb] text-gray-900"
                      )}
                    >
                      <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                      <span className="text-xs text-gray-500 mt-1 block text-right">
                        {renderTime(msg.createdAt as string)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>

            <div className="border-t bg-card">
              <div className="flex justify-end gap-2 px-4 py-2">
                <Button
                  variant="destructive"
                  size="sm"
                  className="bg-red-100 text-red-800 hover:bg-red-200"
                  onClick={handleCloseTicket}
                  disabled={!selectedConversation || closeTicketMutation.isPending}
                >
                  {closeTicketMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4 mr-1" />
                  )}
                  Fechar ticket
                </Button>
              </div>

              {showQuickMessages && quickMessagesQuery.data && quickMessagesQuery.data.length > 0 && (
                <div className="p-4 border-b max-h-48 overflow-y-auto">
                  <div className="space-y-2">
                    {quickMessagesQuery.data.map((qm: any) => (
                      <button
                        key={qm.id}
                        onClick={() => {
                          setMessage(qm.content);
                          setShowQuickMessages(false);
                        }}
                        className="w-full text-left p-2 rounded hover:bg-accent transition-colors"
                      >
                        <p className="font-medium text-sm">{qm.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{qm.content}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 flex items-center gap-2 bg-[#f4f5fb]">
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                  <Smile className="h-5 w-5" />
                </Button>
                <div>
                  <input
                    id="file-upload"
                    type="file"
                    accept="image/*,application/pdf,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleUploadFile(file);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => document.getElementById("file-upload")?.click()}
                    disabled={sendMediaMutation.isPending}
                  >
                    <Paperclip className="h-5 w-5" />
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setShowQuickMessages(!showQuickMessages)}
                >
                  <Zap className="h-5 w-5" />
                </Button>
                <Button
                  variant={isRecording ? "destructive" : "ghost"}
                  size="icon"
                  className={cn(
                    "text-muted-foreground hover:text-foreground",
                    isRecording && "bg-red-100 text-red-700 hover:text-red-800"
                  )}
                  onClick={handleToggleRecording}
                  disabled={sendMediaMutation.isPending}
                >
                  {isRecording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </Button>
                <Input
                  placeholder="Digite uma mensagem..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  className="flex-1 rounded-full bg-white"
                  aria-label="Campo de mensagem"
                  disabled={
                    sendMessageMutation.isPending ||
                    !selectedConversation ||
                    ["fechado", "fechado_sem_interacao", "aguardando_cooperado"].includes(
                      selectedConversation.status || ""
                    )
                  }
                />
                <Button
                  onClick={handleSendMessage}
                  className="bg-[#3f3d9b] hover:bg-[#332f86] text-white rounded-full"
                  size="icon"
                  disabled={
                    sendMessageMutation.isPending ||
                    !selectedConversation ||
                    ["fechado", "fechado_sem_interacao", "aguardando_cooperado"].includes(
                      selectedConversation.status || ""
                    )
                  }
                  aria-label="Enviar mensagem"
                >
                  {sendMessageMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-[#e5ddd5]">
            <div className="text-center text-muted-foreground">
              <MessageSquare className="h-16 w-16 mx-auto mb-4 opacity-50" />
              <p className="text-lg">Selecione um ticket para conversar</p>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

