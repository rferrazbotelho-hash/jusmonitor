/**
 * Enums de domínio do JusMonitor — cobertura nacional de todos os tribunais do Brasil.
 */

export const JUDICIAL_SYSTEMS = [
  "PJE",
  "JPE",
  "EPROC",
  "SEEU",
  "ESAJ",
  "PROJUDI",
  "TUCUJURIS",
  "PORTAL_SUPERIOR",
  "DATAJUD",
] as const;
export type JudicialSystem = (typeof JUDICIAL_SYSTEMS)[number];

export const JUDICIAL_SYSTEM_LABELS: Record<JudicialSystem, string> = {
  PJE: "PJe (Processo Judicial Eletrônico)",
  JPE: "JPE (2ª Instância — TJMG)",
  EPROC: "eproc (TRF / TJ)",
  SEEU: "SEEU (Execução Penal Unificada — CNJ)",
  ESAJ: "e-SAJ (Softplan — TJSP / TJMS / TJAC / TJAL / TJAM / TJCE)",
  PROJUDI: "PROJUDI (TJPR / TJGO / TJRR / outros)",
  TUCUJURIS: "Tucujuris (TJAP)",
  PORTAL_SUPERIOR: "Portal Eletrônico (STF / STJ / STM)",
  DATAJUD: "API Pública DataJud (CNJ)",
};

export const JUSTICE_BRANCHES = [
  "STF",
  "CNJ",
  "STJ",
  "FEDERAL",
  "TRABALHO",
  "ELEITORAL",
  "MILITAR_UNIAO",
  "ESTADUAL",
  "MILITAR_ESTADUAL",
] as const;
export type JusticeBranch = (typeof JUSTICE_BRANCHES)[number];

export const JUSTICE_BRANCH_LABELS: Record<JusticeBranch, string> = {
  STF: "Supremo Tribunal Federal",
  CNJ: "Conselho Nacional de Justiça",
  STJ: "Superior Tribunal de Justiça",
  FEDERAL: "Justiça Federal (TRFs)",
  TRABALHO: "Justiça do Trabalho (TST / TRTs)",
  ELEITORAL: "Justiça Eleitoral (TSE / TREs)",
  MILITAR_UNIAO: "Justiça Militar da União (STM)",
  ESTADUAL: "Justiça Estadual e do DF (TJs)",
  MILITAR_ESTADUAL: "Justiça Militar Estadual (TJMs)",
};

/**
 * Regime de contagem de prazos processuais.
 * - CPC_BUSINESS_DAYS: Arts. 219, 220 e 224 CPC/2015 (dias úteis + recesso 20/12 a 20/01).
 * - CPP_CALENDAR_DAYS: Art. 798 CPP / LEP / SEEU (dias corridos; prorrogação de início/fim em dia não útil).
 * - CLT_BUSINESS_DAYS: Arts. 775 e 775-A CLT (dias úteis na Justiça do Trabalho + recesso 20/12 a 20/01).
 */
export const COUNTING_REGIMES = [
  "CPC_BUSINESS_DAYS",
  "CPP_CALENDAR_DAYS",
  "CLT_BUSINESS_DAYS",
] as const;
export type CountingRegime = (typeof COUNTING_REGIMES)[number];

export const URGENCY_LEVELS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const INTIMATION_STATUSES = [
  "PENDING_NON_OPENED",
  "OPENED_BY_LAWYER",
  "TACIT_SCIENCE",
  "DISMISSED",
] as const;
export type IntimationStatus = (typeof INTIMATION_STATUSES)[number];

export const DEADLINE_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "FILED",
  "OVERDUE",
  "CANCELLED",
] as const;
export type DeadlineStatus = (typeof DEADLINE_STATUSES)[number];

export const TRAFFIC_LIGHT_STATES = ["RED", "YELLOW", "GREEN", "OVERDUE"] as const;
export type TrafficLightState = (typeof TRAFFIC_LIGHT_STATES)[number];

export const CERTIFICATE_AUTH_MODES = [
  "WINDOWS_CAPI_A3",
  "PKCS11_A3",
  "PJEOFFICE",
  "PKCS12_A1",
] as const;
export type CertificateAuthMode = (typeof CERTIFICATE_AUTH_MODES)[number];

export const SCAN_STATUSES = [
  "SUCCESS",
  "PARTIAL",
  "BLOCKED_ANTI_CIENCIA",
  "AUTH_ERROR",
  "FAILED",
] as const;
export type ScanStatus = (typeof SCAN_STATUSES)[number];

export const CLIENT_TYPES = ["PF", "PJ"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const EVENT_TYPES = [
  "AUDIENCIA_INSTRUCAO",
  "AUDIENCIA_CONCILIACAO",
  "SUSTENTACAO_ORAL",
  "PERICIA",
  "REUNIAO_CLIENTE",
  "DESPACHO_JUIZ",
] as const;
export type LegalEventType = (typeof EVENT_TYPES)[number];

export const FINANCIAL_TYPES = ["HONORARIO", "CUSTA", "DESPESA", "REEMBOLSO"] as const;
export type FinancialEntryType = (typeof FINANCIAL_TYPES)[number];

export const FINANCIAL_STATUSES = ["PENDING", "PAID", "OVERDUE", "CANCELLED"] as const;
export type FinancialStatus = (typeof FINANCIAL_STATUSES)[number];
