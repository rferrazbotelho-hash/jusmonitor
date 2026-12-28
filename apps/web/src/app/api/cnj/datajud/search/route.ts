import {
  dataJudSearchInputSchema,
  searchDataJudPublicApi,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * Proxy oficial da API Pública do DataJud (CNJ — Portaria nº 160/2020)
 * Documentação: https://datajud-wiki.cnj.jus.br/api-publica/acesso/
 * Suporta busca nos 93 tribunais (`api_publica_*`), filtros TPU e paginação contínua `search_after`.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = dataJudSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_DATAJUD_QUERY",
          message:
            parsed.error.issues[0]?.message ||
            "Parâmetros de consulta na API Pública DataJud inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await searchDataJudPublicApi(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "DATAJUD_SEARCH_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao consultar a API Pública do DataJud (CNJ).",
      },
      { status: 500 }
    );
  }
}
