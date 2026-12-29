"use client";

import {
  BRAZILIAN_COURTS_CATALOG,
  calculateDeterministicDeadline,
  maskCpfCnpj,
  normalizeOabNumber,
  parseCnjNumber,
  type BrazilianUf,
  type CreateClientInput,
  type CreateDeadlineTaskInput,
  type CreateFinancialEntryInput,
  type CreateLegalEventInput,
  type CreateProcessInput,
  type DeadlineStatus,
  type FinancialStatus,
  type OabVerifiedProcessSample,
  type ProcessEnrichmentResult,
  type TrafficLightState,
  type UrgencyLevel,
} from "@jusmonitor/shared";
import type {
  ApiAttendanceRecord,
  ApiClientRecord,
  ApiDeadlineRecord,
  ApiDocumentRecord,
  ApiEventRecord,
  ApiFinancialRecord,
  ApiIntimationRecord,
  ApiMovementRecord,
  ApiProcessActivity,
  ApiProcessRecord,
  ApiScanLogRecord,
  DashboardSnapshot,
  WorkspaceProfile,
} from "@/lib/api-client";

const STORAGE_KEY_PREFIX = "jusmonitor_workspace_v5__";

let activeUserId = "anonymous";
let activeUserDefaults: {
  email?: string;
  displayName?: string;
  oabNumber?: string;
  oabUf?: BrazilianUf | "";
} = {};

function getActiveStorageKey(): string {
  return `${STORAGE_KEY_PREFIX}${activeUserId}`;
}

export function formatOabKey(uf: BrazilianUf | "", num: string): string {
  const clean = normalizeOabNumber(num);
  if (!uf || !clean) return "";
  return `OAB/${uf} ${clean}`;
}

function simpleDeterministicHex64(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let h3 = 0x9e3779b9 ^ input.length;
  let h4 = 0x85ebca6b ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ ch, 2246822519);
    h4 = Math.imul(h4 ^ ch, 3266489917);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${part(h1)}${part(h2)}${part(h3)}${part(h4)}${part(h1 ^ h3)}${part(h2 ^ h4)}${part(h1 + h2)}${part(h3 + h4)}`;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function computeTrafficLight(dueDateIso: string, status: DeadlineStatus): TrafficLightState {
  if (status === "FILED" || status === "CANCELLED") return "GREEN";
  const todayIso = new Date().toISOString().slice(0, 10);
  const diffDays = Math.round(
    (Date.parse(`${dueDateIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000
  );
  if (diffDays < 0) return "OVERDUE";
  if (diffDays <= 3) return "RED";
  if (diffDays <= 10) return "YELLOW";
  return "GREEN";
}

export function buildBrowserSeedSnapshot(): DashboardSnapshot {
  const nowIso = new Date().toISOString();

  const defaultEmail = activeUserDefaults.email || "usuario@jusmonitor.local";
  const defaultLawyer = activeUserDefaults.displayName || "Advogado(a) Responsável";

  const profile: WorkspaceProfile = {
    lawyerName: defaultLawyer,
    email: defaultEmail,
    contactPhone: "",
    notificationEmail: defaultEmail,
    officeName: "Escritório de Advocacia",
    oabNumber: activeUserDefaults.oabNumber || "",
    oabUf: (activeUserDefaults.oabUf || "MG") as BrazilianUf,
    oabType: "ADVOGADO",
    oabVerified: false,
    oabVerificationSource: "",
    publicRecordsCount: 0,
    goals: [],
    teamEmails: [],
    oabConfigured: false,
    onboardingCompleted: false,
    whatsappConfig: {
      enabled: true,
      contactName: defaultLawyer,
      contactNumber: "",
      signature: `Atenciosamente,\n${defaultLawyer} · JusMonitor`,
      autoAttachSignature: true,
      clientTemplate:
        "Olá {nome}, segue atualização do seu atendimento/processo ({cnj}):\n\n{titulo}\nData: {data}\n\nQualquer dúvida estou à disposição.",
      agendaTemplate:
        "Olá {nome}, lembrete da Agenda Jurídica:\n\nCompromisso: {titulo}\nData/Hora: {data}\nLocal/Link: {local}\nProcesso: {cnj}",
      shareLog: [],
    },
    syncConfig: {
      googleCalendarEnabled: true,
      googleContactsEnabled: true,
      googleDriveEnabled: false,
      icloudEnabled: true,
      googleAccountEmail: defaultEmail,
      icloudEmail: "",
      googleDriveFolderUrl: "",
      autoGenerateCalendarOnCreate: true,
      autoGenerateEmailOnCreate: true,
      lastSyncedAt: null,
    },
    dismissedAlertIds: [],
  };

  const scanLogs: ApiScanLogRecord[] = [
    {
      id: `scan-init-${activeUserId}`,
      agentId: "desktop-adv-win",
      agentVersion: "1.4.0",
      system: "PJE",
      court: "CNJ",
      readOnlySafeMode: true,
      authMode: "PJEOFFICE",
      sourceUrl: "https://comunica.pje.jus.br/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|${activeUserId}|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 0,
      processesCount: 0,
      movementsCount: 0,
      intimationsCount: 0,
      status: "SUCCESS",
    },
  ];

  // Cada usuário inicia com espaço 100% individual e vazio até configurar/confirmar sua própria OAB
  return {
    updatedAt: nowIso,
    totalBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
    profile,
    clients: [],
    processes: [],
    activities: [],
    attendances: [],
    documents: [],
    deadlines: [],
    intimations: [],
    movements: [],
    events: [],
    finance: [],
    scanLogs,
  };
}

function loadState(): DashboardSnapshot {
  if (typeof window === "undefined") {
    return buildBrowserSeedSnapshot();
  }
  try {
    const raw = window.localStorage.getItem(getActiveStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DashboardSnapshot>;
      if (parsed && Array.isArray(parsed.deadlines) && Array.isArray(parsed.processes)) {
        const seed = buildBrowserSeedSnapshot();
        return {
          ...seed,
          ...parsed,
          profile: {
            ...seed.profile,
            ...(parsed.profile ?? {}),
            whatsappConfig: {
              ...seed.profile.whatsappConfig,
              ...(parsed.profile?.whatsappConfig ?? {}),
              shareLog: parsed.profile?.whatsappConfig?.shareLog ?? [],
            },
            syncConfig: {
              ...seed.profile.syncConfig,
              ...(parsed.profile?.syncConfig ?? {}),
            },
            dismissedAlertIds: parsed.profile?.dismissedAlertIds ?? [],
          },
          activities: parsed.activities ?? [],
          attendances: parsed.attendances ?? [],
          documents: parsed.documents ?? [],
        };
      }
    }
  } catch {
    // fallback
  }
  const seed = buildBrowserSeedSnapshot();
  saveState(seed);
  return seed;
}

function saveState(state: DashboardSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    state.updatedAt = new Date().toISOString();
    window.localStorage.setItem(getActiveStorageKey(), JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

export const browserWorkspace = {
  setActiveUser(
    userId: string | null,
    defaults?: {
      email?: string;
      displayName?: string;
      oabNumber?: string;
      oabUf?: BrazilianUf | "";
    }
  ): void {
    activeUserId = userId?.trim() || "anonymous";
    activeUserDefaults = defaults ?? {};
  },

  getDashboard(): DashboardSnapshot {
    const state = loadState();
    state.deadlines = state.deadlines
      .map((d) => ({ ...d, trafficLight: computeTrafficLight(d.dueDate, d.status) }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return state;
  },

  /**
   * Configura a conta OAB ativa trabalhando 100% com dados reais confirmados pelos portais (CNJ/DJEN).
   * Nenhum processo, cliente, prazo ou documento fictício/demo é criado.
   */
  configureOab(params: {
    oabNumber: string;
    oabUf: BrazilianUf;
    lawyerName?: string;
    oabType?: WorkspaceProfile["oabType"];
    oabVerified?: boolean;
    oabVerificationSource?: string;
    publicRecordsCount?: number;
    importedProcesses?: OabVerifiedProcessSample[];
  }): DashboardSnapshot {
    const state = loadState();
    const cleanOab = normalizeOabNumber(params.oabNumber);
    const ownerOab = formatOabKey(params.oabUf, cleanOab);
    const resolvedLawyerName =
      params.lawyerName?.trim() ||
      (ownerOab ? `Advogado(a) ${ownerOab}` : state.profile.lawyerName || "Advogado(a) Responsável");

    state.profile = {
      ...state.profile,
      lawyerName: resolvedLawyerName,
      oabNumber: cleanOab,
      oabUf: params.oabUf,
      oabType: params.oabType ?? "ADVOGADO",
      oabVerified: Boolean(params.oabVerified),
      oabVerificationSource: params.oabVerificationSource ?? "",
      publicRecordsCount: params.publicRecordsCount ?? 0,
      oabConfigured: true,
      onboardingCompleted: true,
    };

    if (ownerOab) {
      const nowIso = new Date().toISOString();
      const todayIso = nowIso.slice(0, 10);

      // Importa APENAS processos reais localizados nos portais oficiais CNJ/OAB (somente leitura)
      if (Array.isArray(params.importedProcesses) && params.importedProcesses.length > 0) {
        for (const hit of params.importedProcesses) {
          const existing = state.processes.find((p) => p.cnjNumber === hit.cnjNumber);
          const [firstParty, secondParty] = hit.partiesSummary
            .split(/[×x]/i)
            .map((s) => s.trim());

          if (!existing) {
            state.processes.unshift({
              id: makeId("proc-oab"),
              cnjNumber: hit.cnjNumber,
              system: hit.system,
              court: hit.courtAcronym,
              courtName: hit.courtName,
              uf: hit.uf,
              courtUnit: hit.courtUnit,
              proceduralClass: hit.proceduralClass,
              subject: hit.communicationType || "Publicação Oficial DJEN / CNJ",
              partiesSummary: hit.partiesSummary,
              countingRegime: hit.countingRegime,
              sourceUrl: hit.sourceUrl,
              responsibleLawyer: `${resolvedLawyerName} (${ownerOab})`,
              caseValueBrl: null,
              condemnationValueBrl: null,
              distributedAt: hit.filedOrPublishedAt,
              createdAt: todayIso,
              authorName: hit.authorName || firstParty || hit.partiesSummary,
              authorLawyer: hit.authorLawyer || `${resolvedLawyerName} (${ownerOab})`,
              defendantName: hit.defendantName || secondParty || "Parte Contrária",
              defendantLawyer: hit.defendantLawyer || "Verificar nos autos",
              mainClientRole: "AUTOR",
              favorite: false,
              processStatus: "ACTIVE",
              tags: ["OAB Verificada", "DJEN/CNJ"],
              ownerOab,
              clientId: null,
              notes: hit.excerpt,
              lastScannedAt: nowIso,
            });
          } else if (!existing.ownerOab || existing.ownerOab === ownerOab) {
            existing.ownerOab = ownerOab;
            existing.responsibleLawyer = `${resolvedLawyerName} (${ownerOab})`;
          }

          // Registra histórico real da publicação DJEN/CNJ
          const movHash = simpleDeterministicHex64(
            `DJEN|${hit.cnjNumber}|${hit.filedOrPublishedAt}|${hit.excerpt}`
          );
          if (!state.movements.some((m) => m.sha256Hash === movHash)) {
            state.movements.unshift({
              id: makeId("mov-djen"),
              cnjNumber: hit.cnjNumber,
              system: hit.system,
              court: hit.courtAcronym,
              occurredAt: `${hit.filedOrPublishedAt.slice(0, 10)}T12:00:00.000Z`,
              title: `[DJEN / Comunica PJe] Publicação Oficial — ${hit.courtAcronym}`,
              rawContent: hit.excerpt,
              aiCategory: "PUBLICACAO_DJEN",
              aiUrgency: "MEDIUM",
              aiSuggestedAct: "Conferir teor integral no portal oficial (sem ciência automática).",
              aiLiteralExcerpt: hit.excerpt,
              sha256Hash: movHash,
              sourceUrl: hit.sourceUrl,
              scannedAt: nowIso,
            });
          }

          // Registra intimação/publicação real na fila (modo Anti-Ciência)
          const intHash = simpleDeterministicHex64(
            `INT-DJEN|${hit.cnjNumber}|${hit.filedOrPublishedAt}`
          );
          if (!state.intimations.some((i) => i.sha256Hash === intHash)) {
            state.intimations.unshift({
              id: makeId("int-djen"),
              cnjNumber: hit.cnjNumber,
              system: hit.system,
              court: hit.courtAcronym,
              courtUnit: hit.courtUnit,
              partiesSummary: hit.partiesSummary,
              expeditionDate: hit.filedOrPublishedAt.slice(0, 10),
              tacitScienceDeadlineDate: addDaysIso(hit.filedOrPublishedAt, 10),
              status: "PENDING_NON_OPENED",
              summary: hit.excerpt.slice(0, 220),
              rawContent: hit.excerpt,
              statutoryDays: hit.countingRegime === "CPP_CALENDAR_DAYS" ? 5 : 15,
              sha256Hash: intHash,
              sourceUrl: hit.sourceUrl,
              scannedAt: nowIso,
            });
          }
        }
      }

      state.processes = state.processes.map((p) =>
        p.ownerOab === ownerOab
          ? { ...p, responsibleLawyer: `${resolvedLawyerName} (${ownerOab})` }
          : p
      );
    }

    saveState(state);
    return this.getDashboard();
  },

  /**
   * Aplica dados reais e históricos oficiais coletados de DataJud CNJ + DJEN + Jusbrasil/Digesto
   * diretamente no processo e na linha do tempo de Últimos Históricos do usuário.
   */
  applyProcessEnrichment(enrichment: ProcessEnrichmentResult): {
    process: ApiProcessRecord | null;
    movements: ApiMovementRecord[];
  } {
    const state = loadState();
    const nowIso = enrichment.enrichedAt || new Date().toISOString();
    const procIndex = state.processes.findIndex(
      (p) => p.cnjNumber === enrichment.cnjNumber
    );

    let updatedProcess: ApiProcessRecord | null = null;
    if (procIndex >= 0) {
      const current = state.processes[procIndex];
      const pd = enrichment.processData;
      const liveTags = new Set(current.tags ?? []);
      for (const st of enrichment.portalStatuses) {
        if (st.status === "LIVE_OK") {
          liveTags.add(
            st.portal === "DATAJUD_CNJ"
              ? "DataJud CNJ"
              : st.portal === "DJEN_CNJ"
                ? "DJEN/CNJ"
                : "Jusbrasil API"
          );
        }
      }

      updatedProcess = {
        ...current,
        court: enrichment.court?.acronym || current.court,
        courtName: enrichment.court?.name || current.courtName,
        uf: enrichment.court?.uf || current.uf,
        system: enrichment.court?.system || current.system,
        countingRegime: enrichment.court?.countingRegime || current.countingRegime,
        proceduralClass: pd.proceduralClass || current.proceduralClass,
        subject: pd.subject || current.subject,
        courtUnit: pd.courtUnit || current.courtUnit,
        distributedAt: pd.distributedAt || current.distributedAt,
        caseValueBrl: pd.caseValueBrl ?? current.caseValueBrl,
        condemnationValueBrl: pd.condemnationValueBrl ?? current.condemnationValueBrl,
        authorName: pd.authorName || current.authorName,
        authorLawyer: pd.authorLawyer || current.authorLawyer,
        defendantName: pd.defendantName || current.defendantName,
        defendantLawyer: pd.defendantLawyer || current.defendantLawyer,
        partiesSummary: pd.partiesSummary || current.partiesSummary,
        tags: Array.from(liveTags),
        lastScannedAt: enrichment.histories[0]?.occurredAt || nowIso,
      };
      state.processes[procIndex] = updatedProcess;
    }

    const newMovs: ApiMovementRecord[] = enrichment.histories.map((h) => ({
      id: h.id,
      cnjNumber: enrichment.cnjNumber,
      system: enrichment.court?.system || updatedProcess?.system || "PJE",
      court: enrichment.court?.acronym || updatedProcess?.court || "CNJ",
      occurredAt: h.occurredAt,
      title: `[${h.sourceLabel}] ${h.title}`,
      rawContent: h.rawContent,
      aiCategory: h.source,
      aiUrgency: "MEDIUM",
      aiSuggestedAct: "Acompanhar andamento oficial no tribunal (modo Anti-Ciência).",
      aiLiteralExcerpt: h.rawContent,
      sha256Hash: simpleDeterministicHex64(
        `${enrichment.cnjNumber}|${h.source}|${h.occurredAt}|${h.title}`
      ),
      sourceUrl: h.sourceUrl,
      scannedAt: nowIso,
    }));

    const otherProcessMovs = state.movements.filter(
      (m) => m.cnjNumber !== enrichment.cnjNumber
    );
    const existingForThis = state.movements.filter(
      (m) => m.cnjNumber === enrichment.cnjNumber
    );
    const seenHashes = new Set<string>();
    const mergedForThis: ApiMovementRecord[] = [];
    for (const m of [...newMovs, ...existingForThis]) {
      if (seenHashes.has(m.sha256Hash)) continue;
      seenHashes.add(m.sha256Hash);
      mergedForThis.push(m);
    }
    mergedForThis.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    state.movements = [...mergedForThis, ...otherProcessMovs];
    saveState(state);

    return {
      process: updatedProcess,
      movements: mergedForThis,
    };
  },

  saveProfile(patch: Partial<WorkspaceProfile>): WorkspaceProfile {
    const state = loadState();
    state.profile = {
      ...state.profile,
      ...patch,
      whatsappConfig: patch.whatsappConfig
        ? { ...state.profile.whatsappConfig, ...patch.whatsappConfig }
        : state.profile.whatsappConfig,
      syncConfig: patch.syncConfig
        ? { ...state.profile.syncConfig, ...patch.syncConfig }
        : state.profile.syncConfig,
      dismissedAlertIds: patch.dismissedAlertIds ?? state.profile.dismissedAlertIds,
    };
    saveState(state);
    return state.profile;
  },

  createProcess(input: CreateProcessInput): ApiProcessRecord {
    const state = loadState();
    const parsed = parseCnjNumber(input.cnjNumber);
    const detectedCourt = parsed?.court ?? null;
    const formatted = parsed?.formatted ?? input.cnjNumber;
    const activeOab = formatOabKey(state.profile.oabUf, state.profile.oabNumber);

    if (state.processes.some((p) => p.cnjNumber === formatted)) {
      throw new Error(`Processo ${formatted} já está cadastrado.`);
    }

    const [firstParty, secondParty] = input.partiesSummary.split(/[×x]/i).map((s) => s.trim());
    const todayIso = new Date().toISOString().slice(0, 10);

    const created: ApiProcessRecord = {
      id: makeId("proc"),
      cnjNumber: formatted,
      system: input.system ?? detectedCourt?.primarySystem ?? "PJE",
      court: input.court ?? detectedCourt?.acronym ?? "TRIBUNAL",
      courtName: detectedCourt?.name ?? input.court ?? "Tribunal Brasileiro",
      uf: detectedCourt?.uf ?? state.profile.oabUf ?? "BR",
      courtUnit: input.courtUnit,
      proceduralClass: input.proceduralClass,
      subject: input.subject,
      partiesSummary: input.partiesSummary,
      countingRegime:
        input.countingRegime ??
        detectedCourt?.defaultCountingRegime ??
        "CPC_BUSINESS_DAYS",
      sourceUrl: detectedCourt
        ? `https://${detectedCourt.officialDomain}/`
        : "https://www.cnj.jus.br/",
      responsibleLawyer: input.responsibleLawyer || activeOab || state.profile.lawyerName,
      caseValueBrl: input.caseValueBrl ?? 0,
      condemnationValueBrl: 0,
      distributedAt: todayIso,
      createdAt: todayIso,
      authorName: firstParty || input.partiesSummary,
      authorLawyer: input.responsibleLawyer || activeOab || state.profile.lawyerName,
      defendantName: secondParty || "Parte Contrária",
      defendantLawyer: "A informar",
      mainClientRole: "AUTOR",
      favorite: false,
      processStatus: "ACTIVE",
      tags: [detectedCourt?.acronym ?? "Novo"],
      ownerOab: activeOab || undefined,
      clientId: input.clientId ?? null,
      notes: input.notes ?? "",
      lastScannedAt: new Date().toISOString(),
    };

    state.processes.unshift(created);
    saveState(state);
    return created;
  },

  toggleProcessFavorite(id: string): ApiProcessRecord {
    const state = loadState();
    const proc = state.processes.find((p) => p.id === id);
    if (!proc) throw new Error("Processo não encontrado.");
    proc.favorite = !proc.favorite;
    saveState(state);
    return proc;
  },

  toggleProcessArchive(id: string): ApiProcessRecord {
    const state = loadState();
    const proc = state.processes.find((p) => p.id === id);
    if (!proc) throw new Error("Processo não encontrado.");
    proc.processStatus = proc.processStatus === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
    saveState(state);
    return proc;
  },

  createActivity(body: {
    cnjNumber: string;
    type: "TAREFA" | "PRAZO" | "AUDIENCIA";
    description: string;
    dueDate?: string | null;
  }): ApiProcessActivity {
    const state = loadState();
    const created: ApiProcessActivity = {
      id: makeId("act"),
      cnjNumber: body.cnjNumber,
      type: body.type,
      description: body.description,
      dueDate: body.dueDate ?? null,
      done: false,
      createdAt: new Date().toISOString(),
    };
    state.activities.unshift(created);
    saveState(state);
    return created;
  },

  toggleActivity(id: string): ApiProcessActivity {
    const state = loadState();
    const act = state.activities.find((a) => a.id === id);
    if (!act) throw new Error("Atividade não encontrada.");
    act.done = !act.done;
    saveState(state);
    return act;
  },

  createAttendance(body: {
    cnjNumber?: string | null;
    clientName: string;
    subject: string;
    channel: ApiAttendanceRecord["channel"];
    notes: string;
  }): ApiAttendanceRecord {
    const state = loadState();
    const created: ApiAttendanceRecord = {
      id: makeId("att"),
      cnjNumber: body.cnjNumber ?? null,
      clientName: body.clientName,
      subject: body.subject,
      channel: body.channel,
      notes: body.notes,
      status: "OPEN",
      createdAt: new Date().toISOString(),
    };
    state.attendances.unshift(created);
    saveState(state);
    return created;
  },

  toggleAttendance(id: string): ApiAttendanceRecord {
    const state = loadState();
    const att = state.attendances.find((a) => a.id === id);
    if (!att) throw new Error("Atendimento não encontrado.");
    att.status = att.status === "DONE" ? "OPEN" : "DONE";
    saveState(state);
    return att;
  },

  createDocument(body: {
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
  }): ApiDocumentRecord {
    const state = loadState();
    const activeOab =
      body.ownerOab ||
      formatOabKey(state.profile.oabUf, state.profile.oabNumber) ||
      "GERAL";

    const created: ApiDocumentRecord = {
      id: makeId("doc"),
      ownerOab: activeOab,
      cnjNumber: body.cnjNumber ?? null,
      title: body.title,
      category: body.category,
      aboutDescription: body.aboutDescription?.trim() || body.notes || body.title,
      fileName: body.fileName,
      mimeType: body.mimeType,
      fileDataUrl: body.fileDataUrl,
      sizeKb: body.sizeKb,
      notes: body.notes,
      uploadedAt: new Date().toISOString(),
    };
    state.documents.unshift(created);
    saveState(state);
    return created;
  },

  deleteDocument(id: string): void {
    const state = loadState();
    state.documents = state.documents.filter((d) => d.id !== id);
    saveState(state);
  },

  createDeadline(input: CreateDeadlineTaskInput): ApiDeadlineRecord {
    const state = loadState();
    const calc = calculateDeterministicDeadline(input.calculation);
    const proc = state.processes.find((p) => p.cnjNumber === input.cnjNumber);
    const parsed = parseCnjNumber(input.cnjNumber);
    const nowIso = new Date().toISOString();
    const excerpt = input.literalExcerpt?.trim() || input.title;

    const created: ApiDeadlineRecord = {
      id: makeId("dl"),
      cnjNumber: input.cnjNumber,
      system: proc?.system ?? parsed?.court?.primarySystem ?? "PJE",
      court: proc?.court ?? parsed?.court?.acronym ?? "TRIBUNAL",
      courtUnit: proc?.courtUnit ?? "Órgão Julgador",
      proceduralClass: proc?.proceduralClass ?? "Processo Judicial",
      partiesSummary: proc?.partiesSummary ?? "Partes cadastradas",
      title: input.title,
      suggestedAct: input.suggestedAct,
      literalExcerpt: excerpt,
      aiCategory: "PRAZO_CALCULADO_DETERMINISTICO",
      aiRationale: "Prazo calculado pelo motor determinístico prazo-calculator.ts.",
      regime: calc.regime,
      triggerDate: calc.triggerDate,
      publicationDate: calc.publicationDate,
      startDate: calc.startDate,
      dueDate: calc.dueDate,
      effectiveDays: calc.effectiveDays,
      recessApplied: calc.recessApplied,
      legalBasis: calc.legalBasis,
      auditTrail: calc.auditTrail,
      trafficLight: computeTrafficLight(calc.dueDate, "OPEN"),
      urgency: input.urgency,
      status: "OPEN",
      conferido_por_humano: false,
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: null,
      sha256Hash: simpleDeterministicHex64(`${input.cnjNumber}|${excerpt}|${nowIso}`),
      sourceUrl: proc?.sourceUrl ?? "https://www.cnj.jus.br/",
      scannedAt: nowIso,
    };

    state.deadlines.push(created);
    saveState(state);
    return created;
  },

  patchDeadlineReview(
    id: string,
    patch: { conferido_por_humano: boolean; reviewedBy: string; reviewNotes?: string }
  ): ApiDeadlineRecord {
    const state = loadState();
    const item = state.deadlines.find((d) => d.id === id);
    if (!item) throw new Error("Prazo não encontrado.");
    item.conferido_por_humano = patch.conferido_por_humano;
    item.reviewedBy = patch.conferido_por_humano ? patch.reviewedBy : null;
    item.reviewedAt = patch.conferido_por_humano ? new Date().toISOString() : null;
    item.reviewNotes = patch.reviewNotes ?? null;
    saveState(state);
    return item;
  },

  patchDeadlineStatus(id: string, status: DeadlineStatus): ApiDeadlineRecord {
    const state = loadState();
    const item = state.deadlines.find((d) => d.id === id);
    if (!item) throw new Error("Prazo não encontrado.");
    item.status = status;
    item.trafficLight = computeTrafficLight(item.dueDate, status);
    saveState(state);
    return item;
  },

  createClient(input: CreateClientInput): ApiClientRecord {
    const state = loadState();
    const created: ApiClientRecord = {
      id: makeId("cli"),
      name: input.name,
      type: input.type,
      documentMasked: maskCpfCnpj(input.document),
      email: input.email ?? "",
      phone: input.phone,
      notes: input.notes ?? "",
      createdAt: new Date().toISOString(),
    };
    state.clients.unshift(created);
    saveState(state);
    return created;
  },

  createEvent(input: CreateLegalEventInput): ApiEventRecord {
    const state = loadState();
    const created: ApiEventRecord = {
      id: makeId("evt"),
      cnjNumber: input.cnjNumber ?? null,
      title: input.title,
      type: input.type,
      startsAt: input.startsAt,
      locationOrLink: input.locationOrLink,
      responsibleLawyer: input.responsibleLawyer || "Dr(a). Responsável",
      notes: input.notes ?? "",
      completed: false,
    };
    state.events.push(created);
    state.events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    saveState(state);
    return created;
  },

  toggleEvent(id: string): ApiEventRecord {
    const state = loadState();
    const ev = state.events.find((e) => e.id === id);
    if (!ev) throw new Error("Evento não encontrado.");
    ev.completed = !ev.completed;
    saveState(state);
    return ev;
  },

  deleteEvent(id: string): void {
    const state = loadState();
    state.events = state.events.filter((e) => e.id !== id);
    saveState(state);
  },

  createFinancialEntry(input: CreateFinancialEntryInput): ApiFinancialRecord {
    const state = loadState();
    const created: ApiFinancialRecord = {
      id: makeId("fin"),
      cnjNumber: input.cnjNumber ?? null,
      clientId: input.clientId ?? null,
      clientName: input.clientName,
      description: input.description,
      type: input.type,
      direction: input.direction,
      amountBrl: input.amountBrl,
      dueDate: input.dueDate,
      status: input.status,
      paidAt: input.status === "PAID" ? new Date().toISOString() : null,
    };
    state.finance.unshift(created);
    saveState(state);
    return created;
  },

  patchFinancialStatus(id: string, status: FinancialStatus): ApiFinancialRecord {
    const state = loadState();
    const entry = state.finance.find((f) => f.id === id);
    if (!entry) throw new Error("Lançamento não encontrado.");
    entry.status = status;
    entry.paidAt = status === "PAID" ? new Date().toISOString() : null;
    saveState(state);
    return entry;
  },
};
