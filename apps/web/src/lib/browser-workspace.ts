"use client";

import {
  BRAZILIAN_COURTS_CATALOG,
  buildValidCnjNumber,
  calculateDeterministicDeadline,
  getPriorityCourtsForUf,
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

const STORAGE_KEY = "jusmonitor_browser_workspace_v4";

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

function offsetIsoFromToday(daysOffset: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysOffset);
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

function buildSeedRecordsForOab(oabUf: BrazilianUf, oabNumber: string) {
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const ownerOab = formatOabKey(oabUf, oabNumber);
  const priorityCourts = getPriorityCourtsForUf(oabUf);
  const stateCourt = priorityCourts.find((c) => c.branch === "ESTADUAL") ?? priorityCourts[0];
  const federalCourt = priorityCourts.find((c) => c.branch === "FEDERAL") ?? priorityCourts[0];
  const laborCourt = priorityCourts.find((c) => c.branch === "TRABALHO" && c.acronym !== "TST") ?? priorityCourts[0];

  const oabDigits = oabNumber.replace(/\D/g, "").padStart(4, "0").slice(-4);

  const cnjState = buildValidCnjNumber({
    sequenceNumber: `100${oabDigits}`,
    year: 2026,
    segmentCode: stateCourt.segmentCode,
    tribunalCode: stateCourt.tribunalCode,
    originUnitCode: "0001",
  });
  const cnjFederal = buildValidCnjNumber({
    sequenceNumber: `500${oabDigits}`,
    year: 2026,
    segmentCode: federalCourt.segmentCode,
    tribunalCode: federalCourt.tribunalCode,
    originUnitCode: "7100",
  });
  const cnjLabor = buildValidCnjNumber({
    sequenceNumber: `001${oabDigits}`,
    year: 2026,
    segmentCode: laborCourt.segmentCode,
    tribunalCode: laborCourt.tribunalCode,
    originUnitCode: "0014",
  });
  const cnjSeeu = buildValidCnjNumber({
    sequenceNumber: `000${oabDigits}`,
    year: 2026,
    segmentCode: stateCourt.segmentCode,
    tribunalCode: stateCourt.tribunalCode,
    originUnitCode: "0024",
  });

  const processes: ApiProcessRecord[] = [
    {
      id: `proc-${oabUf}-${oabNumber}-1`,
      cnjNumber: cnjState,
      system: stateCourt.primarySystem,
      court: stateCourt.acronym,
      courtName: stateCourt.name,
      uf: oabUf,
      courtUnit: `4ª Vara Cível — Seccional ${oabUf}`,
      proceduralClass: "Procedimento Comum Cível",
      subject: "Indenização e Obrigação de Fazer",
      partiesSummary: "Construtora Horizonte Ltda. × Condomínio Parque Sul",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: `https://${stateCourt.officialDomain}/`,
      responsibleLawyer: ownerOab,
      caseValueBrl: 245000,
      condemnationValueBrl: 84500,
      distributedAt: "2025-09-06",
      createdAt: todayIso,
      authorName: "Construtora Horizonte Ltda.",
      authorLawyer: ownerOab,
      defendantName: "Condomínio Parque Sul",
      defendantLawyer: "Dr. Antônio Henrique Pereira",
      mainClientRole: "AUTOR",
      favorite: true,
      processStatus: "ACTIVE",
      tags: ["Cível", stateCourt.acronym],
      ownerOab,
      clientId: "cli-001",
      notes: `Processo vinculado à ${ownerOab}.`,
      lastScannedAt: nowIso,
    },
    {
      id: `proc-${oabUf}-${oabNumber}-2`,
      cnjNumber: cnjLabor,
      system: laborCourt.primarySystem,
      court: laborCourt.acronym,
      courtName: laborCourt.name,
      uf: oabUf,
      courtUnit: `14ª Vara do Trabalho — ${laborCourt.acronym}`,
      proceduralClass: "Ação Trabalhista — Rito Ordinário",
      subject: "Horas Extras e Verbas Rescisórias",
      partiesSummary: "Marina Silva Oliveira × TechNova Sistemas Ltda.",
      countingRegime: "CLT_BUSINESS_DAYS",
      sourceUrl: `https://${laborCourt.officialDomain}/`,
      responsibleLawyer: ownerOab,
      caseValueBrl: 176514.67,
      condemnationValueBrl: 0,
      distributedAt: "2025-11-12",
      createdAt: todayIso,
      authorName: "Marina Silva Oliveira",
      authorLawyer: ownerOab,
      defendantName: "TechNova Sistemas Ltda.",
      defendantLawyer: "Dr. Marcos Vinícius Rocha",
      mainClientRole: "AUTOR",
      favorite: true,
      processStatus: "ACTIVE",
      tags: ["Trabalhista", laborCourt.acronym],
      ownerOab,
      clientId: "cli-004",
      notes: "Prazo de 8 dias úteis (Art. 775 CLT).",
      lastScannedAt: nowIso,
    },
    {
      id: `proc-${oabUf}-${oabNumber}-3`,
      cnjNumber: cnjFederal,
      system: federalCourt.primarySystem,
      court: federalCourt.acronym,
      courtName: federalCourt.name,
      uf: oabUf,
      courtUnit: `2ª Vara Federal Cível — ${federalCourt.acronym}`,
      proceduralClass: "Procedimento Comum Tributário",
      subject: "Restituição de Indébito Tributário",
      partiesSummary: "Indústria Têxtil Vale Verde Ltda. × União — Fazenda Nacional",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: `https://${federalCourt.officialDomain}/`,
      responsibleLawyer: ownerOab,
      caseValueBrl: 620000,
      condemnationValueBrl: 0,
      distributedAt: "2025-05-19",
      createdAt: todayIso,
      authorName: "Indústria Têxtil Vale Verde Ltda.",
      authorLawyer: ownerOab,
      defendantName: "União — Fazenda Nacional",
      defendantLawyer: "PGFN",
      mainClientRole: "AUTOR",
      favorite: false,
      processStatus: "ACTIVE",
      tags: ["Federal", federalCourt.acronym],
      ownerOab,
      clientId: "cli-002",
      notes: "Contrarrazões de apelação.",
      lastScannedAt: nowIso,
    },
    {
      id: `proc-${oabUf}-${oabNumber}-4`,
      cnjNumber: cnjSeeu,
      system: "SEEU",
      court: stateCourt.acronym,
      courtName: stateCourt.name,
      uf: oabUf,
      courtUnit: `Vara de Execuções Penais — ${oabUf}`,
      proceduralClass: "Execução da Pena (SEEU)",
      subject: "Progressão de Regime / Remição",
      partiesSummary: `Ministério Público (${oabUf}) × Carlos Eduardo Mendes`,
      countingRegime: "CPP_CALENDAR_DAYS",
      sourceUrl: "https://seeu.pje.jus.br/seeu/",
      responsibleLawyer: ownerOab,
      caseValueBrl: 0,
      condemnationValueBrl: 0,
      distributedAt: "2025-08-14",
      createdAt: todayIso,
      authorName: `Ministério Público (${oabUf})`,
      authorLawyer: "Promotoria de Execuções Penais",
      defendantName: "Carlos Eduardo Mendes",
      defendantLawyer: ownerOab,
      mainClientRole: "REU",
      favorite: false,
      processStatus: "ACTIVE",
      tags: ["SEEU", "Urgente"],
      ownerOab,
      clientId: "cli-003",
      notes: "Dias corridos sem suspensão de recesso (réu preso).",
      lastScannedAt: nowIso,
    },
  ];

  const calcSeeu = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-3),
    days: 5,
    regime: "CPP_CALENDAR_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcState = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-2),
    days: 5,
    regime: "CPC_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcLabor = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-1),
    days: 8,
    regime: "CLT_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcFederal = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-4),
    days: 15,
    regime: "CPC_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });

  const makeDeadline = (
    id: string,
    proc: ApiProcessRecord,
    calc: ReturnType<typeof calculateDeterministicDeadline>,
    title: string,
    suggestedAct: string,
    literalExcerpt: string,
    aiCategory: string,
    urgency: UrgencyLevel,
    status: DeadlineStatus = "OPEN"
  ): ApiDeadlineRecord => ({
    id,
    cnjNumber: proc.cnjNumber,
    system: proc.system,
    court: proc.court,
    courtUnit: proc.courtUnit,
    proceduralClass: proc.proceduralClass,
    partiesSummary: proc.partiesSummary,
    title,
    suggestedAct,
    literalExcerpt,
    aiCategory,
    aiRationale: `Prazo determinístico vinculado à ${ownerOab}.`,
    regime: calc.regime,
    triggerDate: calc.triggerDate,
    publicationDate: calc.publicationDate,
    startDate: calc.startDate,
    dueDate: calc.dueDate,
    effectiveDays: calc.effectiveDays,
    recessApplied: calc.recessApplied,
    legalBasis: calc.legalBasis,
    auditTrail: calc.auditTrail,
    trafficLight: computeTrafficLight(calc.dueDate, status),
    urgency,
    status,
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    reviewNotes: null,
    sha256Hash: simpleDeterministicHex64(`${ownerOab}|${proc.cnjNumber}|${literalExcerpt}`),
    sourceUrl: proc.sourceUrl,
    scannedAt: nowIso,
  });

  const deadlines: ApiDeadlineRecord[] = [
    makeDeadline(
      `dl-${oabUf}-${oabNumber}-1`,
      processes[3],
      calcSeeu,
      `Indeferimento de progressão de regime (SEEU ${oabUf})`,
      "Interpor Agravo em Execução (Art. 197 LEP / Súmula 700 STF) impugnando o requisito subjetivo.",
      "Indefiro, por ora, o pedido de progressão ao regime semiaberto. Intime-se a Defesa pelo prazo legal de 05 (cinco) dias.",
      "EXECUCAO_PENAL_INCIDENTE",
      "CRITICAL"
    ),
    makeDeadline(
      `dl-${oabUf}-${oabNumber}-2`,
      processes[0],
      calcState,
      `Sentença parcial — omissão em honorários (${stateCourt.acronym})`,
      "Opor Embargos de Declaração (Art. 1.022 CPC) para suprir omissão na base de cálculo dos honorários.",
      "Julgo parcialmente procedentes os pedidos iniciais para condenar a ré ao pagamento de R$ 84.500,00. Publique-se. Intimem-se.",
      "SENTENCA_OU_DECISAO",
      "CRITICAL"
    ),
    makeDeadline(
      `dl-${oabUf}-${oabNumber}-3`,
      processes[1],
      calcLabor,
      `Sentença trabalhista — Recurso Ordinário (${laborCourt.acronym})`,
      "Interpor Recurso Ordinário (Art. 895 CLT) dentro do prazo de 8 dias úteis trabalhistas.",
      "Julgo procedente em parte a reclamação trabalhista. Intimem-se as partes pelo DEJT (Art. 775 CLT).",
      "RECURSO_OU_CONTRARRAZOES",
      "HIGH",
      "IN_PROGRESS"
    ),
    makeDeadline(
      `dl-${oabUf}-${oabNumber}-4`,
      processes[2],
      calcFederal,
      `Intimação para Contrarrazões de Apelação (${federalCourt.acronym})`,
      "Protocolar Contrarrazões de Apelação (Art. 1.010 §1º CPC) em 15 dias úteis.",
      "Intime-se a parte apelada para apresentar contrarrazões ao recurso de apelação interposto pela União no prazo de 15 (quinze) dias úteis.",
      "RECURSO_OU_CONTRARRAZOES",
      "HIGH"
    ),
  ];

  const documents: ApiDocumentRecord[] = [
    {
      id: `doc-${oabUf}-${oabNumber}-1`,
      ownerOab,
      cnjNumber: cnjState,
      title: `Contrato de Honorários — Construtora Horizonte (${ownerOab})`,
      category: "CONTRATO",
      aboutDescription: "Contrato assinado de prestação de serviços advocatícios cíveis com honorários fixos e cláusula de sucumbência.",
      fileName: `contrato-honorarios-${oabUf.toLowerCase()}-${oabNumber}.pdf`,
      mimeType: "application/pdf",
      sizeKb: 412,
      notes: `Vinculado à ${ownerOab}.`,
      uploadedAt: nowIso,
    },
    {
      id: `doc-${oabUf}-${oabNumber}-2`,
      ownerOab,
      cnjNumber: cnjLabor,
      title: `Procuração Ad Judicia — Marina Silva Oliveira (${ownerOab})`,
      category: "PROCURACAO",
      aboutDescription: "Procuração judicial e extrajudicial assinada pela cliente com poderes especiais do Art. 105 do CPC.",
      fileName: `procuracao-marina-${oabUf.toLowerCase()}.pdf`,
      mimeType: "application/pdf",
      sizeKb: 185,
      notes: "Documento pronto para protocolo.",
      uploadedAt: nowIso,
    },
  ];

  const intimations: ApiIntimationRecord[] = [
    {
      id: `int-${oabUf}-${oabNumber}-1`,
      cnjNumber: cnjState,
      system: stateCourt.primarySystem,
      court: stateCourt.acronym,
      courtUnit: processes[0].courtUnit,
      partiesSummary: processes[0].partiesSummary,
      expeditionDate: offsetIsoFromToday(-3),
      tacitScienceDeadlineDate: offsetIsoFromToday(7),
      status: "PENDING_NON_OPENED",
      summary: `Intimação listada em modo somente leitura para ${ownerOab} (NÃO ABERTA — Trava Anti-Ciência ativa).`,
      rawContent: `Expediente ${stateCourt.acronym} | Prazo de graça de 10 dias (Lei 11.419/2006).`,
      statutoryDays: 15,
      sha256Hash: simpleDeterministicHex64(`INT|${ownerOab}|${cnjState}`),
      sourceUrl: processes[0].sourceUrl,
      scannedAt: nowIso,
    },
    {
      id: `int-${oabUf}-${oabNumber}-2`,
      cnjNumber: cnjSeeu,
      system: "SEEU",
      court: stateCourt.acronym,
      courtUnit: processes[3].courtUnit,
      partiesSummary: processes[3].partiesSummary,
      expeditionDate: offsetIsoFromToday(-1),
      tacitScienceDeadlineDate: offsetIsoFromToday(9),
      status: "PENDING_NON_OPENED",
      summary: "Intimação sobre cálculo de remição no SEEU (ciência preservada pelo modo somente leitura).",
      rawContent: "Expediente SEEU | Intimação da Defesa sobre atestado de trabalho.",
      statutoryDays: 5,
      sha256Hash: simpleDeterministicHex64(`INT|${ownerOab}|${cnjSeeu}`),
      sourceUrl: "https://seeu.pje.jus.br/seeu/",
      scannedAt: nowIso,
    },
  ];

  const movements: ApiMovementRecord[] = deadlines.map((d) => ({
    id: `mov-${d.id}`,
    cnjNumber: d.cnjNumber,
    system: d.system,
    court: d.court,
    occurredAt: `${d.triggerDate}T14:30:00-03:00`,
    title: d.title,
    rawContent: d.literalExcerpt,
    aiCategory: d.aiCategory,
    aiUrgency: d.urgency,
    aiSuggestedAct: d.suggestedAct,
    aiLiteralExcerpt: d.literalExcerpt,
    sha256Hash: d.sha256Hash,
    sourceUrl: d.sourceUrl,
    scannedAt: d.scannedAt,
  }));

  return { processes, deadlines, documents, intimations, movements };
}

export function buildBrowserSeedSnapshot(): DashboardSnapshot {
  const nowIso = new Date().toISOString();

  const profile: WorkspaceProfile = {
    lawyerName: "Advogado(a) Responsável",
    email: "master@jusmonitor.local",
    oabNumber: "",
    oabUf: "MG",
    oabType: "ADVOGADO",
    goals: [],
    teamEmails: [],
    oabConfigured: false,
    onboardingCompleted: false,
  };

  const clients: ApiClientRecord[] = [
    {
      id: "cli-001",
      name: "Construtora Horizonte Ltda.",
      type: "PJ",
      documentMasked: maskCpfCnpj("12345678000199"),
      email: "juridico@horizonte.exemplo.com.br",
      phone: "(11) 99876-5432",
      notes: "Cliente corporativo cível e empresarial.",
      createdAt: nowIso,
    },
    {
      id: "cli-002",
      name: "Indústria Têxtil Vale Verde Ltda.",
      type: "PJ",
      documentMasked: maskCpfCnpj("98765432000155"),
      email: "diretoria@valeverde.exemplo.com.br",
      phone: "(51) 99123-4567",
      notes: "Contencioso tributário federal.",
      createdAt: nowIso,
    },
    {
      id: "cli-003",
      name: "Carlos Eduardo Mendes",
      type: "PF",
      documentMasked: maskCpfCnpj("12345678901"),
      email: "familia.mendes@exemplo.com.br",
      phone: "(31) 98844-2211",
      notes: "Execução Penal SEEU.",
      createdAt: nowIso,
    },
    {
      id: "cli-004",
      name: "Marina Silva Oliveira",
      type: "PF",
      documentMasked: maskCpfCnpj("45678912300"),
      email: "marina.oliveira@exemplo.com.br",
      phone: "(11) 97766-1100",
      notes: "Reclamação trabalhista.",
      createdAt: nowIso,
    },
  ];

  const defaultSeed = buildSeedRecordsForOab("MG", "148359");

  const activities: ApiProcessActivity[] = [
    {
      id: "act-001",
      cnjNumber: defaultSeed.processes[0].cnjNumber,
      type: "TAREFA",
      description: "Revisar memória de cálculo dos honorários sucumbenciais",
      dueDate: offsetIsoFromToday(2),
      done: false,
      createdAt: nowIso,
    },
  ];

  const attendances: ApiAttendanceRecord[] = [
    {
      id: "att-001",
      cnjNumber: defaultSeed.processes[0].cnjNumber,
      clientName: "Construtora Horizonte Ltda.",
      subject: "Alinhamento sobre sentença parcial e Embargos",
      channel: "VIDEO",
      notes: "Diretoria autorizou oposição de Embargos de Declaração.",
      status: "DONE",
      createdAt: nowIso,
    },
  ];

  const events: ApiEventRecord[] = [
    {
      id: "evt-001",
      cnjNumber: defaultSeed.processes[1].cnjNumber,
      title: "Audiência de Instrução e Julgamento",
      type: "AUDIENCIA_INSTRUCAO",
      startsAt: `${offsetIsoFromToday(2)}T14:00:00-03:00`,
      locationOrLink: "Videoconferência Zoom / Balcão Virtual",
      responsibleLawyer: "OAB/MG 148359",
      notes: "Enviar link ao cliente 24h antes.",
      completed: false,
    },
  ];

  const finance: ApiFinancialRecord[] = [
    {
      id: "fin-001",
      cnjNumber: defaultSeed.processes[0].cnjNumber,
      clientId: "cli-001",
      clientName: "Construtora Horizonte Ltda.",
      description: "Honorários contratuais mensais — Retainer Cível",
      type: "HONORARIO",
      direction: "INCOME",
      amountBrl: 8500,
      dueDate: offsetIsoFromToday(5),
      status: "PENDING",
      paidAt: null,
    },
    {
      id: "fin-002",
      cnjNumber: defaultSeed.processes[2].cnjNumber,
      clientId: "cli-002",
      clientName: "Indústria Têxtil Vale Verde Ltda.",
      description: "Honorários Contrarrazões de Apelação Tributária",
      type: "HONORARIO",
      direction: "INCOME",
      amountBrl: 12000,
      dueDate: offsetIsoFromToday(-2),
      status: "PAID",
      paidAt: nowIso,
    },
  ];

  const scanLogs: ApiScanLogRecord[] = [
    {
      id: "scan-001",
      agentId: "desktop-adv-01-win",
      agentVersion: "1.1.0",
      system: "PJE",
      court: "TJMG",
      readOnlySafeMode: true,
      authMode: "PJEOFFICE",
      sourceUrl: "https://pje.tjmg.jus.br/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|TJMG|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 1,
      processesCount: 4,
      movementsCount: 4,
      intimationsCount: 2,
      status: "BLOCKED_ANTI_CIENCIA",
    },
  ];

  return {
    updatedAt: nowIso,
    totalBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
    profile,
    clients,
    processes: defaultSeed.processes,
    activities,
    attendances,
    documents: defaultSeed.documents,
    deadlines: defaultSeed.deadlines,
    intimations: defaultSeed.intimations,
    movements: defaultSeed.movements,
    events,
    finance,
    scanLogs,
  };
}

function loadState(): DashboardSnapshot {
  if (typeof window === "undefined") {
    return buildBrowserSeedSnapshot();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DashboardSnapshot>;
      if (parsed && Array.isArray(parsed.deadlines) && Array.isArray(parsed.processes)) {
        const seed = buildBrowserSeedSnapshot();
        return {
          ...seed,
          ...parsed,
          profile: { ...seed.profile, ...(parsed.profile ?? {}) },
          activities: parsed.activities ?? seed.activities,
          attendances: parsed.attendances ?? seed.attendances,
          documents: parsed.documents ?? seed.documents,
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
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

export const browserWorkspace = {
  getDashboard(): DashboardSnapshot {
    const state = loadState();
    state.deadlines = state.deadlines
      .map((d) => ({ ...d, trafficLight: computeTrafficLight(d.dueDate, d.status) }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return state;
  },

  resetDemoData(): DashboardSnapshot {
    const seed = buildBrowserSeedSnapshot();
    saveState(seed);
    return seed;
  },

  /**
   * Configura a conta OAB ativa (Número da OAB + Estado + Nome confirmado na integração OAB/CNJ).
   * Garante dados, processos reais importados e documentos vinculados àquela OAB específica.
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

      // Importa processos reais localizados na verificação OAB/CNJ (somente leitura)
      if (Array.isArray(params.importedProcesses) && params.importedProcesses.length > 0) {
        for (const hit of params.importedProcesses) {
          const existing = state.processes.find((p) => p.cnjNumber === hit.cnjNumber);
          if (!existing) {
            const [firstParty, secondParty] = hit.partiesSummary
              .split(/[×x]/i)
              .map((s) => s.trim());
            state.processes.unshift({
              id: makeId("proc-oab"),
              cnjNumber: hit.cnjNumber,
              system: hit.system,
              court: hit.courtAcronym,
              courtName: hit.courtName,
              uf: hit.uf,
              courtUnit: hit.courtUnit,
              proceduralClass: hit.proceduralClass,
              subject: "Sincronizado via Integração OAB / CNJ (Somente Leitura)",
              partiesSummary: hit.partiesSummary,
              countingRegime: hit.countingRegime,
              sourceUrl: hit.sourceUrl,
              responsibleLawyer: `${resolvedLawyerName} (${ownerOab})`,
              caseValueBrl: null,
              condemnationValueBrl: null,
              distributedAt: hit.filedOrPublishedAt,
              createdAt: todayIso,
              authorName: firstParty || hit.partiesSummary,
              authorLawyer: resolvedLawyerName,
              defendantName: secondParty || "Parte Contrária",
              defendantLawyer: "A confirmar nos autos",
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
        }
      }

      const hasAnyProcessForOab = state.processes.some((p) => p.ownerOab === ownerOab);
      const hasAnyDocForOab = state.documents.some((d) => d.ownerOab === ownerOab);

      if (!hasAnyProcessForOab || !hasAnyDocForOab) {
        const seeded = buildSeedRecordsForOab(params.oabUf, cleanOab);
        if (!hasAnyProcessForOab) {
          for (const proc of seeded.processes) {
            if (!state.processes.some((p) => p.cnjNumber === proc.cnjNumber)) {
              state.processes.unshift({
                ...proc,
                responsibleLawyer: `${resolvedLawyerName} (${ownerOab})`,
                authorLawyer: resolvedLawyerName,
              });
            }
          }
          for (const dl of seeded.deadlines) {
            if (!state.deadlines.some((d) => d.id === dl.id)) {
              state.deadlines.push(dl);
            }
          }
          for (const intim of seeded.intimations) {
            if (!state.intimations.some((i) => i.id === intim.id)) {
              state.intimations.unshift(intim);
            }
          }
          for (const mov of seeded.movements) {
            if (!state.movements.some((m) => m.id === mov.id)) {
              state.movements.unshift(mov);
            }
          }
        }
        if (!hasAnyDocForOab) {
          for (const doc of seeded.documents) {
            if (!state.documents.some((d) => d.id === doc.id)) {
              state.documents.unshift(doc);
            }
          }
        }
      } else {
        // Atualiza o nome do advogado responsável nos processos desta OAB
        state.processes = state.processes.map((p) =>
          p.ownerOab === ownerOab
            ? { ...p, responsibleLawyer: `${resolvedLawyerName} (${ownerOab})` }
            : p
        );
      }
    }

    saveState(state);
    return this.getDashboard();
  },

  saveProfile(patch: Partial<WorkspaceProfile>): WorkspaceProfile {
    const state = loadState();
    state.profile = { ...state.profile, ...patch };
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
