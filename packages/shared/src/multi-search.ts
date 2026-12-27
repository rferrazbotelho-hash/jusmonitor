import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import {
  BRAZILIAN_COURTS_CATALOG,
  findCourtByAcronym,
  type BrazilianCourt,
} from "./courts-catalog.js";
import { resolveCourtPortalAccess } from "./court-portals.js";
import { JUDICIAL_SYSTEMS, type CountingRegime, type JudicialSystem } from "./enums.js";
import { queryJusbrasilIntegration } from "./jusbrasil-connector.js";
import { searchProcessesByOab } from "./oab-search.js";
import {
  BRAZILIAN_UFS,
  getPriorityCourtsForUf,
  normalizeOabNumber,
  type BrazilianUf,
} from "./states.js";

const DATAJUD_PUBLIC_API_KEY =
  "cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

export const autoProcessSearchInputSchema = z.object({
  mode: z.enum(["BY_COURT", "BY_CNJ", "BATCH_OAB"]).default("BATCH_OAB"),
  /** Modo Em lote pela OAB ou filtro opcional */
  oabNumber: z.string().trim().max(20).optional(),
  uf: z.enum(BRAZILIAN_UFS).optional(),
  /** Modo Pelo número CNJ */
  cnjNumber: z.string().trim().max(40).optional(),
  /** Modo Seleção de tribunal / órgão (ou filtro do Passo 2 do lote OAB) */
  courtAcronym: z.string().trim().max(20).optional(),
  /** Escopo no modo lote OAB */
  courtScope: z.enum(["UF_PRIORITY", "ALL_BRAZIL", "SINGLE_COURT"]).default("UF_PRIORITY"),
  /** Sistema judicial específico ou ALL */
  systemFilter: z.union([z.literal("ALL"), z.enum(JUDICIAL_SYSTEMS)]).default("ALL"),
  /** Tipo de pesquisa (Passo 3 da imagem) */
  researchType: z
    .enum(["ALL_SYSTEMS", "DJEN_DATAJUD", "JUSBRASIL_ONLY", "COURT_PORTAL_A3"])
    .default("ALL_SYSTEMS"),
  /** Token opcional da API Jusbrasil / Digesto */
  jusbrasilApiToken: z.string().trim().max(512).optional(),
});

export type AutoProcessSearchInput = z.infer<typeof autoProcessSearchInputSchema>;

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
  sources: string[];
  tokenA3LoginUrl: string;
  publicConsultationUrl: string;
  jusbrasilProcessUrl: string;
  sourceUrl: string;
}

export interface AutoProcessSearchResponse {
  mode: AutoProcessSearchInput["mode"];
  researchType: AutoProcessSearchInput["researchType"];
  searchedAt: string;
  readOnlySafeMode: true;
  coveredCourtsCount: number;
  coveredCourts: Pick<BrazilianCourt, "acronym" | "name" | "uf" | "primarySystem" | "officialDomain">[];
  systemStatuses: SourceSystemExecutionStatus[];
  hits: UnifiedProcessSearchHit[];
  totalUniqueProcesses: number;
  notice: string;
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
        Authorization: `APIKey ${DATAJUD_PUBLIC_API_KEY}`,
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
  map.set(incoming.cnjNumber, {
    ...existing,
    partiesSummary: betterParties,
    excerpt: betterExcerpt,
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
  options?: { serverJusbrasilToken?: string }
): Promise<AutoProcessSearchResponse> {
  const input = autoProcessSearchInputSchema.parse(rawInput);
  const searchedAt = new Date().toISOString();
  const hitsMap = new Map<string, UnifiedProcessSearchHit>();
  const systemStatuses: SourceSystemExecutionStatus[] = [];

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
          "CNJ válido identificado no catálogo nacional dos 93 tribunais. Utilize o botão 'Acessar com Token A3' para abrir os autos oficiais e baixar documentos.",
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
    const [oabRes, jbRes] = await Promise.all([
      runDjen
        ? searchProcessesByOab({
            oabNumber: cleanOab,
            uf: resolvedUf,
            scope: input.courtScope === "ALL_BRAZIL" ? "ALL_BRAZIL" : "UF_PRIORITY",
            branch: "ALL",
            system: input.systemFilter,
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
    ]);

    if (oabRes) {
      let filteredHits = oabRes.hits;
      if (targetCourt && (input.mode === "BY_COURT" || input.courtScope === "SINGLE_COURT")) {
        filteredHits = filteredHits.filter(
          (h) => h.courtAcronym.toUpperCase() === targetCourt.acronym.toUpperCase()
        );
      }

      systemStatuses.push({
        id: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe (Multi-Tribunais)",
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
            ? `${filteredHits.length} processo(s) único(s) retornado(s) ao vivo do DJEN/CNJ.`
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
    label: "PJe · JPE · eproc · SEEU · e-SAJ · PROJUDI (Token A3)",
    status: "NEEDS_LOCAL_AGENT",
    hitsCount: 0,
    latencyMs: 0,
    message: `Pronto para acesso direto autenticado com Token A3 em ${coveredCourts.length} tribunal(is) (Trava Anti-Ciência ativa).`,
  });

  const hits = Array.from(hitsMap.values()).sort((a, b) =>
    b.filedOrPublishedAt.localeCompare(a.filedOrPublishedAt)
  );

  return {
    mode: input.mode,
    researchType: input.researchType,
    searchedAt,
    readOnlySafeMode: true,
    coveredCourtsCount: coveredCourts.length,
    coveredCourts: coveredCourts.slice(0, 93).map((c) => ({
      acronym: c.acronym,
      name: c.name,
      uf: c.uf,
      primarySystem: c.primarySystem,
      officialDomain: c.officialDomain,
    })),
    systemStatuses,
    hits,
    totalUniqueProcesses: hits.length,
    notice:
      hits.length > 0
        ? `Busca automática concluída: ${hits.length} processo(s) único(s) consolidado(s) e prontos para importar na listagem.`
        : "Busca concluída em todos os sistemas configurados. Você pode ajustar o tribunal/OAB ou abrir o portal do tribunal diretamente via Token A3.",
  };
}
