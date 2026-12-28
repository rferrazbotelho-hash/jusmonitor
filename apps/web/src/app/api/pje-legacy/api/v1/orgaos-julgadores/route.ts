import {
  applyPjeFieldsProjection,
  applyPjeFilterToRecords,
  applyPjeOrderToRecords,
  BRAZILIAN_COURTS_CATALOG,
  buildPjeOkResponse,
  paginatePjeRecords,
  parsePjeComplexFilter,
  parsePjeFields,
  parsePjeOrder,
  parsePjePagination,
  parsePjeSimpleFilter,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * GET /api/pje-legacy/api/v1/orgaos-julgadores
 * Padrão Oficial CNJ (docs.pje.jus.br/manuais-basicos/padroes-de-api-do-pje):
 * Suporta ?simpleFilter, ?filter (JSON ou inline), ?fields, ?order e ?page -> page-info.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const records = BRAZILIAN_COURTS_CATALOG.map((c, idx) => ({
    id: String(idx + 1),
    sigla: c.acronym,
    nome: c.name,
    uf: c.uf,
    ramo: c.branch,
    jtr: `${c.segmentCode}${c.tribunalCode}`,
    "sistema-principal": c.primarySystem,
    "dominio-oficial": c.officialDomain,
    ativo: true,
  }));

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

  const filtered = applyPjeFilterToRecords(records, clauses);
  const ordered = applyPjeOrderToRecords(filtered, order);
  const { items, pageInfo } = paginatePjeRecords(ordered, pagination);
  const projected = applyPjeFieldsProjection(items, fields);

  return NextResponse.json(
    buildPjeOkResponse(projected, { pageInfo }),
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
