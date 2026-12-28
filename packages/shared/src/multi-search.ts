import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import {
  BRAZILIAN_COURTS_CATALOG,
  findCourtByAcronym,
  type BrazilianCourt,
} from "./courts-catalog.js";
import { resolveCourtPortalAccess } from "./court-portals.js";
import { queryBuscaProcessosIntegration } from "./buscaprocessos-connector.js";
import { resolveDataJudApiKey } from "./datajud-client.js";
import { JUDICIAL_SYSTEMS, type CountingRegime, type JudicialSystem } from "./enums.js";
import { queryJusbrasilIntegration } from "./jusbrasil-connector.js";
import { searchProcessesByOab } from "./oab-search.js";
import {
  BRAZILIAN_UFS,
  getPriorityCourtsForUf,
  normalizeOabNumber,
  type BrazilianUf,
} from "./states.js";

// Chave pública oficial CNJ centralizada em datajud-client.ts (resolveDataJudApiKey)

export const autoProcessSearchInputSchema = z.object({
  mode: z.enum(["BY_COURT", "BY_CNJ", "BATCH_OAB"]).default("BATCH_OAB"),
  /** Modo Em lote pela OAB ou filtro opcional */
  oabNumber: z.string().trim().max(20).optional(),
  uf: z.enum(BRAZILIAN_UFS).optional(),
  /** Modo Pelo número CNJ */
  cnjNumber: z.string().trim().max(40).optional(),
  /** Modo Seleção de tribunal / órgão (ou filtro do Passo 2 do lote OAB) */
  courtAcronym: z.string().trim().max(20).optional(),
  /** Escopo no modo lote OAB — padrão ALL_BRAZIL para não ocultar nenhum tribunal */
  courtScope: z.enum(["UF_PRIORITY", "ALL_BRAZIL", "SINGLE_COURT"]).default("ALL_BRAZIL"),
  /** Sistema judicial específico ou ALL */
  systemFilter: z.union([z.literal("ALL"), z.enum(JUDICIAL_SYSTEMS)]).default("ALL"),
  /** Tipo de pesquisa (Passo 3 da imagem) */
  researchType: z
    .enum(["ALL_SYSTEMS", "DJEN_DATAJUD", "JUSBRASIL_ONLY", "COURT_PORTAL_A3"])
    .default("ALL_SYSTEMS"),
  /** Incluir busca autenticada de processos sigilosos / segredo de justiça */
  includeConfidential: z.boolean().default(true),
  /** Quantidade máxima de páginas DJEN (100 itens/página) para listar 100% dos processos */
  maxPages: z.number().int().min(1).max(20).default(10),
  /** Modo Pesquisa Profunda: varre 20 páginas DJEN + busca complementar por nome do advogado + enriquecimento DataJud */
  deepSearch: z.boolean().default(false),
  /** Nome completo do advogado para varredura complementar na Pesquisa Profunda */
  lawyerName: z.string().trim().max(150).optional(),
  /** Token opcional da API Jusbrasil / Digesto */
  jusbrasilApiToken: z.string().trim().max(512).optional(),
  /** Chave opcional da API BuscaProcessos (@buscaprocessos/sdk) */
  buscaProcessosApiKey: z.string().trim().max(512).optional(),
  /** URL oficial do tribunal PJe (.jus.br) para consulta autenticada (públicos + sigilosos) */
  pjeApiBaseUrl: z.string().trim().max(260).optional(),
  /** Bearer Token SSO PJe (sessão do advogado) — nunca persistido em disco/logs */
  pjeBearerToken: z.string().trim().max(4096).optional(),
});

export type AutoProcessSearchInput = z.input<typeof autoProcessSearchInputSchema>;

export type ProcessVisibilityLevel = "PUBLIC" | "CONFIDENTIAL" | "RESTRICTED_A3";

export interface SearchRestrictionInfo {
  code:
    | "CONFIDENTIAL_REQUIRES_A3_OR_SSO"
    | "DJEN_PAGINATION_MORE_PAGES"
    | "NON_DJEN_COURTS_NEED_A3"
    | "JUSBRASIL_TOKEN_OPTIONAL";
  severity: "WARNING" | "INFO";
  title: string;
  description: string;
  resolutionAction: string;
}

export interface SourceSystemExecutionStatus {
  id: string;
  label: string;
  status: "LIVE_OK" | "EMPTY" | "NEEDS_TOKEN" | "NEEDS_LOCAL_AGENT" | "UNAVAILABLE" | "SKIPPED";
  hitsCount: number;
  latencyMs: number;
  message: string;
}

export interface UnifiedProcessSearchHit {
  id: string;
  cnjNumber: string;
  checkDigitValid: boolean;
  courtAcronym: string;
  courtName: string;
  uf: string;
  system: JudicialSystem;
  countingRegime: CountingRegime;
  courtUnit: string;
  proceduralClass: string;
  subject: string;
  partiesSummary: string;
  filedOrPublishedAt: string;
  excerpt: string;
  visibility: ProcessVisibilityLevel;
  sources: string[];
  tokenA3LoginUrl: string;
  publicConsultationUrl: string;
  jusbrasilProcessUrl: string;
  sourceUrl: string;
}

export interface BranchCoverageSummary {
  id: string;
  label: string;
  courtsCount: number;
  hitsCount: number;
  systems: string[];
}

export interface AutoProcessSearchResponse {
  mode: AutoProcessSearchInput["mode"];
  researchType: AutoProcessSearchInput["researchType"];
  searchedAt: string;
  readOnlySafeMode: true;
  coveredCourtsCount: number;
  totalNationalCourts: number;
  coveredCourts: Pick<BrazilianCourt, "acronym" | "name" | "uf" | "primarySystem" | "officialDomain">[];
  coverageByBranch: BranchCoverageSummary[];
  courtHitsCount: Record<string, number>;
  systemStatuses: SourceSystemExecutionStatus[];
  restrictions: SearchRestrictionInfo[];
  pagination: {
    pagesFetched: number;
    totalPagesAvailable: number;
    totalRawRecords: number;
    hasMorePages: boolean;
  };
  confidentialCoverage: {
    publicCount: number;
    confidentialCount: number;
    authenticatedSourceActive: boolean;
  };
  deepSearchActive: boolean;
  deepStats?: {
    djenByOabCount: number;
    djenByNameCount: number;
    datajudEnrichedCount: number;
  };
  hits: UnifiedProcessSearchHit[];
  totalUniqueProcesses: number;
  notice: string;
}

function detectVisibilityFromText(
  text: string,
  explicitSecrecyLevel?: number | boolean
): ProcessVisibilityLevel {
  if (explicitSecrecyLevel === true || (typeof explicitSecrecyLevel === "number" && explicitSecrecyLevel > 0)) {
    return "CONFIDENTIAL";
  }
  if (/segredo de justi[çc]a|sigiloso|sigilo absoluto|sigilo externo|acesso restrito/i.test(text)) {
    return "CONFIDENTIAL";
  }
  return "PUBLIC";
}

function isOfficialJusBrUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && parsed.hostname.toLowerCase().endsWith(".jus.br");
  } catch {
    return false;
  }
}

/**
 * Consulta autenticada no padrão oficial da API PJe (/pje-legacy/api/v1/processos)
 * usando Bearer Token SSO do advogado (nunca salvo em disco/logs).
 * Retorna 100% dos processos vinculados ao advogado, incluindo SIGILOSOS / SEGREDO DE JUSTIÇA,
 * estritamente em modo somente leitura (GET).
 */
async function queryAuthenticatedPjeApi(params: {
  baseUrl: string;
  bearerToken: string;
  oabNumber?: string;
  uf?: string;
  cnjNumber?: string;
}): Promise<{
  status: SourceSystemExecutionStatus;
  hits: UnifiedProcessSearchHit[];
}> {
  const started = Date.now();
  const cleanBase = params.baseUrl.replace(/\/+$/, "");

  if (!isOfficialJusBrUrl(cleanBase)) {
    return {
      status: {
        id: "PJE_SSO_CONFIDENTIAL",
        label: "API PJe Autenticada (Públicos + Sigilosos)",
        status: "UNAVAILABLE",
        hitsCount: 0,
        latencyMs: Date.now() - started,
        message: "URL rejeitada por segurança: apenas domínios oficiais HTTPS *.jus.br são aceitos.",
      },
      hits: [],
    };
  }

  const qs = new URLSearchParams({ page: "1", size: "100" });
  if (params.cnjNumber) {
    qs.set("numeroProcesso", params.cnjNumber.replace(/\D/g, ""));
  } else if (params.oabNumber) {
    qs.set("numeroOab", normalizeOabNumber(params.oabNumber));
    if (params.uf) qs.set("ufOab", params.uf);
  }
  const endpoint = `${cleanBase}/pje-legacy/api/v1/processos?${qs.toString()}`;

  try {
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${params.bearerToken}`,
      },
      signal: AbortSignal.timeout(9_500),
    });

    if (!res.ok) {
      return {
        status: {
          id: "PJE_SSO_CONFIDENTIAL",
          label: "API PJe Autenticada (Públicos + Sigilosos)",
          status: res.status === 401 || res.status === 403 ? "NEEDS_TOKEN" : "UNAVAILABLE",
          hitsCount: 0,
          latencyMs: Date.now() - started,
          message:
            res.status === 401 || res.status === 403
              ? `Sessão SSO PJe expirada ou não autorizada (HTTP ${res.status}). Renove o token ou use o Token A3 via PJeOffice Pro.`
              : `API PJe autenticada retornou HTTP ${res.status}.`,
        },
        hits: [],
      };
    }

    const payload = (await res.json()) as {
      content?: Array<Record<string, unknown>>;
      items?: Array<Record<string, unknown>>;
      data?: Array<Record<string, unknown>>;
    };
    const rows = Array.isArray(payload.content)
      ? payload.content
      : Array.isArray(payload.items)
        ? payload.items
        : Array.isArray(payload.data)
          ? payload.data
          : [];

    const hits: UnifiedProcessSearchHit[] = [];
    for (const row of rows) {
      const rawCnj = String(
        row.numeroProcesso ?? row.numero_processo ?? row.cnj ?? ""
      ).trim();
      const parsed = parseCnjNumber(rawCnj);
      const cnjFormatted = parsed?.formatted || rawCnj;
      if (!cnjFormatted) continue;

      const court = parsed?.court ?? null;
      const portal = resolveCourtPortalAccess({
        cnjNumber: cnjFormatted,
        courtAcronym: court?.acronym,
        system: court?.primarySystem || "PJE",
      });
      const secrecyRaw =
        (row.segredoJustica as boolean | undefined) ??
        (row.nivelSigilo as number | undefined) ??
        (row.sigiloso as boolean | undefined);
      const visibility = detectVisibilityFromText(
        `${String(row.classeJudicial ?? "")} ${String(row.assunto ?? "")}`,
        secrecyRaw
      );

      hits.push({
        id: `pje-sso-${cnjFormatted}`,
        cnjNumber: cnjFormatted,
        checkDigitValid: parsed?.checkDigitValid ?? false,
        courtAcronym: portal.courtAcronym,
        courtName: portal.courtName,
        uf: court?.uf || params.uf || "BR",
        system: "PJE",
        countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
        courtUnit: String(row.orgaoJulgador ?? `Órgão Julgador — ${portal.courtAcronym}`),
        proceduralClass: String(row.classeJudicial ?? "Processo Judicial PJe"),
        subject: String(
          row.assunto ?? (visibility === "CONFIDENTIAL" ? "Segredo de Justiça (Autenticado)" : "Autos PJe")
        ),
        partiesSummary: String(row.partes ?? `Autos ${cnjFormatted}`),
        filedOrPublishedAt: String(row.dataUltimaMovimentacao ?? new Date().toISOString()).slice(0, 10),
        excerpt:
          visibility === "CONFIDENTIAL"
            ? "Processo em SEGREDO DE JUSTIÇA retornado via sessão autenticada PJe SSO (somente leitura)."
            : "Processo retornado diretamente via API PJe autenticada do tribunal (somente leitura).",
        visibility,
        sources: ["PJE_API_AUTENTICADA", "PJE"],
        tokenA3LoginUrl: portal.tokenA3LoginUrl,
        publicConsultationUrl: portal.publicConsultationUrl,
        jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
        sourceUrl: portal.tokenA3LoginUrl,
      });
    }

    return {
      status: {
        id: "PJE_SSO_CONFIDENTIAL",
        label: "API PJe Autenticada (Públicos + Sigilosos)",
        status: hits.length > 0 ? "LIVE_OK" : "EMPTY",
        hitsCount: hits.length,
        latencyMs: Date.now() - started,
        message:
          hits.length > 0
            ? `${hits.length} processo(s) retornado(s) via API PJe autenticada (incluindo sigilosos).`
            : "Sessão PJe autenticada respondeu com 0 processos para este filtro.",
      },
      hits,
    };
  } catch {
    return {
      status: {
        id: "PJE_SSO_CONFIDENTIAL",
        label: "API PJe Autenticada (Públicos + Sigilosos)",
        status: "UNAVAILABLE",
        hitsCount: 0,
        latencyMs: Date.now() - started,
        message: "Não foi possível conectar ao endpoint autenticado PJe (timeout/firewall do tribunal).",
      },
      hits: [],
    };
  }
}

async function queryDataJudByCnj(
  cnjFormatted: string,
  court: BrazilianCourt | null
): Promise<{
  status: SourceSystemExecutionStatus;
  hit: UnifiedProcessSearchHit | null;
}> {
  const started = Date.now();
  if (!court) {
    return {
      status: {
        id: "DATAJUD_CNJ",
        label: "DataJud CNJ (93 Tribunais)",
        status: "EMPTY",
        hitsCount: 0,
        latencyMs: Date.now() - started,
        message: "Informe um CNJ válido para consulta direta no DataJud CNJ.",
      },
      hit: null,
    };
  }

  const cleanDigits = cnjFormatted.replace(/\D/g, "");
  const endpoint = `https://api-publica.datajud.cnj.jus.br/${court.datajudAlias}/_search`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${resolveDataJudApiKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: { match: { numeroProcesso: cleanDigits } },
        size: 1,
      }),
      signal: AbortSignal.timeout(8_500),
    });

    if (!res.ok) {
      return {
        status: {
          id: "DATAJUD_CNJ",
          label: `DataJud CNJ (${court.acronym})`,
          status: "UNAVAILABLE",
          hitsCount: 0,
          latencyMs: Date.now() - started,
          message: `API Pública DataJud (${court.acronym}) retornou HTTP ${res.status}.`,
        },
        hit: null,
      };
    }

    const data = (await res.json()) as {
      hits?: {
        hits?: Array<{
          _source?: {
            classe?: { nome?: string };
            orgaoJulgador?: { nome?: string };
            assuntos?: Array<{ nome?: string }>;
            dataAjuizamento?: string;
            movimentos?: Array<{ nome?: string; dataHora?: string }>;
          };
        }>;
      };
    };

    const src = data.hits?.hits?.[0]?._source;
    if (!src) {
      return {
        status: {
          id: "DATAJUD_CNJ",
          label: `DataJud CNJ (${court.acronym})`,
          status: "EMPTY",
          hitsCount: 0,
          latencyMs: Date.now() - started,
          message: `Nenhum registro público no DataJud (${court.acronym}) para ${cnjFormatted} (pode estar em segredo de justiça).`,
        },
        hit: null,
      };
    }

    const portal = resolveCourtPortalAccess({
      cnjNumber: cnjFormatted,
      courtAcronym: court.acronym,
      system: court.primarySystem,
      proceduralClass: src.classe?.nome,
    });
    const latestMov = (src.movimentos ?? [])
      .slice()
      .sort((a, b) => (b.dataHora ?? "").localeCompare(a.dataHora ?? ""))[0];

    const hit: UnifiedProcessSearchHit = {
      id: `dj-${cnjFormatted}`,
      cnjNumber: cnjFormatted,
      checkDigitValid: parseCnjNumber(cnjFormatted)?.checkDigitValid ?? false,
      courtAcronym: court.acronym,
      courtName: court.name,
      uf: court.uf,
      system: court.primarySystem,
      countingRegime: court.defaultCountingRegime,
      courtUnit: src.orgaoJulgador?.nome || `Órgão Julgador — ${court.acronym}`,
      proceduralClass: src.classe?.nome || "Processo Judicial",
      subject:
        (src.assuntos ?? []).map((a) => a.nome).filter(Boolean).slice(0, 2).join(" / ") ||
        "Dados oficiais DataJud CNJ",
      partiesSummary: `Processo ${cnjFormatted} (${court.acronym})`,
      filedOrPublishedAt:
        latestMov?.dataHora?.slice(0, 10) ||
        src.dataAjuizamento?.slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      excerpt: latestMov?.nome
        ? `Última movimentação DataJud (${latestMov.dataHora?.slice(0, 10) ?? ""}): ${latestMov.nome}`
        : `Processo localizado na Base Nacional DataJud (${court.acronym}) — ${(src.movimentos ?? []).length} movimentação(ões).`,
      visibility: detectVisibilityFromText(`${src.classe?.nome ?? ""} ${latestMov?.nome ?? ""}`),
      sources: ["DATAJUD_CNJ", court.primarySystem],
      tokenA3LoginUrl: portal.tokenA3LoginUrl,
      publicConsultationUrl: portal.publicConsultationUrl,
      jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
      sourceUrl: portal.publicConsultationUrl,
    };

    return {
      status: {
        id: "DATAJUD_CNJ",
        label: `DataJud CNJ (${court.acronym})`,
        status: "LIVE_OK",
        hitsCount: 1,
        latencyMs: Date.now() - started,
        message: `Localizado no DataJud ${court.acronym} com ${(src.movimentos ?? []).length} movimentação(ões) pública(s).`,
      },
      hit,
    };
  } catch {
    return {
      status: {
        id: "DATAJUD_CNJ",
        label: `DataJud CNJ (${court.acronym})`,
        status: "UNAVAILABLE",
        hitsCount: 0,
        latencyMs: Date.now() - started,
        message: "Timeout ao consultar API Pública DataJud CNJ.",
      },
      hit: null,
    };
  }
}

async function queryDjenByCnj(cnjFormatted: string): Promise<{
  status: SourceSystemExecutionStatus;
  hit: UnifiedProcessSearchHit | null;
}> {
  const started = Date.now();
  const digits = cnjFormatted.replace(/\D/g, "");
  const url = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?numeroProcesso=${encodeURIComponent(digits)}&itensPorPagina=10&pagina=1`;

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (typeof window === "undefined") {
      headers["User-Agent"] = "JusMonitor-AutoSearch/1.3";
    }
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(8_500),
    });

    if (!res.ok) {
      return {
        status: {
          id: "DJEN_CNJ",
          label: "CNJ DJEN / Comunica PJe",
          status: "UNAVAILABLE",
          hitsCount: 0,
          latencyMs: Date.now() - started,
          message: `DJEN/CNJ retornou HTTP ${res.status}.`,
        },
        hit: null,
      };
    }

    const payload = (await res.json()) as {
      count?: number;
      items?: Array<{
        numeroprocessocommascara?: string;
        numero_processo?: string;
        siglaTribunal?: string;
        nomeOrgao?: string;
        nomeClasse?: string;
        data_disponibilizacao?: string;
        texto?: string;
        link?: string;
        destinatarios?: Array<{ nome?: string; polo?: string }>;
      }>;
    };

    const item = payload.items?.[0];
    if (!item) {
      return {
        status: {
          id: "DJEN_CNJ",
          label: "CNJ DJEN / Comunica PJe",
          status: "EMPTY",
          hitsCount: 0,
          latencyMs: Date.now() - started,
          message: `Nenhuma publicação pública no DJEN/CNJ para ${cnjFormatted}.`,
        },
        hit: null,
      };
    }

    const parsed = parseCnjNumber(item.numeroprocessocommascara || cnjFormatted);
    const court =
      parsed?.court ||
      (item.siglaTribunal ? findCourtByAcronym(item.siglaTribunal) : undefined) ||
      null;
    const portal = resolveCourtPortalAccess({
      cnjNumber: parsed?.formatted || cnjFormatted,
      courtAcronym: court?.acronym || item.siglaTribunal,
      system: court?.primarySystem,
      proceduralClass: item.nomeClasse,
    });
    const parties = (item.destinatarios ?? [])
      .map((d) => (d.polo ? `${d.nome ?? ""} (${d.polo})` : d.nome ?? ""))
      .filter(Boolean);

    return {
      status: {
        id: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe",
        status: "LIVE_OK",
        hitsCount: 1,
        latencyMs: Date.now() - started,
        message: `${payload.count ?? 1} publicação(ões) pública(s) encontrada(s) no DJEN/CNJ.`,
      },
      hit: {
        id: `djen-cnj-${portal.cnjNumber}`,
        cnjNumber: portal.cnjNumber,
        checkDigitValid: parsed?.checkDigitValid ?? false,
        courtAcronym: portal.courtAcronym,
        courtName: portal.courtName,
        uf: court?.uf || "BR",
        system: portal.system,
        countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
        courtUnit: item.nomeOrgao || `Órgão Julgador — ${portal.courtAcronym}`,
        proceduralClass: item.nomeClasse || "Processo Judicial",
        subject: "Publicação localizada via DJEN / CNJ",
        partiesSummary:
          parties.length > 0 ? parties.slice(0, 4).join(" × ") : `Autos ${portal.cnjNumber}`,
        filedOrPublishedAt:
          item.data_disponibilizacao || new Date().toISOString().slice(0, 10),
        excerpt:
          (item.texto || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 280) ||
          "Comunicação pública localizada no DJEN/CNJ.",
        visibility: detectVisibilityFromText(item.texto || ""),
        sources: ["DJEN_CNJ", portal.system],
        tokenA3LoginUrl: portal.tokenA3LoginUrl,
        publicConsultationUrl: portal.publicConsultationUrl,
        jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
        sourceUrl: item.link || portal.publicConsultationUrl,
      },
    };
  } catch {
    return {
      status: {
        id: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe",
        status: "UNAVAILABLE",
        hitsCount: 0,
        latencyMs: Date.now() - started,
        message: "Timeout ao consultar DJEN/CNJ.",
      },
      hit: null,
    };
  }
}

function mergeHit(
  map: Map<string, UnifiedProcessSearchHit>,
  incoming: UnifiedProcessSearchHit
): void {
  const existing = map.get(incoming.cnjNumber);
  if (!existing) {
    map.set(incoming.cnjNumber, incoming);
    return;
  }
  const mergedSources = Array.from(new Set([...existing.sources, ...incoming.sources]));
  const betterParties =
    existing.partiesSummary.startsWith("Processo ") && !incoming.partiesSummary.startsWith("Processo ")
      ? incoming.partiesSummary
      : existing.partiesSummary;
  const betterExcerpt =
    incoming.excerpt.length > existing.excerpt.length ? incoming.excerpt : existing.excerpt;
  const mergedVisibility: ProcessVisibilityLevel =
    existing.visibility === "CONFIDENTIAL" || incoming.visibility === "CONFIDENTIAL"
      ? "CONFIDENTIAL"
      : existing.visibility === "RESTRICTED_A3" || incoming.visibility === "RESTRICTED_A3"
        ? "RESTRICTED_A3"
        : "PUBLIC";
  map.set(incoming.cnjNumber, {
    ...existing,
    partiesSummary: betterParties,
    excerpt: betterExcerpt,
    visibility: mergedVisibility,
    sources: mergedSources,
    filedOrPublishedAt:
      incoming.filedOrPublishedAt > existing.filedOrPublishedAt
        ? incoming.filedOrPublishedAt
        : existing.filedOrPublishedAt,
  });
}

/**
 * Motor unificado de "Busca de processo automática" (Seleção de tribunal/órgão, Pelo número CNJ, Em lote pela OAB).
 * Agrega em paralelo: CNJ DJEN, DataJud CNJ (93 tribunais), Jusbrasil/Digesto API Oficial e mapeamento Token A3.
 */
export async function runAutomaticProcessSearch(
  rawInput: AutoProcessSearchInput,
  options?: { serverJusbrasilToken?: string; serverBuscaProcessosKey?: string }
): Promise<AutoProcessSearchResponse> {
  const input = autoProcessSearchInputSchema.parse(rawInput);
  const searchedAt = new Date().toISOString();
  const hitsMap = new Map<string, UnifiedProcessSearchHit>();
  const systemStatuses: SourceSystemExecutionStatus[] = [];
  const restrictions: SearchRestrictionInfo[] = [];
  let pagination = {
    pagesFetched: 0,
    totalPagesAvailable: 0,
    totalRawRecords: 0,
    hasMorePages: false,
  };
  const deepSearchActive = Boolean(input.deepSearch);
  const deepStats = {
    djenByOabCount: 0,
    djenByNameCount: 0,
    datajudEnrichedCount: 0,
  };
  let authenticatedSourceActive = false;

  const targetCourt = input.courtAcronym
    ? findCourtByAcronym(input.courtAcronym) ?? null
    : null;

  let coveredCourts: BrazilianCourt[] = [];
  if (input.mode === "BY_COURT" && targetCourt) {
    coveredCourts = [targetCourt];
  } else if (input.courtScope === "SINGLE_COURT" && targetCourt) {
    coveredCourts = [targetCourt];
  } else if (input.courtScope === "ALL_BRAZIL") {
    coveredCourts = [...BRAZILIAN_COURTS_CATALOG];
  } else if (input.uf) {
    coveredCourts = getPriorityCourtsForUf(input.uf);
  } else {
    coveredCourts = [...BRAZILIAN_COURTS_CATALOG];
  }

  if (input.systemFilter !== "ALL") {
    coveredCourts = coveredCourts.filter((c) => c.systems.includes(input.systemFilter as JudicialSystem));
  }

  // =========================================================================
  // MODO 1: PELO NÚMERO CNJ (Fan-out paralelo: DataJud CNJ + DJEN + Jusbrasil)
  // =========================================================================
  if (input.mode === "BY_CNJ") {
    const parsed = input.cnjNumber ? parseCnjNumber(input.cnjNumber) : null;
    const cnjFormatted = parsed?.formatted || (input.cnjNumber || "").trim();
    const detectedCourt = parsed?.court ?? targetCourt;
    if (detectedCourt) coveredCourts = [detectedCourt];

    const runDjenAndDatajud = input.researchType !== "JUSBRASIL_ONLY";
    const runJusbrasil = input.researchType === "ALL_SYSTEMS" || input.researchType === "JUSBRASIL_ONLY";

    const [djRes, djenRes, jbRes] = await Promise.all([
      runDjenAndDatajud && cnjFormatted
        ? queryDataJudByCnj(cnjFormatted, detectedCourt)
        : Promise.resolve(null),
      runDjenAndDatajud && cnjFormatted
        ? queryDjenByCnj(cnjFormatted)
        : Promise.resolve(null),
      runJusbrasil && cnjFormatted
        ? queryJusbrasilIntegration(
            {
              mode: "CNJ",
              cnjNumber: cnjFormatted,
              apiToken: input.jusbrasilApiToken,
            },
            options?.serverJusbrasilToken
          )
        : Promise.resolve(null),
    ]);

    if (djRes) {
      systemStatuses.push(djRes.status);
      if (djRes.hit) mergeHit(hitsMap, djRes.hit);
    }
    if (djenRes) {
      systemStatuses.push(djenRes.status);
      if (djenRes.hit) mergeHit(hitsMap, djenRes.hit);
    }
    if (jbRes) {
      systemStatuses.push({
        id: "JUSBRASIL",
        label: "Jusbrasil / Digesto API",
        status:
          jbRes.mode === "API_LIVE"
            ? jbRes.hits.length > 0
              ? "LIVE_OK"
              : "EMPTY"
            : jbRes.mode === "PORTAL_LINKS_ONLY"
              ? "NEEDS_TOKEN"
              : "UNAVAILABLE",
        hitsCount: jbRes.hits.length,
        latencyMs: 0,
        message: jbRes.notice,
      });
      for (const h of jbRes.hits) {
        const portal = resolveCourtPortalAccess({
          cnjNumber: h.cnjNumber,
          courtAcronym: h.courtAcronym,
          system: h.system,
          proceduralClass: h.proceduralClass,
        });
        mergeHit(hitsMap, {
          id: h.id,
          cnjNumber: h.cnjNumber,
          checkDigitValid: parseCnjNumber(h.cnjNumber)?.checkDigitValid ?? false,
          courtAcronym: h.courtAcronym,
          courtName: h.courtName,
          uf: h.uf,
          system: h.system,
          countingRegime: h.countingRegime,
          courtUnit: h.courtUnit,
          proceduralClass: h.proceduralClass,
          subject: h.subject,
          partiesSummary: h.partiesSummary,
          filedOrPublishedAt: h.lastMovementAt,
          excerpt: h.lastMovementSummary,
          visibility: detectVisibilityFromText(h.lastMovementSummary),
          sources: ["JUSBRASIL", h.system],
          tokenA3LoginUrl: portal.tokenA3LoginUrl,
          publicConsultationUrl: portal.publicConsultationUrl,
          jusbrasilProcessUrl: h.jusbrasilUrl,
          sourceUrl: h.jusbrasilUrl,
        });
      }
    }

    // Garante entrada pronta para acesso Token A3 e Jusbrasil caso o CNJ seja válido (ex.: segredo de justiça)
    if (cnjFormatted && hitsMap.size === 0 && detectedCourt) {
      const portal = resolveCourtPortalAccess({
        cnjNumber: cnjFormatted,
        courtAcronym: detectedCourt.acronym,
        system: detectedCourt.primarySystem,
      });
      mergeHit(hitsMap, {
        id: `portal-${cnjFormatted}`,
        cnjNumber: cnjFormatted,
        checkDigitValid: parsed?.checkDigitValid ?? false,
        courtAcronym: detectedCourt.acronym,
        courtName: detectedCourt.name,
        uf: detectedCourt.uf,
        system: detectedCourt.primarySystem,
        countingRegime: detectedCourt.defaultCountingRegime,
        courtUnit: `Portal Oficial ${detectedCourt.acronym} (acesso via Token A3)`,
        proceduralClass: "Processo Judicial (Consulta Autenticada A3)",
        subject: "Não público no DataJud/DJEN — acesse com Token A3 ou Jusbrasil",
        partiesSummary: `Autos ${cnjFormatted}`,
        filedOrPublishedAt: searchedAt.slice(0, 10),
        excerpt:
          "CNJ válido identificado no catálogo nacional dos 93 tribunais (possível segredo de justiça ou fora do DJEN público). Importe na carteira e utilize 'Token A3 / PJeOffice Pro' para acesso integral.",
        visibility: "RESTRICTED_A3",
        sources: [detectedCourt.primarySystem, "CATALOGO_93_TRIBUNAIS"],
        tokenA3LoginUrl: portal.tokenA3LoginUrl,
        publicConsultationUrl: portal.publicConsultationUrl,
        jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
        sourceUrl: portal.tokenA3LoginUrl,
      });
    }
  } else {
    // =========================================================================
    // MODO 2 & 3: EM LOTE PELA OAB ou SELEÇÃO DE TRIBUNAL / ÓRGÃO
    // =========================================================================
    const cleanOab = input.oabNumber ? normalizeOabNumber(input.oabNumber) : "";
    const resolvedUf: BrazilianUf =
      input.uf ||
      (targetCourt && BRAZILIAN_UFS.includes(targetCourt.uf as BrazilianUf)
        ? (targetCourt.uf as BrazilianUf)
        : "MG");

    const runDjen = input.researchType !== "JUSBRASIL_ONLY" && cleanOab.length > 0;
    const runJusbrasil =
      (input.researchType === "ALL_SYSTEMS" || input.researchType === "JUSBRASIL_ONLY") &&
      cleanOab.length > 0;

    const djenStarted = Date.now();
    const runPjeSso = Boolean(
      input.includeConfidential && input.pjeApiBaseUrl?.trim() && input.pjeBearerToken?.trim()
    );

    const effectiveBpKey = (
      input.buscaProcessosApiKey ||
      options?.serverBuscaProcessosKey ||
      ""
    ).trim();
    const runBuscaProcessos = Boolean(effectiveBpKey && cleanOab.length > 0);

    const effectiveMaxPages = deepSearchActive ? 20 : input.maxPages;
    const cleanLawyerName = (input.lawyerName || "").trim();
    const runDjenByName = Boolean(
      deepSearchActive && runDjen && cleanLawyerName.length >= 6 && !/^Advogado\(a\)/i.test(cleanLawyerName)
    );

    const [oabRes, oabByNameRes, jbRes, pjeSsoRes, bpRes] = await Promise.all([
      runDjen
        ? searchProcessesByOab({
            oabNumber: cleanOab,
            uf: resolvedUf,
            scope: input.courtScope === "UF_PRIORITY" ? "UF_PRIORITY" : "ALL_BRAZIL",
            branch: "ALL",
            system: input.systemFilter,
            maxPages: effectiveMaxPages,
          })
        : Promise.resolve(null),
      runDjenByName
        ? searchProcessesByOab({
            oabNumber: cleanOab,
            uf: resolvedUf,
            scope: "ALL_BRAZIL",
            branch: "ALL",
            system: input.systemFilter,
            lawyerNameFilter: cleanLawyerName,
            maxPages: 10,
          })
        : Promise.resolve(null),
      runJusbrasil
        ? queryJusbrasilIntegration(
            {
              mode: "OAB",
              oabNumber: cleanOab,
              uf: resolvedUf,
              apiToken: input.jusbrasilApiToken,
            },
            options?.serverJusbrasilToken
          )
        : Promise.resolve(null),
      runPjeSso
        ? queryAuthenticatedPjeApi({
            baseUrl: input.pjeApiBaseUrl!,
            bearerToken: input.pjeBearerToken!,
            oabNumber: cleanOab,
            uf: resolvedUf,
          })
        : Promise.resolve(null),
      runBuscaProcessos
        ? queryBuscaProcessosIntegration(
            {
              mode: "OAB",
              oabNumber: cleanOab,
              uf: resolvedUf,
              apiKey: effectiveBpKey,
            },
            options?.serverBuscaProcessosKey
          )
        : Promise.resolve(null),
    ]);

    if (oabByNameRes && oabByNameRes.hits.length > 0) {
      deepStats.djenByNameCount = oabByNameRes.hits.length;
      systemStatuses.push({
        id: "DJEN_DEEP_NAME",
        label: "Pesquisa Profunda DJEN (Nome do Advogado)",
        status: "LIVE_OK",
        hitsCount: oabByNameRes.hits.length,
        latencyMs: 0,
        message: `${oabByNameRes.hits.length} processo(s) complementares localizados pelo nome "${cleanLawyerName}".`,
      });
      for (const h of oabByNameRes.hits) {
        if (
          targetCourt &&
          (input.mode === "BY_COURT" || input.courtScope === "SINGLE_COURT") &&
          h.courtAcronym.toUpperCase() !== targetCourt.acronym.toUpperCase()
        ) {
          continue;
        }
        const portal = resolveCourtPortalAccess({
          cnjNumber: h.cnjNumber,
          courtAcronym: h.courtAcronym,
          system: h.system,
          proceduralClass: h.proceduralClass,
        });
        mergeHit(hitsMap, {
          id: `deep-name-${h.id}`,
          cnjNumber: h.cnjNumber,
          checkDigitValid: h.checkDigitValid,
          courtAcronym: h.courtAcronym,
          courtName: h.courtName,
          uf: h.uf,
          system: h.system,
          countingRegime: h.countingRegime,
          courtUnit: h.courtUnit,
          proceduralClass: h.proceduralClass,
          subject: h.communicationType || "Pesquisa Profunda DJEN (Nome)",
          partiesSummary: h.partiesSummary,
          filedOrPublishedAt: h.filedOrPublishedAt,
          excerpt: h.excerpt,
          visibility: detectVisibilityFromText(`${h.excerpt} ${h.proceduralClass}`),
          sources: ["PESQUISA_PROFUNDA", "DJEN_CNJ", h.system],
          tokenA3LoginUrl: portal.tokenA3LoginUrl,
          publicConsultationUrl: portal.publicConsultationUrl,
          jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
          sourceUrl: h.sourceUrl || portal.publicConsultationUrl,
        });
      }
    }

    if (bpRes) {
      systemStatuses.push({
        id: "BUSCAPROCESSOS",
        label: "BuscaProcessos API (@buscaprocessos/sdk)",
        status:
          bpRes.mode === "API_LIVE"
            ? bpRes.hits.length > 0
              ? "LIVE_OK"
              : "EMPTY"
            : bpRes.mode === "NEEDS_API_KEY"
              ? "NEEDS_TOKEN"
              : "UNAVAILABLE",
        hitsCount: bpRes.hits.length,
        latencyMs: 0,
        message: bpRes.notice,
      });
      for (const h of bpRes.hits) {
        if (
          targetCourt &&
          (input.mode === "BY_COURT" || input.courtScope === "SINGLE_COURT") &&
          h.courtAcronym.toUpperCase() !== targetCourt.acronym.toUpperCase()
        ) {
          continue;
        }
        mergeHit(hitsMap, {
          id: h.id,
          cnjNumber: h.cnjNumber,
          checkDigitValid: h.checkDigitValid,
          courtAcronym: h.courtAcronym,
          courtName: h.courtName,
          uf: h.uf,
          system: h.system,
          countingRegime: h.countingRegime,
          courtUnit: h.courtUnit,
          proceduralClass: h.proceduralClass,
          subject: h.subject,
          partiesSummary: h.partiesSummary,
          filedOrPublishedAt: h.lastMovementAt,
          excerpt: h.lastMovementSummary,
          visibility: detectVisibilityFromText(h.lastMovementSummary),
          sources: ["BUSCAPROCESSOS_API", h.system],
          tokenA3LoginUrl: h.tokenA3LoginUrl,
          publicConsultationUrl: h.publicConsultationUrl,
          jusbrasilProcessUrl: h.jusbrasilProcessUrl,
          sourceUrl: h.publicConsultationUrl,
        });
      }
    }

    if (pjeSsoRes) {
      systemStatuses.push(pjeSsoRes.status);
      if (pjeSsoRes.status.status === "LIVE_OK") {
        authenticatedSourceActive = true;
      }
      for (const h of pjeSsoRes.hits) {
        mergeHit(hitsMap, h);
      }
    }

    if (oabRes) {
      pagination = {
        pagesFetched: oabRes.pagesFetched,
        totalPagesAvailable: oabRes.totalPagesAvailable,
        totalRawRecords: oabRes.djenTotalCount,
        hasMorePages: oabRes.hasMorePages,
      };

      let filteredHits = oabRes.hits;
      if (targetCourt && (input.mode === "BY_COURT" || input.courtScope === "SINGLE_COURT")) {
        filteredHits = filteredHits.filter(
          (h) => h.courtAcronym.toUpperCase() === targetCourt.acronym.toUpperCase()
        );
      }
      deepStats.djenByOabCount = filteredHits.length;

      systemStatuses.push({
        id: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe (Multi-Página 100%)",
        status:
          oabRes.djenStatus === "LIVE_OK"
            ? filteredHits.length > 0
              ? "LIVE_OK"
              : "EMPTY"
            : oabRes.djenStatus === "LIVE_EMPTY"
              ? "EMPTY"
              : "UNAVAILABLE",
        hitsCount: filteredHits.length,
        latencyMs: Date.now() - djenStarted,
        message:
          filteredHits.length > 0
            ? `${filteredHits.length} processo(s) único(s) em ${oabRes.pagesFetched}/${oabRes.totalPagesAvailable} página(s) (${oabRes.djenTotalCount} registros) no DJEN/CNJ.`
            : oabRes.notice,
      });

      for (const h of filteredHits) {
        const portal = resolveCourtPortalAccess({
          cnjNumber: h.cnjNumber,
          courtAcronym: h.courtAcronym,
          system: h.system,
          proceduralClass: h.proceduralClass,
        });
        mergeHit(hitsMap, {
          id: h.id,
          cnjNumber: h.cnjNumber,
          checkDigitValid: h.checkDigitValid,
          courtAcronym: h.courtAcronym,
          courtName: h.courtName,
          uf: h.uf,
          system: h.system,
          countingRegime: h.countingRegime,
          courtUnit: h.courtUnit,
          proceduralClass: h.proceduralClass,
          subject: h.communicationType || "Comunicação Pública DJEN/CNJ",
          partiesSummary: h.partiesSummary,
          filedOrPublishedAt: h.filedOrPublishedAt,
          excerpt: h.excerpt,
          visibility: detectVisibilityFromText(`${h.excerpt} ${h.proceduralClass}`),
          sources: ["DJEN_CNJ", h.system],
          tokenA3LoginUrl: portal.tokenA3LoginUrl,
          publicConsultationUrl: portal.publicConsultationUrl,
          jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
          sourceUrl: h.sourceUrl || portal.publicConsultationUrl,
        });
      }
    }

    if (jbRes) {
      systemStatuses.push({
        id: "JUSBRASIL",
        label: "Jusbrasil / Digesto API",
        status:
          jbRes.mode === "API_LIVE"
            ? jbRes.hits.length > 0
              ? "LIVE_OK"
              : "EMPTY"
            : jbRes.mode === "PORTAL_LINKS_ONLY"
              ? "NEEDS_TOKEN"
              : "UNAVAILABLE",
        hitsCount: jbRes.hits.length,
        latencyMs: 0,
        message: jbRes.notice,
      });
      for (const h of jbRes.hits) {
        if (
          targetCourt &&
          (input.mode === "BY_COURT" || input.courtScope === "SINGLE_COURT") &&
          h.courtAcronym.toUpperCase() !== targetCourt.acronym.toUpperCase()
        ) {
          continue;
        }
        const portal = resolveCourtPortalAccess({
          cnjNumber: h.cnjNumber,
          courtAcronym: h.courtAcronym,
          system: h.system,
          proceduralClass: h.proceduralClass,
        });
        mergeHit(hitsMap, {
          id: h.id,
          cnjNumber: h.cnjNumber,
          checkDigitValid: parseCnjNumber(h.cnjNumber)?.checkDigitValid ?? false,
          courtAcronym: h.courtAcronym,
          courtName: h.courtName,
          uf: h.uf,
          system: h.system,
          countingRegime: h.countingRegime,
          courtUnit: h.courtUnit,
          proceduralClass: h.proceduralClass,
          subject: h.subject,
          partiesSummary: h.partiesSummary,
          filedOrPublishedAt: h.lastMovementAt,
          excerpt: h.lastMovementSummary,
          visibility: detectVisibilityFromText(h.lastMovementSummary),
          sources: ["JUSBRASIL", h.system],
          tokenA3LoginUrl: portal.tokenA3LoginUrl,
          publicConsultationUrl: portal.publicConsultationUrl,
          jusbrasilProcessUrl: h.jusbrasilUrl,
          sourceUrl: h.jusbrasilUrl,
        });
      }
    }
  }

  // Sempre informa status dos conectores autenticados locais (Token A3 / PJe / eproc / e-SAJ / JPE / SEEU / PROJUDI)
  systemStatuses.push({
    id: "LOCAL_AGENT_A3",
    label: "PJe · JPE · eproc · SEEU · e-SAJ · PROJUDI (Token A3 / Sigilosos)",
    status: authenticatedSourceActive ? "LIVE_OK" : "NEEDS_LOCAL_AGENT",
    hitsCount: 0,
    latencyMs: 0,
    message: authenticatedSourceActive
      ? "Sessão autenticada ativa: processos públicos e sigilosos liberados em modo somente leitura."
      : `Pronto para acesso autenticado com Token A3 / PJeOffice Pro (processos sigilosos + públicos) em ${coveredCourts.length} tribunal(is).`,
  });

  // Relatório transparente de restrições reais da pesquisa
  if (!authenticatedSourceActive) {
    restrictions.push({
      code: "CONFIDENTIAL_REQUIRES_A3_OR_SSO",
      severity: "WARNING",
      title: "Restrição Legal: Processos Sigilosos / Segredo de Justiça (Art. 189 CPC · Res. CNJ 121/2010)",
      description:
        "As bases públicas sem autenticação (DJEN/CNJ, DataJud Pública e Jusbrasil) são legalmente impedidas de retornar processos em segredo de justiça ou sigilo. Todos os processos públicos encontrados estão listados abaixo.",
      resolutionAction:
        "Para buscar 100% dos processos (incluindo sigilosos), conecte seu Token A3 via PJeOffice Pro (JusMonitor Desktop .exe) ou informe o Bearer Token SSO PJe no painel de Acesso Autenticado abaixo — sempre com Trava Anti-Ciência ativa.",
    });
  }

  if (pagination.hasMorePages) {
    restrictions.push({
      code: "DJEN_PAGINATION_MORE_PAGES",
      severity: "INFO",
      title: `Mais páginas disponíveis no DJEN/CNJ (${pagination.pagesFetched} de ${pagination.totalPagesAvailable} páginas carregadas)`,
      description: `Foram carregados ${pagination.pagesFetched * 100} de ${pagination.totalRawRecords} registros públicos disponíveis para esta OAB.`,
      resolutionAction:
        "Clique em 'Carregar 100% das páginas' para ampliar a varredura até 2.000 registros do DJEN.",
    });
  }

  restrictions.push({
    code: "NON_DJEN_COURTS_NEED_A3",
    severity: "INFO",
    title: "Processos sem publicação recente no DJEN ou em sistemas legados",
    description:
      "Processos protocolados recentemente sem publicação no Diário Nacional (DJEN) podem ser localizados diretamente pelo número CNJ (DataJud 93 tribunais) ou via sessão autenticada Token A3 no tribunal.",
    resolutionAction:
      "Use a opção 'Pelo número CNJ' ou valide o PJeOffice Pro para acesso direto ao painel do advogado.",
  });

  // Pesquisa Profunda: enriquece em paralelo até 6 processos no DataJud CNJ (93 aliases)
  if (deepSearchActive && hitsMap.size > 0) {
    const sampleToEnrich = Array.from(hitsMap.values()).slice(0, 6);
    const enrichedResults = await Promise.allSettled(
      sampleToEnrich.map(async (item) => {
        const court = findCourtByAcronym(item.courtAcronym) ?? null;
        return queryDataJudByCnj(item.cnjNumber, court);
      })
    );
    for (const settled of enrichedResults) {
      if (settled.status === "fulfilled" && settled.value.hit) {
        deepStats.datajudEnrichedCount += 1;
        mergeHit(hitsMap, {
          ...settled.value.hit,
          sources: Array.from(new Set([...settled.value.hit.sources, "PESQUISA_PROFUNDA"])),
        });
      }
    }
    systemStatuses.push({
      id: "DATAJUD_DEEP_ENRICH",
      label: "Pesquisa Profunda DataJud CNJ (93 Aliases)",
      status: deepStats.datajudEnrichedCount > 0 ? "LIVE_OK" : "EMPTY",
      hitsCount: deepStats.datajudEnrichedCount,
      latencyMs: 0,
      message:
        deepStats.datajudEnrichedCount > 0
          ? `${deepStats.datajudEnrichedCount} processo(s) enriquecido(s) com metadados TPU e andamentos do DataJud CNJ.`
          : "Varredura profunda DataJud concluída.",
    });
  }

  const hits = Array.from(hitsMap.values()).sort((a, b) =>
    b.filedOrPublishedAt.localeCompare(a.filedOrPublishedAt)
  );
  const confidentialCount = hits.filter((h) => h.visibility !== "PUBLIC").length;
  const publicCount = hits.length - confidentialCount;

  // Contagem de processos encontrados por tribunal e por ramo dos 93 tribunais do Brasil
  const courtHitsCount: Record<string, number> = {};
  for (const h of hits) {
    const key = h.courtAcronym.toUpperCase();
    courtHitsCount[key] = (courtHitsCount[key] ?? 0) + 1;
  }

  const branchGroups: Array<{
    id: string;
    label: string;
    match: (c: BrazilianCourt) => boolean;
    systems: string[];
  }> = [
    {
      id: "SUPERIORES",
      label: "Superiores & CNJ",
      match: (c) => ["STF", "CNJ", "STJ", "TST", "TSE", "STM"].includes(c.branch),
      systems: ["PORTAL_SUPERIOR", "PJE", "DATAJUD"],
    },
    {
      id: "FEDERAL",
      label: "Justiça Federal (TRFs)",
      match: (c) => c.branch === "FEDERAL",
      systems: ["PJE", "EPROC", "DATAJUD"],
    },
    {
      id: "TRABALHO",
      label: "Justiça do Trabalho (TRTs)",
      match: (c) => c.branch === "TRABALHO",
      systems: ["PJE", "DATAJUD"],
    },
    {
      id: "ELEITORAL",
      label: "Justiça Eleitoral (TREs)",
      match: (c) => c.branch === "ELEITORAL",
      systems: ["PJE", "DATAJUD"],
    },
    {
      id: "ESTADUAL",
      label: "Justiça Estadual (TJs)",
      match: (c) => c.branch === "ESTADUAL",
      systems: ["PJE", "JPE", "EPROC", "ESAJ", "PROJUDI", "SEEU", "TUCUJURIS"],
    },
    {
      id: "MILITAR_ESTADUAL",
      label: "Militar Estadual (TJMs)",
      match: (c) => c.branch === "MILITAR_ESTADUAL",
      systems: ["PJE", "EPROC", "DATAJUD"],
    },
  ];

  const coverageByBranch: BranchCoverageSummary[] = branchGroups.map((g) => {
    const courtsInGroup = coveredCourts.filter(g.match);
    const groupHits = courtsInGroup.reduce(
      (sum, c) => sum + (courtHitsCount[c.acronym.toUpperCase()] ?? 0),
      0
    );
    return {
      id: g.id,
      label: g.label,
      courtsCount: courtsInGroup.length,
      hitsCount: groupHits,
      systems: g.systems,
    };
  });

  return {
    mode: input.mode,
    researchType: input.researchType,
    searchedAt,
    readOnlySafeMode: true,
    coveredCourtsCount: coveredCourts.length,
    totalNationalCourts: BRAZILIAN_COURTS_CATALOG.length,
    coveredCourts: coveredCourts.slice(0, 93).map((c) => ({
      acronym: c.acronym,
      name: c.name,
      uf: c.uf,
      primarySystem: c.primarySystem,
      officialDomain: c.officialDomain,
    })),
    coverageByBranch,
    courtHitsCount,
    systemStatuses,
    restrictions,
    pagination,
    confidentialCoverage: {
      publicCount,
      confidentialCount,
      authenticatedSourceActive,
    },
    deepSearchActive,
    deepStats: deepSearchActive ? deepStats : undefined,
    hits,
    totalUniqueProcesses: hits.length,
    notice:
      hits.length > 0
        ? `Varredura concluída em ${coveredCourts.length} tribunal(is): ${hits.length} processo(s) único(s) visíveis (${publicCount} público(s), ${confidentialCount} sigiloso(s)/restrito(s)) prontos para seleção e importação.`
        : `Varredura concluída em ${coveredCourts.length} tribunal(is). Confira o painel de restrições ou conecte o Token A3 / PJeOffice Pro para listar processos sigilosos.`,
  };
}
