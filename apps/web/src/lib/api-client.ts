import {
  calculateDeterministicDeadline,
  type CertificateAuthMode,
  type ClientType,
  type CountingRegime,
  type CreateClientInput,
  type CreateDeadlineTaskInput,
  type CreateFinancialEntryInput,
  type CreateLegalEventInput,
  type CreateProcessInput,
  type DeadlineAuditStep,
  type DeadlineCalculationInput,
  type DeadlineCalculationResult,
  type DeadlineStatus,
  type FinancialEntryType,
  type FinancialStatus,
  type IntimationStatus,
  type JudicialSystem,
  type LegalEventType,
  type OabSearchInput,
  type OabSearchResponse,
  type ScanStatus,
  type TrafficLightState,
  type UrgencyLevel,
} from "@jusmonitor/shared";
import { browserWorkspace } from "@/lib/browser-workspace";

/**
 * Se NEXT_PUBLIC_API_URL estiver explicitamente configurada, conecta à apps/api externa.
 * Caso contrário (versão Web / Vercel), opera 100% nativamente no navegador + Next.js /api/*
 * sem jamais disparar requisições quebradas para localhost:4000.
 */
export const EXTERNAL_API_URL = process.env.NEXT_PUBLIC_API_URL?.trim() || "";

export interface ApiClientRecord {
  id: string;
  name: string;
  type: ClientType;
  documentMasked: string;
  email: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export interface ApiProcessRecord {
  id: string;
  cnjNumber: string;
  system: JudicialSystem;
  court: string;
  courtName: string;
  uf: string;
  courtUnit: string;
  proceduralClass: string;
  subject: string;
  partiesSummary: string;
  countingRegime: CountingRegime;
  sourceUrl: string;
  responsibleLawyer: string;
  caseValueBrl: number | null;
  clientId: string | null;
  notes: string;
  lastScannedAt: string;
}

export interface ApiDeadlineRecord {
  id: string;
  cnjNumber: string;
  system: JudicialSystem;
  court: string;
  courtUnit: string;
  proceduralClass: string;
  partiesSummary: string;
  title: string;
  suggestedAct: string;
  literalExcerpt: string;
  aiCategory: string;
  aiRationale: string;
  regime: CountingRegime;
  triggerDate: string;
  publicationDate?: string;
  startDate: string;
  dueDate: string;
  effectiveDays: number;
  recessApplied: boolean;
  legalBasis: string;
  auditTrail?: DeadlineAuditStep[];
  trafficLight: TrafficLightState;
  urgency: UrgencyLevel;
  status: DeadlineStatus;
  conferido_por_humano: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNotes?: string | null;
  sha256Hash: string;
  sourceUrl: string;
  scannedAt: string;
}

export interface ApiIntimationRecord {
  id: string;
  cnjNumber: string;
  system: JudicialSystem;
  court: string;
  courtUnit: string;
  partiesSummary: string;
  expeditionDate: string;
  tacitScienceDeadlineDate: string;
  status: IntimationStatus;
  summary: string;
  rawContent: string;
  statutoryDays: number;
  sha256Hash: string;
  sourceUrl: string;
  scannedAt: string;
}

export interface ApiMovementRecord {
  id: string;
  cnjNumber: string;
  system: JudicialSystem;
  court: string;
  occurredAt: string;
  title: string;
  rawContent: string;
  aiCategory: string;
  aiUrgency: UrgencyLevel;
  aiSuggestedAct: string;
  aiLiteralExcerpt: string;
  sha256Hash: string;
  sourceUrl: string;
  scannedAt: string;
}

export interface ApiEventRecord {
  id: string;
  cnjNumber: string | null;
  title: string;
  type: LegalEventType;
  startsAt: string;
  locationOrLink: string;
  responsibleLawyer: string;
  notes: string;
  completed: boolean;
}

export interface ApiFinancialRecord {
  id: string;
  cnjNumber: string | null;
  clientId: string | null;
  clientName: string;
  description: string;
  type: FinancialEntryType;
  direction: "INCOME" | "EXPENSE";
  amountBrl: number;
  dueDate: string;
  status: FinancialStatus;
  paidAt: string | null;
}

export interface ApiScanLogRecord {
  id: string;
  agentId: string;
  agentVersion: string;
  system: JudicialSystem;
  court: string;
  readOnlySafeMode: true;
  authMode: CertificateAuthMode;
  sourceUrl: string;
  scannedAt: string;
  payloadSha256: string;
  signatureVerified: boolean;
  antiCienciaBlocksCount: number;
  processesCount: number;
  movementsCount: number;
  intimationsCount: number;
  status: ScanStatus;
}

export interface DashboardSnapshot {
  updatedAt: string;
  totalBrazilianCourts: number;
  clients: ApiClientRecord[];
  processes: ApiProcessRecord[];
  deadlines: ApiDeadlineRecord[];
  intimations: ApiIntimationRecord[];
  movements: ApiMovementRecord[];
  events: ApiEventRecord[];
  finance: ApiFinancialRecord[];
  scanLogs: ApiScanLogRecord[];
}

export interface JuridiquesResult {
  clientFriendlyMessage: string;
  keyPoints: string[];
  usedAi: boolean;
  disclaimer: string;
}

export interface DataJudLookupResponse {
  found: boolean;
  source: string;
  cnjNumber: string;
  court: { acronym: string; name: string; uf: string; officialDomain: string } | null;
  proceduralClass?: string;
  courtUnit?: string;
  movements: Array<{ code: number | null; name: string; occurredAt: string }>;
  notice: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(errBody.message || `Erro HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const jusApi = {
  isExternalMode(): boolean {
    return Boolean(EXTERNAL_API_URL);
  },

  async getDashboard(): Promise<{ data: DashboardSnapshot; mode: "EXTERNAL_API" | "BROWSER_CLOUD" }> {
    if (EXTERNAL_API_URL) {
      try {
        const data = await fetchJson<DashboardSnapshot>(`${EXTERNAL_API_URL}/v1/dashboard`);
        return { data, mode: "EXTERNAL_API" };
      } catch {
        // fallback transparente para browserWorkspace
      }
    }
    return { data: browserWorkspace.getDashboard(), mode: "BROWSER_CLOUD" };
  },

  async resetDemoData(): Promise<DashboardSnapshot> {
    return browserWorkspace.resetDemoData();
  },

  async createProcess(body: CreateProcessInput): Promise<ApiProcessRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiProcessRecord>(`${EXTERNAL_API_URL}/v1/processes`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.createProcess(body);
  },

  async calculateDeadline(body: DeadlineCalculationInput): Promise<DeadlineCalculationResult> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/deadlines/calculate`
      : "/api/deadlines/calculate";
    try {
      return await fetchJson<DeadlineCalculationResult>(targetUrl, {
        method: "POST",
        body: JSON.stringify(body),
      });
    } catch {
      return calculateDeterministicDeadline(body);
    }
  },

  async createDeadline(body: CreateDeadlineTaskInput): Promise<ApiDeadlineRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiDeadlineRecord>(`${EXTERNAL_API_URL}/v1/deadlines`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.createDeadline(body);
  },

  async patchDeadlineReview(
    id: string,
    body: { conferido_por_humano: boolean; reviewedBy: string; reviewNotes?: string }
  ): Promise<ApiDeadlineRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiDeadlineRecord>(
          `${EXTERNAL_API_URL}/v1/deadlines/${encodeURIComponent(id)}/review`,
          { method: "PATCH", body: JSON.stringify(body) }
        );
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.patchDeadlineReview(id, body);
  },

  async patchDeadlineStatus(id: string, status: DeadlineStatus): Promise<ApiDeadlineRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiDeadlineRecord>(
          `${EXTERNAL_API_URL}/v1/deadlines/${encodeURIComponent(id)}/status`,
          { method: "PATCH", body: JSON.stringify({ status }) }
        );
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.patchDeadlineStatus(id, status);
  },

  async createClient(body: CreateClientInput): Promise<ApiClientRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiClientRecord>(`${EXTERNAL_API_URL}/v1/clients`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.createClient(body);
  },

  async createEvent(body: CreateLegalEventInput): Promise<ApiEventRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiEventRecord>(`${EXTERNAL_API_URL}/v1/events`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.createEvent(body);
  },

  async toggleEvent(id: string): Promise<ApiEventRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiEventRecord>(
          `${EXTERNAL_API_URL}/v1/events/${encodeURIComponent(id)}/toggle`,
          { method: "PATCH", body: JSON.stringify({}) }
        );
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.toggleEvent(id);
  },

  async createFinancialEntry(body: CreateFinancialEntryInput): Promise<ApiFinancialRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiFinancialRecord>(`${EXTERNAL_API_URL}/v1/finance`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.createFinancialEntry(body);
  },

  async patchFinancialStatus(id: string, status: FinancialStatus): Promise<ApiFinancialRecord> {
    if (EXTERNAL_API_URL) {
      try {
        return await fetchJson<ApiFinancialRecord>(
          `${EXTERNAL_API_URL}/v1/finance/${encodeURIComponent(id)}/status`,
          { method: "PATCH", body: JSON.stringify({ status }) }
        );
      } catch {
        // fallback local
      }
    }
    return browserWorkspace.patchFinancialStatus(id, status);
  },

  async translateJuridiques(body: {
    technicalText: string;
    cnjNumber?: string;
    clientName?: string;
  }): Promise<JuridiquesResult> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/ai/translate-juridiques`
      : "/api/ai/translate-juridiques";
    return fetchJson<JuridiquesResult>(targetUrl, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  async lookupDataJud(cnj: string): Promise<DataJudLookupResponse> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/cnj/datajud/${encodeURIComponent(cnj)}`
      : `/api/cnj/datajud/${encodeURIComponent(cnj)}`;
    return fetchJson<DataJudLookupResponse>(targetUrl);
  },

  async searchByOab(body: OabSearchInput): Promise<OabSearchResponse> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/oab/search`
      : "/api/oab/search";
    return fetchJson<OabSearchResponse>(targetUrl, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};
