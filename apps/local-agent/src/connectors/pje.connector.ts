import type {
  CollectedIntimation,
  CollectedMovement,
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { sha256Text } from "@jusmonitor/shared/hash";
import {
  BaseJudicialConnector,
  type JudicialConnectorConfig,
} from "./base.connector.js";
import type { EphemeralCertificateSession } from "../security/cert-session.js";

/**
 * Seletores padrão do PJe (versões 2.x) para leitura passiva do Painel do Advogado.
 * ATENÇÃO: Nenhum seletor aqui aponta para ações de ciência ("Tomar Ciência" / "Abrir Intimação").
 */
const PJE_SELECTORS = {
  loginWithCertButton:
    "button:has-text('Certificado Digital'), #btnEntrarCertificado, a:has-text('Entrar com PJeOffice')",
  lawyerPanelMarker:
    "[id*='painel'], .painel-advogado, #navbar, a[href*='painel_usuario']",
  expedientesTab:
    "a:has-text('Expedientes'), [id*='expedientes'], button:has-text('Expedientes')",
  expedienteRow: "table[id*='expediente'] tbody tr, .rich-table-row",
  acervoTab: "a:has-text('Acervo'), [id*='acervo']",
  processRow: "table[id*='processo'] tbody tr, .processo-row",
} as const;

const CNJ_REGEX = /\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;

export interface PjeConnectorOptions extends JudicialConnectorConfig {
  /** URL do painel do advogado no tribunal PJe alvo */
  lawyerPanelPath?: string;
  /** Limite máximo de processos lidos por varredura */
  maxProcesses?: number;
}

/**
 * Implementação base do conector PJe com Playwright + Trava Anti-Ciência (`anti-ciencia.ts`).
 *
 * Fluxo seguro (READ_ONLY_SAFE_MODE = true):
 * 1. Abre o portal PJe e inicia autenticação via Certificado Digital A3 (Windows CAPI / PJeOffice).
 * 2. Aguarda confirmação de login no Painel do Advogado (PIN inserido apenas via PJeOffice/CAPI ou memória).
 * 3. Lê apenas a tabela de listagem de Expedientes/Intimações SEM clicar em abrir ou tomar ciência.
 * 4. Gera `sha256Hash` de cada conteúdo bruto coletado + `scannedAt` + `sourceUrl`.
 */
export class PjeConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "PJE";
  public readonly defaultCountingRegime: CountingRegime = "CPC_BUSINESS_DAYS";

  private readonly pjeOptions: PjeConnectorOptions;

  constructor(
    options: PjeConnectorOptions,
    certSession: EphemeralCertificateSession
  ) {
    super(options, certSession);
    this.pjeOptions = options;
  }

  public async authenticate(): Promise<void> {
    if (!this.page) {
      throw new Error("Page Playwright não inicializada no PjeConnector.");
    }

    await this.safeGoto(this.config.baseUrl);

    // Verifica se já está autenticado no painel
    const alreadyLoggedIn = await this.page
      .locator(PJE_SELECTORS.lawyerPanelMarker)
      .first()
      .isVisible()
      .catch(() => false);

    if (alreadyLoggedIn) {
      return;
    }

    // Inicia login com Certificado Digital (PJeOffice / Windows CAPI A3)
    const certBtn = this.page.locator(PJE_SELECTORS.loginWithCertButton).first();
    if (await certBtn.isVisible().catch(() => false)) {
      // safeClick audita antes de clicar
      await this.guard.safeClick(certBtn);
    }

    // Aguarda conclusão da assinatura de desafio pelo PJeOffice / Token A3 do SO
    await this.page
      .locator(PJE_SELECTORS.lawyerPanelMarker)
      .first()
      .waitFor({ state: "visible", timeout: 60_000 });
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    if (!this.page) {
      throw new Error("Page Playwright não inicializada no PjeConnector.");
    }

    const panelPath =
      this.pjeOptions.lawyerPanelPath ?? "/pje/Painel/painel_usuario/advogado.seam";
    const panelUrl = new URL(panelPath, this.config.baseUrl).toString();
    await this.safeGoto(panelUrl);

    const scannedAt = new Date().toISOString();
    const currentUrl = this.page.url();
    const processMap = new Map<string, CollectedProcess>();

    // 1. Ler APENAS a listagem textual de Expedientes (PROIBIDO abrir intimação ou tomar ciência)
    const expedientesTab = this.page.locator(PJE_SELECTORS.expedientesTab).first();
    if (await expedientesTab.isVisible().catch(() => false)) {
      await this.guard.safeClick(expedientesTab);
      await this.page.waitForLoadState("networkidle").catch(() => undefined);
    }

    const expRows = this.page.locator(PJE_SELECTORS.expedienteRow);
    const expCount = Math.min(
      await expRows.count().catch(() => 0),
      this.pjeOptions.maxProcesses ?? 50
    );

    for (let i = 0; i < expCount; i++) {
      const row = expRows.nth(i);
      const rawText = (await row.innerText().catch(() => "")).trim();
      if (!rawText) continue;

      const cnjMatch = CNJ_REGEX.exec(rawText);
      if (!cnjMatch) continue;
      const cnjNumber = cnjMatch[0];

      const proc = this.ensureProcessEntry(processMap, cnjNumber, currentUrl);

      const intimation: CollectedIntimation = {
        expeditionDate: this.extractFirstIsoDateOrFallback(rawText, scannedAt.slice(0, 10)),
        status: "PENDING_NON_OPENED", // Nunca abre em READ_ONLY_SAFE_MODE!
        summary: rawText.slice(0, 300),
        rawContent: rawText,
        sourceUrl: currentUrl,
        scannedAt,
        sha256Hash: sha256Text(rawText),
      };

      proc.intimations.push(intimation);
    }

    // 2. Ler listagem passiva do Acervo (apenas últimas movimentações visíveis na grade)
    const acervoTab = this.page.locator(PJE_SELECTORS.acervoTab).first();
    if (await acervoTab.isVisible().catch(() => false)) {
      await this.guard.safeClick(acervoTab);
      await this.page.waitForLoadState("networkidle").catch(() => undefined);
    }

    const procRows = this.page.locator(PJE_SELECTORS.processRow);
    const procCount = Math.min(
      await procRows.count().catch(() => 0),
      this.pjeOptions.maxProcesses ?? 50
    );

    for (let i = 0; i < procCount; i++) {
      const row = procRows.nth(i);
      const rawText = (await row.innerText().catch(() => "")).trim();
      if (!rawText) continue;

      const cnjMatch = CNJ_REGEX.exec(rawText);
      if (!cnjMatch) continue;
      const cnjNumber = cnjMatch[0];

      const proc = this.ensureProcessEntry(processMap, cnjNumber, currentUrl);
      const movement: CollectedMovement = {
        occurredAt: scannedAt,
        title: rawText.split("\n")[0]?.slice(0, 180) || "Movimentação listada no Acervo PJe",
        rawContent: rawText,
        sourceUrl: currentUrl,
        scannedAt,
        sha256Hash: sha256Text(rawText),
      };
      proc.movements.push(movement);
    }

    return Array.from(processMap.values());
  }

  private ensureProcessEntry(
    map: Map<string, CollectedProcess>,
    cnjNumber: string,
    sourceUrl: string
  ): CollectedProcess {
    let existing = map.get(cnjNumber);
    if (!existing) {
      existing = {
        cnjNumber,
        system: this.system,
        court: this.config.court,
        courtUnit: "Órgão Julgador (extraído na listagem PJe)",
        proceduralClass: "A classificar",
        subject: "A classificar",
        partiesSummary: "Partes listadas no painel PJe",
        countingRegime: this.defaultCountingRegime,
        sourceUrl,
        movements: [],
        intimations: [],
      };
      map.set(cnjNumber, existing);
    }
    return existing;
  }

  private extractFirstIsoDateOrFallback(rawText: string, fallbackIso: string): string {
    const brDate = /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(rawText);
    if (!brDate) return fallbackIso;
    const [, dd, mm, yyyy] = brDate;
    return `${yyyy}-${mm}-${dd}`;
  }
}
