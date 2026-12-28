import {
  buildPjeErrorResponse,
  buildPjeOkResponse,
  enrichProcessFromPortals,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * GET /api/pje-legacy/api/v1/processos/{cnj}
 * Retorna representação de alta granularidade negocial no envelope padrão PJe.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ cnj: string }> }
) {
  try {
    const { cnj } = await context.params;
    const decoded = decodeURIComponent(cnj);
    const enriched = await enrichProcessFromPortals(
      { cnjNumber: decoded },
      {
        datajudApiKey: process.env.DATAJUD_API_KEY,
        serverJusbrasilToken:
          process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || "",
      }
    );

    if (!enriched.court && !enriched.found) {
      return NextResponse.json(
        buildPjeErrorResponse("404", [
          `Processo ${decoded} não localizado ou número CNJ inválido.`,
        ]),
        { status: 404 }
      );
    }

    return NextResponse.json(
      buildPjeOkResponse({
        numero: enriched.cnjNumber,
        tribunal: enriched.court?.acronym ?? "CNJ",
        sistema: enriched.court?.system ?? "PJE",
        classe: enriched.processData.proceduralClass,
        assuntos: enriched.processData.subject ? [enriched.processData.subject] : [],
        "orgao-julgador": enriched.processData.courtUnit,
        partes: enriched.processData.partiesSummary,
        autor: enriched.processData.authorName,
        "advogado-autor": enriched.processData.authorLawyer,
        reu: enriched.processData.defendantName,
        "advogado-reu": enriched.processData.defendantLawyer,
        "valor-da-causa": enriched.processData.caseValueBrl,
        "data-da-distribuicao": enriched.processData.distributedAt,
        "segredo-de-justica": (enriched.processData.secrecyLevel ?? 0) > 0,
        "ultimos-historicos": enriched.histories.slice(0, 20),
        links: [
          { rel: "self", link: `/api/pje-legacy/api/v1/processos/${encodeURIComponent(enriched.cnjNumber)}` },
          { rel: "token-a3-portal", link: enriched.links.tokenA3LoginUrl },
          { rel: "jusbrasil", link: enriched.links.jusbrasilProcessUrl },
        ],
      }, { messages: [enriched.notice] }),
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      buildPjeErrorResponse("500", [
        err instanceof Error ? err.message : "Erro ao consultar processo.",
      ]),
      { status: 500 }
    );
  }
}
