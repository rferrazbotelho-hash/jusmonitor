import {
  applyPjeFieldsProjection,
  applyPjeFilterToRecords,
  applyPjeOrderToRecords,
  BRAZILIAN_UFS,
  buildPjeErrorResponse,
  buildPjeOkResponse,
  paginatePjeRecords,
  parsePjeComplexFilter,
  parsePjeFields,
  parsePjeOrder,
  parsePjePagination,
  parsePjeSimpleFilter,
  runAutomaticProcessSearch,
  type BrazilianUf,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * GET /api/pje-legacy/api/v1/processos
 * Endpoint 100% aderente ao Manual "Padrões de API do PJe":
 *  - Suporta ?simpleFilter={"numero":"..."} ou ?simpleFilter={"oab":"148359","uf":"MG"}
 *  - Suporta ?filter=oab eq 148359; uf eq MG (JSON ou inline)
 *  - Suporta ?fields=numero,partes,classe-nome
 *  - Suporta ?order=data-da-distribuicao desc
 *  - Suporta ?page=size:20,page:1 -> page-info { current, last, size, count }
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const clauses = [
      ...parsePjeSimpleFilter(searchParams.get("simpleFilter")),
      ...parsePjeComplexFilter(searchParams.get("filter")),
    ];
    const fields = parsePjeFields(searchParams.get("fields"));
    const order = parsePjeOrder(searchParams.get("order"));
    const pagination = parsePjePagination(searchParams.get("page"), {
      page: 1,
      size: 20,
    });

    const numeroClause = clauses.find(
      (c) => c.field === "numero" || c.field === "numero-processo"
    );
    const oabClause = clauses.find((c) => c.field === "oab" || c.field === "inscricao-oab");
    const ufClause = clauses.find((c) => c.field === "uf" || c.field === "seccional");

    const cnjNumber = numeroClause ? String(numeroClause.value) : "";
    const oabNumber = oabClause ? String(oabClause.value) : "";
    const ufCandidate = ufClause ? String(ufClause.value).toUpperCase() : "MG";
    const uf: BrazilianUf = BRAZILIAN_UFS.includes(ufCandidate as BrazilianUf)
      ? (ufCandidate as BrazilianUf)
      : "MG";

    if (!cnjNumber && !oabNumber) {
      return NextResponse.json(
        buildPjeErrorResponse("400", [
          'Informe ao menos "numero" ou "oab" em simpleFilter ou filter (ex.: ?filter=oab eq 148359; uf eq MG).',
        ]),
        { status: 400 }
      );
    }

    const searchRes = await runAutomaticProcessSearch({
      mode: cnjNumber ? "BY_CNJ" : "BATCH_OAB",
      cnjNumber: cnjNumber || undefined,
      oabNumber: oabNumber || undefined,
      uf,
      courtScope: "UF_PRIORITY",
      systemFilter: "ALL",
      researchType: "DJEN_DATAJUD",
    });

    const normalizedRecords = searchRes.hits.map((h) => ({
      id: h.id,
      numero: h.cnjNumber,
      tribunal: h.courtAcronym,
      "orgao-julgador": h.courtUnit,
      "classe-nome": h.proceduralClass,
      assunto: h.subject,
      partes: h.partiesSummary,
      sistema: h.system,
      "data-da-distribuicao": h.filedOrPublishedAt,
      resumo: h.excerpt,
      "segredo-de-justica": h.excerpt.toLowerCase().includes("sigilo"),
      "url-token-a3": h.tokenA3LoginUrl,
      "url-jusbrasil": h.jusbrasilProcessUrl,
    }));

    // Aplica filtros extras (além de oab/uf/numero) sobre os registros retornados
    const extraClauses = clauses.filter(
      (c) => !["oab", "inscricao-oab", "uf", "seccional", "numero", "numero-processo"].includes(c.field)
    );
    const filtered = applyPjeFilterToRecords(normalizedRecords, extraClauses);
    const ordered = applyPjeOrderToRecords(filtered, order);
    const { items, pageInfo } = paginatePjeRecords(ordered, pagination);
    const projected = applyPjeFieldsProjection(items, fields);

    return NextResponse.json(
      buildPjeOkResponse(projected, {
        messages: [searchRes.notice],
        pageInfo,
      }),
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      buildPjeErrorResponse("500", [
        err instanceof Error ? err.message : "Erro interno no serviço /pje-legacy/api/v1/processos.",
      ]),
      { status: 500 }
    );
  }
}
