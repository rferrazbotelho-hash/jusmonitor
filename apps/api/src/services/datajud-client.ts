import { parseCnjNumber, type BrazilianCourt } from "@jusmonitor/shared";

export interface DataJudMovement {
  code: number | null;
  name: string;
  occurredAt: string;
  complementos?: string[];
}

export interface DataJudLookupResult {
  found: boolean;
  source: "DATAJUD_LIVE" | "DATAJUD_NOT_CONFIGURED" | "DATAJUD_UNAVAILABLE";
  cnjNumber: string;
  court: BrazilianCourt | null;
  proceduralClass?: string;
  courtUnit?: string;
  filingDate?: string;
  subjects?: string[];
  movements: DataJudMovement[];
  notice: string;
}

/**
 * Adaptador para a API Pública do DataJud (CNJ) cobrindo todos os tribunais do Brasil.
 * - Somente leitura (consulta pública de metadados/andamentos processuais — nunca gera ciência).
 * - Utiliza `DATAJUD_API_KEY` (chave pública oficial do CNJ configurada no .env).
 */
export async function lookupProcessInDataJud(
  cnjInput: string,
  apiKey?: string
): Promise<DataJudLookupResult> {
  const parsed = parseCnjNumber(cnjInput);
  if (!parsed || !parsed.court) {
    return {
      found: false,
      source: "DATAJUD_UNAVAILABLE",
      cnjNumber: cnjInput,
      court: null,
      movements: [],
      notice: "Número CNJ inválido ou tribunal não localizado no catálogo oficial.",
    };
  }

  if (!apiKey) {
    return {
      found: false,
      source: "DATAJUD_NOT_CONFIGURED",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      movements: [],
      notice:
        "DATAJUD_API_KEY não configurada no .env. Configure a chave pública do CNJ para consultas ao vivo em qualquer um dos 93 tribunais.",
    };
  }

  const endpoint = `https://api-publica.datajud.cnj.jus.br/${parsed.court.datajudAlias}/_search`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: {
          match: {
            numeroProcesso: parsed.digitsOnly,
          },
        },
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) {
      return {
        found: false,
        source: "DATAJUD_UNAVAILABLE",
        cnjNumber: parsed.formatted,
        court: parsed.court,
        movements: [],
        notice: `API DataJud retornou HTTP ${response.status} para ${parsed.court.acronym}.`,
      };
    }

    const payload = (await response.json()) as {
      hits?: {
        hits?: Array<{
          _source?: {
            classe?: { nome?: string };
            orgaoJulgador?: { nome?: string };
            dataAjuizamento?: string;
            assuntos?: Array<{ nome?: string }>;
            movimentos?: Array<{
              codigo?: number;
              nome?: string;
              dataHora?: string;
              complementosTabelados?: Array<{ descricao?: string; nome?: string }>;
            }>;
          };
        }>;
      };
    };

    const source = payload.hits?.hits?.[0]?._source;
    if (!source) {
      return {
        found: false,
        source: "DATAJUD_LIVE",
        cnjNumber: parsed.formatted,
        court: parsed.court,
        movements: [],
        notice: `Processo não localizado ou sob segredo de justiça no DataJud (${parsed.court.acronym}).`,
      };
    }

    const movements: DataJudMovement[] = (source.movimentos ?? [])
      .map((m) => ({
        code: typeof m.codigo === "number" ? m.codigo : null,
        name: m.nome ?? "Movimentação",
        occurredAt: m.dataHora ?? new Date().toISOString(),
        complementos: m.complementosTabelados
          ?.map((c) => c.descricao || c.nome)
          .filter((x): x is string => Boolean(x)),
      }))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    return {
      found: true,
      source: "DATAJUD_LIVE",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      proceduralClass: source.classe?.nome,
      courtUnit: source.orgaoJulgador?.nome,
      filingDate: source.dataAjuizamento,
      subjects: source.assuntos?.map((a) => a.nome).filter((x): x is string => Boolean(x)),
      movements,
      notice: `Consulta pública DataJud (${parsed.court.acronym}) concluída em modo somente leitura.`,
    };
  } catch (err) {
    return {
      found: false,
      source: "DATAJUD_UNAVAILABLE",
      cnjNumber: parsed.formatted,
      court: parsed.court,
      movements: [],
      notice: `Não foi possível conectar ao DataJud (${parsed.court.acronym}): ${
        err instanceof Error ? err.message : "erro de rede"
      }`,
    };
  }
}
