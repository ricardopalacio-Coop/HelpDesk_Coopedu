import axios from "axios";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import * as db from "../db";
import { createTicketHistory } from "../db";
import { logger } from "../_core/logger";

type ConnectionStatus =
  | "connected"
  | "disconnected"
  | "not_configured"
  | "disabled"
  | "error";

type StoredWhatsAppConfig = {
  phoneNumberId?: string;
  businessAccountId?: string;
  phoneNumber?: string;
  appId?: string;
  webhookUrl?: string;
  verifyTokenHash?: string;
  verifyTokenHint?: string;
  accessTokenEncrypted?: string;
  accessTokenHint?: string;
  appSecretEncrypted?: string;
  appSecretHint?: string;
  lastTestAt?: string | null;
  lastWebhookAt?: string | null;
  lastError?: string | null;
  status?: ConnectionStatus;
  integrationType?: "cloud_api" | "qr";
};

type ConfigSummary = {
  phoneNumberId: string | null;
  businessAccountId: string | null;
  phoneNumber: string | null;
  appId: string | null;
  webhookUrl: string | null;
  hasAccessToken: boolean;
  hasVerifyToken: boolean;
  hasAppSecret: boolean;
  accessTokenHint: string | null;
  verifyTokenHint: string | null;
  appSecretHint: string | null;
  status: ConnectionStatus;
  enabled: boolean;
  lastError: string | null;
  lastTestAt: string | null;
  lastWebhookAt: string | null;
  source: {
    accessToken: "env" | "db" | "missing";
    verifyToken: "env" | "db" | "missing";
    appSecret: "env" | "db" | "missing";
  };
};

const SESSION_NAME = "whatsapp-cloud-api";
const DEFAULT_COUNTRY_CODE = (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "55").replace(
  /\D/g,
  ""
);
const REQUEST_TIMEOUT_MS = Number(process.env.WHATSAPP_TIMEOUT_MS ?? "15000");
const GRAPH_API_BASE = process.env.WHATSAPP_GRAPH_API_URL ?? "https://graph.facebook.com";
const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION ?? "v20.0";
const whatsappEnabled =
  (process.env.WHATSAPP_ENABLED ?? "true").toLowerCase() !== "false";

let cachedConfig: StoredWhatsAppConfig | null = null;

const cryptoKeyMaterial = process.env.WHATSAPP_CRYPTO_KEY;

function nowIso() {
  return new Date().toISOString();
}

function maskToken(token?: string | null) {
  if (!token) return null;
  const clean = token.trim();
  if (clean.length <= 4) return "*".repeat(clean.length);
  return `${"*".repeat(Math.max(clean.length - 4, 4))}${clean.slice(-4)}`;
}

function getEncryptionKey(): Buffer {
  if (!cryptoKeyMaterial || cryptoKeyMaterial.trim().length < 16) {
    throw new Error(
      "WHATSAPP_CRYPTO_KEY ausente ou curto demais. Defina uma chave forte (>=32 chars)."
    );
  }
  const key = crypto.createHash("sha256").update(cryptoKeyMaterial).digest();
  return key;
}

function encryptSecret(secret: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${tag.toString("hex")}.${encrypted.toString("hex")}`;
}

function decryptSecret(payload?: string | null): string | null {
  if (!payload) return null;
  try {
    const key = getEncryptionKey();
    const [ivHex, tagHex, dataHex] = payload.split(".");
    if (!ivHex || !tagHex || !dataHex) return null;
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
    return decrypted.toString("utf8");
  } catch (error) {
    logger.warn("[WhatsApp] Falha ao descriptografar segredo", {
      error: (error as Error)?.message,
    });
    return null;
  }
}

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function normalizeToE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) {
    throw new Error("Número de telefone inválido");
  }
  if (digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    return `+${digits}`;
  }
  return `+${DEFAULT_COUNTRY_CODE}${digits}`;
}

function normalizeForLookup(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  return digits;
}

async function getSessionRow() {
  const client = await db.getDb();
  if (!client) return null;
  const result = await client
    .select()
    .from(db.whatsappSessions)
    .where(eq(db.whatsappSessions.sessionName, SESSION_NAME))
    .limit(1);
  return result[0] ?? null;
}

async function persistSessionData(
  patch: Partial<StoredWhatsAppConfig>,
  overrideStatus?: ConnectionStatus
) {
  const client = await db.getDb();
  if (!client) {
    logger.warn("[WhatsApp] Banco indisponível para persistir configuração");
    return;
  }

  const existing = await getSessionRow();
  const mergedData: StoredWhatsAppConfig = {
    ...(existing?.sessionData as StoredWhatsAppConfig | undefined),
    ...patch,
    status: overrideStatus ?? patch.status ?? (existing?.sessionData as StoredWhatsAppConfig | undefined)?.status,
    integrationType: "cloud_api",
    lastTestAt: patch.lastTestAt ?? (existing?.sessionData as StoredWhatsAppConfig | undefined)?.lastTestAt ?? null,
    lastWebhookAt:
      patch.lastWebhookAt ?? (existing?.sessionData as StoredWhatsAppConfig | undefined)?.lastWebhookAt ?? null,
    lastError: patch.lastError ?? (existing?.sessionData as StoredWhatsAppConfig | undefined)?.lastError ?? null,
  };

  const statusToPersist: "connected" | "disconnected" | "qr_ready" =
    mergedData.status === "connected" ? "connected" : "disconnected";

  await client
    .insert(db.whatsappSessions)
    .values({
      sessionName: SESSION_NAME,
      phoneNumber: mergedData.phoneNumber ?? existing?.phoneNumber ?? null,
      status: statusToPersist,
      sessionData: mergedData,
      connectedAt:
        statusToPersist === "connected" ? new Date() : existing?.connectedAt ?? null,
      disconnectedAt: statusToPersist === "disconnected" ? new Date() : existing?.disconnectedAt ?? null,
      qrCode: null,
    })
    .onDuplicateKeyUpdate({
      set: {
        phoneNumber: mergedData.phoneNumber ?? existing?.phoneNumber ?? null,
        status: statusToPersist,
        sessionData: mergedData,
        updatedAt: new Date(),
        connectedAt:
          statusToPersist === "connected" ? new Date() : existing?.connectedAt ?? null,
        disconnectedAt: statusToPersist === "disconnected" ? new Date() : existing?.disconnectedAt ?? null,
        qrCode: null,
      },
    });

  cachedConfig = mergedData;
}

async function getStoredConfig(): Promise<StoredWhatsAppConfig> {
  if (cachedConfig) return cachedConfig;
  const row = await getSessionRow();
  cachedConfig = (row?.sessionData as StoredWhatsAppConfig | undefined) ?? {};
  return cachedConfig;
}

function getEnvOrStored<T extends keyof StoredWhatsAppConfig>(
  key: T,
  stored: StoredWhatsAppConfig
): string | null {
  switch (key) {
    case "phoneNumberId":
      return process.env.WHATSAPP_PHONE_NUMBER_ID ?? stored.phoneNumberId ?? null;
    case "businessAccountId":
      return process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? stored.businessAccountId ?? null;
    case "phoneNumber":
      return process.env.WHATSAPP_PHONE_NUMBER ?? stored.phoneNumber ?? null;
    case "appId":
      return process.env.WHATSAPP_APP_ID ?? stored.appId ?? null;
    case "webhookUrl":
      return process.env.WHATSAPP_WEBHOOK_URL ?? stored.webhookUrl ?? null;
    default:
      return stored[key] ? String(stored[key]) : null;
  }
}

function resolveAccessToken(stored: StoredWhatsAppConfig): { token: string; source: "env" | "db" } | null {
  const envToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (envToken?.trim()) {
    return { token: envToken.trim(), source: "env" };
  }
  const decrypted = decryptSecret(stored.accessTokenEncrypted);
  if (decrypted) {
    return { token: decrypted, source: "db" };
  }
  return null;
}

function resolveVerifyToken(stored: StoredWhatsAppConfig): { hash: string; source: "env" | "db" } | null {
  const envToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (envToken?.trim()) {
    return { hash: hashToken(envToken.trim()), source: "env" };
  }
  if (stored.verifyTokenHash) {
    return { hash: stored.verifyTokenHash, source: "db" };
  }
  return null;
}

function resolveAppSecret(stored: StoredWhatsAppConfig): { secret: string; source: "env" | "db" } | null {
  const envSecret = process.env.WHATSAPP_APP_SECRET;
  if (envSecret?.trim()) {
    return { secret: envSecret.trim(), source: "env" };
  }
  const decrypted = decryptSecret(stored.appSecretEncrypted);
  if (decrypted) {
    return { secret: decrypted, source: "db" };
  }
  return null;
}

async function ensureConfigured() {
  const config = await getStoredConfig();
  const tokenInfo = resolveAccessToken(config);
  const phoneNumberId = getEnvOrStored("phoneNumberId", config);

  if (!whatsappEnabled) {
    throw new Error("Integração do WhatsApp está desabilitada (WHATSAPP_ENABLED=false)");
  }

  if (!phoneNumberId) {
    throw new Error("ID do número do WhatsApp (phone_number_id) não configurado.");
  }

  if (!tokenInfo?.token) {
    throw new Error("Token de acesso do WhatsApp Cloud API não configurado.");
  }

  return { config, token: tokenInfo.token, tokenSource: tokenInfo.source, phoneNumberId };
}

export async function saveConfig(input: {
  phoneNumberId: string;
  businessAccountId?: string | null;
  phoneNumber?: string | null;
  appId?: string | null;
  webhookUrl?: string | null;
  accessToken?: string | null;
  verifyToken?: string | null;
  appSecret?: string | null;
}) {
  const current = await getStoredConfig();
  const patch: StoredWhatsAppConfig = {
    phoneNumberId: input.phoneNumberId?.trim(),
    businessAccountId: input.businessAccountId?.trim() || undefined,
    phoneNumber: input.phoneNumber?.trim() || undefined,
    appId: input.appId?.trim() || undefined,
    webhookUrl: input.webhookUrl?.trim() || undefined,
    status: current.status ?? "disconnected",
  };

  if (input.accessToken) {
    patch.accessTokenEncrypted = encryptSecret(input.accessToken.trim());
    patch.accessTokenHint = maskToken(input.accessToken.trim()) || undefined;
  }

  if (input.verifyToken) {
    patch.verifyTokenHash = hashToken(input.verifyToken.trim());
    patch.verifyTokenHint = maskToken(input.verifyToken.trim()) || undefined;
  }

  if (input.appSecret) {
    patch.appSecretEncrypted = encryptSecret(input.appSecret.trim());
    patch.appSecretHint = maskToken(input.appSecret.trim()) || undefined;
  }

  patch.lastError = null;

  await persistSessionData(patch);
  return getConfigSummary();
}

export async function getConfigSummary(): Promise<ConfigSummary> {
  const stored = await getStoredConfig();
  const accessToken = resolveAccessToken(stored);
  const verifyToken = resolveVerifyToken(stored);
  const appSecret = resolveAppSecret(stored);

  const status: ConnectionStatus =
    !whatsappEnabled
      ? "disabled"
      : !getEnvOrStored("phoneNumberId", stored) || !accessToken
      ? "not_configured"
      : (stored.status as ConnectionStatus) ?? "disconnected";

  return {
    phoneNumberId: getEnvOrStored("phoneNumberId", stored),
    businessAccountId: getEnvOrStored("businessAccountId", stored),
    phoneNumber: getEnvOrStored("phoneNumber", stored),
    appId: getEnvOrStored("appId", stored),
    webhookUrl: getEnvOrStored("webhookUrl", stored),
    hasAccessToken: Boolean(accessToken?.token),
    hasVerifyToken: Boolean(verifyToken?.hash),
    hasAppSecret: Boolean(appSecret?.secret),
    accessTokenHint: accessToken?.source === "db" ? stored.accessTokenHint ?? null : null,
    verifyTokenHint: verifyToken?.source === "db" ? stored.verifyTokenHint ?? null : null,
    appSecretHint: appSecret?.source === "db" ? stored.appSecretHint ?? null : null,
    status,
    enabled: whatsappEnabled,
    lastError: stored.lastError ?? null,
    lastTestAt: stored.lastTestAt ?? null,
    lastWebhookAt: stored.lastWebhookAt ?? null,
    source: {
      accessToken: accessToken ? accessToken.source : "missing",
      verifyToken: verifyToken ? verifyToken.source : "missing",
      appSecret: appSecret ? appSecret.source : "missing",
    },
  };
}

export function getCurrentQRCode(): null {
  // Cloud API não utiliza QR Code
  return null;
}

export async function getConnectionStatus(): Promise<ConnectionStatus> {
  const summary = await getConfigSummary();
  return summary.status;
}

export async function getWhatsappHealth() {
  const summary = await getConfigSummary();
  return {
    enabled: summary.enabled,
    status: summary.status,
    lastError: summary.lastError,
    lastTestAt: summary.lastTestAt,
    lastWebhookAt: summary.lastWebhookAt,
    configured: summary.status !== "not_configured",
  };
}

export async function testConnection() {
  try {
    const { config, token, phoneNumberId } = await ensureConfigured();
    const url = `${GRAPH_API_BASE}/${GRAPH_API_VERSION}/${phoneNumberId}`;
    const response = await axios.get(url, {
      params: { fields: "id,display_phone_number,verified_name" },
      headers: { Authorization: `Bearer ${token}` },
      timeout: REQUEST_TIMEOUT_MS,
    });

    await persistSessionData(
      {
        phoneNumber: config.phoneNumber ?? response.data?.display_phone_number ?? null,
        lastTestAt: nowIso(),
        lastError: null,
        status: "connected",
      },
      "connected"
    );

    return {
      ok: true,
      phoneNumber: response.data?.display_phone_number ?? config.phoneNumber ?? null,
      verifiedName: response.data?.verified_name ?? null,
    };
  } catch (error) {
    const message =
      (error as any)?.response?.data?.error?.message ??
      (error as Error)?.message ??
      "Falha ao testar conexão com WhatsApp Cloud API.";
    logger.error("[WhatsApp] Teste de conexão falhou", { message });
    await persistSessionData(
      { lastError: message, lastTestAt: nowIso(), status: "disconnected" },
      "disconnected"
    );
    return { ok: false, error: message };
  }
}

export async function sendWhatsAppMessage(phone: string, message: string) {
  const { token, phoneNumberId } = await ensureConfigured();

  const to = normalizeToE164(phone);
  try {
    const response = await axios.post(
      `${GRAPH_API_BASE}/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
      {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: message },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        timeout: REQUEST_TIMEOUT_MS,
      }
    );

    const messageId = response.data?.messages?.[0]?.id;
    logger.info("[WhatsApp] Mensagem enviada com sucesso", { to });
    return { success: true, messageId };
  } catch (error) {
    const status = (error as any)?.response?.status;
    const apiError = (error as any)?.response?.data?.error?.message;
    const msg =
      apiError ??
      (error as Error)?.message ??
      "Erro desconhecido ao enviar mensagem via WhatsApp Cloud API";
    logger.error("[WhatsApp] Falha ao enviar mensagem", { to, status, error: msg });
    await persistSessionData({ lastError: msg, status: "disconnected" }, "disconnected");
    return { success: false, error: msg };
  }
}

type IncomingMessagePayload = {
  from: string;
  text: string;
  messageId: string;
  waId?: string;
  profileName?: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
};

async function handleIncomingMessage(payload: IncomingMessagePayload) {
  const phoneDigits = normalizeForLookup(payload.waId || payload.from);
  if (!phoneDigits) {
    logger.warn("[WhatsApp] Telefone inválido recebido no webhook", { from: payload.from });
    return;
  }

  logger.info("[WhatsApp] Mensagem recebida", {
    from: payload.from,
    waId: payload.waId,
    profileName: payload.profileName,
    displayPhoneNumber: payload.displayPhoneNumber,
    verifiedName: payload.verifiedName,
    phoneNormalized: phoneDigits,
  });

  let cooperado = await db.getCooperadoByPhone(phoneDigits);
  if (!cooperado && phoneDigits.startsWith(DEFAULT_COUNTRY_CODE)) {
    cooperado = await db.getCooperadoByPhone(phoneDigits.slice(DEFAULT_COUNTRY_CODE.length));
  }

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

  if (!ticket) {
    let contractId = cooperado?.contractId || (await db.getSpecialContract())?.id;
    if (!contractId) {
      const allContracts = await db.getAllContracts({ status: "ativo" });
      contractId = allContracts[0]?.id;
    }
    if (!contractId) {
      logger.error("[WhatsApp] Nenhum contrato disponível para criar ticket");
      return;
    }

    const departments = await db.getAllDepartments();
    const atendimentoDept = departments.find((d) => d.name === "Atendimento");
    if (!atendimentoDept) {
      logger.error("[WhatsApp] Departamento Atendimento não encontrado");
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
    if (!defaultReason) {
      logger.error("[WhatsApp] Nenhum motivo de atendimento disponível");
      return;
    }

    const result = await db.createTicket({
      cooperadoId: cooperado?.id || null,
      contractId,
      reasonId: defaultReason.id,
      description: `Atendimento via WhatsApp - wa_id:${payload.waId ?? phoneDigits} - nome:${payload.profileName ?? "n/d"} - tel:${phoneDigits} - display:${payload.displayPhoneNumber ?? "n/d"} - verified:${payload.verifiedName ?? "n/d"} - ${payload.text.substring(0, 80)}`,
      priority: "media",
      currentDepartmentId: atendimentoDept.id,
      status: "aberto",
    });

    ticket = await db.getTicketById(Number(result.id));

    if (ticket?.id && ticket.assignedTo) {
      await createTicketHistory({
        ticketId: ticket.id,
        userId: ticket.assignedTo,
        action: "ticket_created_whatsapp",
        oldValue: null,
        newValue: ticket.protocol,
        comment: "Ticket criado automaticamente via WhatsApp (Cloud API)",
      });
    }

    await sendWhatsAppMessage(
      phoneDigits,
      `Olá! Seu atendimento foi registrado com o protocolo *${result.protocol}*. Em breve um de nossos atendentes irá responder.`
    );
  }

  if (!ticket) {
    logger.error("[WhatsApp] Não foi possível criar/encontrar ticket após processamento");
    return;
  }

  await db.createTicketMessage({
    ticketId: Number(ticket.id),
    senderType: "cooperado",
    senderId: null,
    message: payload.text,
    whatsappMessageId: payload.messageId,
    isFromWhatsapp: true,
  });

  await db.updateTicket(Number(ticket.id), { status: "em_andamento" });

  if (ticket.assignedTo) {
    await createTicketHistory({
      ticketId: Number(ticket.id),
      userId: Number(ticket.assignedTo),
      action: "message_received_whatsapp",
      oldValue: null,
      newValue: null,
      comment: payload.text.substring(0, 200),
    });
  }

  await db.updateTicketInteraction(Number(ticket.id));
}

export async function handleWebhookVerification(params: any) {
  const mode = params?.["hub.mode"];
  const token = params?.["hub.verify_token"];
  const challenge = params?.["hub.challenge"];

  const stored = await getStoredConfig();
  const verifyToken = resolveVerifyToken(stored);

  if (mode === "subscribe" && token && challenge && verifyToken?.hash) {
    const incomingHash = hashToken(Array.isArray(token) ? token[0] : String(token));
    if (crypto.timingSafeEqual(Buffer.from(incomingHash), Buffer.from(verifyToken.hash))) {
      await persistSessionData({ lastError: null, status: "connected" }, "connected");
      return { verified: true, challenge: String(challenge) };
    }
  }

  logger.warn("[WhatsApp] Falha na verificação do webhook", { mode, hasToken: Boolean(token) });
  return { verified: false };
}

export async function handleWebhookEvent(body: any, signature: string | undefined, rawBody?: Buffer) {
  // Log detalhado do payload recebido (somente para depuração em ambiente de dev).
  logger.info("[WhatsApp] Webhook bruto", {
    entryCount: body?.entry?.length,
    raw: body,
  });

  const stored = await getStoredConfig();
  const appSecret = resolveAppSecret(stored);

  if (!whatsappEnabled) {
    logger.warn("[WhatsApp] Webhook recebido porém integração está desabilitada");
    return;
  }

  if (!resolveAccessToken(stored) || !getEnvOrStored("phoneNumberId", stored)) {
    logger.warn("[WhatsApp] Webhook recebido mas integração não está configurada");
    return;
  }

  if (appSecret?.secret) {
    const expected = `sha256=${crypto
      .createHmac("sha256", appSecret.secret)
      .update(rawBody ?? Buffer.from(JSON.stringify(body)))
      .digest("hex")}`;
    if (!signature || signature !== expected) {
      logger.warn("[WhatsApp] Assinatura do webhook inválida", { signature });
      return;
    }
  }

  const changes = body?.entry?.flatMap((entry: any) => entry?.changes ?? []) ?? [];
  for (const change of changes) {
    const value = change?.value;
    const messages = value?.messages ?? [];
    const contacts = value?.contacts ?? [];
    const displayPhoneNumber = value?.metadata?.display_phone_number ?? null;
    const verifiedNameMeta = value?.metadata?.verified_name ?? null;

    for (const msg of messages) {
      const from = msg.from ?? contacts[0]?.wa_id;
      const waId = contacts[0]?.wa_id ?? msg.from ?? null;
      const profileName = contacts[0]?.profile?.name || verifiedNameMeta;
      const text =
        msg.text?.body ??
        msg.button?.text ??
        msg.interactive?.button_reply?.title ??
        msg.interactive?.list_reply?.description ??
        "";

      if (!from || !text) continue;

      try {
        await handleIncomingMessage({
          from,
          waId: waId ?? undefined,
          profileName: profileName ?? undefined,
          displayPhoneNumber: displayPhoneNumber ?? undefined,
          verifiedName: verifiedNameMeta ?? profileName ?? undefined,
          text,
          messageId: msg.id,
        });
      } catch (error) {
        logger.error("[WhatsApp] Erro ao processar mensagem recebida", {
          error: (error as Error)?.message,
        });
      }
    }
  }

  await persistSessionData({ lastWebhookAt: nowIso(), lastError: null, status: "connected" }, "connected");
}

export async function initializeWhatsApp() {
  // Para a Cloud API, a "inicialização" é apenas validar a configuração.
  return testConnection();
}

export async function disconnectWhatsApp() {
  await persistSessionData({ status: "disconnected" }, "disconnected");
}
