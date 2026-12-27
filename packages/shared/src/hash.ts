import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Serializa objetos de forma determinística (chaves ordenadas) para gerar SHA-256 reproduzível.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries = sortedKeys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalJsonStringify(record[key])}`);
  return `{${entries.join(",")}}`;
}

/**
 * Calcula hash SHA-256 hexadecimal de um texto bruto (movimentação, intimação, etc.).
 */
export function sha256Text(rawContent: string): string {
  return createHash("sha256").update(rawContent, "utf8").digest("hex");
}

/**
 * Calcula hash SHA-256 canônico de um payload estruturado.
 */
export function sha256Canonical(payload: unknown): string {
  return sha256Text(canonicalJsonStringify(payload));
}

/**
 * Gera assinatura HMAC-SHA256 para autenticar payloads entre local-agent e apps/api.
 */
export function signPayloadHmacSha256(payloadSha256: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadSha256, "utf8").digest("hex");
}

/**
 * Valida assinatura HMAC-SHA256 em tempo constante (resistente a timing attack).
 */
export function verifyPayloadHmacSha256(
  payloadSha256: string,
  providedSignature: string,
  secret: string
): boolean {
  const expected = signPayloadHmacSha256(payloadSha256, secret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(providedSignature, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}
