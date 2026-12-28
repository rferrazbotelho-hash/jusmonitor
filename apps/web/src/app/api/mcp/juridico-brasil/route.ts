import {
  BRAZILIAN_COURTS_CATALOG,
  calculateDeterministicDeadline,
  parseCnjNumber,
  resolveCourtPortalAccess,
  resolveDataJudApiKey,
  searchDataJudPublicApi,
  type CountingRegime,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";
import { z } from "zod";

export const preferredRegion = ["gru1"];

const mcpToolRequestSchema = z.object({
  tool: z.enum([
    "buscar_processo_por_numero",
    "listar_movimentacoes",
    "monitorar_processo",
    "resumir_andamento",
    "calcular_proximo_prazo",
    "listar_tribunais",
  ]),
  cnjNumber: z.string().trim().max(40).optional(),
  dateFrom: z.string().trim().max(20).optional(),
  dateTo: z.string().trim().max(20).optional(),
  sinceDate: z.string().trim().max(20).optional(),
  deadlineDays: z.number().int().min(1).max(365).default(15),
  regime: z
    .enum(["CPC_BUSINESS_DAYS", "CLT_BUSINESS_DAYS", "CPP_CALENDAR_DAYS"])
    .default("CPC_BUSINESS_DAYS"),
  uf: z.string().trim().max(2).optional(),
  triggerDate: z.string().trim().max(20).optional(),
  branchFilter: z.string().trim().max(32).optional(),
});

async function fetchFullMovementsFromDataJud(cnjNumber: string) {
  const parsed = parseCnjNumber(cnjNumber);
  if (!parsed || !parsed.court) {
    return {
      ok: false as const,
      error: "Número CNJ inválido ou tribunal não localizado no catálogo oficial (93 órgãos).",
    };
  }
  const court = parsed.court;
  const endpoint = `https://api-publica.datajud.cnj.jus.br/${court.datajudAlias}/_search`;
  const apiKey = resolveDataJudApiKey();

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        size: 1,
        query: { match: { numeroProcesso: parsed.digitsOnly } },
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return {
        ok: false as const,
        error: `DataJud (${court.acronym}) retornou HTTP ${res.status}.`,
        httpStatus: res.status,
      };
    }

    const payload = (await res.json()) as {
      hits?: {
        hits?: Array<{
          _source?: {
            classe?: { codigo?: number; nome?: string };
            orgaoJulgador?: { codigo?: number; nome?: string };
            assuntos?: Array<{ codigo?: number; nome?: string }>;
            dataAjuizamento?: string;
            dataHoraUltimaAtualizacao?: string;
            grau?: string;
            nivelSigilo?: number;
            movimentos?: Array<{ codigo?: number; nome?: string; dataHora?: string }>;
          };
        }>;
      };
    };

    const src = payload.hits?.hits?.[0]?._source;
    if (!src) {
      return {
        ok: false as const,
        error: `Processo ${parsed.formatted} não encontrado ou em segredo de justiça no DataJud (${court.acronym}).`,
        httpStatus: res.status,
      };
    }

    const movements = (src.movimentos ?? [])
      .map((m) => ({
        code: typeof m.codigo === "number" ? m.codigo : null,
        name: m.nome || "Movimentação",
        occurredAt: m.dataHora || "",
      }))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    const portal = resolveCourtPortalAccess({
      cnjNumber: parsed.formatted,
      courtAcronym: court.acronym,
      system: court.primarySystem,
      proceduralClass: src.classe?.nome,
    });

    return {
      ok: true as const,
      parsed,
      court,
      portal,
      proceduralClass: src.classe?.nome || "Processo Judicial",
      courtUnit: src.orgaoJulgador?.nome || `Órgão Julgador — ${court.acronym}`,
      subjects: (src.assuntos ?? []).map((a) => a.nome).filter((v): v is string => Boolean(v)),
      filingDate: src.dataAjuizamento?.slice(0, 10) || "",
      updatedAt: src.dataHoraUltimaAtualizacao || movements[0]?.occurredAt || "",
      grau: src.grau || "G1",
      secrecyLevel: typeof src.nivelSigilo === "number" ? src.nivelSigilo : 0,
      movements,
    };
  } catch (err) {
    return {
      ok: false as const,
      error: `Erro de rede/timeout ao consultar DataJud (${court.acronym}): ${
        err instanceof Error ? err.message : "indisponível"
      }`,
    };
  }
}

/**
 * Implementação nativa das tools do MCP Jurídico Brasil (github.com/DeHor-Labs/mcp-juridico-brasil)
 * sobre o motor JusMonitor (DataJud CNJ APIKey vigente + 93 tribunais + prazo determinístico CPC).
 * 100% READ_ONLY_SAFE_MODE = true (nunca dispara ciência automática).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsedReq = mcpToolRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_MCP_TOOL_ARGS",
          message: parsedReq.error.issues[0]?.message || "Parâmetros inválidos.",
        },
        { status: 400 }
      );
    }

    const input = parsedReq.data;
    const executedAt = new Date().toISOString();

    if (input.tool === "listar_tribunais") {
      const list = input.branchFilter && input.branchFilter !== "ALL"
        ? BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === input.branchFilter)
        : BRAZILIAN_COURTS_CATALOG;
      return NextResponse.json({
        ok: true,
        tool: input.tool,
        source: "mcp-juridico-brasil / JusMonitor (93 tribunais)",
        readOnlySafeMode: true,
        executedAt,
        totalCourts: list.length,
        courts: list.map((c) => ({
          acronym: c.acronym,
          name: c.name,
          uf: c.uf,
          branch: c.branch,
          primarySystem: c.primarySystem,
          datajudAlias: c.datajudAlias,
        })),
        notice: `${list.length} tribunal(is) oficiais cadastrados conforme Portaria CNJ nº 160/2020.`,
      });
    }

    if (input.tool === "calcular_proximo_prazo") {
      let baseTrigger = input.triggerDate?.slice(0, 10) || "";
      let detectedCourtUf = input.uf || "";
      let sourceInfo = "Data de intimação informada manualmente (modo offline CPC)";

      if (!baseTrigger && input.cnjNumber) {
        const dj = await fetchFullMovementsFromDataJud(input.cnjNumber);
        if (dj.ok && dj.movements[0]?.occurredAt) {
          baseTrigger = dj.movements[0].occurredAt.slice(0, 10);
          detectedCourtUf = detectedCourtUf || (dj.court.uf !== "BR" ? dj.court.uf : "");
          sourceInfo = `Última movimentação DataJud (${dj.court.acronym}): ${dj.movements[0].name} em ${baseTrigger}`;
        }
      }

      if (!baseTrigger) {
        baseTrigger = executedAt.slice(0, 10);
      }

      const calc = calculateDeterministicDeadline({
        triggerDate: baseTrigger,
        days: input.deadlineDays,
        regime: input.regime as CountingRegime,
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
        applyArt220Recess: true,
      });

      return NextResponse.json({
        ok: true,
        tool: input.tool,
        source: "mcp-juridico-brasil / prazo-calculator determinístico",
        readOnlySafeMode: true,
        executedAt,
        conferido_por_humano: false,
        sourceInfo,
        calculation: calc,
        notice: `Prazo determinístico calculado (Art. 219/220/224 CPC): início em ${calc.startDate} e data fatal em ${calc.dueDate}. Conferência humana obrigatória.`,
      });
    }

    // Tools que exigem número CNJ
    if (!input.cnjNumber) {
      return NextResponse.json(
        {
          ok: false,
          tool: input.tool,
          notice: "Informe um número CNJ (20 dígitos) para executar esta ferramenta.",
        },
        { status: 400 }
      );
    }

    if (input.tool === "buscar_processo_por_numero") {
      const res = await searchDataJudPublicApi({ cnjNumber: input.cnjNumber, size: 1 });
      return NextResponse.json({
        ok: res.ok,
        tool: input.tool,
        source: "mcp-juridico-brasil / DataJud CNJ",
        readOnlySafeMode: true,
        executedAt,
        process: res.items[0] ?? null,
        httpStatus: res.httpStatus,
        latencyMs: res.latencyMs,
        notice: res.notice,
      });
    }

    const full = await fetchFullMovementsFromDataJud(input.cnjNumber);
    if (!full.ok) {
      return NextResponse.json({
        ok: false,
        tool: input.tool,
        source: "mcp-juridico-brasil / DataJud CNJ",
        readOnlySafeMode: true,
        executedAt,
        notice: full.error,
      });
    }

    if (input.tool === "listar_movimentacoes") {
      const from = input.dateFrom?.slice(0, 10) || "";
      const to = input.dateTo?.slice(0, 10) || "";
      const filtered = full.movements.filter((m) => {
        const d = m.occurredAt.slice(0, 10);
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
      return NextResponse.json({
        ok: true,
        tool: input.tool,
        source: "mcp-juridico-brasil / DataJud CNJ",
        readOnlySafeMode: true,
        executedAt,
        cnjNumber: full.parsed.formatted,
        courtAcronym: full.court.acronym,
        totalMovements: full.movements.length,
        filteredCount: filtered.length,
        movements: filtered.slice(0, 80),
        notice: `${filtered.length} movimentação(ões) listadas${
          from || to ? ` no período filtrado` : ""
        } (de ${full.movements.length} no DataJud ${full.court.acronym}).`,
      });
    }

    if (input.tool === "monitorar_processo") {
      const since =
        input.sinceDate?.slice(0, 10) ||
        new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      const newer = full.movements.filter((m) => m.occurredAt.slice(0, 10) >= since);
      return NextResponse.json({
        ok: true,
        tool: input.tool,
        source: "mcp-juridico-brasil / DataJud CNJ (Polling Anti-Ciência)",
        readOnlySafeMode: true,
        executedAt,
        cnjNumber: full.parsed.formatted,
        courtAcronym: full.court.acronym,
        sinceDate: since,
        hasUpdates: newer.length > 0,
        newMovementsCount: newer.length,
        latestUpdatedAt: full.updatedAt,
        recentMovements: newer.slice(0, 15),
        notice:
          newer.length > 0
            ? `ATUALIZAÇÃO DETECTADA: ${newer.length} movimentação(ões) desde ${since} no ${full.court.acronym}!`
            : `Sem novas movimentações registradas no DataJud (${full.court.acronym}) desde ${since}.`,
      });
    }

    // resumir_andamento
    const latestFive = full.movements.slice(0, 5);
    const summaryText = [
      `Processo ${full.parsed.formatted} (${full.court.acronym} · Grau ${full.grau})`,
      `Classe: ${full.proceduralClass} | Órgão Julgador: ${full.courtUnit}`,
      full.subjects.length > 0 ? `Assuntos: ${full.subjects.slice(0, 3).join(", ")}` : "",
      full.filingDate ? `Ajuizamento: ${full.filingDate}` : "",
      `Total de movimentações públicas no DataJud: ${full.movements.length}`,
      latestFive.length > 0
        ? `Últimos andamentos:\n${latestFive
            .map((m) => `• ${m.occurredAt.slice(0, 10)} — ${m.name}`)
            .join("\n")}`
        : "Nenhuma movimentação pública encontrada.",
      "",
      "⚠️ Nota LGPD / CNJ: Resumo meramente informativo sobre dados públicos DataJud (não substitui conferência nos autos oficiais nem calcula prazos fatais sem validação determinística).",
    ]
      .filter(Boolean)
      .join("\n");

    return NextResponse.json({
      ok: true,
      tool: input.tool,
      source: "mcp-juridico-brasil / DataJud CNJ",
      readOnlySafeMode: true,
      executedAt,
      cnjNumber: full.parsed.formatted,
      courtAcronym: full.court.acronym,
      summaryText,
      process: {
        id: `mcp-${full.parsed.formatted}`,
        cnjNumber: full.parsed.formatted,
        checkDigitValid: full.parsed.checkDigitValid,
        courtAcronym: full.court.acronym,
        courtName: full.court.name,
        uf: full.court.uf,
        system: full.court.primarySystem,
        countingRegime: full.court.defaultCountingRegime,
        courtUnit: full.courtUnit,
        proceduralClass: full.proceduralClass,
        subject: full.subjects.slice(0, 2).join(" / ") || "DataJud CNJ",
        partiesSummary: `Processo ${full.parsed.formatted} (${full.court.acronym})`,
        filedOrPublishedAt: latestFive[0]?.occurredAt?.slice(0, 10) || full.filingDate || executedAt.slice(0, 10),
        excerpt: latestFive[0]?.name || "Resumo gerado via MCP Jurídico Brasil",
        visibility: full.secrecyLevel > 0 ? ("CONFIDENTIAL" as const) : ("PUBLIC" as const),
        sources: ["MCP_JURIDICO_BRASIL", "DATAJUD_CNJ"],
        tokenA3LoginUrl: full.portal.tokenA3LoginUrl,
        publicConsultationUrl: full.portal.publicConsultationUrl,
        jusbrasilProcessUrl: full.portal.jusbrasilProcessUrl,
        sourceUrl: full.portal.publicConsultationUrl,
      },
      notice: `Resumo estruturado gerado para ${full.parsed.formatted} (${full.movements.length} andamentos).`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "MCP_TOOL_ERROR",
        notice: err instanceof Error ? err.message : "Erro ao executar tool MCP Jurídico Brasil.",
      },
      { status: 500 }
    );
  }
}
