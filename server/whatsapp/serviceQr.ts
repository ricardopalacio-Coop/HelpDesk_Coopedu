import pkg from "whatsapp-web.js";
const { Client, LocalAuth, MessageMedia } = pkg;
import type { Message } from "whatsapp-web.js";
import QRCode from "qrcode";
import { logger } from "../_core/logger";
import crypto from "crypto";
import fs from "fs";
import puppeteer from "puppeteer";
import * as db from "../db";
import { createTicketHistory } from "../db";
import { IntegrationType, getActiveType } from "./config";
import { sql, eq } from "drizzle-orm";

type QrStatus = "disconnected" | "qr_ready" | "connected" | "error";

let qrClient: any = null;
let qrCodeDataUrl: string | null = null;
let qrStatus: QrStatus = "disconnected";
let lastError: string | null = null;
let lastQrAt: string | null = null;
let connectedPhone: string | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let cachedSessionData: string | null = null;

const SESSION_NAME = process.env.WHATSAPP_QR_SESSION_NAME ?? "helpdesk-coopedu-qr";
const INIT_TIMEOUT_MS = Number(process.env.WHATSAPP_QR_INIT_TIMEOUT_MS ?? "30000");
const CRYPTO_KEY = process.env.WHATSAPP_CRYPTO_KEY;
const DEFAULT_COUNTRY_CODE =
  (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "55").replace(/\D/g, "") || "55";
const LOCK_NAME = process.env.WHATSAPP_QR_LOCK_NAME ?? "whatsapp-qr-lock";
const LOCK_TIMEOUT_SEC = Number(process.env.WHATSAPP_QR_LOCK_TIMEOUT_SEC ?? "0");
const IS_DEV = (process.env.NODE_ENV ?? "").toLowerCase() !== "production";

async function persistStatus(partial: {
  status?: QrStatus;
  qrCodeDataUrl?: string | null;
  lastError?: string | null;
  lastQrAt?: string | null;
  connectedPhone?: string | null;
  sessionDataRaw?: string | null;
}) {
  const client = await db.getDb();
  if (!client) return;
  const status = partial.status ?? qrStatus;
  if (partial.sessionDataRaw !== undefined) {
    cachedSessionData = partial.sessionDataRaw;
  }
  const sessionData = {
    type: "qr" as const,
    status,
    lastError: partial.lastError ?? lastError,
    lastQrAt: partial.lastQrAt ?? lastQrAt,
    connectedPhone: partial.connectedPhone ?? connectedPhone,
    sessionDataEncrypted: await maybeEncrypt(partial.sessionDataRaw ?? cachedSessionData),
  };
  await client
    .insert(db.whatsappSessions)
    .values({
      sessionName: SESSION_NAME,
      status: status === "qr_ready" ? "qr_ready" : status === "connected" ? "connected" : "disconnected",
      qrCode: partial.qrCodeDataUrl ?? qrCodeDataUrl,
      phoneNumber: partial.connectedPhone ?? connectedPhone ?? null,
      sessionData,
    })
    .onDuplicateKeyUpdate({
      set: {
        status: status === "qr_ready" ? "qr_ready" : status === "connected" ? "connected" : "disconnected",
        qrCode: partial.qrCodeDataUrl ?? qrCodeDataUrl,
        phoneNumber: partial.connectedPhone ?? connectedPhone ?? null,
        sessionData,
        updatedAt: new Date(),
      },
    });
}

export function getQrStatus() {
  return {
    status: qrStatus,
    qrCode: qrCodeDataUrl,
    lastError,
    lastQrAt,
    connectedPhone,
  };
}

export async function checkQrDependencies() {
  try {
    const exe = puppeteer.executablePath();
    if (!exe) {
      return {
        ok: false,
        message:
          "Chromium não encontrado pelo Puppeteer. Instale chromium ou defina PUPPETEER_EXECUTABLE_PATH.",
      };
    }
    const exists = fs.existsSync(exe);
    if (!exists) {
      return {
        ok: false,
        message: `Chromium não encontrado em ${exe}. Instale chromium ou aponte para o binário.`,
      };
    }
    return { ok: true, message: `Chromium encontrado em ${exe}` };
  } catch (error) {
    return {
      ok: false,
      message:
        (error as Error)?.message ??
        "Falha ao verificar dependências do Chromium. Instale chromium ou defina PUPPETEER_EXECUTABLE_PATH.",
    };
  }
}

function getEncryptionKey(): Buffer | null {
  if (!CRYPTO_KEY || CRYPTO_KEY.trim().length < 16) return null;
  return crypto.createHash("sha256").update(CRYPTO_KEY).digest();
}

async function maybeEncrypt(payload?: string | null) {
  if (!payload) return null;
  const key = getEncryptionKey();
  if (!key) return null;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString("hex")}.${tag.toString("hex")}.${encrypted.toString("hex")}`;
  } catch {
    return null;
  }
}

function maybeDecrypt(payload?: string | null) {
  const key = getEncryptionKey();
  if (!payload || !key) return null;
  try {
    const [ivHex, tagHex, dataHex] = payload.split(".");
    if (!ivHex || !tagHex || !dataHex) return null;
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

async function loadPersistedSession() {
  const client = await db.getDb();
  if (!client) return null;
  const rows = await client
    .select()
    .from(db.whatsappSessions)
    .where(eq(db.whatsappSessions.sessionName, SESSION_NAME))
    .limit(1);
  const row = rows[0];
  const stored = (row?.sessionData as any) ?? null;
  const decrypted = maybeDecrypt(stored?.sessionDataEncrypted ?? null);
  if (decrypted) {
    cachedSessionData = decrypted;
  }
  return decrypted;
}

export async function initializeQrSession() {
  const activeType: IntegrationType = await getActiveType();
  if (activeType !== "qr") {
    throw new Error("Integração ativa não é do tipo QR. Altere o modo para 'QR Code'.");
  }

  if (qrClient) {
    logger.info("[WhatsApp-QR] Cliente já inicializado");
    return getQrStatus();
  }

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  qrStatus = "disconnected";
  qrCodeDataUrl = null;
  lastError = null;
  connectedPhone = null;
  cachedSessionData = null;

  const lockOk = await tryAcquireLock();
  if (!lockOk) {
    throw new Error("Outra instância está controlando a sessão QR. Tente novamente em instância única.");
  }

  const persisted = await loadPersistedSession();

  try {
    // O whatsapp-web.js depende de uma versão própria do Puppeteer e pode tentar usar um Chromium "embutido"
    // (ex.: revision antiga) que nem sempre é baixado com pnpm. Para evitar isso, sempre apontamos para um
    // executável válido: via env (`PUPPETEER_EXECUTABLE_PATH`) ou via `puppeteer.executablePath()` do Puppeteer do projeto.
    const resolvedExecutablePath =
      (process.env.PUPPETEER_EXECUTABLE_PATH ?? "").trim() || puppeteer.executablePath();

    qrClient = new Client({
      authStrategy: new LocalAuth({
        clientId: SESSION_NAME,
      }),
      puppeteer: {
        headless: (process.env.WHATSAPP_QR_HEADLESS ?? "true").toLowerCase() !== "false",
        executablePath: resolvedExecutablePath,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--no-zygote",
          "--disable-gpu",
        ],
      },
    });

    qrClient.on("qr", async (qr: string) => {
      logger.info("[WhatsApp-QR] QR Code gerado");
      qrStatus = "qr_ready";
      lastQrAt = new Date().toISOString();
      try {
        qrCodeDataUrl = await QRCode.toDataURL(qr);
      } catch (err) {
        logger.error("[WhatsApp-QR] Falha ao gerar dataURL do QR", { error: (err as Error)?.message });
        qrCodeDataUrl = null;
      }
      await persistStatus({ status: qrStatus, qrCodeDataUrl, lastQrAt });
    });

    qrClient.on("authenticated", async (session: any) => {
      const raw = JSON.stringify(session);
      await persistStatus({ sessionDataRaw: raw });
    });

    qrClient.on("ready", async () => {
      logger.info("[WhatsApp-QR] Cliente conectado e pronto!");
      qrStatus = "connected";
      qrCodeDataUrl = null;
      lastError = null;
      connectedPhone = qrClient?.info?.wid?.user || null;
      await persistStatus({ status: qrStatus, qrCodeDataUrl: null, connectedPhone });
    });

    qrClient.on("disconnected", async (reason: string) => {
      logger.warn("[WhatsApp-QR] Cliente desconectado", { reason });
      qrStatus = "disconnected";
      qrCodeDataUrl = null;
      lastError = reason;
      await persistStatus({ status: qrStatus, qrCodeDataUrl: null, lastError });
      qrClient = null;
      await scheduleReconnect();
    });

    qrClient.on("auth_failure", async (msg: string) => {
      logger.error("[WhatsApp-QR] Falha de autenticação", { msg });
      qrStatus = "error";
      lastError = msg;
      qrCodeDataUrl = null;
      await persistStatus({ status: qrStatus, lastError, qrCodeDataUrl: null });
      qrClient = null;
      await scheduleReconnect();
    });

    qrClient.on("message", async (message: Message) => {
      try {
        await handleIncomingMessageQr(message);
      } catch (err) {
        logger.error("[WhatsApp-QR] Erro ao processar mensagem", { error: (err as Error)?.message });
      }
    });

    await Promise.race([
      qrClient.initialize(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("QR init timeout")), INIT_TIMEOUT_MS)),
    ]);
  } catch (error) {
    logger.error("[WhatsApp-QR] Erro ao inicializar cliente", { error: (error as Error)?.message });
    qrStatus = "error";
    lastError = (error as Error)?.message ?? "Erro ao inicializar QR";
    qrClient = null;
    await persistStatus({ status: qrStatus, lastError });
    await releaseLock();
    // Em ambientes reais, o WhatsApp Web pode recarregar/navegar durante o init. Em vez de derrubar o boot,
    // mantemos o status como erro (com mensagem real) e tentamos reconectar automaticamente.
    await scheduleReconnect().catch(() => null);
    return getQrStatus();
  }

  return getQrStatus();
}

export async function disconnectQr() {
  if (qrClient) {
    await qrClient.destroy().catch(() => null);
    qrClient = null;
  }
  qrStatus = "disconnected";
  qrCodeDataUrl = null;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  await releaseLock();
  await persistStatus({ status: qrStatus, qrCodeDataUrl: null });
}

export async function sendQrMessage(phone: string, message: string) {
  if (!qrClient || qrStatus !== "connected") {
    return { success: false, error: "Sessão QR não está conectada" };
  }
  try {
    const base = normalizeOutgoingPhone(phone);
    if (!base) {
      return { success: false, error: "Telefone inválido para envio" };
    }

    const variants: string[] = [];
    // 1) base com DDI
    variants.push(base);
    // 2) base sem DDI (caso sessão esteja usando formato local)
    if (base.startsWith(DEFAULT_COUNTRY_CODE)) {
      variants.push(base.slice(DEFAULT_COUNTRY_CODE.length));
    }
    // 3) inserir 9 após DDD (com DDI)
    if (base.startsWith(DEFAULT_COUNTRY_CODE) && base.length === DEFAULT_COUNTRY_CODE.length + 10) {
      const ddd = base.slice(DEFAULT_COUNTRY_CODE.length, DEFAULT_COUNTRY_CODE.length + 2);
      const rest = base.slice(DEFAULT_COUNTRY_CODE.length + 2);
      variants.push(`${DEFAULT_COUNTRY_CODE}${ddd}9${rest}`);
    }
    // 4) inserir 9 após DDD (sem DDI)
    if (base.startsWith(DEFAULT_COUNTRY_CODE) && base.length === DEFAULT_COUNTRY_CODE.length + 10) {
      const local = base.slice(DEFAULT_COUNTRY_CODE.length);
      const ddd = local.slice(0, 2);
      const rest = local.slice(2);
      variants.push(`${ddd}9${rest}`);
    }
    // 5) últimos 11 dígitos com DDI
    if (base.length > DEFAULT_COUNTRY_CODE.length + 11) {
      const last11 = base.slice(-11);
      variants.push(`${DEFAULT_COUNTRY_CODE}${last11}`);
    }

    let sent = null;
    let lastErr: string | undefined;

    for (const v of variants) {
      try {
        const numberId = await qrClient.getNumberId(`${v}@c.us`);
        if (!numberId) {
          lastErr = "Número não encontrado no WhatsApp";
          continue;
        }
        const chatId = (numberId as any)?._serialized || `${numberId.user ?? v}@${numberId.server ?? "c.us"}`;
        const result = await qrClient.sendMessage(chatId, message);
        sent = result?.id?._serialized ?? null;
        break;
      } catch (err: any) {
        lastErr = err?.message;
        logger.error("[WhatsApp-QR] Falha variante envio", { variant: v, error: err?.message });
        continue;
      }
    }

    if (!sent) {
      return { success: false, error: lastErr || "Falha ao enviar via QR" };
    }

    return { success: true, messageId: sent };
  } catch (error) {
    logger.error("[WhatsApp-QR] Erro ao enviar mensagem", { error: (error as Error)?.message });
    return { success: false, error: (error as Error)?.message ?? "Erro ao enviar via QR" };
  }
}

export async function sendQrMediaBase64(phone: string, mimeType: string, base64Data: string, fileName?: string) {
  if (!qrClient || qrStatus !== "connected") {
    return { success: false, error: "Sessão QR não está conectada" };
  }
  try {
    const base = normalizeOutgoingPhone(phone);
    if (!base) {
      return { success: false, error: "Telefone inválido para envio" };
    }

    const variants: string[] = [];
    variants.push(base);
    if (base.startsWith(DEFAULT_COUNTRY_CODE)) {
      variants.push(base.slice(DEFAULT_COUNTRY_CODE.length));
    }
    if (base.startsWith(DEFAULT_COUNTRY_CODE) && base.length === DEFAULT_COUNTRY_CODE.length + 10) {
      const ddd = base.slice(DEFAULT_COUNTRY_CODE.length, DEFAULT_COUNTRY_CODE.length + 2);
      const rest = base.slice(DEFAULT_COUNTRY_CODE.length + 2);
      variants.push(`${DEFAULT_COUNTRY_CODE}${ddd}9${rest}`);
      const local = base.slice(DEFAULT_COUNTRY_CODE.length);
      variants.push(`${ddd}9${rest}`);
    }
    if (base.length > DEFAULT_COUNTRY_CODE.length + 11) {
      const last11 = base.slice(-11);
      variants.push(`${DEFAULT_COUNTRY_CODE}${last11}`);
    }

    const media = new MessageMedia(mimeType, base64Data, fileName || "arquivo");
    let sent = null;
    let lastErr: string | undefined;

    for (const v of variants) {
      try {
        const numberId = await qrClient.getNumberId(`${v}@c.us`);
        if (!numberId) {
          lastErr = "Número não encontrado no WhatsApp";
          continue;
        }
        const chatId = (numberId as any)?._serialized || `${numberId.user ?? v}@${numberId.server ?? "c.us"}`;
        const result = await qrClient.sendMessage(chatId, media);
        sent = result?.id?._serialized ?? null;
        break;
      } catch (err: any) {
        lastErr = err?.message;
        logger.error("[WhatsApp-QR] Falha variante envio mídia", { variant: v, error: err?.message });
        continue;
      }
    }

    if (!sent) {
      return { success: false, error: lastErr || "Falha ao enviar mídia via QR" };
    }

    return { success: true, messageId: sent };
  } catch (error) {
    logger.error("[WhatsApp-QR] Erro ao enviar mídia", { error: (error as Error)?.message });
    return { success: false, error: (error as Error)?.message ?? "Erro ao enviar mídia via QR" };
  }
}

async function handleIncomingMessageQr(message: Message) {
  if (message.from.includes("@g.us") || message.from.includes("status@broadcast")) {
    return;
  }

  // Log detalhado permanente do payload da mensagem (modo QR).
  const contact = await message.getContact().catch(() => null);
  const contactIdSerialized = (contact as any)?.id?._serialized ?? null;
  const contactNumberDigits = (contact as any)?.number
    ? String((contact as any).number).replace(/\D/g, "")
    : null;
  const contactIdUserDigits = (contact as any)?.id?.user
    ? String((contact as any).id.user).replace(/\D/g, "")
    : null;
  let contactAvatar: string | null = null;
  try {
    contactAvatar = (contact as any)?.avatar ?? null;
  } catch {
    // ignore
  }
  // Tentativa extra de resolução de número real quando vier @lid: usar getNumberId no from.
  let numberIdLookup: any = null;
  try {
    const lidDigits = String(message.from || "").replace(/\D/g, "");
    if (lidDigits) {
      numberIdLookup = await qrClient.getNumberId(`${lidDigits}@c.us`);
    }
  } catch (err) {
    // silencioso
  }

  // Tentativa adicional: resolver pelo chat (fonte mais estável para identificar o número real).
  let chatUserDigits: string | null = null;
  try {
    const chat = await message.getChat();
    const chatUser = (chat as any)?.id?.user ?? null;
    if (chatUser) chatUserDigits = String(chatUser).replace(/\D/g, "");
  } catch {
    // silencioso
  }

  // Tentativa "hardcore" via Store.Lid em dev, quando ainda for @lid.
  let lidResolvedDigits: string | null = null;
  if (IS_DEV && message.from.includes("@lid")) {
    try {
      const page = (qrClient as any)?.pupPage;
      if (page && page.evaluate) {
        const resolved = await page.evaluate((lid: string) => {
          try {
            const store = (window as any)?.Store;
            const mapped = store?.Lid?.get?.(lid);
            const user =
              mapped?.user ||
              mapped?.id?.user ||
              mapped?.id ||
              (typeof mapped === "string" ? mapped : null);
            if (!user) return null;
            return String(user).replace(/\D/g, "");
          } catch (e) {
            return null;
          }
        }, message.from);
        if (resolved) {
          lidResolvedDigits = resolved;
        }
      }
    } catch {
      // silencioso
    }
  }

  logger.info("[WhatsApp-QR] Payload mensagem", {
    id: (message.id as any)?._serialized ?? null,
    from: message.from,
    to: (message as any)?.to ?? null,
    author: (message as any)?.author ?? null,
    timestamp: message.timestamp,
    type: message.type,
    bodyPreview: message.body ? message.body.slice(0, 300) : null,
    hasMedia: message.hasMedia,
    ack: message.ack,
    fromMe: message.fromMe,
    deviceType: (message as any)?.deviceType ?? null,
    isStatus: (message as any)?.isStatus ?? null,
    isStarred: (message as any)?.isStarred ?? null,
    contact: contact
      ? {
          id: contactIdSerialized,
          userDigits: contactIdUserDigits,
          number: (contact as any)?.number ?? null,
          numberDigits: contactNumberDigits,
          name: contact.name ?? null,
          pushname: (contact as any)?.pushname ?? null,
          shortName: (contact as any)?.shortName ?? null,
          isBusiness: (contact as any)?.isBusiness ?? null,
          isEnterprise: (contact as any)?.isEnterprise ?? null,
          verifiedName: (contact as any)?.verifiedName ?? null,
          formattedName: (contact as any)?.formattedName ?? null,
          avatar: contactAvatar,
        }
      : null,
    numberIdLookup: numberIdLookup
      ? {
          user: (numberIdLookup as any)?.user ?? null,
          server: (numberIdLookup as any)?.server ?? null,
          _serialized: (numberIdLookup as any)?._serialized ?? null,
        }
      : null,
    chatResolved: chatUserDigits,
    lidResolved: lidResolvedDigits,
    rawId: {
      serialized: (message as any)?.id?._serialized ?? null,
      remote: (message as any)?.id?.remote ?? null,
      participant: (message as any)?.id?.participant ?? null,
      fromMe: (message as any)?.id?.fromMe ?? null,
      id: (message as any)?.id?.id ?? null,
    },
  });

  // Sempre preferir o número real vindo do contato para casos @lid.
  const phone =
    contactNumberDigits ||
    chatUserDigits ||
    contactIdUserDigits ||
    lidResolvedDigits ||
    (numberIdLookup?.user ? String(numberIdLookup.user).replace(/\D/g, "") : null) ||
    normalizeIncomingPhone(message.from);
  const messageText = message.body;
  logger.info("[WhatsApp-QR] Mensagem recebida", {
    from: message.from,
    contactId: contactIdSerialized,
    contactNumber: contactNumberDigits,
    contactAvatar: contactAvatar,
    chatResolved: chatUserDigits,
    lidResolved: lidResolvedDigits,
    numberIdLookup: numberIdLookup
      ? {
          user: (numberIdLookup as any)?.user ?? null,
          server: (numberIdLookup as any)?.server ?? null,
          _serialized: (numberIdLookup as any)?._serialized ?? null,
        }
      : null,
    phoneNormalized: phone,
  });

  let cooperado = await db.getCooperadoByPhone(phone);
  let ticket = null;

  if (cooperado) {
    const tickets = await db.getAllTickets({
      cooperadoId: cooperado.id,
    });
    ticket = tickets.find(
      (t) =>
        t.status === "aberto" ||
        t.status === "em_andamento" ||
        t.status === "aguardando_cooperado"
    );
  }

  // Se não achou ticket via cooperado, tenta encontrar ticket aberto pelo telefone (mesmo sem cooperado).
  if (!ticket) {
    const ticketByPhone = await db.findOpenTicketByPhone(phone);
    if (ticketByPhone) {
      ticket = ticketByPhone;
      // Se achou ticket e não tinha cooperado identificado, tenta vincular agora
      if (!cooperado && ticketByPhone.cooperadoId) {
        cooperado = await db.getCooperadoById(ticketByPhone.cooperadoId);
      }
    }
  }

  // Se já existe ticket aberto, apenas anexa a mensagem (THREADING)
  // Se já existe ticket aberto, apenas anexa a mensagem (THREADING)
  if (ticket) {
    logger.info(`[WhatsApp-QR] Anexando mensagem ao ticket existente #${ticket.protocol}`);
  } 
  
  // Se NÃO existe ticket, cria um novo
  else {
    let contractId = cooperado?.contractId || (await db.getSpecialContract())?.id;
    if (!contractId) {
      const allContracts = await db.getAllContracts({ status: "ativo" });
      contractId = allContracts[0]?.id;
    }
    
    if (!contractId) {
      logger.error("[WhatsApp-QR] Nenhum contrato disponível para criar ticket");
      console.log("[WhatsApp-QR-DEBUG] Falha: Sem contrato ativo encontrado.");
      return;
    }

    const departments = await db.getAllDepartments();
    const atendimentoDept =
      departments.find((d) => d.name?.toLowerCase() === "atendimento") || departments[0];
      
    if (!atendimentoDept) {
      logger.error("[WhatsApp-QR] Nenhum departamento disponível para criar ticket");
      return;
    }

    let reasons = await db.getAllAttendanceReasons();
    let defaultReason = reasons[0];
    if (!defaultReason) {
       const newId = await db.createAttendanceReason({
        name: "Atendimento WhatsApp",
        description: "Criado automaticamente para integração WhatsApp",
        slaHours: 48,
        isActive: true,
      } as any);
      reasons = await db.getAllAttendanceReasons();
      defaultReason = reasons.find(r => r.id === newId) || reasons[0];
    }

    const INITIAL_PRIORITY = "media";

    logger.info("[WhatsApp-QR] Criando novo ticket (Automático)");
    const result = await db.createTicket({
      cooperadoId: cooperado?.id || null,
      contractId,
      reasonId: defaultReason.id || 1,
      description: `Atendimento via WhatsApp (QR) - tel:${phone} - ${messageText.substring(0, 80)}`,
      priority: INITIAL_PRIORITY,
      currentDepartmentId: atendimentoDept.id,
      status: "aberto",
      openedAt: new Date(),
    });

    if (result) {
        // Enviar mensagem de boas vindas
        await sendQrMessage(phone, `Olá! Seu atendimento foi registrado com o protocolo *${result.protocol}*. Em breve um de nossos atendentes irá responder.`);
        
        // Atualizar a variável ticket para usar na inserção da mensagem abaixo
        ticket = await db.getTicketById(Number(result.id));
        
        if (ticket?.id && ticket.assignedTo) {
            await db.createTicketHistory({
                ticketId: Number(ticket.id),
                userId: Number(ticket.assignedTo),
                action: "ticket_created_whatsapp_qr",
                oldValue: null,
                newValue: ticket.protocol,
                comment: "Ticket criado automaticamente via WhatsApp (QR)",
            });
        }
    }
  }

  if (!ticket) {
    logger.error("[WhatsApp-QR] Não foi possível criar/encontrar ticket");
    return;
  }

  // Anexar mensagem ao ticket (seja novo ou existente)
  await db.createTicketMessage({
    ticketId: Number(ticket.id),
    senderType: "cooperado",
    senderId: null,
    message: messageText,
    whatsappMessageId: message.id._serialized,
    isFromWhatsapp: true,
  });

  // Atualizar status para em_andamento se estiver fechado (o que não deveria acontecer aqui pela logica acima)
  // Mas se for threading em ticket aberto, mantemos status atual ou definimos regra.
  // O requisito diz: "Enquanto o ticket... não possuir status Fechado: anexar... não criar novos".
  // E "Status Inicial: Aguardando Atendimento" (que mapeamos para aberto/id1).
  // Se o cliente manda msg em ticket existente, geralmente o status muda para "Aguardando Atendimento" (cliente falou).
  // Vou setar para 'aberto' (Aguardando Atendimento) se o cliente fala.

  if (ticket.status !== 'aberto') {
      await db.updateTicket(Number(ticket.id), { status: "aberto" });
  }

  await db.updateTicketInteraction(Number(ticket.id));
}

async function scheduleReconnect() {
  const activeType = await getActiveType();
  if (activeType !== "qr") return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
  }
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      if (!qrClient) {
        logger.info("[WhatsApp-QR] Tentando reconectar sessão QR");
        await initializeQrSession();
      }
    } catch (error) {
      logger.error("[WhatsApp-QR] Reconnect falhou", { error: (error as Error)?.message });
    }
  }, 10000);
}

function normalizeOutgoingPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith(DEFAULT_COUNTRY_CODE)) return digits;
  return `${DEFAULT_COUNTRY_CODE}${digits}`;
}

function normalizeIncomingPhone(raw: string): string {
  const digits = raw.replace(/@.*/, "").replace(/\D/g, "");
  if (!digits) return "";
  // Se vier com DDI+11 dígitos
  if (digits.startsWith(DEFAULT_COUNTRY_CODE) && digits.length === DEFAULT_COUNTRY_CODE.length + 11) {
    return digits;
  }
  // Se vier maior que o esperado, manter os últimos 11 dígitos e prefixar DDI
  if (digits.length > DEFAULT_COUNTRY_CODE.length + 11) {
    const last11 = digits.slice(-11);
    return `${DEFAULT_COUNTRY_CODE}${last11}`;
  }
  // Se vier apenas 11 dígitos (sem DDI), prefixa DDI
  if (digits.length === 11) {
    return `${DEFAULT_COUNTRY_CODE}${digits}`;
  }
  // Caso contrário, retorna o que tiver
  return digits;
}

async function ensureCooperadoRecord(phoneDigits: string) {
  if (!phoneDigits) return null;
  const existing = await db.getCooperadoByPhone(phoneDigits);
  if (existing) {
    if (!existing.whatsappNumber) {
      await db.updateCooperado(existing.id, { whatsappNumber: phoneDigits });
    }
    return existing;
  }

  const reg = Number(`${Date.now() % 1_000_000_000_000}`);
  const name = `WhatsApp ${phoneDigits}`;
  try {
    const cooperadoId = await db.createCooperado({
      registrationNumber: reg,
      name,
      document: phoneDigits.slice(-11),
      status: "ativo",
      contractId: null,
      whatsappNumber: phoneDigits,
    });
    await db.addCooperadoPhone({
      cooperadoId,
      phone: phoneDigits,
      phoneType: "whatsapp",
      isActive: true,
    });
    const created = await db.getCooperadoById(cooperadoId);
    return created ?? null;
  } catch (error) {
    logger.warn("[WhatsApp-QR] Falha ao criar cooperado automático", { error: (error as Error)?.message });
    return null;
  }
}

async function tryAcquireLock(): Promise<boolean> {
  const client = await db.getDb();
  if (!client) return true;
  try {
    const rows = await client.execute(
      sql`SELECT GET_LOCK(${LOCK_NAME}, ${LOCK_TIMEOUT_SEC}) as locked`
    );
    const locked =
      Array.isArray((rows as any)[0]) && (rows as any)[0][0]?.locked !== undefined
        ? (rows as any)[0][0].locked
        : (rows as any)[0]?.locked;
    return locked === 1 || locked === "1";
  } catch (error) {
    logger.warn("[WhatsApp-QR] Falha ao tentar obter lock do BD", { error: (error as Error)?.message });
    return true; // fallback: não bloquear se BD não suportar
  }
}

async function releaseLock() {
  const client = await db.getDb();
  if (!client) return;
  try {
    await client.execute(sql`SELECT RELEASE_LOCK(${LOCK_NAME})`);
  } catch {
    // ignora erros ao liberar lock
  }
}

