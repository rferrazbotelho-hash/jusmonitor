"use client";

import {
  BRAZILIAN_COURTS_CATALOG,
  buildValidCnjNumber,
  calculateDeterministicDeadline,
  maskCpfCnpj,
  parseCnjNumber,
  type CreateClientInput,
  type CreateDeadlineTaskInput,
  type CreateFinancialEntryInput,
  type CreateLegalEventInput,
  type CreateProcessInput,
  type DeadlineStatus,
  type FinancialStatus,
  type TrafficLightState,
  type UrgencyLevel,
} from "@jusmonitor/shared";
import type {
  ApiClientRecord,
  ApiDeadlineRecord,
  ApiEventRecord,
  ApiFinancialRecord,
  ApiIntimationRecord,
  ApiMovementRecord,
  ApiProcessRecord,
  ApiScanLogRecord,
  DashboardSnapshot,
} from "@/lib/api-client";

const STORAGE_KEY = "jusmonitor_browser_workspace_v2";

function simpleDeterministicHex64(input: string): string {
  // Hash determinístico leve para exibição síncrona no navegador (formato 64 hex)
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

export function buildBrowserSeedSnapshot(): DashboardSnapshot {
  const nowIso = new Date().toISOString();

  const cnjSeeu = buildValidCnjNumber({ sequenceNumber: "0000104", year: 2026, segmentCode: "8", tribunalCode: "13", originUnitCode: "0024" });
  const cnjTjsp = buildValidCnjNumber({ sequenceNumber: "1004821", year: 2026, segmentCode: "8", tribunalCode: "26", originUnitCode: "0100" });
  const cnjTjmgJpe = buildValidCnjNumber({ sequenceNumber: "1000349", year: 2026, segmentCode: "8", tribunalCode: "13", originUnitCode: "0000" });
  const cnjTrf4 = buildValidCnjNumber({ sequenceNumber: "5000472", year: 2026, segmentCode: "4", tribunalCode: "04", originUnitCode: "7100" });
  const cnjTrt2 = buildValidCnjNumber({ sequenceNumber: "1000892", year: 2026, segmentCode: "5", tribunalCode: "02", originUnitCode: "0014" });
  const cnjTjpr = buildValidCnjNumber({ sequenceNumber: "0004510", year: 2026, segmentCode: "8", tribunalCode: "16", originUnitCode: "0001" });

  const clients: ApiClientRecord[] = [
    {
      id: "cli-001",
      name: "Construtora Horizonte Ltda.",
      type: "PJ",
      documentMasked: maskCpfCnpj("12345678000199"),
      email: "juridico@horizonte.exemplo.com.br",
      phone: "(11) 99876-5432",
      notes: "Cliente corporativo cível e empresarial — prefere atualizações semanais por WhatsApp.",
      createdAt: nowIso,
    },
    {
      id: "cli-002",
      name: "Indústria Têxtil Vale Verde Ltda.",
      type: "PJ",
      documentMasked: maskCpfCnpj("98765432000155"),
      email: "diretoria@valeverde.exemplo.com.br",
      phone: "(51) 99123-4567",
      notes: "Contencioso tributário federal (TRF4 / eproc).",
      createdAt: nowIso,
    },
    {
      id: "cli-003",
      name: "Carlos Eduardo Mendes",
      type: "PF",
      documentMasked: maskCpfCnpj("12345678901"),
      email: "familia.mendes@exemplo.com.br",
      phone: "(31) 98844-2211",
      notes: "Execução Penal SEEU — contato principal via irmã (Ana Paula).",
      createdAt: nowIso,
    },
    {
      id: "cli-004",
      name: "Marina Silva Oliveira",
      type: "PF",
      documentMasked: maskCpfCnpj("45678912300"),
      email: "marina.oliveira@exemplo.com.br",
      phone: "(11) 97766-1100",
      notes: "Reclamação trabalhista TRT2 (PJe-JT).",
      createdAt: nowIso,
    },
  ];

  const processes: ApiProcessRecord[] = [
    {
      id: "proc-seeu-01",
      cnjNumber: cnjSeeu,
      system: "SEEU",
      court: "TJMG",
      courtName: "Tribunal de Justiça do Estado — Minas Gerais",
      uf: "MG",
      courtUnit: "Vara de Execuções Penais — Belo Horizonte",
      proceduralClass: "Execução da Pena (SEEU)",
      subject: "Progressão de Regime / Remição",
      partiesSummary: "Ministério Público de MG × Carlos Eduardo Mendes",
      countingRegime: "CPP_CALENDAR_DAYS",
      sourceUrl: "https://seeu.pje.jus.br/seeu/",
      responsibleLawyer: "Dr. Rafael Nogueira",
      caseValueBrl: null,
      clientId: "cli-003",
      notes: "Contagem em dias corridos sem suspensão de recesso (réu preso).",
      lastScannedAt: nowIso,
    },
    {
      id: "proc-tjsp-02",
      cnjNumber: cnjTjsp,
      system: "ESAJ",
      court: "TJSP",
      courtName: "Tribunal de Justiça do Estado — São Paulo",
      uf: "SP",
      courtUnit: "14ª Vara Cível — Foro Central João Mendes",
      proceduralClass: "Procedimento Comum Cível",
      subject: "Rescisão Contratual e Indenização",
      partiesSummary: "Construtora Horizonte Ltda. × Condomínio Parque Sul",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: "https://esaj.tjsp.jus.br/",
      responsibleLawyer: "Dra. Camila Duarte",
      caseValueBrl: 245000,
      clientId: "cli-001",
      notes: "Processo digital e-SAJ com sentença recente.",
      lastScannedAt: nowIso,
    },
    {
      id: "proc-jpe-03",
      cnjNumber: cnjTjmgJpe,
      system: "JPE",
      court: "TJMG",
      courtName: "Tribunal de Justiça do Estado — Minas Gerais",
      uf: "MG",
      courtUnit: "12ª Câmara Cível (2ª Instância — JPE)",
      proceduralClass: "Agravo de Instrumento",
      subject: "Tutela Recursal / Desbloqueio SISBAJUD",
      partiesSummary: "Construtora Horizonte Ltda. × Banco Atlas S.A.",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: "https://pe.tjmg.jus.br/",
      responsibleLawyer: "Dra. Camila Duarte",
      caseValueBrl: 180000,
      clientId: "cli-001",
      notes: "Aguardando juntada de comprovante atualizado no JPE.",
      lastScannedAt: nowIso,
    },
    {
      id: "proc-trf4-04",
      cnjNumber: cnjTrf4,
      system: "EPROC",
      court: "TRF4",
      courtName: "Tribunal Regional Federal da 4ª Região",
      uf: "BR",
      courtUnit: "2ª Vara Federal de Porto Alegre",
      proceduralClass: "Procedimento Comum Tributário",
      subject: "Exclusão do ICMS da Base do PIS/COFINS",
      partiesSummary: "Indústria Têxtil Vale Verde Ltda. × União — Fazenda Nacional",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: "https://eproc.jfrs.jus.br/",
      responsibleLawyer: "Dr. Henrique Alves",
      caseValueBrl: 620000,
      clientId: "cli-002",
      notes: "Contrarrazões de apelação em produção.",
      lastScannedAt: nowIso,
    },
    {
      id: "proc-trt2-05",
      cnjNumber: cnjTrt2,
      system: "PJE",
      court: "TRT2",
      courtName: "Tribunal Regional do Trabalho da 2ª Região (SP)",
      uf: "SP",
      courtUnit: "14ª Vara do Trabalho de São Paulo",
      proceduralClass: "Ação Trabalhista — Rito Ordinário",
      subject: "Horas Extras e Vínculo Empregatício",
      partiesSummary: "Marina Silva Oliveira × TechNova Sistemas Ltda.",
      countingRegime: "CLT_BUSINESS_DAYS",
      sourceUrl: "https://pje.trt2.jus.br/",
      responsibleLawyer: "Dra. Camila Duarte",
      caseValueBrl: 98500,
      clientId: "cli-004",
      notes: "Prazo de 8 dias úteis (Art. 775 CLT) para Recurso Ordinário.",
      lastScannedAt: nowIso,
    },
    {
      id: "proc-tjpr-06",
      cnjNumber: cnjTjpr,
      system: "PROJUDI",
      court: "TJPR",
      courtName: "Tribunal de Justiça do Estado — Paraná",
      uf: "PR",
      courtUnit: "3ª Vara Cível de Curitiba",
      proceduralClass: "Ação de Cobrança",
      subject: "Prestação de Serviços — Laudo Contábil",
      partiesSummary: "Indústria Têxtil Vale Verde Ltda. × Distribuidora Araucária",
      countingRegime: "CPC_BUSINESS_DAYS",
      sourceUrl: "https://projudi.tjpr.jus.br/",
      responsibleLawyer: "Dr. Henrique Alves",
      caseValueBrl: 112000,
      clientId: "cli-002",
      notes: "Vista sobre laudo pericial contábil no PROJUDI.",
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
  const calcTjsp = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-2),
    days: 5,
    regime: "CPC_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcTrt2 = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-1),
    days: 8,
    regime: "CLT_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcTrf4 = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(-4),
    days: 15,
    regime: "CPC_BUSINESS_DAYS",
    doubleDeadline: false,
    extraHolidays: [],
    isDjeDisponibilizacao: false,
  });
  const calcTjpr = calculateDeterministicDeadline({
    triggerDate: offsetIsoFromToday(0),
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
    aiRationale: string,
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
    aiRationale,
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
    sha256Hash: simpleDeterministicHex64(`${proc.cnjNumber}|${literalExcerpt}`),
    sourceUrl: proc.sourceUrl,
    scannedAt: nowIso,
  });

  const deadlines: ApiDeadlineRecord[] = [
    makeDeadline(
      "dl-seeu-001",
      processes[0],
      calcSeeu,
      "Indeferimento de progressão de regime (SEEU)",
      "Interpor Agravo em Execução (Art. 197 LEP / Súmula 700 STF) impugnando a ausência de fundamentação concreta do requisito subjetivo.",
      "Indefiro, por ora, o pedido de progressão ao regime semiaberto. Intime-se a Defesa pelo prazo legal de 05 (cinco) dias.",
      "EXECUCAO_PENAL_INCIDENTE",
      "Decisão em execução penal sujeita a contagem em dias corridos (Art. 798 CPP).",
      "CRITICAL"
    ),
    makeDeadline(
      "dl-tjsp-002",
      processes[1],
      calcTjsp,
      "Sentença parcial — omissão em honorários (e-SAJ TJSP)",
      "Opor Embargos de Declaração (Art. 1.022 CPC) para suprir omissão na base de cálculo dos honorários sucumbenciais.",
      "Julgo parcialmente procedentes os pedidos iniciais para condenar a ré ao pagamento de R$ 84.500,00. Publique-se. Intimem-se.",
      "SENTENCA_OU_DECISAO",
      "Sentença em processo cível no e-SAJ (TJSP) com prazo de 5 dias úteis para Embargos.",
      "CRITICAL"
    ),
    makeDeadline(
      "dl-trt2-003",
      processes[4],
      calcTrt2,
      "Sentença trabalhista — prazo de Recurso Ordinário (PJe TRT2)",
      "Interpor Recurso Ordinário (Art. 895 CLT) com preparo recursal e impugnação da jornada arbitrada.",
      "Julgo procedente em parte a reclamação trabalhista. Custas pela reclamada. Intimem-se as partes pelo DEJT (prazo de 8 dias úteis — Art. 775 CLT).",
      "RECURSO_OU_CONTRARRAZOES",
      "Sentença trabalhista (TRT2) sujeita à contagem em dias úteis trabalhistas (Art. 775 CLT).",
      "HIGH",
      "IN_PROGRESS"
    ),
    makeDeadline(
      "dl-trf4-004",
      processes[3],
      calcTrf4,
      "Intimação para Contrarrazões de Apelação (eproc TRF4)",
      "Protocolar Contrarrazões de Apelação (Art. 1.010 §1º CPC) defendendo a manutenção integral da sentença tributária.",
      "Intime-se a parte apelada para apresentar contrarrazões ao recurso de apelação interposto pela União no prazo de 15 (quinze) dias úteis.",
      "RECURSO_OU_CONTRARRAZOES",
      "Abertura formal de vista para contrarrazões no eproc (TRF4).",
      "HIGH"
    ),
    makeDeadline(
      "dl-tjpr-005",
      processes[5],
      calcTjpr,
      "Vista sobre Laudo Pericial Contábil (PROJUDI TJPR)",
      "Manifestar-se sobre o laudo pericial contábil (Art. 477 §1º CPC), juntando parecer do assistente técnico.",
      "Juntado o laudo pericial judicial nos autos do PROJUDI. Intimem-se as partes para manifestação em 15 (quinze) dias úteis.",
      "INTIMACAO_MANIFESTACAO",
      "Disponibilização de laudo pericial com prazo comum de 15 dias úteis.",
      "MEDIUM"
    ),
  ];

  const intimations: ApiIntimationRecord[] = [
    {
      id: "int-jpe-101",
      cnjNumber: cnjTjmgJpe,
      system: "JPE",
      court: "TJMG",
      courtUnit: "12ª Câmara Cível (JPE 2º Grau)",
      partiesSummary: "Construtora Horizonte Ltda. × Banco Atlas S.A.",
      expeditionDate: offsetIsoFromToday(-3),
      tacitScienceDeadlineDate: offsetIsoFromToday(7),
      status: "PENDING_NON_OPENED",
      summary:
        "Intimação de despacho do Relator listada em modo somente leitura (NÃO ABERTA — Trava Anti-Ciência ativa).",
      rawContent:
        "Expediente JPE #44120 | Prazo de graça para ciência tácita: 10 dias (Lei 11.419/2006).",
      statutoryDays: 5,
      sha256Hash: simpleDeterministicHex64(`INT|${cnjTjmgJpe}|44120`),
      sourceUrl: "https://pe.tjmg.jus.br/",
      scannedAt: nowIso,
    },
    {
      id: "int-eproc-102",
      cnjNumber: cnjTrf4,
      system: "EPROC",
      court: "TRF4",
      courtUnit: "2ª Vara Federal de Porto Alegre",
      partiesSummary: "Indústria Têxtil Vale Verde Ltda. × União",
      expeditionDate: offsetIsoFromToday(-6),
      tacitScienceDeadlineDate: offsetIsoFromToday(4),
      status: "PENDING_NON_OPENED",
      summary:
        "Intimação pendente próxima da ciência tácita (faltam 4 dias). Agente preservou o estado NÃO ABERTO.",
      rawContent:
        "Evento 68 — Intimação eletrônica eproc aguardando abertura de prazo pelo advogado.",
      statutoryDays: 15,
      sha256Hash: simpleDeterministicHex64(`INT|${cnjTrf4}|68`),
      sourceUrl: "https://eproc.jfrs.jus.br/",
      scannedAt: nowIso,
    },
    {
      id: "int-seeu-103",
      cnjNumber: cnjSeeu,
      system: "SEEU",
      court: "TJMG",
      courtUnit: "Vara de Execuções Penais — Belo Horizonte",
      partiesSummary: "Ministério Público de MG × Carlos Eduardo Mendes",
      expeditionDate: offsetIsoFromToday(-1),
      tacitScienceDeadlineDate: offsetIsoFromToday(9),
      status: "PENDING_NON_OPENED",
      summary:
        "Intimação sobre atestado de remição por trabalho na Mesa do Advogado SEEU (ciência preservada).",
      rawContent:
        "Expediente SEEU #88310 | Intimação da Defesa sobre cálculo atualizado de remição.",
      statutoryDays: 5,
      sha256Hash: simpleDeterministicHex64(`INT|${cnjSeeu}|88310`),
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

  const events: ApiEventRecord[] = [
    {
      id: "evt-001",
      cnjNumber: cnjTrt2,
      title: "Audiência de Instrução e Julgamento — 14ª VT São Paulo",
      type: "AUDIENCIA_INSTRUCAO",
      startsAt: `${offsetIsoFromToday(2)}T14:00:00-03:00`,
      locationOrLink: "Videoconferência Zoom TRT2 (Sala 14)",
      responsibleLawyer: "Dra. Camila Duarte",
      notes: "Enviar link para cliente com 24h de antecedência.",
      completed: false,
    },
    {
      id: "evt-002",
      cnjNumber: cnjTjmgJpe,
      title: "Despacho com Desembargador Relator (Memorial Tutela Recursal)",
      type: "DESPACHO_JUIZ",
      startsAt: `${offsetIsoFromToday(1)}T10:30:00-03:00`,
      locationOrLink: "Balcão Virtual — 12ª Câmara Cível TJMG",
      responsibleLawyer: "Dra. Camila Duarte",
      notes: "Apresentar comprovante SISBAJUD atualizado.",
      completed: false,
    },
  ];

  const finance: ApiFinancialRecord[] = [
    {
      id: "fin-001",
      cnjNumber: cnjTjsp,
      clientId: "cli-001",
      clientName: "Construtora Horizonte Ltda.",
      description: "Honorários contratuais mensais — Retainer Cível (Parcela 3/12)",
      type: "HONORARIO",
      direction: "INCOME",
      amountBrl: 8500,
      dueDate: offsetIsoFromToday(5),
      status: "PENDING",
      paidAt: null,
    },
    {
      id: "fin-002",
      cnjNumber: cnjTrf4,
      clientId: "cli-002",
      clientName: "Indústria Têxtil Vale Verde Ltda.",
      description: "Honorários Contrarrazões de Apelação Tributária (TRF4)",
      type: "HONORARIO",
      direction: "INCOME",
      amountBrl: 12000,
      dueDate: offsetIsoFromToday(-2),
      status: "PAID",
      paidAt: nowIso,
    },
    {
      id: "fin-003",
      cnjNumber: cnjTrt2,
      clientId: "cli-004",
      clientName: "Marina Silva Oliveira",
      description: "Preparo recursal / Guia GRU custas processuais",
      type: "CUSTA",
      direction: "EXPENSE",
      amountBrl: 640.5,
      dueDate: offsetIsoFromToday(4),
      status: "PENDING",
      paidAt: null,
    },
  ];

  const scanLogs: ApiScanLogRecord[] = [
    {
      id: "scan-001",
      agentId: "desktop-adv-01-win",
      agentVersion: "0.2.0",
      system: "ESAJ",
      court: "TJSP",
      readOnlySafeMode: true,
      authMode: "WINDOWS_CAPI_A3",
      sourceUrl: "https://esaj.tjsp.jus.br/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|TJSP|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 1,
      processesCount: 1,
      movementsCount: 1,
      intimationsCount: 0,
      status: "BLOCKED_ANTI_CIENCIA",
    },
    {
      id: "scan-002",
      agentId: "desktop-adv-01-win",
      agentVersion: "0.2.0",
      system: "PJE",
      court: "TRT2",
      readOnlySafeMode: true,
      authMode: "PJEOFFICE",
      sourceUrl: "https://pje.trt2.jus.br/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|TRT2|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 0,
      processesCount: 1,
      movementsCount: 1,
      intimationsCount: 0,
      status: "SUCCESS",
    },
    {
      id: "scan-003",
      agentId: "desktop-adv-01-win",
      agentVersion: "0.2.0",
      system: "EPROC",
      court: "TRF4",
      readOnlySafeMode: true,
      authMode: "WINDOWS_CAPI_A3",
      sourceUrl: "https://eproc.jfrs.jus.br/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|TRF4|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 0,
      processesCount: 1,
      movementsCount: 1,
      intimationsCount: 1,
      status: "SUCCESS",
    },
    {
      id: "scan-004",
      agentId: "desktop-adv-01-win",
      agentVersion: "0.2.0",
      system: "SEEU",
      court: "TJMG",
      readOnlySafeMode: true,
      authMode: "PJEOFFICE",
      sourceUrl: "https://seeu.pje.jus.br/seeu/",
      scannedAt: nowIso,
      payloadSha256: simpleDeterministicHex64(`SCAN|SEEU|${nowIso}`),
      signatureVerified: true,
      antiCienciaBlocksCount: 0,
      processesCount: 1,
      movementsCount: 1,
      intimationsCount: 1,
      status: "SUCCESS",
    },
  ];

  return {
    updatedAt: nowIso,
    totalBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
    clients,
    processes,
    deadlines,
    intimations,
    movements,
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
      const parsed = JSON.parse(raw) as DashboardSnapshot;
      if (parsed && Array.isArray(parsed.deadlines) && Array.isArray(parsed.processes)) {
        return parsed;
      }
    }
  } catch {
    // fallback para seed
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
    // storage indisponível (aba privada com quota 0)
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

  createProcess(input: CreateProcessInput): ApiProcessRecord {
    const state = loadState();
    const parsed = parseCnjNumber(input.cnjNumber);
    const detectedCourt = parsed?.court ?? null;
    const formatted = parsed?.formatted ?? input.cnjNumber;

    if (state.processes.some((p) => p.cnjNumber === formatted)) {
      throw new Error(`Processo ${formatted} já está cadastrado.`);
    }

    const created: ApiProcessRecord = {
      id: makeId("proc"),
      cnjNumber: formatted,
      system: input.system ?? detectedCourt?.primarySystem ?? "PJE",
      court: input.court ?? detectedCourt?.acronym ?? "TRIBUNAL",
      courtName: detectedCourt?.name ?? input.court ?? "Tribunal Brasileiro",
      uf: detectedCourt?.uf ?? "BR",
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
      responsibleLawyer: input.responsibleLawyer || "Dr(a). Responsável",
      caseValueBrl: input.caseValueBrl ?? null,
      clientId: input.clientId ?? null,
      notes: input.notes ?? "",
      lastScannedAt: new Date().toISOString(),
    };

    state.processes.unshift(created);
    saveState(state);
    return created;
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
      conferido_por_humano: false, // REGRA INEGOCIÁVEL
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
