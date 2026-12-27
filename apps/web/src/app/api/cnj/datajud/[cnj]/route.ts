import { parseCnjNumber } from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cnj: string }> }
) {
  const { cnj } = await context.params;
  const decodedCnj = decodeURIComponent(cnj);
  const parsed = parseCnjNumber(decodedCnj);

  if (!parsed || !parsed.court) {
    return NextResponse.json(
      {
        found: false,
        source: "INVALID_CNJ",
        cnjNumber: decodedCnj,
        court: null,
        movements: [],
        notice: "Número CNJ inválido ou tribunal não localizado no catálogo oficial CNJ.",
      },
      { status: 200 }
    );
  }

  const apiKey = process.env.DATAJUD_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      found: false,
      source: "DATAJUD_NOT_CONFIGURED",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      movements: [],
      notice: `Tribunal ${parsed.court.acronym} (${parsed.court.name}) validado com sucesso! Configure DATAJUD_API_KEY nas variáveis de ambiente da Vercel para consultas públicas ao vivo no DataJud CNJ.`,
    });
  }

  try {
    const endpoint = `https://api-publica.datajud.cnj.jus.br/${parsed.court.datajudAlias}/_search`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: { match: { numeroProcesso: parsed.digitsOnly } },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return NextResponse.json({
        found: false,
        source: "DATAJUD_UNAVAILABLE",
        cnjNumber: parsed.formatted,
        court: parsed.court,
        movements: [],
        notice: `API DataJud retornou HTTP ${response.status} para ${parsed.court.acronym}.`,
      });
    }

    const payload = (await response.json()) as {
      hits?: {
        hits?: Array<{
          _source?: {
            classe?: { nome?: string };
            orgaoJulgador?: { nome?: string };
            movimentos?: Array<{
              codigo?: number;
              nome?: string;
              dataHora?: string;
            }>;
          };
        }>;
      };
    };

    const source = payload.hits?.hits?.[0]?._source;
    if (!source) {
      return NextResponse.json({
        found: false,
        source: "DATAJUD_LIVE",
        cnjNumber: parsed.formatted,
        court: parsed.court,
        movements: [],
        notice: `Processo não localizado ou sob segredo de justiça no DataJud (${parsed.court.acronym}).`,
      });
    }

    const movements = (source.movimentos ?? [])
      .map((m) => ({
        code: typeof m.codigo === "number" ? m.codigo : null,
        name: m.nome ?? "Movimentação",
        occurredAt: m.dataHora ?? new Date().toISOString(),
      }))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    return NextResponse.json({
      found: true,
      source: "DATAJUD_LIVE",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      proceduralClass: source.classe?.nome,
      courtUnit: source.orgaoJulgador?.nome,
      movements,
      notice: `Consulta pública DataJud (${parsed.court.acronym}) concluída em modo somente leitura.`,
    });
  } catch (err) {
    return NextResponse.json({
      found: false,
      source: "DATAJUD_UNAVAILABLE",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      movements: [],
      notice: `Erro ao consultar DataJud (${parsed.court.acronym}): ${
        err instanceof Error ? err.message : "indisponível"
      }`,
    });
  }
}
