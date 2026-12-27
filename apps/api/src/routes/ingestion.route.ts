import { agentIngestionPayloadSchema } from "@jusmonitor/shared";
import {
  sha256Canonical,
  verifyPayloadHmacSha256,
} from "@jusmonitor/shared/hash";
import type { FastifyInstance } from "fastify";
import type { ApiEnv } from "../config/env.js";
import {
  isWithinReplayWindow,
  verifyBearerTokenConstantTime,
} from "../security/hardening.js";
import { ingestAgentPayload } from "../services/ingestion.service.js";
import type { WorkspaceStore } from "../services/workspace-store.js";

export async function ingestionRoutes(
  app: FastifyInstance,
  options: { env: ApiEnv; store: WorkspaceStore }
): Promise<void> {
  app.post("/v1/agent/ingest", async (request, reply) => {
    // 1. Comparação em tempo constante contra timing attacks
    if (
      !verifyBearerTokenConstantTime(
        request.headers.authorization,
        options.env.AGENT_API_KEY
      )
    ) {
      return reply.status(401).send({
        error: "UNAUTHORIZED",
        message: "Token Bearer do local-agent ausente ou inválido.",
      });
    }

    const signatureHeader = request.headers["x-jusmonitor-signature"];
    const signature = Array.isArray(signatureHeader)
      ? signatureHeader[0]
      : signatureHeader;

    const parsed = agentIngestionPayloadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_PAYLOAD",
        issues: parsed.error.issues,
      });
    }

    const payload = parsed.data;

    // 2. Proteção anti-replay: janela temporal + hash idempotente
    if (!isWithinReplayWindow(payload.scannedAt, options.env.REPLAY_WINDOW_MINUTES)) {
      return reply.status(400).send({
        error: "REPLAY_WINDOW_EXPIRED",
        message: `Timestamp scannedAt fora da janela de segurança de ±${options.env.REPLAY_WINDOW_MINUTES} minutos.`,
      });
    }

    if (options.store.hasReplayHash(payload.payloadSha256)) {
      return reply.status(409).send({
        error: "DUPLICATE_PAYLOAD_REPLAY",
        message: "Este payloadSha256 já foi ingerido anteriormente (proteção anti-replay).",
      });
    }

    // 3. Verificação SHA-256 canônica + assinatura HMAC-SHA256
    const { payloadSha256, ...unsignedBody } = payload;
    const computedHash = sha256Canonical(unsignedBody);
    if (computedHash !== payloadSha256) {
      return reply.status(400).send({
        error: "SHA256_MISMATCH",
        message: "Falha de integridade SHA-256 do payload recebido.",
      });
    }

    if (
      !signature ||
      !verifyPayloadHmacSha256(payloadSha256, signature, options.env.AGENT_HMAC_SECRET)
    ) {
      return reply.status(401).send({
        error: "INVALID_HMAC_SIGNATURE",
        message: "Assinatura HMAC-SHA256 ausente ou inválida.",
      });
    }

    // Persiste no WorkspaceStore local e tenta espelhar no PostgreSQL se configurado
    const localResult = options.store.recordAgentIngestion(payload);

    if (process.env.ENABLE_PRISMA_PERSISTENCE === "true") {
      try {
        const dbResult = await ingestAgentPayload(request.body, signature, options.env);
        return reply.status(201).send({ ...dbResult, persistence: "POSTGRESQL_AND_LOCAL" });
      } catch (err) {
        request.log.warn({ err }, "PostgreSQL indisponível; dados preservados no WorkspaceStore local.");
      }
    }

    return reply.status(201).send({
      ...localResult,
      signatureVerified: true,
      persistence: "LOCAL_STORE",
    });
  });
}
