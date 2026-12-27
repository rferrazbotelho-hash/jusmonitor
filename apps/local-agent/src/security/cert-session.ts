import type { CertificateAuthMode } from "@jusmonitor/shared";
import { inspect } from "node:util";

export interface CertificateSessionInfo {
  mode: CertificateAuthMode;
  holderLabel: string;
  pjeOfficeBaseUrl?: string;
  pkcs11ModulePath?: string;
  activeSince: string;
  hasInMemoryPin: boolean;
  pinExpiresAt: string | null;
}

/**
 * REGRA INEGOCIÁVEL #3 — PROTEÇÃO DE CREDENCIAIS
 *
 * Gerenciador de sessão de Certificado Digital (Token A3 Windows CAPI / PKCS#11 / PJeOffice ou A1).
 * - O PIN do Token A3 NUNCA é gravado em disco, arquivo .env, banco de dados ou logs.
 * - Armazenado exclusivamente em Buffer em memória ativa com limpeza automática por TTL e zero-fill.
 */
export class EphemeralCertificateSession {
  private readonly mode: CertificateAuthMode;
  private readonly holderLabel: string;
  private readonly pjeOfficeBaseUrl?: string;
  private readonly pkcs11ModulePath?: string;
  private readonly activeSince: string;
  private readonly defaultPinTtlMs: number;
  private pinBuffer: Buffer | null = null;
  private pinExpiresAtMs: number | null = null;
  private expirationTimer: NodeJS.Timeout | null = null;

  constructor(params: {
    mode: CertificateAuthMode;
    holderLabel: string;
    pjeOfficeBaseUrl?: string;
    pkcs11ModulePath?: string;
    pinTtlMinutes?: number;
  }) {
    this.mode = params.mode;
    this.holderLabel = params.holderLabel;
    this.pjeOfficeBaseUrl = params.pjeOfficeBaseUrl;
    this.pkcs11ModulePath = params.pkcs11ModulePath;
    this.activeSince = new Date().toISOString();
    this.defaultPinTtlMs = (params.pinTtlMinutes ?? 15) * 60_000;
  }

  public setSessionPinInMemory(pin: string): void {
    this.clearPin();
    if (!pin || pin.trim().length < 4) {
      throw new Error("PIN inválido para sessão de certificado digital.");
    }
    this.pinBuffer = Buffer.from(pin, "utf8");
    this.pinExpiresAtMs = Date.now() + this.defaultPinTtlMs;
    this.expirationTimer = setTimeout(() => {
      this.clearPin();
    }, this.defaultPinTtlMs);
    this.expirationTimer.unref();
  }

  public async withInMemoryPin<T>(fn: (pin: string) => Promise<T>): Promise<T> {
    if (this.pinExpiresAtMs !== null && Date.now() > this.pinExpiresAtMs) {
      this.clearPin();
    }
    if (!this.pinBuffer) {
      throw new Error(
        "PIN do Token A3 não está carregado ou expirou da memória. Informe novamente no agente local."
      );
    }
    return fn(this.pinBuffer.toString("utf8"));
  }

  public clearPin(): void {
    if (this.expirationTimer) {
      clearTimeout(this.expirationTimer);
      this.expirationTimer = null;
    }
    if (this.pinBuffer) {
      this.pinBuffer.fill(0);
      this.pinBuffer = null;
    }
    this.pinExpiresAtMs = null;
  }

  public getPublicInfo(): CertificateSessionInfo {
    if (this.pinExpiresAtMs !== null && Date.now() > this.pinExpiresAtMs) {
      this.clearPin();
    }
    return {
      mode: this.mode,
      holderLabel: this.holderLabel,
      pjeOfficeBaseUrl: this.pjeOfficeBaseUrl,
      pkcs11ModulePath: this.pkcs11ModulePath,
      activeSince: this.activeSince,
      hasInMemoryPin: this.pinBuffer !== null,
      pinExpiresAt: this.pinExpiresAtMs ? new Date(this.pinExpiresAtMs).toISOString() : null,
    };
  }

  public toJSON(): CertificateSessionInfo {
    return this.getPublicInfo();
  }

  public [inspect.custom](): CertificateSessionInfo {
    return this.getPublicInfo();
  }
}
