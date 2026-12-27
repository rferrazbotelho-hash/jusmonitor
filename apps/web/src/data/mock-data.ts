import type {
  CertificateAuthMode,
  CountingRegime,
  DeadlineStatus,
  IntimationStatus,
  JudicialSystem,
  ScanStatus,
  TrafficLightState,
  UrgencyLevel,
} from "@jusmonitor/shared";

/**
 * =========================================================================
 * DADOS MOCKADOS PARA DEMONSTRAÇÃO DA FASE 1 (MOCK-DATA.TS)
 * =========================================================================
 * Todos os números CNJ (segmento fictício .99.), partes, URLs e hashes
 * abaixo são exclusivamente fictícios para demonstração do Dashboard e
 * do Relatório A4 nos 4 sistemas: PJe, JPE, eproc e SEEU.
 */
export const IS_MOCK_DATA = true as const;
export const MOCK_REFERENCE_DATE = "2026-03-06";
export const MOCK_OFFICE_NAME = "Escritório Modelo Advocacia & Consultoria (Dados Mock — Fase 1)";

export interface MockDeadlineItem {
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
  startDate: string;
  dueDate: string;
  effectiveDays: number;
  recessApplied: boolean;
  legalBasis: string;
  daysRemainingCalendar: number;
  trafficLight: TrafficLightState;
  urgency: UrgencyLevel;
  status: DeadlineStatus;
  conferido_por_humano: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
  sha256Hash: string;
  sourceUrl: string;
  scannedAt: string;
}

export interface MockIntimationItem {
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

export interface MockMovementAuditItem {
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

export interface MockScanAuditLog {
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

export const MOCK_DEADLINES: MockDeadlineItem[] = [
  {
    id: "dl-seeu-001",
    cnjNumber: "0000104-12.2026.8.99.0001",
    system: "SEEU",
    court: "TJ-DEMO (Execução Penal)",
    courtUnit: "1ª Vara de Execuções Penais — Comarca Modelo",
    proceduralClass: "Execução da Pena (SEEU)",
    partiesSummary: "Ministério Público Estadual × Carlos Eduardo M. (Apenado)",
    title: "Decisão de indeferimento de progressão de regime",
    suggestedAct:
      "Interpor Agravo em Execução (Art. 197 LEP / Súmula 700 STF) atacando requisito subjetivo e requerendo novo exame criminológico fundamentado.",
    literalExcerpt:
      "Indefiro, por ora, o pedido de progressão ao regime semiaberto, ante a ausência de parecer favorável da CTC. Intime-se a Defesa pelo prazo legal de 05 (cinco) dias.",
    aiCategory: "EXECUCAO_PENAL_INCIDENTE",
    aiRationale:
      "Decisão interlocutória em incidente de execução penal no SEEU. Contagem em dias corridos (Art. 798 CPP / Súmula 700 STF).",
    regime: "CPP_CALENDAR_DAYS",
    triggerDate: "2026-03-02",
    startDate: "2026-03-03",
    dueDate: "2026-03-09",
    effectiveDays: 5,
    recessApplied: false,
    legalBasis:
      "Art. 798 §3º CPP / LEP (5 dias corridos; 5º dia recai em sábado 07/03, prorrogado para 09/03).",
    daysRemainingCalendar: 3,
    trafficLight: "RED",
    urgency: "CRITICAL",
    status: "OPEN",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "8f4b21d9e0c3a715b6d8f2014c9e7a35d1208b6f4e91c2a7d5039e8b1f6a4c2d",
    sourceUrl: "https://seeu.demo.jus.local/seeu/processo/0000104-12.2026.8.99.0001",
    scannedAt: "2026-03-06T08:15:12-03:00",
  },
  {
    id: "dl-pje-002",
    cnjNumber: "5000218-45.2026.8.99.0002",
    system: "PJE",
    court: "TJ-DEMO (1º Grau)",
    courtUnit: "4ª Vara Cível — Comarca Modelo",
    proceduralClass: "Procedimento Comum Cível",
    partiesSummary: "Construtora Horizonte Ltda. × Condomínio Parque Sul",
    title: "Sentença com omissão sobre honorários sucumbenciais",
    suggestedAct:
      "Opor Embargos de Declaração (Art. 1.022 e 1.023 CPC) para sanar omissão quanto à base de cálculo dos honorários advocatícios.",
    literalExcerpt:
      "Julgo parcialmente procedentes os pedidos iniciais para condenar a ré ao pagamento de R$ 84.500,00. Publique-se. Registre-se. Intimem-se.",
    aiCategory: "SENTENCA_OU_DECISAO",
    aiRationale:
      "Sentença proferida em processo cível PJe; prazo de 5 dias úteis para Embargos de Declaração (com interrupção do prazo de Apelação).",
    regime: "CPC_BUSINESS_DAYS",
    triggerDate: "2026-03-02",
    startDate: "2026-03-03",
    dueDate: "2026-03-09",
    effectiveDays: 5,
    recessApplied: false,
    legalBasis: "Arts. 219, 224 e 1.023 do CPC/2015 (5 dias úteis).",
    daysRemainingCalendar: 3,
    trafficLight: "RED",
    urgency: "CRITICAL",
    status: "OPEN",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "3a91c4e7f2b0d8516e4c9a12b7f0d3e8145a9c6b2d0e7f3a81c5d9e2b4a6f011",
    sourceUrl: "https://pje.demo.jus.local/pje/Painel/painel_usuario/advogado.seam#5000218",
    scannedAt: "2026-03-06T08:12:40-03:00",
  },
  {
    id: "dl-jpe-003",
    cnjNumber: "1000349-88.2026.8.99.0000",
    system: "JPE",
    court: "TJ-DEMO (2ª Instância — JPE)",
    courtUnit: "12ª Câmara Cível",
    proceduralClass: "Agravo de Instrumento",
    partiesSummary: "Metalúrgica Alvorada S.A. × Banco Atlas S.A.",
    title: "Despacho do Relator determinando manifestação sobre tutela recursal",
    suggestedAct:
      "Protocolar petição de manifestação comprovando periculum in mora e garantia do juízo em 5 dias úteis.",
    literalExcerpt:
      "Antes de apreciar o pedido de efeito suspensivo, intime-se a agravante para, no prazo de 05 (cinco) dias úteis, juntar comprovante atualizado de bloqueio SISBAJUD.",
    aiCategory: "INTIMACAO_MANIFESTACAO",
    aiRationale:
      "Determinação expressa do Desembargador Relator no JPE com prazo judicial de 5 dias úteis sob pena de indeferimento da liminar.",
    regime: "CPC_BUSINESS_DAYS",
    triggerDate: "2026-03-03",
    startDate: "2026-03-04",
    dueDate: "2026-03-10",
    effectiveDays: 5,
    recessApplied: false,
    legalBasis: "Arts. 219 e 224 do CPC/2015 (5 dias úteis).",
    daysRemainingCalendar: 4,
    trafficLight: "YELLOW",
    urgency: "HIGH",
    status: "IN_PROGRESS",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "d17f8c3a5e2b9041f6a8d3c2e7b59014a6c8e2f3d9b1047a5e3c8f2b1d6a9042",
    sourceUrl: "https://jpe.demo.jus.local/jpe/processo/1000349-88.2026.8.99.0000",
    scannedAt: "2026-03-06T08:14:05-03:00",
  },
  {
    id: "dl-eproc-004",
    cnjNumber: "5000472-19.2026.4.99.7000",
    system: "EPROC",
    court: "TRF-DEMO (Justiça Federal)",
    courtUnit: "2ª Vara Federal Cível — Seção Judiciária Modelo",
    proceduralClass: "Procedimento Comum Tributário",
    partiesSummary: "Indústria Têxtil Vale Verde Ltda. × União — Fazenda Nacional",
    title: "Intimação para Contrarrazões de Apelação",
    suggestedAct:
      "Apresentar Contrarrazões ao Recurso de Apelação da Fazenda Nacional (Art. 1.010 §1º CPC), requerendo manutenção da sentença e majoração de honorários (Art. 85 §11 CPC).",
    literalExcerpt:
      "Intime-se a parte apelada para, querendo, apresentar contrarrazões ao recurso de apelação interposto pela União no prazo legal de 15 (quinze) dias úteis.",
    aiCategory: "RECURSO_OU_CONTRARRAZOES",
    aiRationale:
      "Abertura formal de vista para contrarrazões de apelação no eproc (15 dias úteis — CPC).",
    regime: "CPC_BUSINESS_DAYS",
    triggerDate: "2026-02-23",
    startDate: "2026-02-24",
    dueDate: "2026-03-16",
    effectiveDays: 15,
    recessApplied: false,
    legalBasis: "Arts. 219, 224 e 1.010 §1º do CPC/2015 (15 dias úteis).",
    daysRemainingCalendar: 10,
    trafficLight: "YELLOW",
    urgency: "HIGH",
    status: "OPEN",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "5c2e9a1f4b8d7036e2a1c9f5d8b40732a1e6c9f0b3d7a482e5c1f9b6d3a08415",
    sourceUrl: "https://eproc.demo.jus.local/eproc/controlador.php?acao=processo_consultar&num=50004721920264997000",
    scannedAt: "2026-03-06T08:13:22-03:00",
  },
  {
    id: "dl-pje-005",
    cnjNumber: "5000591-77.2026.8.99.0005",
    system: "PJE",
    court: "TJ-DEMO (1º Grau)",
    courtUnit: "1ª Vara Empresarial — Comarca Modelo",
    proceduralClass: "Ação de Dissolução Parcial de Sociedade",
    partiesSummary: "Marina S. Oliveira × TechNova Sistemas Ltda.",
    title: "Intimação para Réplica à Contestação",
    suggestedAct:
      "Protocolar Impugnação à Contestação (Réplica — Art. 351 CPC), refutando preliminares e especificando provas periciais contábeis.",
    literalExcerpt:
      "Dê-se vista à parte autora para manifestar-se em réplica acerca da contestação e documentos juntados, no prazo de 15 (quinze) dias úteis.",
    aiCategory: "INTIMACAO_MANIFESTACAO",
    aiRationale:
      "Intimação ordinária para réplica à contestação no PJe (Art. 350/351 CPC — 15 dias úteis).",
    regime: "CPC_BUSINESS_DAYS",
    triggerDate: "2026-03-04",
    startDate: "2026-03-05",
    dueDate: "2026-03-25",
    effectiveDays: 15,
    recessApplied: false,
    legalBasis: "Arts. 219, 224 e 351 do CPC/2015 (15 dias úteis).",
    daysRemainingCalendar: 19,
    trafficLight: "GREEN",
    urgency: "MEDIUM",
    status: "OPEN",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "9e0a4d7c1b3f6285a9e4c1d7b2f80536c4a9e1d5b7f03824a6c2e8f1d4b90753",
    sourceUrl: "https://pje.demo.jus.local/pje/Painel/painel_usuario/advogado.seam#5000591",
    scannedAt: "2026-03-06T08:12:41-03:00",
  },
  {
    id: "dl-eproc-006",
    cnjNumber: "5000683-31.2026.4.99.7100",
    system: "EPROC",
    court: "TRF-DEMO (Justiça Federal)",
    courtUnit: "5ª Vara Federal Previdenciária — Seção Judiciária Modelo",
    proceduralClass: "Concessão de Benefício por Incapacidade",
    partiesSummary: "João Batista R. × INSS — Instituto Nacional do Seguro Social",
    title: "Vista sobre Laudo Médico Pericial",
    suggestedAct:
      "Manifestar-se sobre o laudo pericial (Art. 477 §1º CPC), apresentando parecer do assistente técnico e quesitos complementares se necessário.",
    literalExcerpt:
      "Juntado o laudo pericial judicial. Intimem-se as partes para manifestação no prazo comum de 15 (quinze) dias úteis, nos termos do art. 477, §1º, do CPC.",
    aiCategory: "INTIMACAO_MANIFESTACAO",
    aiRationale:
      "Disponibilização de laudo pericial no eproc com prazo comum de 15 dias úteis.",
    regime: "CPC_BUSINESS_DAYS",
    triggerDate: "2026-03-05",
    startDate: "2026-03-06",
    dueDate: "2026-03-26",
    effectiveDays: 15,
    recessApplied: false,
    legalBasis: "Arts. 219, 224 e 477 §1º do CPC/2015 (15 dias úteis).",
    daysRemainingCalendar: 20,
    trafficLight: "GREEN",
    urgency: "MEDIUM",
    status: "OPEN",
    conferido_por_humano: false,
    reviewedBy: null,
    reviewedAt: null,
    sha256Hash: "7b1d3f5a9c2e4860b1d7f3a5c9e24086d3b5f1a7c2e98046f5a1d7c3e9b26084",
    sourceUrl: "https://eproc.demo.jus.local/eproc/controlador.php?acao=processo_consultar&num=50006833120264997100",
    scannedAt: "2026-03-06T08:13:24-03:00",
  },
];

export const MOCK_INTIMATIONS: MockIntimationItem[] = [
  {
    id: "int-pje-101",
    cnjNumber: "5000712-90.2026.8.99.0003",
    system: "PJE",
    court: "TJ-DEMO (1º Grau)",
    courtUnit: "2ª Vara de Família — Comarca Modelo",
    partiesSummary: "A.C.S. × R.M.S. (Sigilo Processual Simulado)",
    expeditionDate: "2026-03-02",
    tacitScienceDeadlineDate: "2026-03-12",
    status: "PENDING_NON_OPENED",
    summary:
      "Expediente de Intimação Pendente listado na aba 'Expedientes' (NÃO ABERTO pelo agente — Trava Anti-Ciência ativa).",
    rawContent:
      "Expediente nº 998120 | Expedido em 02/03/2026 | Prazo de graça para ciência tácita: 10 dias (Lei 11.419/2006) | Tipo: Intimação de Decisão Interlocutória.",
    statutoryDays: 15,
    sha256Hash: "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
    sourceUrl: "https://pje.demo.jus.local/pje/Painel/painel_usuario/advogado.seam",
    scannedAt: "2026-03-06T08:12:43-03:00",
  },
  {
    id: "int-jpe-102",
    cnjNumber: "1000845-14.2026.8.99.0000",
    system: "JPE",
    court: "TJ-DEMO (2ª Instância — JPE)",
    courtUnit: "7ª Câmara Cível",
    partiesSummary: "Logística Serra Azul Ltda. × Seguradora Nacional S.A.",
    expeditionDate: "2026-03-04",
    tacitScienceDeadlineDate: "2026-03-14",
    status: "PENDING_NON_OPENED",
    summary:
      "Intimação de inclusão em pauta de julgamento virtual listada em modo somente leitura (ciência não registrada).",
    rawContent:
      "Comunicação eletrônica JPE #44120 | Expedição: 04/03/2026 | Assunto: Pauta de Sessão Virtual — Oposição ao julgamento virtual em 5 dias.",
    statutoryDays: 5,
    sha256Hash: "b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0a1",
    sourceUrl: "https://jpe.demo.jus.local/jpe/painel/intimacoes",
    scannedAt: "2026-03-06T08:14:07-03:00",
  },
  {
    id: "int-eproc-103",
    cnjNumber: "5000931-62.2026.4.99.7200",
    system: "EPROC",
    court: "TRF-DEMO (Justiça Federal)",
    courtUnit: "1ª Turma Recursal — JEF",
    partiesSummary: "Helena Maria P. × Caixa Econômica Federal",
    expeditionDate: "2026-02-27",
    tacitScienceDeadlineDate: "2026-03-09",
    status: "PENDING_NON_OPENED",
    summary:
      "Intimação pendente próxima da ciência tácita (10º dia em 09/03/2026). Agente preservou o estado NÃO ABERTO.",
    rawContent:
      "Evento 42 — Intimação Eletrônica expedida em 27/02/2026 | Status no tribunal: Aguardando abertura de prazo (sem ciência).",
    statutoryDays: 10,
    sha256Hash: "c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0a1b2",
    sourceUrl: "https://eproc.demo.jus.local/eproc/controlador.php?acao=painel_advogado",
    scannedAt: "2026-03-06T08:13:26-03:00",
  },
  {
    id: "int-seeu-104",
    cnjNumber: "0000199-55.2026.8.99.0001",
    system: "SEEU",
    court: "TJ-DEMO (Execução Penal)",
    courtUnit: "1ª Vara de Execuções Penais — Comarca Modelo",
    partiesSummary: "Ministério Público Estadual × Roberto S. F. (Apenado)",
    expeditionDate: "2026-03-05",
    tacitScienceDeadlineDate: "2026-03-15",
    status: "PENDING_NON_OPENED",
    summary:
      "Intimação sobre cálculo de remição por trabalho listada na Mesa do Advogado SEEU (ciência preservada pelo modo somente leitura).",
    rawContent:
      "Expediente SEEU #88310 | Expedição: 05/03/2026 | Descrição: Intimação da Defesa sobre atestado de dias trabalhados e retificação de guia.",
    statutoryDays: 5,
    sha256Hash: "d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0a1b2c3",
    sourceUrl: "https://seeu.demo.jus.local/seeu/mesa/advogado",
    scannedAt: "2026-03-06T08:15:14-03:00",
  },
];

export const MOCK_MOVEMENTS_AUDIT: MockMovementAuditItem[] = MOCK_DEADLINES.map((d) => ({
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

export const MOCK_SCAN_AUDIT_LOGS: MockScanAuditLog[] = [
  {
    id: "scan-001",
    agentId: "desktop-adv-01-win",
    agentVersion: "0.1.0",
    system: "PJE",
    court: "TJ-DEMO (1º Grau)",
    readOnlySafeMode: true,
    authMode: "PJEOFFICE",
    sourceUrl: "https://pje.demo.jus.local/pje/Painel/painel_usuario/advogado.seam",
    scannedAt: "2026-03-06T08:12:43-03:00",
    payloadSha256: "f01e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0",
    signatureVerified: true,
    antiCienciaBlocksCount: 1,
    processesCount: 3,
    movementsCount: 2,
    intimationsCount: 1,
    status: "BLOCKED_ANTI_CIENCIA",
  },
  {
    id: "scan-002",
    agentId: "desktop-adv-01-win",
    agentVersion: "0.1.0",
    system: "EPROC",
    court: "TRF-DEMO (Justiça Federal)",
    readOnlySafeMode: true,
    authMode: "WINDOWS_CAPI_A3",
    sourceUrl: "https://eproc.demo.jus.local/eproc/controlador.php?acao=painel_advogado",
    scannedAt: "2026-03-06T08:13:26-03:00",
    payloadSha256: "e12d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0aa",
    signatureVerified: true,
    antiCienciaBlocksCount: 0,
    processesCount: 3,
    movementsCount: 2,
    intimationsCount: 1,
    status: "SUCCESS",
  },
  {
    id: "scan-003",
    agentId: "desktop-adv-01-win",
    agentVersion: "0.1.0",
    system: "JPE",
    court: "TJ-DEMO (2ª Instância — JPE)",
    readOnlySafeMode: true,
    authMode: "WINDOWS_CAPI_A3",
    sourceUrl: "https://jpe.demo.jus.local/jpe/painel/intimacoes",
    scannedAt: "2026-03-06T08:14:07-03:00",
    payloadSha256: "d23c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0aabb",
    signatureVerified: true,
    antiCienciaBlocksCount: 0,
    processesCount: 2,
    movementsCount: 1,
    intimationsCount: 1,
    status: "SUCCESS",
  },
  {
    id: "scan-004",
    agentId: "desktop-adv-01-win",
    agentVersion: "0.1.0",
    system: "SEEU",
    court: "TJ-DEMO (Execução Penal)",
    readOnlySafeMode: true,
    authMode: "PJEOFFICE",
    sourceUrl: "https://seeu.demo.jus.local/seeu/mesa/advogado",
    scannedAt: "2026-03-06T08:15:14-03:00",
    payloadSha256: "c34b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0aabbcc",
    signatureVerified: true,
    antiCienciaBlocksCount: 0,
    processesCount: 2,
    movementsCount: 1,
    intimationsCount: 1,
    status: "SUCCESS",
  },
];
