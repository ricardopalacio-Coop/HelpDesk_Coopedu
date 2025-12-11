import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { TrpcContext } from "./context";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_PATH = path.resolve(__dirname, "../../ações.log");

function sanitize(value: string | null | undefined) {
  if (!value) return "-";
  return value.replace(/[;\r\n]+/g, " ").trim() || "-";
}

function formatDate(now: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(now);
}

function formatTime(now: Date) {
  return now.toLocaleTimeString("pt-BR", { hour12: false, timeZone: "America/Sao_Paulo" });
}

export async function logUserAction(params: { ctx: TrpcContext; action: string; page?: string }) {
  const { ctx, action, page } = params;
  const now = new Date();

  const userName = sanitize(
    ctx.backendUser?.name ||
      ctx.user?.name ||
      ctx.user?.email ||
      (ctx.user ? `user#${ctx.user.id}` : "anon")
  );

  const rawPage =
    page ??
    ctx.req?.headers["x-page"] ??
    ctx.req?.headers["referer"] ??
    ctx.req?.headers["referer".toLowerCase()];

  const pageValue = sanitize(Array.isArray(rawPage) ? rawPage.join(",") : (rawPage as string | undefined));
  const line = `${formatDate(now)};${formatTime(now)};${userName};${pageValue};${sanitize(action)};\n`;

  try {
    await fs.promises.appendFile(LOG_PATH, line, { encoding: "utf8" });
  } catch (error) {
    console.error("Falha ao gravar ações.log", error);
  }
}

