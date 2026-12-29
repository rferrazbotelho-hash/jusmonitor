import {
  calculateDeterministicDeadline,
  type AutoProcessSearchInput,
  type AutoProcessSearchResponse,
  type BrazilianUf,
  type CertificateAuthMode,
  type ClientType,
  type CountingRegime,
  type CreateClientInput,
  type CreateDeadlineTaskInput,
  type CreateFinancialEntryInput,
  type CreateLegalEventInput,
  type CreateProcessInput,
  type DataJudSearchInput,
  type DataJudSearchResponse,
  type DeadlineAuditStep,
  type DeadlineCalculationInput,
  type DeadlineCalculationResult,
  type DeadlineStatus,
  type FinancialEntryType,
  type FinancialStatus,
  type IntimationStatus,
  type JudicialSystem,
  type JusbrasilIntegrationResponse,
  type JusbrasilSearchInput,
  type LegalEventType,
  type OabSearchInput,
  type OabSearchResponse,
  type OabVerificationResult,
  type OabVerifiedProcessSample,
  type OabVerifyInput,
  type ProcessEnrichmentResult,
  type ScanStatus,
  type TrafficLightState,
  type UrgencyLevel,
} from "@jusmonitor/shared";
import { browserWorkspace } from "@/lib/browser-workspace";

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
  condemnationValueBrl?: number | null;
  distributedAt?: string;
  createdAt?: string;
  authorName?: string;
  authorLawyer?: string;
  defendantName?: string;
  defendantLawyer?: string;
  mainClientRole?: "AUTOR" | "REU";
  favorite?: boolean;
  processStatus?: "ACTIVE" | "ARCHIVED";
  tags?: string[];
  ownerOab?: string;
  clientId: string | null;
  notes: string;
  lastScannedAt: string;
}

export interface ApiProcessActivity {
  id: string;
  cnjNumber: string;
  type: "TAREFA" | "PRAZO" | "AUDIENCIA";
  description: string;
  dueDate: string | null;
  done: boolean;
  createdAt: string;
}

export interface ApiAttendanceRecord {
  id: string;
  cnjNumber: string | null;
  clientName: string;
  subject: string;
  channel: "PRESENCIAL" | "WHATSAPP" | "VIDEO" | "TELEFONE" | "EMAIL";
  notes: string;
  status: "OPEN" | "DONE";
  createdAt: string;
}

export interface ApiDocumentRecord {
  id: string;
  ownerOab: string;
  cnjNumber: string | null;
  title: string;
  category: "CONTRATO" | "PROCURACAO" | "PETICAO" | "COMPROVANTE" | "LAUDO" | "OUTRO";
  aboutDescription: string;
  fileName: string;
  mimeType?: string;
  fileDataUrl?: string;
  sizeKb: number;
  notes: string;
  uploadedAt: string;
}

export interface WhatsappShareLogItem {
  id: string;
  targetType: "CLIENT" | "AGENDA" | "ALERT";
  recipientLabel: string;
  phoneDigits: string;
  preview: string;
  sharedAt: string;
}

export interface WhatsappConfig {
  enabled: boolean;
  contactName: string;
  contactNumber: string;
  signature: string;
  autoAttachSignature: boolean;
  clientTemplate: string;
  agendaTemplate: string;
  apiProvider?: "DIRECT_WEB" | "META_CLOUD" | "EVOLUTION_API";
  metaPhoneNumberId?: string;
  evolutionBaseUrl?: string;
  evolutionInstance?: string;
  shareLog: WhatsappShareLogItem[];
}

export interface CloudSyncConfig {
  googleCalendarEnabled: boolean;
  googleContactsEnabled: boolean;
  googleDriveEnabled: boolean;
  icloudEnabled: boolean;
  googleAccountEmail: string;
  icloudEmail: string;
  googleDriveFolderUrl: string;
  autoGenerateCalendarOnCreate: boolean;
  autoGenerateEmailOnCreate: boolean;
  lastSyncedAt: string | null;
}

export interface WorkspaceProfile {
  lawyerName: string;
  email: string;
  contactPhone: string;
  notificationEmail: string;
  officeName: string;
  oabNumber: string;
  oabUf: BrazilianUf;
  oabType: "ADVOGADO" | "ESTAGIARIO" | "SOCIEDADE";
  oabVerified?: boolean;
  oabVerificationSource?: string;
  publicRecordsCount?: number;
  goals: string[];
  teamEmails: string[];
  oabConfigured: boolean;
  onboardingCompleted: boolean;
  whatsappConfig: WhatsappConfig;
  syncConfig: CloudSyncConfig;
  dismissedAlertIds: string[];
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
  profile: WorkspaceProfile;
  clients: ApiClientRecord[];
  processes: ApiProcessRecord[];
  activities: ApiProcessActivity[];
  attendances: ApiAttendanceRecord[];
  documents: ApiDocumentRecord[];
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

  setActiveUser(
    userId: string | null,
    defaults?: {
      email?: string;
      displayName?: string;
      oabNumber?: string;
      oabUf?: BrazilianUf | "";
    }
  ): void {
    browserWorkspace.setActiveUser(userId, defaults);
  },

  async getDashboard(): Promise<{ data: DashboardSnapshot; mode: "EXTERNAL_API" | "BROWSER_CLOUD" }> {
    return { data: browserWorkspace.getDashboard(), mode: EXTERNAL_API_URL ? "EXTERNAL_API" : "BROWSER_CLOUD" };
  },

  async saveProfile(profile: Partial<WorkspaceProfile>): Promise<WorkspaceProfile> {
    return browserWorkspace.saveProfile(profile);
  },

  async createProcess(body: CreateProcessInput): Promise<ApiProcessRecord> {
    return browserWorkspace.createProcess(body);
  },

  async toggleProcessFavorite(id: string): Promise<ApiProcessRecord> {
    return browserWorkspace.toggleProcessFavorite(id);
  },

  async toggleProcessArchive(id: string): Promise<ApiProcessRecord> {
    return browserWorkspace.toggleProcessArchive(id);
  },

  async createActivity(body: {
    cnjNumber: string;
    type: "TAREFA" | "PRAZO" | "AUDIENCIA";
    description: string;
    dueDate?: string | null;
  }): Promise<ApiProcessActivity> {
    return browserWorkspace.createActivity(body);
  },

  async toggleActivity(id: string): Promise<ApiProcessActivity> {
    return browserWorkspace.toggleActivity(id);
  },

  async createAttendance(body: {
    cnjNumber?: string | null;
    clientName: string;
    subject: string;
    channel: ApiAttendanceRecord["channel"];
    notes: string;
  }): Promise<ApiAttendanceRecord> {
    return browserWorkspace.createAttendance(body);
  },

  async toggleAttendance(id: string): Promise<ApiAttendanceRecord> {
    return browserWorkspace.toggleAttendance(id);
  },

  async createDocument(body: {
    ownerOab?: string;
    cnjNumber?: string | null;
    title: string;
    category: ApiDocumentRecord["category"];
    aboutDescription?: string;
    fileName: string;
    mimeType?: string;
    fileDataUrl?: string;
    sizeKb: number;
    notes: string;
  }): Promise<ApiDocumentRecord> {
    return browserWorkspace.createDocument(body);
  },

  async deleteDocument(id: string): Promise<void> {
    return browserWorkspace.deleteDocument(id);
  },

  async configureOab(params: {
    oabNumber: string;
    oabUf: BrazilianUf;
    lawyerName?: string;
    oabType?: WorkspaceProfile["oabType"];
    oabVerified?: boolean;
    oabVerificationSource?: string;
    publicRecordsCount?: number;
    importedProcesses?: OabVerifiedProcessSample[];
  }): Promise<DashboardSnapshot> {
    return browserWorkspace.configureOab(params);
  },

  async verifyOab(body: OabVerifyInput): Promise<OabVerificationResult> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/oab/verify`
      : "/api/oab/verify";
    return fetchJson<OabVerificationResult>(targetUrl, {
      method: "POST",
      body: JSON.stringify(body),
    });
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
    return browserWorkspace.createDeadline(body);
  },

  async patchDeadlineReview(
    id: string,
    body: { conferido_por_humano: boolean; reviewedBy: string; reviewNotes?: string }
  ): Promise<ApiDeadlineRecord> {
    return browserWorkspace.patchDeadlineReview(id, body);
  },

  async patchDeadlineStatus(id: string, status: DeadlineStatus): Promise<ApiDeadlineRecord> {
    return browserWorkspace.patchDeadlineStatus(id, status);
  },

  async createClient(body: CreateClientInput): Promise<ApiClientRecord> {
    return browserWorkspace.createClient(body);
  },

  async createEvent(body: CreateLegalEventInput): Promise<ApiEventRecord> {
    return browserWorkspace.createEvent(body);
  },

  async toggleEvent(id: string): Promise<ApiEventRecord> {
    return browserWorkspace.toggleEvent(id);
  },

  async deleteEvent(id: string): Promise<void> {
    browserWorkspace.deleteEvent(id);
  },

  async createFinancialEntry(body: CreateFinancialEntryInput): Promise<ApiFinancialRecord> {
    return browserWorkspace.createFinancialEntry(body);
  },

  async patchFinancialStatus(id: string, status: FinancialStatus): Promise<ApiFinancialRecord> {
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

  async autoSearchProcesses(
    body: AutoProcessSearchInput
  ): Promise<AutoProcessSearchResponse> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/processes/auto-search`
      : "/api/processes/auto-search";
    const savedJbToken = this.getJusbrasilToken();
    return fetchJson<AutoProcessSearchResponse>(targetUrl, {
      method: "POST",
      body: JSON.stringify({
        ...body,
        jusbrasilApiToken: body.jusbrasilApiToken || savedJbToken || undefined,
      }),
    });
  },

  async enrichProcess(cnjNumber: string): Promise<{
    enrichment: ProcessEnrichmentResult;
    process: ApiProcessRecord | null;
    movements: ApiMovementRecord[];
  }> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/processes/enrich`
      : "/api/processes/enrich";
    const savedJbToken = this.getJusbrasilToken();
    const enrichment = await fetchJson<ProcessEnrichmentResult>(targetUrl, {
      method: "POST",
      body: JSON.stringify({
        cnjNumber,
        jusbrasilApiToken: savedJbToken || undefined,
      }),
    });
    const persisted = browserWorkspace.applyProcessEnrichment(enrichment);
    return { enrichment, ...persisted };
  },

  async searchJusbrasil(
    body: JusbrasilSearchInput
  ): Promise<JusbrasilIntegrationResponse> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/integrations/jusbrasil/search`
      : "/api/integrations/jusbrasil/search";
    const savedJbToken = this.getJusbrasilToken();
    return fetchJson<JusbrasilIntegrationResponse>(targetUrl, {
      method: "POST",
      body: JSON.stringify({
        ...body,
        apiToken: body.apiToken || savedJbToken || undefined,
      }),
    });
  },

  async testJusbrasilConnection(apiToken?: string): Promise<{
    ok: boolean;
    status: "CONNECTED" | "NO_TOKEN" | "UNAUTHORIZED" | "UNAVAILABLE";
    message: string;
  }> {
    const targetUrl = EXTERNAL_API_URL
      ? `${EXTERNAL_API_URL}/v1/integrations/jusbrasil/test`
      : "/api/integrations/jusbrasil/test";
    return fetchJson(targetUrl, {
      method: "POST",
      body: JSON.stringify({ apiToken: apiToken ?? this.getJusbrasilToken() }),
    });
  },

  getJusbrasilToken(): string {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("jusmonitor_jusbrasil_token_v1") || "";
    } catch {
      return "";
    }
  },

  setJusbrasilToken(token: string): void {
    if (typeof window === "undefined") return;
    try {
      const trimmed = token.trim();
      if (trimmed) {
        window.localStorage.setItem("jusmonitor_jusbrasil_token_v1", trimmed);
      } else {
        window.localStorage.removeItem("jusmonitor_jusbrasil_token_v1");
      }
    } catch {
      // ignore storage errors
    }
  },

  async probeLocalAgentA3(): Promise<{
    online: boolean;
    service?: string;
    version?: string;
    readOnlySafeMode?: boolean;
    connectors?: string[];
  }> {
    if (typeof window === "undefined") return { online: false };
    try {
      const res = await fetch("http://127.0.0.1:43110/status", {
        method: "GET",
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return { online: false };
      const data = (await res.json()) as {
        service?: string;
        version?: string;
        readOnlySafeMode?: boolean;
        connectors?: string[];
      };
      return { online: true, ...data };
    } catch {
      return { online: false };
    }
  },

  async openPortalViaLocalAgentA3(params: {
    portalUrl: string;
    cnjNumber: string;
  }): Promise<{ opened: boolean; notice: string }> {
    const res = await fetch("http://127.0.0.1:43110/agent/token-a3/open-portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(3000),
    });
    const data = (await res.json()) as { opened?: boolean; notice?: string; message?: string };
    if (!res.ok) {
      throw new Error(data.message || "Falha ao abrir portal via Agente Local A3.");
    }
    return { opened: Boolean(data.opened), notice: data.notice || "Portal aberto via Token A3." };
  },

  async validatePjeOfficePro(): Promise<{
    source: "LOCAL_AGENT" | "BROWSER_HEARTBEAT";
    pjeOfficeInstalled: boolean;
    pjeOfficeRunning: boolean;
    pjeOfficeHttpStatus: number | null;
    validCertificatesCount: number;
    certificates: Array<{
      holderName: string;
      documentMasked: string | null;
      issuer: string;
      validUntil: string;
      isExpired: boolean;
      hasPrivateKey: boolean;
      isIcpBrasil: boolean;
      thumbprintShort: string;
    }>;
    readyForTokenA3: boolean;
    notice: string;
  }> {
    // 1. Tenta validação completa via Agente Local / Desktop (porta 43110 -> PJeOffice 8800 + Windows CAPI)
    try {
      const res = await fetch("http://127.0.0.1:43110/agent/pjeoffice/validate", {
        method: "GET",
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          pjeOfficeInstalled: boolean;
          pjeOfficeRunning: boolean;
          pjeOfficeHttpStatus: number | null;
          validCertificatesCount: number;
          certificates: Array<{
            holderName: string;
            documentMasked: string | null;
            issuer: string;
            validUntil: string;
            isExpired: boolean;
            hasPrivateKey: boolean;
            isIcpBrasil: boolean;
            thumbprintShort: string;
          }>;
          readyForTokenA3: boolean;
          notice: string;
        };
        return { source: "LOCAL_AGENT", ...data };
      }
    } catch {
      // fallback via heartbeat GIF oficial do PJeOffice Pro (sem CORS!)
    }

    // 2. Fallback oficial via imagem 1x1 GIF do PJeOffice Pro (127.0.0.1:8800/pjeOffice/)
    const running = await new Promise<boolean>((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      const img = new Image();
      const timer = setTimeout(() => resolve(false), 2200);
      img.onload = () => {
        clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      img.src = `http://127.0.0.1:8800/pjeOffice/?t=${Date.now()}`;
    });

    return {
      source: "BROWSER_HEARTBEAT",
      pjeOfficeInstalled: running,
      pjeOfficeRunning: running,
      pjeOfficeHttpStatus: running ? 200 : null,
      validCertificatesCount: 0,
      certificates: [],
      readyForTokenA3: running,
      notice: running
        ? "PJeOffice Pro detectado ATIVO na porta 8800! Para listar seus certificados A3/A1 instalados no Windows CAPI diretamente aqui, abra o JusMonitor Desktop (.exe)."
        : "PJeOffice Pro não detectado em execução na porta 8800. Inicie o PJeOffice Pro (C:\\Program Files\\PJeOffice Pro) ou abra o JusMonitor Desktop (.exe).",
    };
  },

  async searchDataJudPublic(body: DataJudSearchInput): Promise<DataJudSearchResponse> {
    return fetchJson<DataJudSearchResponse>("/api/cnj/datajud/search", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  async runMcpJuridicoBrasilTool(body: {
    tool:
      | "buscar_processo_por_numero"
      | "listar_movimentacoes"
      | "monitorar_processo"
      | "resumir_andamento"
      | "calcular_proximo_prazo"
      | "listar_tribunais";
    cnjNumber?: string;
    dateFrom?: string;
    dateTo?: string;
    sinceDate?: string;
    deadlineDays?: number;
    regime?: CountingRegime;
    uf?: string;
    triggerDate?: string;
    branchFilter?: string;
  }): Promise<Record<string, unknown>> {
    return fetchJson<Record<string, unknown>>("/api/mcp/juridico-brasil", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  async launchPjeOfficeProLocal(): Promise<{ launched: boolean; message: string }> {
    const res = await fetch("http://127.0.0.1:43110/agent/pjeoffice/launch", {
      method: "POST",
      signal: AbortSignal.timeout(3000),
    });
    return (await res.json()) as { launched: boolean; message: string };
  },

  async sendWhatsappInternal(body: {
    provider: "META_CLOUD" | "EVOLUTION_API";
    toPhoneDigits: string;
    message: string;
    metaPhoneNumberId?: string;
    metaAccessToken?: string;
    evolutionBaseUrl?: string;
    evolutionInstance?: string;
    evolutionApiKey?: string;
  }): Promise<{ ok: boolean; message: string; messageId?: string | null; sentAt?: string }> {
    return fetchJson<{ ok: boolean; message: string; messageId?: string | null; sentAt?: string }>(
      "/api/integrations/whatsapp/send",
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );
  },

  async openDesktopWhatsappMirror(): Promise<{ opened: boolean; notice: string }> {
    try {
      const res = await fetch("http://127.0.0.1:43110/agent/whatsapp/open-mirror", {
        method: "POST",
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        return (await res.json()) as { opened: boolean; notice: string };
      }
    } catch {
      // fallback para navegador
    }
    return { opened: false, notice: "Desktop offline — abrindo janela lateral do WhatsApp Web." };
  },

  async checkConfidentialA3Access(params?: {
    portalUrl?: string;
    openPortal?: boolean;
  }): Promise<{
    authenticatedReady: boolean;
    pjeOfficeRunning: boolean;
    validCertificatesCount: number;
    openedPortal: boolean;
    notice: string;
  }> {
    try {
      const res = await fetch("http://127.0.0.1:43110/agent/search/authenticated", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params ?? {}),
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        return (await res.json()) as {
          authenticatedReady: boolean;
          pjeOfficeRunning: boolean;
          validCertificatesCount: number;
          openedPortal: boolean;
          notice: string;
        };
      }
    } catch {
      // Fallback para validação via heartbeat do PJeOffice Pro no navegador
    }
    const fallback = await this.validatePjeOfficePro();
    return {
      authenticatedReady: fallback.readyForTokenA3,
      pjeOfficeRunning: fallback.pjeOfficeRunning,
      validCertificatesCount: fallback.validCertificatesCount,
      openedPortal: false,
      notice: fallback.notice,
    };
  },
};
