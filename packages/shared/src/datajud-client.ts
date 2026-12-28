import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import {
  BRAZILIAN_COURTS_CATALOG,
  findCourtByAcronym,
  type BrazilianCourt,
} from "./courts-catalog.js";
import { resolveCourtPortalAccess } from "./court-portals.js";
import type { CountingRegime, JudicialSystem } from "./enums.js";

/**
 * Integração Oficial com a API Pública do DataJud (CNJ — Portaria nº 160/2020)
 * Documentação oficial: https://datajud-wiki.cnj.jus.br/api-publica/acesso/
 *
 * - URL base: https://api-publica.datajud.cnj.jus.br/{datajudAlias}/_search
 * - Autenticação: Header `Authorization: APIKey <Chave Pública>`
 * - Paginação recomendada CNJ: `search_after` com `sort: [{ "@timestamp": { order: "asc" } }]`
 * - Modo estritamente somente leitura (READ_ONLY_SAFE_MODE = true)
 */
export const DATAJUD_WIKI_ACCESS_URL =
  "https://datajud-wiki.cnj.jus.br/api-publica/acesso/";

export const DATAJUD_API_BASE_URL = "https://api-publica.datajud.cnj.jus.br";

/**
 * Chave Pública Oficial vigente publicada pelo DPJ/CNJ em
 * https://datajud-wiki.cnj.jus.br/api-publica/acesso/
 * Pode ser sobrescrita via variável de ambiente DATAJUD_API_KEY ou pela interface.
 */
export const DATAJUD_OFFICIAL_PUBLIC_API_KEY =
  "TXpyMllLSUJIOW84aDU4bldtY2M6ZnQxaTN0WkxRcENaanQzWU9aRGw2dw==";

export function resolveDataJudApiKey(overrideKey?: string): string {
  const fromOverride = overrideKey?.trim();
  if (fromOverride) return fromOverride;
  if (typeof process !== "undefined" && process.env?.DATAJUD_API_KEY?.trim()) {
    return process.env.DATAJUD_API_KEY.trim();
  }
  return DATAJUD_OFFICIAL_PUBLIC_API_KEY;
}

export const dataJudSearchInputSchema = z.object({
  /** Sigla do tribunal (ex.: TJMG, TJSP, TRF1, TRT3, STJ) — obrigatório se não houver CNJ */
  courtAcronym: z.string().trim().max(20).optional(),
  /** Número CNJ (20 dígitos, com ou sem máscara) — auto-detecta o alias do tribunal */
  cnjNumber: z.string().trim().max(40).optional(),
  /** Código TPU da Classe Processual (ex.: 1116, 7) ou texto do nome */
  classQuery: z.string().trim().max(120).optional(),
  /** Código do Órgão Julgador ou texto do nome */
  courtUnitQuery: z.string().trim().max(120).optional(),
  /** Código TPU do Assunto ou texto do nome */
  subjectQuery: z.string().trim().max(120).optional(),
  /** Grau (ex.: G1, G2, JE, SUP) */
  grau: z.string().trim().max(16).optional(),
  /** Tamanho da página (1 a 100 — padrão 25) */
  size: z.number().int().min(1).max(100).default(25),
  /** Cursor oficial de paginação contínua do DataJud (`search_after`) */
  searchAfter: z.array(z.union([z.string(), z.number()])).optional(),
  /** Chave pública opcional customizada (caso o CNJ rotacione) */
  apiKeyOverride: z.string().trim().max(256).optional(),
});

export type DataJudSearchInput = z.input<typeof dataJudSearchInputSchema>;

export interface DataJudProcessItem {
  id: string;
  cnjNumber: string;
  checkDigitValid: boolean;
  courtAcronym: string;
  courtName: string;
  uf: string;
  system: JudicialSystem;
  countingRegime: CountingRegime;
  grau: string;
  courtUnit: string;
  courtUnitCode: number | null;
  proceduralClass: string;
  proceduralClassCode: number | null;
  subjects: string[];
  filingDate: string;
  updatedAt: string;
  format: string;
  secrecyLevel: number;
  movementsCount: number;
  latestMovement: {
    code: number | null;
    name: string;
    occurredAt: string;
  } | null;
  tokenA3LoginUrl: string;
  publicConsultationUrl: string;
  jusbrasilProcessUrl: string;
}

export interface DataJudSearchResponse {
  ok: boolean;
  status: "LIVE_OK" | "EMPTY" | "AUTH_ROTATED" | "UNAVAILABLE";
  httpStatus: number | null;
  endpoint: string;
  wikiUrl: string;
  court: Pick<BrazilianCourt, "acronym" | "name" | "uf" | "datajudAlias" | "primarySystem"> | null;
  totalHits: number;
  returnedCount: number;
  nextSearchAfter: Array<string | number> | null;
  latencyMs: number;
  items: DataJudProcessItem[];
  notice: string;
}

interface DataJudRawHit {
  _id?: string;
  sort?: Array<string | number>;
  _source?: {
    numeroProcesso?: string;
    classe?: { codigo?: number; nome?: string };
    sistema?: { codigo?: number; nome?: string };
    formato?: { codigo?: number; nome?: string };
    tribunal?: string;
    dataHoraUltimaAtualizacao?: string;
    grau?: string;
    dataAjuizamento?: string;
    nivelSigilo?: number;
    orgaoJulgador?: { codigo?: number; nome?: string };
    assuntos?: Array<{ codigo?: number; nome?: string }>;
    movimentos?: Array<{ codigo?: number; nome?: string; dataHora?: string }>;
  };
}

/**
 * Executa consulta oficial na API Pública do DataJud (CNJ) com suporte completo a:
 * - Auto-resolução dos 93 aliases (`api_publica_*`)
 * - Filtros por `numeroProcesso`, `classe`, `orgaoJulgador`, `assuntos` e `grau`
 * - Paginação contínua oficial via `search_after`
 */
export async function searchDataJudPublicApi(
  rawInput: DataJudSearchInput
): Promise<DataJudSearchResponse> {
  const input = dataJudSearchInputSchema.parse(rawInput);
  const started = Date.now();

  const parsedCnj = input.cnjNumber ? parseCnjNumber(input.cnjNumber) : null;
  const court =
    parsedCnj?.court ||
    (input.courtAcronym ? findCourtByAcronym(input.courtAcronym) ?? null : null) ||
    BRAZILIAN_COURTS_CATALOG.find((c) => c.acronym === "TJMG") ||
    null;

  if (!court) {
    return {
      ok: false,
      status: "UNAVAILABLE",
      httpStatus: null,
      endpoint: DATAJUD_API_BASE_URL,
      wikiUrl: DATAJUD_WIKI_ACCESS_URL,
      court: null,
      totalHits: 0,
      returnedCount: 0,
      nextSearchAfter: null,
      latencyMs: Date.now() - started,
      items: [],
      notice: "Selecione um tribunal válido (93 órgãos CNJ) ou informe um número CNJ de 20 dígitos.",
    };
  }

  const endpoint = `${DATAJUD_API_BASE_URL}/${court.datajudAlias}/_search`;
  const apiKey = resolveDataJudApiKey(input.apiKeyOverride);

  const mustClauses: Array<Record<string, unknown>> = [];

  if (parsedCnj?.digitsOnly) {
    mustClauses.push({ match: { numeroProcesso: parsedCnj.digitsOnly } });
  } else if (input.cnjNumber && input.cnjNumber.replace(/\D/g, "").length >= 7) {
    mustClauses.push({ match: { numeroProcesso: input.cnjNumber.replace(/\D/g, "") } });
  }

  if (input.classQuery) {
    if (/^\d+$/.test(input.classQuery)) {
      mustClauses.push({ match: { "classe.codigo": Number(input.classQuery) } });
    } else {
      mustClauses.push({ match: { "classe.nome": input.classQuery } });
    }
  }

  if (input.courtUnitQuery) {
    if (/^\d+$/.test(input.courtUnitQuery)) {
      mustClauses.push({ match: { "orgaoJulgador.codigo": Number(input.courtUnitQuery) } });
    } else {
      mustClauses.push({ match: { "orgaoJulgador.nome": input.courtUnitQuery } });
    }
  }

  if (input.subjectQuery) {
    if (/^\d+$/.test(input.subjectQuery)) {
      mustClauses.push({ match: { "assuntos.codigo": Number(input.subjectQuery) } });
    } else {
      mustClauses.push({ match: { "assuntos.nome": input.subjectQuery } });
    }
  }

  if (input.grau) {
    mustClauses.push({ match: { grau: input.grau.toUpperCase() } });
  }

  const body: Record<string, unknown> = {
    size: input.size,
    query: mustClauses.length > 0 ? { bool: { must: mustClauses } } : { match_all: {} },
    sort: [{ "@timestamp": { order: "asc" } }],
  };

  if (input.searchAfter && input.searchAfter.length > 0) {
    body.search_after = input.searchAfter;
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: "AUTH_ROTATED",
        httpStatus: res.status,
        endpoint,
        wikiUrl: DATAJUD_WIKI_ACCESS_URL,
        court: {
          acronym: court.acronym,
          name: court.name,
          uf: court.uf,
          datajudAlias: court.datajudAlias,
          primarySystem: court.primarySystem,
        },
        totalHits: 0,
        returnedCount: 0,
        nextSearchAfter: null,
        latencyMs: Date.now() - started,
        items: [],
        notice: `API DataJud CNJ retornou HTTP ${res.status}. O CNJ pode ter rotacionado a Chave Pública em ${DATAJUD_WIKI_ACCESS_URL}. Informe a chave atualizada no campo abaixo.`,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: "UNAVAILABLE",
        httpStatus: res.status,
        endpoint,
        wikiUrl: DATAJUD_WIKI_ACCESS_URL,
        court: {
          acronym: court.acronym,
          name: court.name,
          uf: court.uf,
          datajudAlias: court.datajudAlias,
          primarySystem: court.primarySystem,
        },
        totalHits: 0,
        returnedCount: 0,
        nextSearchAfter: null,
        latencyMs: Date.now() - started,
        items: [],
        notice: `Endpoint DataJud (${court.datajudAlias}) retornou HTTP ${res.status}.`,
      };
    }

    const payload = (await res.json()) as {
      hits?: {
        total?: number | { value?: number };
        hits?: DataJudRawHit[];
      };
    };

    const rawHits = Array.isArray(payload.hits?.hits) ? payload.hits.hits : [];
    const totalRaw = payload.hits?.total;
    const totalHits =
      typeof totalRaw === "number"
        ? totalRaw
        : typeof totalRaw?.value === "number"
          ? totalRaw.value
          : rawHits.length;

    const items: DataJudProcessItem[] = [];
    for (const h of rawHits) {
      const src = h._source;
      if (!src?.numeroProcesso) continue;
      const parsed = parseCnjNumber(src.numeroProcesso);
      const formattedCnj = parsed?.formatted || src.numeroProcesso;
      const portal = resolveCourtPortalAccess({
        cnjNumber: formattedCnj,
        courtAcronym: court.acronym,
        system: court.primarySystem,
        proceduralClass: src.classe?.nome,
      });

      const movs = (src.movimentos ?? [])
        .slice()
        .sort((a, b) => (b.dataHora ?? "").localeCompare(a.dataHora ?? ""));
      const latest = movs[0]
        ? {
            code: typeof movs[0].codigo === "number" ? movs[0].codigo : null,
            name: movs[0].nome || "Movimentação",
            occurredAt: movs[0].dataHora || "",
          }
        : null;

      items.push({
        id: h._id || `dj-${formattedCnj}`,
        cnjNumber: formattedCnj,
        checkDigitValid: parsed?.checkDigitValid ?? false,
        courtAcronym: court.acronym,
        courtName: court.name,
        uf: court.uf,
        system: court.primarySystem,
        countingRegime: court.defaultCountingRegime,
        grau: src.grau || "G1",
        courtUnit: src.orgaoJulgador?.nome || `Órgão Julgador — ${court.acronym}`,
        courtUnitCode:
          typeof src.orgaoJulgador?.codigo === "number" ? src.orgaoJulgador.codigo : null,
        proceduralClass: src.classe?.nome || "Processo Judicial",
        proceduralClassCode:
          typeof src.classe?.codigo === "number" ? src.classe.codigo : null,
        subjects: (src.assuntos ?? [])
          .map((a) => a.nome)
          .filter((v): v is string => Boolean(v)),
        filingDate: src.dataAjuizamento?.slice(0, 10) || "",
        updatedAt: src.dataHoraUltimaAtualizacao || latest?.occurredAt || "",
        format: src.formato?.nome || "Eletrônico",
        secrecyLevel: typeof src.nivelSigilo === "number" ? src.nivelSigilo : 0,
        movementsCount: movs.length,
        latestMovement: latest,
        tokenA3LoginUrl: portal.tokenA3LoginUrl,
        publicConsultationUrl: portal.publicConsultationUrl,
        jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
      });
    }

    const lastSort = rawHits.length > 0 ? rawHits[rawHits.length - 1]?.sort ?? null : null;

    return {
      ok: true,
      status: items.length > 0 ? "LIVE_OK" : "EMPTY",
      httpStatus: res.status,
      endpoint,
      wikiUrl: DATAJUD_WIKI_ACCESS_URL,
      court: {
        acronym: court.acronym,
        name: court.name,
        uf: court.uf,
        datajudAlias: court.datajudAlias,
        primarySystem: court.primarySystem,
      },
      totalHits,
      returnedCount: items.length,
      nextSearchAfter:
        items.length >= input.size && Array.isArray(lastSort) && lastSort.length > 0
          ? lastSort
          : null,
      latencyMs: Date.now() - started,
      items,
      notice:
        items.length > 0
          ? `API Pública DataJud (${court.acronym}) retornou ${items.length} processo(s) de ${totalHits.toLocaleString("pt-BR")} registro(s) públicos.`
          : `Nenhum processo público encontrado no DataJud (${court.acronym}) para os filtros informados (processos em segredo de justiça exigem Token A3).`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "UNAVAILABLE",
      httpStatus: null,
      endpoint,
      wikiUrl: DATAJUD_WIKI_ACCESS_URL,
      court: {
        acronym: court.acronym,
        name: court.name,
        uf: court.uf,
        datajudAlias: court.datajudAlias,
        primarySystem: court.primarySystem,
      },
      totalHits: 0,
      returnedCount: 0,
      nextSearchAfter: null,
      latencyMs: Date.now() - started,
      items: [],
      notice: `Timeout ou indisponibilidade ao consultar ${endpoint}: ${
        err instanceof Error ? err.message : "erro de rede"
      }`,
    };
  }
}
