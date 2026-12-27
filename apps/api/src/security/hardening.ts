import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ApiEnv } from "../config/env.js";

/**
 * Comparação em tempo constante para tokens Bearer / API Keys (proteção contra timing attacks).
 */
export function verifyBearerTokenConstantTime(
  authorizationHeader: string | undefined,
  expectedApiKey: string
): boolean {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return false;
  }
  const providedToken = authorizationHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(providedToken, "utf8");
  const b = Buffer.from(expectedApiKey, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Valida janela temporal anti-replay para payloads assinados do local-agent.
 */
export function isWithinReplayWindow(
  scannedAtIso: string,
  maxDriftMinutes: number,
  nowMs: number = Date.now()
): boolean {
  const scannedMs = Date.parse(scannedAtIso);
  if (Number.isNaN(scannedMs)) return false;
  const maxDriftMs = maxDriftMinutes * 60_000;
  return Math.abs(nowMs - scannedMs) <= maxDriftMs;
}

/**
 * Rate Limiter em memória por IP (janela fixa de 60s) para proteger endpoints contra abuso/DoS.
 */
class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  public check(ip: string, limit: number): { allowed: boolean; remaining: number; resetAt: number } {
    const now = Date.now();
    const existing = this.buckets.get(ip);

    if (!existing || now >= existing.resetAt) {
      const resetAt = now + 60_000;
      this.buckets.set(ip, { count: 1, resetAt });
      // Limpeza oportunista para evitar crescimento ilimitado
      if (this.buckets.size > 5000) {
        for (const [k, v] of this.buckets.entries()) {
          if (now >= v.resetAt) this.buckets.delete(k);
        }
      }
      return { allowed: true, remaining: Math.max(0, limit - 1), resetAt };
    }

    existing.count += 1;
    const allowed = existing.count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - existing.count),
      resetAt: existing.resetAt,
    };
  }
}

/**
 * Registra headers de segurança HTTP (OWASP) e rate limiting na instância Fastify.
 */
export async function registerSecurityHardening(
  app: FastifyInstance,
  env: ApiEnv
): Promise<void> {
  const limiter = new SlidingWindowRateLimiter();

  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    // 1. Headers defensivos OWASP
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    );
    reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    reply.header("Cache-Control", "no-store");

    // 2. Rate limiting por IP
    const clientIp = request.ip || "unknown";
    const status = limiter.check(clientIp, env.RATE_LIMIT_MAX_PER_MIN);
    reply.header("X-RateLimit-Limit", String(env.RATE_LIMIT_MAX_PER_MIN));
    reply.header("X-RateLimit-Remaining", String(status.remaining));

    if (!status.allowed) {
      return reply.status(429).send({
        error: "RATE_LIMIT_EXCEEDED",
        message: "Limite de requisições por minuto excedido. Aguarde antes de tentar novamente.",
      });
    }
  });
}
