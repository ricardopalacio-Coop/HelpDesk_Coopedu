import React, { useState, useRef, useEffect } from "react";
import { Send, Paperclip, Mic, FileText, Receipt, Zap, CreditCard, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

interface WhatsAppChatSectionProps {
  ticketId: number;
}

type TicketMessage = {
  id: number;
  ticketId: number;
  message: string;
  mediaUrl?: string | null;
  senderType: "user" | "cooperado" | "sistema" | "interno";
  createdAt: string | Date;
};

function formatTime(value?: string | Date | null) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function WhatsAppChatSection({ ticketId }: WhatsAppChatSectionProps) {
  const [messageDraft, setMessageDraft] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Buscar mensagens
  const { data: messages, refetch: refetchMessages } = trpc.tickets.messages.list.useQuery(
    { ticketId },
    {
      enabled: !!ticketId,
      refetchInterval: 4000,
      refetchIntervalInBackground: true,
    }
  );

  // Enviar mensagem
  const sendMessage = trpc.tickets.messages.create.useMutation({
    onSuccess: async () => {
      setMessageDraft("");
      await refetchMessages();
    },
  });

  // Atualizar status do ticket ao enviar
  const updateStatus = trpc.tickets.updateStatus.useMutation();

  const handleSend = () => {
    if (!messageDraft.trim()) return;

    sendMessage.mutate({
      ticketId,
      message: messageDraft.trim(),
    });

    updateStatus.mutate({
      id: ticketId,
      status: "em_andamento",
      comment: "Mensagem enviada via painel WhatsApp",
    });
  };

  // Upload de arquivo
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      toast.error("Arquivo excede 10MB");
      return;
    }

    toast.success(`Arquivo "${file.name}" selecionado (funcionalidade de upload será implementada)`);
    // TODO: Implementar upload real via tRPC
  };

  // Gravação de áudio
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
        toast.success("Áudio gravado (funcionalidade de envio será implementada)");
        // TODO: Implementar envio de áudio via tRPC
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
      toast.info("Gravando áudio...");
    } catch (error) {
      toast.error("Não foi possível iniciar gravação de áudio");
    }
  };

  // Ações rápidas
  const handleQuickAction = (action: string) => {
    const messages: Record<string, string> = {
      declaracao: "Enviando arquivo: Declaração de Vínculo.pdf",
      demonstrativo: "Enviando arquivo: Demonstrativo_2024.pdf",
      respostas: "Olá! Como posso ajudar você hoje?",
      dados: "Nossos dados bancários: Banco XYZ, Ag: 0001, CC: 12345-6",
    };

    if (messages[action]) {
      setMessageDraft(messages[action]);
      setTimeout(() => handleSend(), 100);
    }
  };

  // Auto-scroll para última mensagem
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const messagesList = (messages as TicketMessage[] | undefined) || [];

  return (
    <div className="flex flex-col flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header da Seção */}
      <div className="px-4 py-3 bg-gradient-to-r from-indigo-50 to-blue-50 border-b border-indigo-100">
        <h3 className="text-sm font-semibold text-indigo-900 flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
          Chat do WhatsApp
        </h3>
        <p className="text-xs text-indigo-600 mt-0.5">
          {messagesList.length} mensagem{messagesList.length !== 1 ? "s" : ""}
        </p>
      </div>

      {/* Área de Mensagens */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30">
        {messagesList.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-slate-400">Nenhuma mensagem ainda</p>
          </div>
        ) : (
          messagesList.map((msg) => {
            const isOut = msg.senderType !== "cooperado";
            return (
              <div
                key={msg.id}
                className={cn("flex flex-col", isOut ? "items-end" : "items-start")}
              >
                <div className="flex items-end gap-2 max-w-[85%]">
                  {!isOut && (
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm">
                      C
                    </div>
                  )}
                  <div
                    className={cn(
                      "px-4 py-2.5 rounded-2xl shadow-sm text-sm",
                      isOut
                        ? "bg-indigo-600 text-white rounded-br-none"
                        : "bg-white border border-slate-200 text-slate-700 rounded-bl-none"
                    )}
                  >
                    <div
                      className={cn(
                        "text-[10px] font-bold mb-1",
                        isOut ? "text-indigo-200" : "text-slate-400"
                      )}
                    >
                      {isOut ? "Atendente" : "Cooperado"}
                    </div>
                    <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                    <div
                      className={cn(
                        "text-[10px] mt-1 text-right",
                        isOut ? "text-indigo-200" : "text-slate-400"
                      )}
                    >
                      {formatTime(msg.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Footer - Input e Ações */}
      <div className="p-3 bg-white border-t border-slate-200 space-y-3">
        {/* Botões de Ação Rápida */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100">
          <button
            onClick={() => handleQuickAction("demonstrativo")}
            className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 rounded-lg transition-colors"
            title="Demonstrativo Pagamento"
          >
            <Receipt size={16} />
          </button>
          <button
            onClick={() => handleQuickAction("declaracao")}
            className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg transition-colors"
            title="Declaração"
          >
            <FileText size={16} />
          </button>
          <button
            onClick={() => handleQuickAction("respostas")}
            className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-600 border border-amber-100 rounded-lg transition-colors"
            title="Resposta Rápida"
          >
            <Zap size={16} />
          </button>
          <button
            onClick={() => handleQuickAction("dados")}
            className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-100 rounded-lg transition-colors"
            title="Dados Bancários"
          >
            <CreditCard size={16} />
          </button>
        </div>

        {/* Input de Mensagem */}
        <div className="flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition-all">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileUpload}
            accept="image/*,application/pdf,audio/*"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
            title="Anexar arquivo"
          >
            <Paperclip size={18} />
          </button>
          <button
            onClick={handleToggleRecording}
            className={cn(
              "p-2 rounded-lg transition-colors",
              isRecording
                ? "text-red-600 bg-red-50 hover:bg-red-100"
                : "text-slate-400 hover:text-slate-600 hover:bg-slate-200"
            )}
            title={isRecording ? "Parar gravação" : "Gravar áudio"}
          >
            {isRecording ? <Square size={18} /> : <Mic size={18} />}
          </button>
          <Textarea
            value={messageDraft}
            onChange={(e) => setMessageDraft(e.target.value)}
            placeholder="Digite sua mensagem..."
            className="flex-1 bg-transparent border-none resize-none focus-visible:ring-0 text-sm py-2 max-h-24 min-h-[40px]"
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
            disabled={!messageDraft.trim() || sendMessage.isPending}
            className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 px-3"
          >
            <span className="text-xs font-semibold">Enviar</span>
            <Send size={14} />
          </button>
        </div>

        <p className="text-[10px] text-slate-400 text-center">
          Pressione Enter para enviar • Shift+Enter para nova linha
        </p>
      </div>
    </div>
  );
}
