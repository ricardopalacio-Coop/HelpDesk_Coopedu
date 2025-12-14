import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { handleWebhookEvent, handleWebhookVerification } from "../whatsapp/service";
import { startEmailPolling } from "../email/receiver";
import { getActiveType } from "../whatsapp/config";
import { initializeQrSession } from "../whatsapp/serviceQr";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(
    express.json({
      limit: "50mb",
      verify: (req, _res, buf) => {
        // Guardar o corpo bruto para validar assinatura do webhook do WhatsApp
        (req as any).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Webhook oficial do WhatsApp Cloud API
  app.get("/api/webhooks/whatsapp", async (req, res) => {
    try {
      const result = await handleWebhookVerification(req.query);
      if (result.verified) {
        res.status(200).send(result.challenge ?? "OK");
      } else {
        res.status(403).send("Webhook verification failed");
      }
    } catch (error) {
      console.error("[WhatsApp] Erro na verificação do webhook", error);
      res.status(500).send("internal_error");
    }
  });

  app.post("/api/webhooks/whatsapp", async (req, res) => {
    try {
      const signature =
        (req.headers["x-hub-signature-256"] as string | undefined) ||
        (req.headers["X-Hub-Signature-256"] as string | undefined);
      await handleWebhookEvent(req.body, signature, (req as any).rawBody);
      res.status(200).send("received");
    } catch (error) {
      console.error("[WhatsApp] Erro ao processar webhook", error);
      res.status(500).send("internal_error");
    }
  });

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });

  // Inicia polling de e-mails (IMAP) em background
  startEmailPolling();

  // Inicializa WhatsApp QR se estiver ativo
  const activeType = await getActiveType();
  if (activeType === "qr") {
    console.log("[WhatsApp] Inicializando sessão QR automática...");
    initializeQrSession().catch((err) => {
      console.error("[WhatsApp] Falha ao inicializar QR no boot:", err);
    });
  }
}

startServer().catch(console.error);
