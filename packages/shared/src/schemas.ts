import { z } from "zod";
import {
  CERTIFICATE_AUTH_MODES,
  CLIENT_TYPES,
  COUNTING_REGIMES,
  DEADLINE_STATUSES,
  EVENT_TYPES,
  FINANCIAL_STATUSES,
  FINANCIAL_TYPES,
  INTIMATION_STATUSES,
  JUDICIAL_SYSTEMS,
  JUSTICE_BRANCHES,
  SCAN_STATUSES,
  URGENCY_LEVELS,
} from "./enums.js";
import { BRAZILIAN_UFS } from "./states.js";

/**
 * Formato padrão CNJ: NNNNNNN-DD.AAAA.J.TR.OOOO
 */
export const cnjNumberSchema = z
  .string()
  .regex(
    /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/,
    "Número CNJ inválido. Esperado: NNNNNNN-DD.AAAA.J.TR.OOOO"
  );

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato ISO YYYY-MM-DD");

export const isoDateTimeSchema = z.string().datetime({ offset: true });

export const sha256HexSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/i, "Hash SHA-256 inválido (esperados 64 caracteres hexadecimais)");

export const judicialSystemSchema = z.enum(JUDICIAL_SYSTEMS);
export const countingRegimeSchema = z.enum(COUNTING_REGIMES);
export const urgencyLevelSchema = z.enum(URGENCY_LEVELS);
export const intimationStatusSchema = z.enum(INTIMATION_STATUSES);
export const deadlineStatusSchema = z.enum(DEADLINE_STATUSES);
export const certificateAuthModeSchema = z.enum(CERTIFICATE_AUTH_MODES);
export const scanStatusSchema = z.enum(SCAN_STATUSES);
export const clientTypeSchema = z.enum(CLIENT_TYPES);
export const legalEventTypeSchema = z.enum(EVENT_TYPES);
export const financialEntryTypeSchema = z.enum(FINANCIAL_TYPES);
export const financialStatusSchema = z.enum(FINANCIAL_STATUSES);

/**
 * Movimentação coletada pelo local-agent em modo somente leitura.
 */
export const collectedMovementSchema = z.object({
  externalId: z.string().min(1).optional(),
  occurredAt: isoDateTimeSchema,
  title: z.string().min(1).max(500),
  rawContent: z.string().min(1),
  sourceUrl: z.string().url(),
  scannedAt: isoDateTimeSchema,
  sha256Hash: sha256HexSchema,
});
export type CollectedMovement = z.infer<typeof collectedMovementSchema>;

/**
 * Intimação listada no painel do tribunal SEM disparar ciência automática.
 */
export const collectedIntimationSchema = z.object({
  externalId: z.string().min(1).optional(),
  expeditionDate: isoDateSchema,
  tacitScienceDeadlineDate: isoDateSchema.optional(),
  scienceDate: isoDateSchema.optional(),
  status: intimationStatusSchema,
  summary: z.string().min(1).max(1000),
  rawContent: z.string().min(1),
  statutoryDays: z.number().int().positive().max(365).optional(),
  sourceUrl: z.string().url(),
  scannedAt: isoDateTimeSchema,
  sha256Hash: sha256HexSchema,
});
export type CollectedIntimation = z.infer<typeof collectedIntimationSchema>;

/**
 * Processo coletado com suas movimentações e intimações pendentes.
 */
export const collectedProcessSchema = z.object({
  cnjNumber: cnjNumberSchema,
  system: judicialSystemSchema,
  court: z.string().min(2).max(120),
  courtUnit: z.string().min(2).max(200),
  proceduralClass: z.string().min(2).max(200),
  subject: z.string().min(2).max(300),
  partiesSummary: z.string().min(2).max(400),
  countingRegime: countingRegimeSchema,
  sourceUrl: z.string().url(),
  movements: z.array(collectedMovementSchema).default([]),
  intimations: z.array(collectedIntimationSchema).default([]),
});
export type CollectedProcess = z.infer<typeof collectedProcessSchema>;

/**
 * Payload assinado enviado pelo apps/local-agent para apps/api.
 */
export const agentIngestionPayloadSchema = z.object({
  agentId: z.string().min(3).max(120),
  agentVersion: z.string().min(1).max(32),
  system: judicialSystemSchema,
  court: z.string().min(2).max(120),
  readOnlySafeMode: z.literal(true),
  authMode: certificateAuthModeSchema,
  scannedAt: isoDateTimeSchema,
  sourceUrl: z.string().url(),
  antiCienciaBlocksCount: z.number().int().min(0).default(0),
  processes: z.array(collectedProcessSchema),
  payloadSha256: sha256HexSchema,
});
export type AgentIngestionPayload = z.infer<typeof agentIngestionPayloadSchema>;

/**
 * Structured Output da IA (Gemini).
 * REGRA INEGOCIÁVEL: A IA NUNCA calcula datas finais nem sobrescreve contagem de prazos.
 */
export const aiMovementClassificationSchema = z.object({
  category: z.enum([
    "INTIMACAO_MANIFESTACAO",
    "SENTENCA_OU_DECISAO",
    "DESPACHO_MERO_EXPEDIENTE",
    "AUDIENCIA_DESIGNADA",
    "EXECUCAO_PENAL_INCIDENTE",
    "RECURSO_OU_CONTRARRAZOES",
    "OUTROS",
  ]),
  urgency: urgencyLevelSchema,
  suggestedProceduralAct: z.string().min(3).max(300),
  rationale: z.string().min(5).max(800),
  literalExcerpt: z.string().min(3).max(600),
  suggestedStatutoryDays: z.number().int().positive().max(180).nullable(),
  requiresHumanReview: z.literal(true),
});
export type AiMovementClassification = z.infer<typeof aiMovementClassificationSchema>;

/**
 * Entrada do motor determinístico de prazos (prazo-calculator).
 */
export const deadlineCalculationInputSchema = z.object({
  triggerDate: isoDateSchema,
  days: z.number().int().positive().max(365),
  regime: countingRegimeSchema,
  doubleDeadline: z.boolean().default(false),
  applyArt220Recess: z.boolean().optional(),
  extraHolidays: z.array(isoDateSchema).default([]),
  isDjeDisponibilizacao: z.boolean().default(false),
});
export type DeadlineCalculationInput = z.infer<typeof deadlineCalculationInputSchema>;

export const deadlineAuditStepSchema = z.object({
  date: isoDateSchema,
  dayOfWeek: z.string(),
  counted: z.boolean(),
  dayNumber: z.number().int().nullable(),
  reason: z.string(),
});
export type DeadlineAuditStep = z.infer<typeof deadlineAuditStepSchema>;

export const deadlineCalculationResultSchema = z.object({
  regime: countingRegimeSchema,
  triggerDate: isoDateSchema,
  publicationDate: isoDateSchema,
  startDate: isoDateSchema,
  dueDate: isoDateSchema,
  effectiveDays: z.number().int().positive(),
  recessApplied: z.boolean(),
  conferido_por_humano: z.literal(false),
  auditTrail: z.array(deadlineAuditStepSchema),
  legalBasis: z.string(),
});
export type DeadlineCalculationResult = z.infer<typeof deadlineCalculationResultSchema>;

export const humanReviewPatchSchema = z.object({
  conferido_por_humano: z.boolean(),
  reviewedBy: z.string().min(2).max(120),
  reviewNotes: z.string().max(500).optional(),
});
export type HumanReviewPatch = z.infer<typeof humanReviewPatchSchema>;

export const deadlineStatusPatchSchema = z.object({
  status: deadlineStatusSchema,
});
export type DeadlineStatusPatch = z.infer<typeof deadlineStatusPatchSchema>;

// ==========================================================
// Schemas estilo Astrea (Processos, CRM, Agenda, Financeiro)
// ==========================================================

export const createProcessInputSchema = z.object({
  cnjNumber: cnjNumberSchema,
  system: judicialSystemSchema.optional(),
  court: z.string().min(2).max(120).optional(),
  courtUnit: z.string().min(2).max(200),
  proceduralClass: z.string().min(2).max(200),
  subject: z.string().min(2).max(300),
  partiesSummary: z.string().min(2).max(400),
  countingRegime: countingRegimeSchema.optional(),
  clientId: z.string().optional(),
  responsibleLawyer: z.string().min(2).max(120).default("Dr(a). Responsável"),
  caseValueBrl: z.number().nonnegative().optional(),
  notes: z.string().max(1000).optional(),
});
export type CreateProcessInput = z.infer<typeof createProcessInputSchema>;

export const createDeadlineTaskInputSchema = z.object({
  cnjNumber: cnjNumberSchema,
  title: z.string().min(3).max(240),
  suggestedAct: z.string().min(3).max(500),
  literalExcerpt: z.string().max(600).optional(),
  urgency: urgencyLevelSchema.default("HIGH"),
  calculation: deadlineCalculationInputSchema,
});
export type CreateDeadlineTaskInput = z.infer<typeof createDeadlineTaskInputSchema>;

export const createClientInputSchema = z.object({
  name: z.string().min(2).max(180),
  type: clientTypeSchema.default("PF"),
  document: z.string().min(5).max(32),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().min(8).max(32),
  notes: z.string().max(1000).optional(),
});
export type CreateClientInput = z.infer<typeof createClientInputSchema>;

export const createLegalEventInputSchema = z.object({
  cnjNumber: cnjNumberSchema.optional(),
  title: z.string().min(3).max(200),
  type: legalEventTypeSchema,
  startsAt: isoDateTimeSchema,
  locationOrLink: z.string().min(2).max(300),
  responsibleLawyer: z.string().min(2).max(120).default("Dr(a). Responsável"),
  notes: z.string().max(800).optional(),
});
export type CreateLegalEventInput = z.infer<typeof createLegalEventInputSchema>;

export const createFinancialEntryInputSchema = z.object({
  cnjNumber: cnjNumberSchema.optional(),
  clientId: z.string().optional(),
  clientName: z.string().min(2).max(180),
  description: z.string().min(3).max(240),
  type: financialEntryTypeSchema,
  direction: z.enum(["INCOME", "EXPENSE"]),
  amountBrl: z.number().positive(),
  dueDate: isoDateSchema,
  status: financialStatusSchema.default("PENDING"),
});
export type CreateFinancialEntryInput = z.infer<typeof createFinancialEntryInputSchema>;

export const translateJuridiquesInputSchema = z.object({
  cnjNumber: cnjNumberSchema.optional(),
  technicalText: z.string().min(5).max(3000),
  clientName: z.string().min(2).max(120).optional(),
});
export type TranslateJuridiquesInput = z.infer<typeof translateJuridiquesInputSchema>;

// ==========================================================
// Pesquisa Nacional de Processos Protocolados por OAB + UF
// ==========================================================

export const brazilianUfSchema = z.enum(BRAZILIAN_UFS);

export const oabSearchInputSchema = z.object({
  oabNumber: z
    .string()
    .trim()
    .min(2, "Informe o número da OAB (mínimo 2 dígitos).")
    .max(16, "Número da OAB muito longo.")
    .regex(/^[0-9.\-\s]+[A-Za-z]?$/, "Formato de OAB inválido (use apenas números e letra suplementar opcional)."),
  uf: brazilianUfSchema,
  scope: z.enum(["UF_PRIORITY", "ALL_BRAZIL"]).default("ALL_BRAZIL"),
  branch: z.enum(["ALL", ...JUSTICE_BRANCHES]).default("ALL"),
  system: z.enum(["ALL", ...JUDICIAL_SYSTEMS]).default("ALL"),
  lawyerNameFilter: z.string().max(150).optional(),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  maxPages: z.number().int().min(1).max(20).optional(),
});
export type OabSearchInput = z.infer<typeof oabSearchInputSchema>;

export const oabProcessHitSchema = z.object({
  id: z.string(),
  cnjNumber: z.string(),
  checkDigitValid: z.boolean(),
  courtAcronym: z.string(),
  courtName: z.string(),
  uf: z.string(),
  system: judicialSystemSchema,
  countingRegime: countingRegimeSchema,
  courtUnit: z.string(),
  proceduralClass: z.string(),
  communicationType: z.string().optional(),
  filedOrPublishedAt: z.string(),
  partiesSummary: z.string(),
  lawyers: z.array(z.string()),
  excerpt: z.string(),
  source: z.enum(["DJEN_CNJ_LIVE", "LOCAL_PORTFOLIO"]),
  sourceUrl: z.string(),
});
export type OabProcessHit = z.infer<typeof oabProcessHitSchema>;
