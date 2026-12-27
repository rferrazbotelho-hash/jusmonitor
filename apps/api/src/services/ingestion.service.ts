import {
  agentIngestionPayloadSchema,
  type AgentIngestionPayload,
} from "@jusmonitor/shared";
import {
  sha256Canonical,
  sha256Text,
  verifyPayloadHmacSha256,
} from "@jusmonitor/shared/hash";
import type { Prisma } from "@prisma/client";
import type { ApiEnv } from "../config/env.js";
import { calculateDeterministicDeadline } from "../domain/prazo-calculator.js";
import { prisma } from "../lib/prisma.js";
import { classifyMovementWithGemini } from "./gemini-classifier.js";

export interface IngestionResult {
  auditLogId: string;
  processesUpserted: number;
  movementsIngested: number;
  intimationsIngested: number;
  deadlinesCreated: number;
  signatureVerified: boolean;
}

/**
 * Valida hash SHA-256 + assinatura HMAC do payload do local-agent,
 * persiste processos, movimentações, intimações e log de auditoria,
 * executa `prazo-calculator` determinístico e classifica movimentações via Gemini (sem calcular datas).
 */
export async function ingestAgentPayload(
  rawBody: unknown,
  hmacSignatureHeader: string | undefined,
  env: ApiEnv
): Promise<IngestionResult> {
  const payload: AgentIngestionPayload = agentIngestionPayloadSchema.parse(rawBody);

  // 1. Verificar integridade SHA-256 canônica do payload
  const { payloadSha256, ...unsignedBody } = payload;
  const computedPayloadHash = sha256Canonical(unsignedBody);
  if (computedPayloadHash !== payloadSha256) {
    throw new Error(
      `Falha de integridade SHA-256: esperado ${computedPayloadHash}, recebido ${payloadSha256}`
    );
  }

  // 2. Verificar assinatura HMAC-SHA256
  const signatureVerified = Boolean(
    hmacSignatureHeader &&
      verifyPayloadHmacSha256(payloadSha256, hmacSignatureHeader, env.AGENT_HMAC_SECRET)
  );
  if (!signatureVerified) {
    throw new Error("Assinatura HMAC-SHA256 ausente ou inválida.");
  }

  let processesUpserted = 0;
  let movementsIngested = 0;
  let intimationsIngested = 0;
  let deadlinesCreated = 0;

  for (const proc of payload.processes) {
    const dbProcess = await prisma.process.upsert({
      where: { cnjNumber: proc.cnjNumber },
      update: {
        system: proc.system,
        court: proc.court,
        courtUnit: proc.courtUnit,
        proceduralClass: proc.proceduralClass,
        subject: proc.subject,
        partiesSummary: proc.partiesSummary,
        countingRegime: proc.countingRegime,
        sourceUrl: proc.sourceUrl,
        lastScannedAt: new Date(payload.scannedAt),
      },
      create: {
        cnjNumber: proc.cnjNumber,
        system: proc.system,
        court: proc.court,
        courtUnit: proc.courtUnit,
        proceduralClass: proc.proceduralClass,
        subject: proc.subject,
        partiesSummary: proc.partiesSummary,
        countingRegime: proc.countingRegime,
        sourceUrl: proc.sourceUrl,
        lastScannedAt: new Date(payload.scannedAt),
      },
    });
    processesUpserted += 1;

    // Ingerir movimentações validando SHA-256 individual do conteúdo bruto
    for (const mov of proc.movements) {
      const expectedMovHash = sha256Text(mov.rawContent);
      if (expectedMovHash !== mov.sha256Hash) {
        throw new Error(
          `Hash SHA-256 inválido para movimentação "${mov.title}" no processo ${proc.cnjNumber}.`
        );
      }

      const existingMov = await prisma.movement.findUnique({
        where: { sha256Hash: mov.sha256Hash },
      });
      if (existingMov) continue;

      const aiClassification = await classifyMovementWithGemini({
        system: proc.system,
        cnjNumber: proc.cnjNumber,
        title: mov.title,
        rawContent: mov.rawContent,
        geminiApiKey: env.GEMINI_API_KEY,
        geminiModel: env.GEMINI_MODEL,
      });

      const createdMovement = await prisma.movement.create({
        data: {
          processId: dbProcess.id,
          externalId: mov.externalId,
          occurredAt: new Date(mov.occurredAt),
          title: mov.title,
          rawContent: mov.rawContent,
          sha256Hash: mov.sha256Hash,
          sourceUrl: mov.sourceUrl,
          scannedAt: new Date(mov.scannedAt),
          aiCategory: aiClassification.category,
          aiUrgency: aiClassification.urgency,
          aiSuggestedAct: aiClassification.suggestedProceduralAct,
          aiRationale: aiClassification.rationale,
          aiLiteralExcerpt: aiClassification.literalExcerpt,
          aiSuggestedDays: aiClassification.suggestedStatutoryDays,
          aiClassifiedAt: new Date(),
        },
      });
      movementsIngested += 1;

      if (aiClassification.suggestedStatutoryDays) {
        const triggerIso = mov.occurredAt.slice(0, 10);
        const calc = calculateDeterministicDeadline({
          triggerDate: triggerIso,
          days: aiClassification.suggestedStatutoryDays,
          regime: proc.countingRegime,
          doubleDeadline: false,
          extraHolidays: [],
          isDjeDisponibilizacao: false,
        });

        await prisma.deadlineTask.create({
          data: {
            processId: dbProcess.id,
            movementId: createdMovement.id,
            title: `${mov.title} (${proc.cnjNumber})`,
            suggestedAct: aiClassification.suggestedProceduralAct,
            literalExcerpt: aiClassification.literalExcerpt,
            regime: calc.regime,
            triggerDate: new Date(`${calc.triggerDate}T00:00:00.000Z`),
            publicationDate: new Date(`${calc.publicationDate}T00:00:00.000Z`),
            startDate: new Date(`${calc.startDate}T00:00:00.000Z`),
            dueDate: new Date(`${calc.dueDate}T00:00:00.000Z`),
            effectiveDays: calc.effectiveDays,
            recessApplied: calc.recessApplied,
            legalBasis: calc.legalBasis,
            auditTrailJson: calc.auditTrail as unknown as Prisma.InputJsonValue,
            urgency: aiClassification.urgency,
            status: "OPEN",
            conferidoPorHumano: false, // REGRA INEGOCIÁVEL
          },
        });
        deadlinesCreated += 1;
      }
    }

    // Ingerir intimações coletadas sem disparar ciência automática
    for (const intim of proc.intimations) {
      const expectedIntimHash = sha256Text(intim.rawContent);
      if (expectedIntimHash !== intim.sha256Hash) {
        throw new Error(
          `Hash SHA-256 inválido para intimação no processo ${proc.cnjNumber}.`
        );
      }

      const existingIntim = await prisma.intimation.findUnique({
        where: { sha256Hash: intim.sha256Hash },
      });
      if (existingIntim) continue;

      const createdIntimation = await prisma.intimation.create({
        data: {
          processId: dbProcess.id,
          externalId: intim.externalId,
          expeditionDate: new Date(`${intim.expeditionDate}T00:00:00.000Z`),
          tacitScienceDeadlineDate: intim.tacitScienceDeadlineDate
            ? new Date(`${intim.tacitScienceDeadlineDate}T00:00:00.000Z`)
            : null,
          scienceDate: intim.scienceDate
            ? new Date(`${intim.scienceDate}T00:00:00.000Z`)
            : null,
          status: intim.status,
          summary: intim.summary,
          rawContent: intim.rawContent,
          statutoryDays: intim.statutoryDays ?? null,
          sha256Hash: intim.sha256Hash,
          sourceUrl: intim.sourceUrl,
          scannedAt: new Date(intim.scannedAt),
        },
      });
      intimationsIngested += 1;

      // Se a ciência já ocorreu externamente e há prazo legal informado, calcula deterministicamente
      if (intim.scienceDate && intim.statutoryDays) {
        const calc = calculateDeterministicDeadline({
          triggerDate: intim.scienceDate,
          days: intim.statutoryDays,
          regime: proc.countingRegime,
          doubleDeadline: false,
          extraHolidays: [],
          isDjeDisponibilizacao: false,
        });

        await prisma.deadlineTask.create({
          data: {
            processId: dbProcess.id,
            intimationId: createdIntimation.id,
            title: `Prazo de Intimação — ${proc.cnjNumber}`,
            suggestedAct: intim.summary,
            literalExcerpt: intim.rawContent.slice(0, 300),
            regime: calc.regime,
            triggerDate: new Date(`${calc.triggerDate}T00:00:00.000Z`),
            publicationDate: new Date(`${calc.publicationDate}T00:00:00.000Z`),
            startDate: new Date(`${calc.startDate}T00:00:00.000Z`),
            dueDate: new Date(`${calc.dueDate}T00:00:00.000Z`),
            effectiveDays: calc.effectiveDays,
            recessApplied: calc.recessApplied,
            legalBasis: calc.legalBasis,
            auditTrailJson: calc.auditTrail as unknown as Prisma.InputJsonValue,
            urgency: proc.system === "SEEU" ? "CRITICAL" : "HIGH",
            status: "OPEN",
            conferidoPorHumano: false, // REGRA INEGOCIÁVEL
          },
        });
        deadlinesCreated += 1;
      }
    }
  }

  const auditLog = await prisma.scanAuditLog.create({
    data: {
      agentId: payload.agentId,
      agentVersion: payload.agentVersion,
      system: payload.system,
      court: payload.court,
      readOnlySafeMode: payload.readOnlySafeMode,
      authMode: payload.authMode,
      sourceUrl: payload.sourceUrl,
      scannedAt: new Date(payload.scannedAt),
      payloadSha256,
      signatureVerified,
      antiCienciaBlocksCount: payload.antiCienciaBlocksCount,
      processesCount: processesUpserted,
      movementsCount: movementsIngested,
      intimationsCount: intimationsIngested,
      status: payload.antiCienciaBlocksCount > 0 ? "BLOCKED_ANTI_CIENCIA" : "SUCCESS",
    },
  });

  return {
    auditLogId: auditLog.id,
    processesUpserted,
    movementsIngested,
    intimationsIngested,
    deadlinesCreated,
    signatureVerified,
  };
}
