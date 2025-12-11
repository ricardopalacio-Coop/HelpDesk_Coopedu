import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { logger } from "../_core/logger";
import {
  listEmailAccounts,
  getEmailCredential,
  addEmailTestLog,
  recordEmailEvent,
  getEmailEventByMessageId,
  setEmailEventTicket,
  updateEmailAccountStatus,
  getTicketByProtocol,
  createTicketMessage,
  createTicket,
  getEmailAccountById,
} from "../db";
import { decryptSecret } from "./crypto";
import { storagePut } from "../storage";

const POLLING_MS = 60_000;

async function resolveTicketId(parsed: any) {
  // 1) In-Reply-To -> email_events.messageId
  const inReplyTo = Array.isArray(parsed.inReplyTo) ? parsed.inReplyTo[0] : parsed.inReplyTo;
  if (inReplyTo) {
    const event = await getEmailEventByMessageId(inReplyTo);
    if (event?.ticketId) return event.ticketId;
  }

  // 2) Assunto com [#TICKET-<protocol>]
  const subject: string = parsed.subject || "";
  const match = subject.match(/\[#TICKET-([A-Za-z0-9_-]+)\]/);
  if (match) {
    const protocol = match[1];
    const ticket = await getTicketByProtocol(protocol);
    if (ticket) return ticket.id;
  }

  return null;
}

function truncate(str: string, max = 4000) {
  if (!str) return "";
  return str.length > max ? `${str.slice(0, max)}...` : str;
}

async function uploadAttachments(accountId: number, attachments: any[], maxBytes: number) {
  const uploaded: Array<{ url: string; fileName: string }> = [];
  for (const att of attachments) {
    if (!att || !att.content) continue;
    const buf: Buffer = Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content);
    const size = buf.byteLength;
    if (size > maxBytes) {
      continue;
    }
    const fileName = att.filename || `attachment-${Date.now()}`;
    const key = `emails/${accountId}/${Date.now()}-${fileName}`;
    try {
      const stored = await storagePut(key, buf, att.contentType || "application/octet-stream");
      uploaded.push({ url: stored.url, fileName });
    } catch (err) {
      logger.warn("[Email] Falha ao salvar anexo", { error: (err as Error)?.message });
    }
  }
  return uploaded;
}

async function processMessage(accountId: number, parsed: any, accountDefaults: any) {
  const messageId: string | null = parsed.messageId || null;
  const subject: string | null = parsed.subject || null;
  const text = parsed.text || parsed.html || "(sem corpo)";
  const attachments = Array.isArray(parsed.attachments) ? parsed.attachments : [];

  const ticketId = await resolveTicketId(parsed);

  const eventId = await recordEmailEvent({
    accountId,
    direction: "inbound",
    status: ticketId ? "received" : "skipped",
    messageId,
    inReplyTo: Array.isArray(parsed.inReplyTo) ? parsed.inReplyTo[0] : parsed.inReplyTo || null,
    subject,
    ticketId: ticketId ?? null,
    error: ticketId ? null : "Ticket não encontrado para este e-mail",
  });

  const maxBytes = (accountDefaults.maxAttachmentMb ?? 10) * 1024 * 1024;

  if (ticketId) {
    await createTicketMessage({
      ticketId,
      senderType: "cooperado",
      senderId: null,
      message: truncate(text),
      mediaUrl: null,
      isFromWhatsapp: false,
    });
    const uploaded = await uploadAttachments(accountId, attachments, maxBytes);
    for (const att of uploaded) {
      await createTicketMessage({
        ticketId,
        senderType: "cooperado",
        senderId: null,
        message: `Anexo: ${att.fileName}`,
        mediaUrl: att.url,
        isFromWhatsapp: false,
      });
    }
    if (messageId) {
      await setEmailEventTicket(eventId, ticketId);
    }
    return;
  }

  // Criar ticket novo se defaults mínimos estiverem configurados
  if (!accountDefaults.reasonId || !accountDefaults.departmentId) {
    await recordEmailEvent({
      accountId,
      direction: "inbound",
      status: "skipped",
      messageId,
      inReplyTo: Array.isArray(parsed.inReplyTo) ? parsed.inReplyTo[0] : parsed.inReplyTo || null,
      subject,
      ticketId: null,
      error: "Defaults incompletos (contrato, motivo ou departamento ausente)",
    });
    return;
  }

  const createdTicketId = await createTicket({
    cooperadoId: null,
    contractId: accountDefaults.defaultContractId,
    reasonId: accountDefaults.reasonId,
    description: truncate(subject || text || "Nova mensagem por e-mail"),
    priority: "media",
    currentDepartmentId: accountDefaults.departmentId,
    assignedTo: null,
    openedAt: new Date(),
    status: "aberto",
  });

  await createTicketMessage({
    ticketId: createdTicketId,
    senderType: "cooperado",
    senderId: null,
    message: truncate(text),
    mediaUrl: null,
    isFromWhatsapp: false,
  });

  const uploaded = await uploadAttachments(accountId, attachments, maxBytes);
  for (const att of uploaded) {
    await createTicketMessage({
      ticketId: createdTicketId,
      senderType: "cooperado",
      senderId: null,
      message: `Anexo: ${att.fileName}`,
      mediaUrl: att.url,
      isFromWhatsapp: false,
    });
  }

  await setEmailEventTicket(eventId, createdTicketId);
}

async function processAccount(accountId: number) {
  const cred = await getEmailCredential(accountId, "imap");
  const account = await getEmailAccountById(accountId);
  if (!cred || !account) return;

  const pass = decryptSecret(cred.passwordEncrypted) || cred.passwordEncrypted || "";

  const client = new ImapFlow({
    host: cred.host,
    port: cred.port,
    secure: cred.secure !== "none",
    auth: { user: cred.username, pass },
    logger: false,
  });

  try {
    await client.connect();
    await client.selectMailbox("INBOX");
    const messages = await client.search({ seen: false }, { uid: true });

    for (const uid of messages) {
      const { source } = await client.download(uid);
      const parsed = await simpleParser(source);
      await processMessage(accountId, parsed, account);
      await client.messageFlagsAdd(uid, ["\\Seen"]);
    }

    await client.logout();
    await addEmailTestLog({
      accountId,
      type: "imap",
      success: true,
      message: "Leitura IMAP OK",
      details: { processed: messages.length },
    });
    await updateEmailAccountStatus(accountId, "active");
  } catch (error) {
    const msg = (error as Error)?.message || "Falha IMAP polling";
    logger.error("[Email] Polling IMAP falhou", { error: msg });
    await addEmailTestLog({
      accountId,
      type: "imap",
      success: false,
      message: msg,
      details: { stack: (error as Error)?.stack },
    });
    await updateEmailAccountStatus(accountId, "error");
  }
}

export function startEmailPolling() {
  const tick = async () => {
    try {
      const accounts = await listEmailAccounts();
      const active = accounts.filter((a) => a.status !== "inactive");
      for (const account of active) {
        await processAccount(account.id);
      }
    } catch (error) {
      logger.error("[Email] Loop polling falhou", { error: (error as Error)?.message });
    }
  };

  // dispara imediatamente e agenda
  tick();
  setInterval(tick, POLLING_MS);
}

