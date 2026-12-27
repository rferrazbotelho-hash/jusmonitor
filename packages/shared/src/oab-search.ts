import { parseCnjNumber } from "./cnj.js";
import {
  BRAZILIAN_COURTS_CATALOG,
  findCourtByAcronym,
  type BrazilianCourt,
} from "./courts-catalog.js";
import {
  oabSearchInputSchema,
  type OabProcessHit,
  type OabSearchInput,
} from "./schemas.js";
import {
  getBrazilianStateInfo,
  getPriorityCourtsForUf,
  normalizeOabNumber,
} from "./states.js";

export interface OabSearchResponse {
  query: {
    oabNumber: string;
    oabFormatted: string;
    uf: string;
    stateName: string;
    scope: "UF_PRIORITY" | "ALL_BRAZIL";
    branch: string;
    system: string;
  };
  readOnlySafeMode: true;
  searchedAt: string;
  djenStatus: "LIVE_OK" | "LIVE_EMPTY" | "UNAVAILABLE";
  djenTotalCount: number;
  notice: string;
  coveredCourtsCount: number;
  coveredCourts: BrazilianCourt[];
  hits: OabProcessHit[];
}

interface ComunicaPjeItem {
  id?: number | string;
  numero_processo?: string;
  numeroprocessocommascara?: string;
  siglaTribunal?: string;
  nomeOrgao?: string;
  nomeClasse?: string;
  tipoComunicacao?: string;
  data_disponibilizacao?: string;
  datadisponibilizacao?: string;
  texto?: string;
  link?: string;
  destinatarios?: Array<{ nome?: string; polo?: string }>;
  destinatarioadvogados?: Array<{
    advogado?: { nome?: string; numero_oab?: string; uf_oab?: string };
  }>;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Executa pesquisa nacional de processos protocolados/publicados por Número da OAB + Estado (UF)
 * em modo estritamente somente leitura (READ_ONLY_SAFE_MODE = true — nunca dispara ciência).
 *
 * Consulta a API Pública Oficial do CNJ (DJEN / Comunica PJe) e cruza cada processo com o
 * Catálogo Nacional dos 93 Tribunais e Validador CNJ Módulo 97.
 */
export async function searchProcessesByOab(
  rawInput: OabSearchInput
): Promise<OabSearchResponse> {
  const input = oabSearchInputSchema.parse(rawInput);
  const normalizedOab = normalizeOabNumber(input.oabNumber);
  const state = getBrazilianStateInfo(input.uf);
  const searchedAt = new Date().toISOString();

  // 1. Determina tribunais cobertos conforme escopo (UF + Superiores ou Todos os 93 do Brasil)
  let coveredCourts: BrazilianCourt[] =
    input.scope === "ALL_BRAZIL"
      ? [...BRAZILIAN_COURTS_CATALOG]
      : getPriorityCourtsForUf(input.uf);

  if (input.branch !== "ALL") {
    coveredCourts = coveredCourts.filter((c) => c.branch === input.branch);
  }
  if (input.system !== "ALL") {
    coveredCourts = coveredCourts.filter((c) => c.systems.includes(input.system as never));
  }

  const coveredAcronyms = new Set(coveredCourts.map((c) => c.acronym.toUpperCase()));

  // 2. Consulta API Pública Oficial do CNJ — DJEN / Comunica PJe (somente leitura)
  const params = new URLSearchParams({
    numeroOab: normalizedOab,
    ufOab: input.uf,
    itensPorPagina: "50",
    pagina: "1",
  });
  if (input.dateFrom) {
    params.set("dataDisponibilizacaoInicio", input.dateFrom);
  }
  if (input.dateTo) {
    params.set("dataDisponibilizacaoFim", input.dateTo);
  }
  if (input.lawyerNameFilter && input.lawyerNameFilter.trim().length >= 3) {
    params.set("nomeAdvogado", input.lawyerNameFilter.trim());
  }

  const djenUrl = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?${params.toString()}`;
  const hitsByCnj = new Map<string, OabProcessHit>();
  let djenStatus: "LIVE_OK" | "LIVE_EMPTY" | "UNAVAILABLE" = "LIVE_EMPTY";
  let djenTotalCount = 0;
  let notice = "";

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (typeof window === "undefined") {
      headers["User-Agent"] = "JusMonitor-ReadOnly-OABSearch/1.0";
    }
    const res = await fetch(djenUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(9_000),
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        count?: number;
        items?: ComunicaPjeItem[];
      };
      const items = Array.isArray(payload.items) ? payload.items : [];
      djenTotalCount = typeof payload.count === "number" ? payload.count : items.length;

      for (const item of items) {
        const rawCnj = item.numeroprocessocommascara || item.numero_processo || "";
        const parsed = parseCnjNumber(rawCnj);
        const cnjFormatted = parsed?.formatted || rawCnj.trim();
        if (!cnjFormatted) continue;

        const court =
          parsed?.court ||
          (item.siglaTribunal ? findCourtByAcronym(item.siglaTribunal) : undefined) ||
          null;

        const courtAcronym = court?.acronym || item.siglaTribunal || "CNJ";

        // Respeita filtro de ramo/sistema/escopo quando aplicável
        if (
          (input.branch !== "ALL" || input.system !== "ALL" || input.scope === "UF_PRIORITY") &&
          court &&
          !coveredAcronyms.has(court.acronym.toUpperCase())
        ) {
          continue;
        }

        const partiesList = (item.destinatarios ?? [])
          .map((d) => (d.polo ? `${d.nome ?? ""} (${d.polo})` : d.nome ?? ""))
          .filter(Boolean);

        const lawyersList = (item.destinatarioadvogados ?? [])
          .map((da) => {
            const adv = da.advogado;
            if (!adv?.nome) return null;
            return adv.numero_oab
              ? `${adv.nome} (OAB/${adv.uf_oab ?? input.uf} ${adv.numero_oab})`
              : adv.nome;
          })
          .filter((v): v is string => Boolean(v));

        const cleanExcerpt = stripHtmlTags(item.texto || "").slice(0, 360);
        const dateStr =
          item.data_disponibilizacao ||
          item.datadisponibilizacao ||
          searchedAt.slice(0, 10);

        const existing = hitsByCnj.get(cnjFormatted);
        if (!existing || dateStr > existing.filedOrPublishedAt) {
          hitsByCnj.set(cnjFormatted, {
            id: `djen-${item.id ?? cnjFormatted}`,
            cnjNumber: cnjFormatted,
            checkDigitValid: parsed?.checkDigitValid ?? false,
            courtAcronym,
            courtName: court?.name || `Tribunal ${courtAcronym}`,
            uf: court?.uf || input.uf,
            system: court?.primarySystem || "PJE",
            countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
            courtUnit: item.nomeOrgao || "Órgão Julgador (DJEN/CNJ)",
            proceduralClass: item.nomeClasse || "Processo Judicial",
            communicationType: item.tipoComunicacao || "Comunicação Pública DJEN",
            filedOrPublishedAt: dateStr,
            partiesSummary:
              partiesList.length > 0
                ? partiesList.slice(0, 4).join(" × ")
                : "Partes constantes nos autos públicos",
            lawyers: lawyersList,
            excerpt:
              cleanExcerpt ||
              "Movimentação/protocolo registrado no Diário de Justiça Eletrônico Nacional (CNJ).",
            source: "DJEN_CNJ_LIVE",
            sourceUrl:
              item.link ||
              (court
                ? `https://${court.officialDomain}/`
                : "https://comunica.pje.jus.br/"),
          });
        }
      }

      if (hitsByCnj.size > 0) {
        djenStatus = "LIVE_OK";
        notice = `Encontrados ${hitsByCnj.size} processo(s) único(s) (${djenTotalCount} registros) na API Pública DJEN/CNJ para OAB/${input.uf} ${normalizedOab} — modo somente leitura (sem ciência).`;
      } else {
        djenStatus = "LIVE_EMPTY";
        notice = `Consulta ao vivo no DJEN/CNJ concluída para OAB/${input.uf} ${normalizedOab}: nenhum registro público encontrado com os filtros atuais. Para processos em segredo de justiça ou fora do DJEN, use o Agente Local com Token A3.`;
      }
    } else {
      djenStatus = "UNAVAILABLE";
      notice = `Portal público DJEN/CNJ retornou HTTP ${res.status}. Exibindo cobertura de ${coveredCourts.length} tribunal(is) para OAB/${input.uf} ${normalizedOab} e processos da carteira local.`;
    }
  } catch {
    djenStatus = "UNAVAILABLE";
    notice = `Não foi possível alcançar o serviço público DJEN/CNJ neste momento (timeout/rede). Exibindo cobertura de ${coveredCourts.length} tribunal(is) para OAB/${input.uf} ${normalizedOab} e processos da carteira local.`;
  }

  const hits = Array.from(hitsByCnj.values()).sort((a, b) =>
    b.filedOrPublishedAt.localeCompare(a.filedOrPublishedAt)
  );

  return {
    query: {
      oabNumber: normalizedOab,
      oabFormatted: `OAB/${input.uf} ${normalizedOab}`,
      uf: input.uf,
      stateName: state.name,
      scope: input.scope,
      branch: input.branch,
      system: input.system,
    },
    readOnlySafeMode: true,
    searchedAt,
    djenStatus,
    djenTotalCount,
    notice,
    coveredCourtsCount: coveredCourts.length,
    coveredCourts,
    hits,
  };
}
