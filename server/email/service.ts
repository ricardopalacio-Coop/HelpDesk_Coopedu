import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { addEmailTestLog, getEmailAccountById, getEmailCredential, markEmailCredentialValidated, updateEmailAccountStatus } from "../db";
import { logger } from "../_core/logger";
import { decryptSecret } from "./crypto";
import { testPop3Connection } from "./pop3";

type TestType = "smtp" | "imap" | "pop3";

type TestInput = {
  accountId: number;
  type: TestType;
};

type ConnectionResult = { ok: true; message?: string } | { ok: false; error: string };

async function getCreds(accountId: number, protocol: "smtp" | "imap" | "pop3") {
  const account = await getEmailAccountById(accountId);
  const credential = await getEmailCredential(accountId, protocol);
  if (!account || !credential) {
    throw new Error("Conta ou credencial não encontrada");
  }
  const password =
    decryptSecret(credential.passwordEncrypted) ||
    credential.passwordEncrypted ||
    "";
  return { account, credential, password };
}

async function testSmtp(accountId: number): Promise<ConnectionResult> {
  try {
    const { account, credential, password } = await getCreds(accountId, "smtp");
    const transporter = nodemailer.createTransport({
      host: credential.host,
      port: credential.port,
      secure: credential.secure === "ssl",
      auth: {
        user: credential.username,
        pass: password,
      },
    });
    await transporter.verify();
    await addEmailTestLog({
      accountId,
      type: "smtp",
      success: true,
      message: "Conexão SMTP verificada",
      details: { host: credential.host, port: credential.port, secure: credential.secure },
    });
    await markEmailCredentialValidated(credential.id);
    await updateEmailAccountStatus(accountId, "active");
    return { ok: true, message: "SMTP OK" };
  } catch (error) {
    const msg = (error as Error)?.message || "Falha SMTP";
    logger.error("[Email] SMTP test failed", { error: msg });
    await addEmailTestLog({
      accountId,
      type: "smtp",
      success: false,
      message: msg,
      details: { stack: (error as Error)?.stack },
    });
    await updateEmailAccountStatus(accountId, "error");
    return { ok: false, error: msg };
  }
}

async function testImap(accountId: number): Promise<ConnectionResult> {
  try {
    const { credential, password } = await getCreds(accountId, "imap");
    const client = new ImapFlow({
      host: credential.host,
      port: credential.port,
      secure: credential.secure !== "none",
      auth: {
        user: credential.username,
        pass: password,
      },
      logger: false,
    });
    await client.connect();
    await client.logout();
    await addEmailTestLog({
      accountId,
      type: "imap",
      success: true,
      message: "Conexão IMAP verificada",
      details: { host: credential.host, port: credential.port, secure: credential.secure },
    });
    await markEmailCredentialValidated(credential.id);
    return { ok: true, message: "IMAP OK" };
  } catch (error) {
    const msg = (error as Error)?.message || "Falha IMAP";
    logger.error("[Email] IMAP test failed", { error: msg });
    await addEmailTestLog({
      accountId,
      type: "imap",
      success: false,
      message: msg,
      details: { stack: (error as Error)?.stack },
    });
    return { ok: false, error: msg };
  }
}

async function testPop3(accountId: number): Promise<ConnectionResult> {
  try {
    const { credential, password } = await getCreds(accountId, "pop3");
    await testPop3Connection({
      host: credential.host,
      port: credential.port,
      secure: credential.secure !== "none",
      username: credential.username,
      password,
    });
    await addEmailTestLog({
      accountId,
      type: "pop3",
      success: true,
      message: "Conexão POP3 verificada",
      details: { host: credential.host, port: credential.port, secure: credential.secure },
    });
    await markEmailCredentialValidated(credential.id);
    return { ok: true, message: "POP3 OK" };
  } catch (error) {
    const msg = (error as Error)?.message || "Falha POP3";
    logger.error("[Email] POP3 test failed", { error: msg });
    await addEmailTestLog({
      accountId,
      type: "pop3",
      success: false,
      message: msg,
      details: { stack: (error as Error)?.stack },
    });
    return { ok: false, error: msg };
  }
}

export async function testEmailConnection(input: TestInput) {
  switch (input.type) {
    case "smtp":
      return testSmtp(input.accountId);
    case "imap":
      return testImap(input.accountId);
    case "pop3":
      return testPop3(input.accountId);
    default:
      return { ok: false, error: "Tipo de teste inválido" };
  }
}

