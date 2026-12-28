import {
  autoProcessSearchInputSchema,
  BRAZILIAN_COURTS_CATALOG,
  createClientInputSchema,
  createDeadlineTaskInputSchema,
  createFinancialEntryInputSchema,
  createLegalEventInputSchema,
  createProcessInputSchema,
  deadlineCalculationInputSchema,
  deadlineStatusPatchSchema,
  enrichProcessFromPortals,
  financialStatusSchema,
  humanReviewPatchSchema,
  jusbrasilSearchInputSchema,
  oabSearchInputSchema,
  oabVerifyInputSchema,
  parseCnjNumber,
  processEnrichInputSchema,
  queryJusbrasilIntegration,
  runAutomaticProcessSearch,
  searchBrazilianCourts,
  searchProcessesByOab,
  testJusbrasilConnection,
  translateJuridiquesInputSchema,
  verifyOabRegistration,
} from "@jusmonitor/shared";
import type { FastifyInstance } from "fastify";
import type { ApiEnv } from "../config/env.js";
import { calculateDeterministicDeadline } from "../domain/prazo-calculator.js";
import { lookupProcessInDataJud } from "../services/datajud-client.js";
import { translateJuridiquesForClient } from "../services/juridiques-translator.js";
import type { WorkspaceStore } from "../services/workspace-store.js";

export async function workspaceRoutes(
  app: FastifyInstance,
  options: { env: ApiEnv; store: WorkspaceStore }
): Promise<void> {
  const { store, env } = options;

  // Snapshot completo para o Dashboard
  app.get("/v1/dashboard", async () => {
    return store.getSnapshot();
  });

  // Catálogo Nacional de todos os 93 órgãos/tribunais do Brasil
  app.get<{ Querystring: { q?: string; branch?: string; system?: string } }>(
    "/v1/courts",
    async (request) => {
      const { q, branch, system } = request.query;
      let items = q ? searchBrazilianCourts(q) : [...BRAZILIAN_COURTS_CATALOG];
      if (branch && branch !== "ALL") {
        items = items.filter((c) => c.branch === branch);
      }
      if (system && system !== "ALL") {
        items = items.filter((c) => c.systems.includes(system as never));
      }
      return {
        totalCatalog: BRAZILIAN_COURTS_CATALOG.length,
        count: items.length,
        items,
      };
    }
  );

  // Parser CNJ + Validador Módulo 97 (Res. CNJ 65/2008)
  app.get<{ Params: { cnj: string } }>("/v1/cnj/parse/:cnj", async (request, reply) => {
    const parsed = parseCnjNumber(request.params.cnj);
    if (!parsed) {
      return reply.status(400).send({
        error: "INVALID_CNJ",
        message: "Informe exatamente 20 dígitos no padrão CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO).",
      });
    }
    return parsed;
  });

  // Consulta pública somente leitura na API DataJud/CNJ para qualquer tribunal do Brasil
  app.get<{ Params: { cnj: string } }>("/v1/cnj/datajud/:cnj", async (request) => {
    return lookupProcessInDataJud(request.params.cnj, env.DATAJUD_API_KEY);
  });

  // Pesquisa Nacional de Processos Protocolados por Número da OAB + Estado (UF)
  app.post("/v1/oab/search", async (request, reply) => {
    const parsed = oabSearchInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_OAB_SEARCH",
        message: parsed.error.issues[0]?.message || "Dados de pesquisa OAB inválidos.",
        issues: parsed.error.issues,
      });
    }
    const result = await searchProcessesByOab(parsed.data);
    return reply.status(200).send(result);
  });

  // Processos
  app.get("/v1/processes", async () => {
    return { items: store.getSnapshot().processes };
  });

  app.post("/v1/processes", async (request, reply) => {
    const parsed = createProcessInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_PROCESS", issues: parsed.error.issues });
    }
    try {
      const created = store.createProcess(parsed.data);
      return reply.status(201).send(created);
    } catch (err) {
      return reply.status(409).send({
        error: "PROCESS_CONFLICT",
        message: err instanceof Error ? err.message : "Erro ao cadastrar processo.",
      });
    }
  });

  // Prazos (Motor determinístico + CRUD + Conferência Humana)
  app.post("/v1/deadlines/calculate", async (request, reply) => {
    const parsed = deadlineCalculationInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_INPUT", issues: parsed.error.issues });
    }
    return reply.status(200).send(calculateDeterministicDeadline(parsed.data));
  });

  app.get("/v1/deadlines", async () => {
    return { items: store.getSnapshot().deadlines };
  });

  app.post("/v1/deadlines", async (request, reply) => {
    const parsed = createDeadlineTaskInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_DEADLINE", issues: parsed.error.issues });
    }
    const created = store.createDeadline(parsed.data);
    return reply.status(201).send(created);
  });

  app.patch<{ Params: { id: string } }>("/v1/deadlines/:id/review", async (request, reply) => {
    const parsed = humanReviewPatchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_REVIEW", issues: parsed.error.issues });
    }
    const updated = store.updateDeadlineReview(request.params.id, parsed.data);
    if (!updated) return reply.status(404).send({ error: "NOT_FOUND" });
    return updated;
  });

  app.patch<{ Params: { id: string } }>("/v1/deadlines/:id/status", async (request, reply) => {
    const parsed = deadlineStatusPatchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_STATUS", issues: parsed.error.issues });
    }
    const updated = store.updateDeadlineStatus(request.params.id, parsed.data.status);
    if (!updated) return reply.status(404).send({ error: "NOT_FOUND" });
    return updated;
  });

  // CRM Clientes
  app.get("/v1/clients", async () => {
    return { items: store.getSnapshot().clients };
  });

  app.post("/v1/clients", async (request, reply) => {
    const parsed = createClientInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_CLIENT", issues: parsed.error.issues });
    }
    return reply.status(201).send(store.createClient(parsed.data));
  });

  // Agenda Jurídica (Audiências / Compromissos)
  app.get("/v1/events", async () => {
    return { items: store.getSnapshot().events };
  });

  app.post("/v1/events", async (request, reply) => {
    const parsed = createLegalEventInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_EVENT", issues: parsed.error.issues });
    }
    return reply.status(201).send(store.createEvent(parsed.data));
  });

  app.patch<{ Params: { id: string } }>("/v1/events/:id/toggle", async (request, reply) => {
    const updated = store.toggleEventCompleted(request.params.id);
    if (!updated) return reply.status(404).send({ error: "NOT_FOUND" });
    return updated;
  });

  // Financeiro (Honorários & Custas)
  app.get("/v1/finance", async () => {
    return { items: store.getSnapshot().finance };
  });

  app.post("/v1/finance", async (request, reply) => {
    const parsed = createFinancialEntryInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_FINANCE", issues: parsed.error.issues });
    }
    return reply.status(201).send(store.createFinancialEntry(parsed.data));
  });

  app.patch<{ Params: { id: string } }>("/v1/finance/:id/status", async (request, reply) => {
    const parsed = financialStatusSchema.safeParse(
      (request.body as { status?: unknown })?.status
    );
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_STATUS" });
    }
    const updated = store.updateFinancialStatus(request.params.id, parsed.data);
    if (!updated) return reply.status(404).send({ error: "NOT_FOUND" });
    return updated;
  });

  // Verificação oficial da OAB (nome do advogado + amostra de processos via CNJ/DJEN, somente leitura)
  app.post("/v1/oab/verify", async (request, reply) => {
    const parsed = oabVerifyInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_OAB_VERIFY",
        issues: parsed.error.issues,
      });
    }
    return verifyOabRegistration(parsed.data);
  });

  // Enriquecimento real de processo (DataJud CNJ + DJEN + Jusbrasil/Digesto)
  app.post("/v1/processes/enrich", async (request, reply) => {
    const parsed = processEnrichInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_ENRICH_INPUT",
        issues: parsed.error.issues,
      });
    }
    return enrichProcessFromPortals(parsed.data, {
      datajudApiKey: process.env.DATAJUD_API_KEY,
      serverJusbrasilToken:
        process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || "",
    });
  });

  // Busca automática multi-sistemas (Seleção tribunal, CNJ ou Lote OAB)
  app.post("/v1/processes/auto-search", async (request, reply) => {
    const parsed = autoProcessSearchInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_AUTO_SEARCH",
        issues: parsed.error.issues,
      });
    }
    return runAutomaticProcessSearch(parsed.data, {
      serverJusbrasilToken:
        process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || "",
    });
  });

  // Integração Jusbrasil / Digesto API oficial
  app.post("/v1/integrations/jusbrasil/search", async (request, reply) => {
    const parsed = jusbrasilSearchInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "INVALID_JUSBRASIL_QUERY",
        issues: parsed.error.issues,
      });
    }
    return queryJusbrasilIntegration(
      parsed.data,
      process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || ""
    );
  });

  app.post("/v1/integrations/jusbrasil/test", async (request) => {
    const body = (request.body ?? {}) as { apiToken?: string };
    return testJusbrasilConnection(
      body.apiToken ||
        process.env.JUSBRASIL_API_KEY ||
        process.env.DIGESTO_API_TOKEN ||
        ""
    );
  });

  // Tradutor de Juridiquês (estilo Astrea/Jux com conformidade)
  app.post("/v1/ai/translate-juridiques", async (request, reply) => {
    const parsed = translateJuridiquesInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "INVALID_INPUT", issues: parsed.error.issues });
    }
    return translateJuridiquesForClient({
      ...parsed.data,
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_MODEL,
    });
  });
}
