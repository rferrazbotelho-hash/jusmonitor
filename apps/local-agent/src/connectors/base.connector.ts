import type {
  AgentIngestionPayload,
  CertificateAuthMode,
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { sha256Canonical } from "@jusmonitor/shared/hash";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import {
  AntiCienciaGuard,
  DEFAULT_READ_ONLY_SAFE_MODE,
} from "../security/anti-ciencia.js";
import type { EphemeralCertificateSession } from "../security/cert-session.js";

export interface JudicialConnectorConfig {
  agentId: string;
  agentVersion: string;
  court: string;
  baseUrl: string;
  authMode: CertificateAuthMode;
  /** Padrão obrigatório: true (Trava Anti-Ciência) */
  readOnlySafeMode?: boolean;
  headless?: boolean;
  navigationTimeoutMs?: number;
}

export interface ConnectorScanOutput {
  payload: AgentIngestionPayload;
  blockedAttemptsCount: number;
}

/**
 * Interface/Classe base modular para conectores judiciais do JusMonitor.
 * Todos os adaptadores (PJe, JPE, eproc, SEEU) herdam desta classe e
 * recebem automaticamente a proteção `AntiCienciaGuard` em toda Playwright Page.
 */
export abstract class BaseJudicialConnector {
  public abstract readonly system: JudicialSystem;
  public abstract readonly defaultCountingRegime: CountingRegime;

  protected readonly config: JudicialConnectorConfig;
  protected readonly guard: AntiCienciaGuard;
  protected readonly certSession: EphemeralCertificateSession;

  protected browser: Browser | null = null;
  protected context: BrowserContext | null = null;
  protected page: Page | null = null;

  constructor(
    config: JudicialConnectorConfig,
    certSession: EphemeralCertificateSession
  ) {
    this.config = config;
    this.certSession = certSession;
    this.guard = new AntiCienciaGuard(
      config.readOnlySafeMode ?? DEFAULT_READ_ONLY_SAFE_MODE
    );
  }

  /**
   * Inicializa o navegador Chromium/Playwright anexando obrigatoriamente o AntiCienciaGuard.
   */
  protected async initializeBrowser(): Promise<Page> {
    this.browser = await chromium.launch({
      headless: this.config.headless ?? false,
      args: [
        // Em Windows com Certificado A3 (Windows CAPI), o Chromium usa o repositório de certificados do SO
        "--disable-blink-features=AutomationControlled",
      ],
    });

    this.context = await this.browser.newContext({
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      ignoreHTTPSErrors: false,
    });

    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(this.config.navigationTimeoutMs ?? 30_000);

    // Anexa trava anti-ciência ANTES de qualquer navegação
    await this.guard.attachToPage(this.page);
    return this.page;
  }

  /**
   * Navegação protegida que audita a URL de destino antes do `page.goto`.
   */
  protected async safeGoto(url: string): Promise<void> {
    if (!this.page) {
      throw new Error("Navegador não inicializado. Chame initializeBrowser() primeiro.");
    }
    this.guard.assertSafeNavigationUrl(url);
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
  }

  /**
   * Autenticação no tribunal via Certificado Digital (A3 CAPI / PKCS#11 / PJeOffice / A1).
   */
  public abstract authenticate(): Promise<void>;

  /**
   * Coleta somente leitura de processos, movimentações e listagem de intimações pendentes
   * (SEM clicar em "Tomar Ciência" ou abrir intimações que disparem ciência).
   */
  public abstract collectReadOnly(): Promise<CollectedProcess[]>;

  /**
   * Encerra sessão do navegador e garante limpeza de recursos.
   */
  public async dispose(): Promise<void> {
    await this.page?.close().catch(() => undefined);
    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.page = null;
    this.context = null;
    this.browser = null;
  }

  /**
   * Ciclo completo de varredura com geração de payload assinado com SHA-256 canônico.
   */
  public async runSafeScan(): Promise<ConnectorScanOutput> {
    try {
      await this.initializeBrowser();
      await this.authenticate();
      const processes = await this.collectReadOnly();
      const scannedAt = new Date().toISOString();

      const unsignedPayload = {
        agentId: this.config.agentId,
        agentVersion: this.config.agentVersion,
        system: this.system,
        court: this.config.court,
        readOnlySafeMode: this.guard.readOnlySafeMode,
        authMode: this.config.authMode,
        scannedAt,
        sourceUrl: this.page?.url() ?? this.config.baseUrl,
        antiCienciaBlocksCount: this.guard.getBlockedCount(),
        processes,
      };

      const payloadSha256 = sha256Canonical(unsignedPayload);

      return {
        payload: {
          ...unsignedPayload,
          payloadSha256,
        },
        blockedAttemptsCount: this.guard.getBlockedCount(),
      };
    } finally {
      await this.dispose();
    }
  }
}
