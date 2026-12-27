import {
  deadlineCalculationInputSchema,
  humanReviewPatchSchema,
} from "@jusmonitor/shared";
import type { FastifyInstance } from "fastify";
import { calculateDeterministicDeadline } from "../domain/prazo-calculator.js";
import { prisma } from "../lib/prisma.js";

export async function deadlinesRoutes(app: FastifyInstance): Promise<void> {
  /**
   * Simulação / cálculo determinístico avulso (sem persistir).
   * Útil para validação pelo advogado e testes de integração.
   */
  app.post("/v1/deadlines/calculate", async (request, reply) => {
    const parsed = deadlineCalculationInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_INPUT",
        issues: parsed.error.issues,
      });
    }

    const result = calculateDeterministicDeadline(parsed.data);
    return reply.status(200).send(result);
  });

  /**
   * Lista tarefas de prazos cadastradas no PostgreSQL.
   */
  app.get("/v1/deadlines", async (_request, reply) => {
    const tasks = await prisma.deadlineTask.findMany({
      include: { process: true, movement: true, intimation: true },
      orderBy: { dueDate: "asc" },
    });
    return reply.status(200).send({ items: tasks });
  });

  /**
   * Marca ou desmarca conferência humana obrigatória (`conferido_por_humano`).
   */
  app.patch<{ Params: { id: string } }>(
    "/v1/deadlines/:id/review",
    async (request, reply) => {
      const parsed = humanReviewPatchSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "INVALID_REVIEW_PAYLOAD",
          issues: parsed.error.issues,
        });
      }

      const updated = await prisma.deadlineTask.update({
        where: { id: request.params.id },
        data: {
          conferidoPorHumano: parsed.data.conferido_por_humano,
          reviewedBy: parsed.data.reviewedBy,
          reviewedAt: parsed.data.conferido_por_humano ? new Date() : null,
          reviewNotes: parsed.data.reviewNotes ?? null,
        },
      });

      return reply.status(200).send({
        id: updated.id,
        conferido_por_humano: updated.conferidoPorHumano,
        reviewedBy: updated.reviewedBy,
        reviewedAt: updated.reviewedAt,
      });
    }
  );
}
