import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { loadEnv, type ApiEnv } from "./config/env.js";
import { healthRoutes } from "./routes/health.route.js";
import { ingestionRoutes } from "./routes/ingestion.route.js";
import { workspaceRoutes } from "./routes/workspace.route.js";
import { registerSecurityHardening } from "./security/hardening.js";
import { WorkspaceStore } from "./services/workspace-store.js";

export async function buildApp(customEnv?: ApiEnv): Promise<FastifyInstance> {
  const env = customEnv ?? loadEnv();
  const store = new WorkspaceStore(env.LOCAL_DATA_FILE);

  const app = Fastify({
    bodyLimit: 2 * 1024 * 1024, // 2 MB máx por payload
    logger: {
      level: "info",
      redact: [
        "req.headers.authorization",
        "req.headers['x-jusmonitor-signature']",
        "*.pin",
        "*.password",
        "*.tokenPin",
        "*.document",
        "*.cpf",
      ],
    },
  });

  const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      cb(new Error("Origem bloqueada pela política CORS do JusMonitor"), false);
    },
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
  });

  await registerSecurityHardening(app, env);
  await app.register(healthRoutes);
  await app.register(workspaceRoutes, { env, store });
  await app.register(ingestionRoutes, { env, store });

  return app;
}
