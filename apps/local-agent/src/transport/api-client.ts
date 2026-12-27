import type { AgentIngestionPayload } from "@jusmonitor/shared";
import { signPayloadHmacSha256 } from "@jusmonitor/shared/hash";

export interface ApiClientConfig {
  apiBaseUrl: string;
  apiKey: string;
  hmacSecret: string;
}

/**
 * Cliente HTTPS que envia payloads coletados pelo local-agent para `apps/api`
 * usando autenticação Bearer/API Key e assinatura HMAC-SHA256 sobre `payloadSha256`.
 */
export class JusMonitorApiClient {
  private readonly config: ApiClientConfig;

  constructor(config: ApiClientConfig) {
    this.config = config;
  }

  public async sendSignedIngestion(
    payload: AgentIngestionPayload
  ): Promise<{ status: number; body: unknown }> {
    const endpoint = new URL("/v1/agent/ingest", this.config.apiBaseUrl).toString();
    const signature = signPayloadHmacSha256(
      payload.payloadSha256,
      this.config.hmacSecret
    );

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
        "x-jusmonitor-signature": signature,
      },
      body: JSON.stringify(payload),
    });

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        `Falha ao enviar coleta para JusMonitor API (HTTP ${response.status}): ${JSON.stringify(
          body
        )}`
      );
    }

    return { status: response.status, body };
  }
}
