import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import { resolveCourtPortalAccess } from "./court-portals.js";
import type { CountingRegime, JudicialSystem } from "./enums.js";
import {
  DIGESTO_JUSBRASIL_BASE_URL,
  buildJusbrasilDirectLinks,
} from "./jusbrasil-connector.js";
import { formatBrazilianProperName } from "./oab-verify.js";

const DATAJUD_PUBLIC_API_KEY =
  "cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

export const processEnrichInputSchema = z.object({
  cnjNumber: z.string().trim().min(10, "Número CNJ inválido").max(40),
  jusbrasilApiToken: z.string().trim().max(512).optional(),
});

export type ProcessEnrichInput = z.infer<typeof processEnrichInputSchema>;

export interface EnrichedHistoryItem {
  id: string;
  occurredAt: string;
  title: string;
  rawContent: string;
  source: "DATAJUD_CNJ" | "DJEN_CNJ" | "JUSBRASIL_DIGESTO";
  sourceLabel: string;
  sourceUrl: string;
  code: number | null;
}

export interface EnrichedPortalStatus {
  portal: "DATAJUD_CNJ" | "DJEN_CNJ" | "JUSBRASIL_DIGESTO";
  label: string;
  status: "LIVE_OK" | "EMPTY" | "NEEDS_TOKEN" | "UNAVAILABLE";
  recordsCount: number;
  message: string;
}

export interface ProcessEnrichmentResult {
  cnjNumber: string;
  found: boolean;
  enrichedAt: string;
  readOnlySafeMode: true;
  court: {
    acronym: string;
    name: string;
    uf: string;
    system: JudicialSystem;
    countingRegime: CountingRegime;
    officialDomain: string;
  } | null;
  processData: {
    proceduralClass: string | null;
    subject: string | null;
    courtUnit: string | null;
    distributedAt: string | null;
    caseValueBrl: number | null;
    condemnationValueBrl: number | null;
    degree: string | null;
    systemName: string | null;
    secrecyLevel: number | null;
    authorName: string | null;
    authorLawyer: string | null;
    defendantName: string | null;
    defendantLawyer: string | null;
    partiesSummary: string | null;
  };
  histories: EnrichedHistoryItem[];
  portalStatuses: EnrichedPortalStatus[];
  links: {
    tokenA3LoginUrl: string;
    publicConsultationUrl: string;
    jusbrasilProcessUrl: string;
    jusbrasilJurisprudenceUrl: string;
  };
  notice: string;
}

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function parseBrlValueFromText(text: string): number | null {
  const match = text.match(/valor\s+da\s+causa[^0-9]{0,20}R?\$?\s*([\d.]+,\d{2})/i);
  if (!match?.[1]) return null;
  const numeric = Number(match[1].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function normalizeIsoDate(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  if (/^\d{8}/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

/**
 * Coleta e consolida 100% de dados reais e históricos oficiais de um processo
 * consultando em paralelo:
 *  1. CNJ DataJud Pública (93 tribunais — classe, juízo, assuntos, distribuição, movimentos)
 *  2. CNJ DJEN / Comunica PJe (partes autor/réu, advogados, publicações e intimações oficiais)
 *  3. Jusbrasil / Digesto API Oficial (quando Bearer Token configurado — valor da causa, partes, movs)
 *
 * Opera estritamente em READ_ONLY_SAFE_MODE = true (nunca dispara ciência).
 */
export async function enrichProcessFromPortals(
  rawInput: ProcessEnrichInput,
  options?: {
    datajudApiKey?: string;
    serverJusbrasilToken?: string;
  }
): Promise<ProcessEnrichmentResult> {
  const input = processEnrichInputSchema.parse(rawInput);
  const parsed = parseCnjNumber(input.cnjNumber);
  const cnjFormatted = parsed?.formatted || input.cnjNumber.trim();
  const cnjDigits = cnjFormatted.replace(/\D/g, "");
  const court = parsed?.court ?? null;
  const enrichedAt = new Date().toISOString();

  const portalInfo = resolveCourtPortalAccess({
    cnjNumber: cnjFormatted,
    courtAcronym: court?.acronym,
    system: court?.primarySystem,
  });

  const processData: ProcessEnrichmentResult["processData"] = {
    proceduralClass: null,
    subject: null,
    courtUnit: null,
    distributedAt: null,
    caseValueBrl: null,
    condemnationValueBrl: null,
    degree: null,
    systemName: null,
    secrecyLevel: null,
    authorName: null,
    authorLawyer: null,
    defendantName: null,
    defendantLawyer: null,
    partiesSummary: null,
  };

  const histories: EnrichedHistoryItem[] = [];
  const portalStatuses: EnrichedPortalStatus[] = [];

  const effectiveDatajudKey = (options?.datajudApiKey || DATAJUD_PUBLIC_API_KEY).trim();
  const effectiveJbToken = (
    input.jusbrasilApiToken ||
    options?.serverJusbrasilToken ||
    ""
  ).trim();

  // 1. Consulta DataJud CNJ (93 Tribunais)
  const fetchDataJud = async () => {
    if (!court) {
      portalStatuses.push({
        portal: "DATAJUD_CNJ",
        label: "DataJud CNJ",
        status: "EMPTY",
        recordsCount: 0,
        message: "Tribunal não identificado pelo padrão CNJ.",
      });
      return;
    }

    const endpoint = `https://api-publica.datajud.cnj.jus.br/${court.datajudAlias}/_search`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `APIKey ${effectiveDatajudKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: { match: { numeroProcesso: cnjDigits } },
          size: 3,
        }),
        signal: AbortSignal.timeout(9_000),
      });

      if (!res.ok) {
        portalStatuses.push({
          portal: "DATAJUD_CNJ",
          label: `DataJud CNJ (${court.acronym})`,
          status: "UNAVAILABLE",
          recordsCount: 0,
          message: `DataJud (${court.acronym}) retornou HTTP ${res.status}.`,
        });
        return;
      }

      const payload = (await res.json()) as {
        hits?: {
          hits?: Array<{
            _source?: {
              classe?: { nome?: string };
              orgaoJulgador?: { nome?: string };
              assuntos?: Array<{ nome?: string }>;
              dataAjuizamento?: string;
              grau?: string;
              nivelSigilo?: number;
              sistema?: { nome?: string };
              movimentos?: Array<{
                codigo?: number;
                nome?: string;
                dataHora?: string;
                complementosTabelados?: Array<{ nome?: string; descricao?: string }>;
              }>;
            };
          }>;
        };
      };

      const docs = (payload.hits?.hits ?? [])
        .map((h) => h._source)
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      if (docs.length === 0) {
        portalStatuses.push({
          portal: "DATAJUD_CNJ",
          label: `DataJud CNJ (${court.acronym})`,
          status: "EMPTY",
          recordsCount: 0,
          message: `Sem registro público no DataJud (${court.acronym}) (pode estar em segredo de justiça ou recém-distribuído).`,
        });
        return;
      }

      // Prioriza 1º grau (G1) ou o documento com mais movimentações
      const primary =
        docs.sort((a, b) => (b.movimentos?.length ?? 0) - (a.movimentos?.length ?? 0))[0];

      if (primary.classe?.nome) processData.proceduralClass = primary.classe.nome;
      if (primary.orgaoJulgador?.nome) processData.courtUnit = primary.orgaoJulgador.nome;
      if (primary.assuntos && primary.assuntos.length > 0) {
        processData.subject = primary.assuntos
          .map((a) => a.nome)
          .filter(Boolean)
          .slice(0, 3)
          .join(" / ");
      }
      if (primary.dataAjuizamento) {
        processData.distributedAt = normalizeIsoDate(primary.dataAjuizamento);
      }
      if (primary.grau) processData.degree = primary.grau;
      if (primary.sistema?.nome) processData.systemName = primary.sistema.nome;
      if (typeof primary.nivelSigilo === "number") {
        processData.secrecyLevel = primary.nivelSigilo;
      }

      let totalMovs = 0;
      for (const doc of docs) {
        for (const mov of doc.movimentos ?? []) {
          const occurredAt = mov.dataHora || enrichedAt;
          const complements = (mov.complementosTabelados ?? [])
            .map((c) => [c.descricao, c.nome].filter(Boolean).join(": "))
            .filter(Boolean)
            .join(" · ");
          const title = mov.nome || "Movimentação Processual";
          const rawContent = complements
            ? `${title} — ${complements} (${doc.orgaoJulgador?.nome || court.acronym})`
            : `${title} — ${doc.orgaoJulgador?.nome || court.acronym}${doc.grau ? ` (${doc.grau})` : ""}`;

          histories.push({
            id: `dj-${mov.codigo ?? "m"}-${occurredAt}-${totalMovs}`,
            occurredAt,
            title,
            rawContent,
            source: "DATAJUD_CNJ",
            sourceLabel: `DataJud ${court.acronym}`,
            sourceUrl: portalInfo.publicConsultationUrl,
            code: typeof mov.codigo === "number" ? mov.codigo : null,
          });
          totalMovs += 1;
        }
      }

      portalStatuses.push({
        portal: "DATAJUD_CNJ",
        label: `DataJud CNJ (${court.acronym})`,
        status: "LIVE_OK",
        recordsCount: totalMovs,
        message: `Sincronizado ao vivo: ${totalMovs} movimentação(ões) e metadados oficiais.`,
      });
    } catch {
      portalStatuses.push({
        portal: "DATAJUD_CNJ",
        label: `DataJud CNJ (${court.acronym})`,
        status: "UNAVAILABLE",
        recordsCount: 0,
        message: `Timeout ao consultar DataJud (${court.acronym}).`,
      });
    }
  };

  // 2. Consulta CNJ DJEN / Comunica PJe (Partes, Advogados e Publicações Oficiais)
  const fetchDjen = async () => {
    const url = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?numeroProcesso=${encodeURIComponent(
      cnjDigits
    )}&itensPorPagina=25&pagina=1`;

    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (typeof window === "undefined") {
        headers["User-Agent"] = "JusMonitor-ProcessEnrich/1.5";
      }
      const res = await fetch(url, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(9_000),
      });

      if (!res.ok) {
        portalStatuses.push({
          portal: "DJEN_CNJ",
          label: "CNJ DJEN / Comunica PJe",
          status: "UNAVAILABLE",
          recordsCount: 0,
          message: `DJEN/CNJ retornou HTTP ${res.status}.`,
        });
        return;
      }

      const payload = (await res.json()) as {
        count?: number;
        items?: Array<{
          id?: number | string;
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
        }>;
      };

      const items = Array.isArray(payload.items) ? payload.items : [];
      if (items.length === 0) {
        portalStatuses.push({
          portal: "DJEN_CNJ",
          label: "CNJ DJEN / Comunica PJe",
          status: "EMPTY",
          recordsCount: 0,
          message: "Nenhuma publicação pública localizada no DJEN/CNJ para este CNJ.",
        });
        return;
      }

      const authors = new Set<string>();
      const defendants = new Set<string>();
      const lawyers = new Set<string>();

      for (const item of items) {
        if (!processData.proceduralClass && item.nomeClasse) {
          processData.proceduralClass = item.nomeClasse;
        }
        if (!processData.courtUnit && item.nomeOrgao) {
          processData.courtUnit = item.nomeOrgao;
        }

        for (const dest of item.destinatarios ?? []) {
          const cleanName = dest.nome ? formatBrazilianProperName(dest.nome) : "";
          if (!cleanName) continue;
          const polo = (dest.polo || "").toUpperCase();
          if (polo === "A" || polo === "AUTOR" || polo === "RECLAMANTE") {
            authors.add(cleanName);
          } else if (polo === "P" || polo === "REU" || polo === "RÉU" || polo === "RECLAMADO") {
            defendants.add(cleanName);
          } else if (authors.size === 0) {
            authors.add(cleanName);
          } else {
            defendants.add(cleanName);
          }
        }

        for (const da of item.destinatarioadvogados ?? []) {
          const adv = da.advogado;
          if (!adv?.nome) continue;
          const formatted = formatBrazilianProperName(adv.nome);
          const label = adv.numero_oab
            ? `${formatted} (OAB/${adv.uf_oab || ""} ${adv.numero_oab})`
            : formatted;
          lawyers.add(label);
        }

        const cleanText = stripHtml(item.texto || "");
        if (!processData.caseValueBrl && cleanText) {
          const detectedValue = parseBrlValueFromText(cleanText);
          if (detectedValue) processData.caseValueBrl = detectedValue;
        }

        const dateStr =
          normalizeIsoDate(item.data_disponibilizacao || item.datadisponibilizacao) ||
          enrichedAt.slice(0, 10);

        histories.push({
          id: `djen-${item.id ?? dateStr}-${histories.length}`,
          occurredAt: `${dateStr}T12:00:00.000Z`,
          title: `${item.tipoComunicacao || "Publicação DJEN"} — ${
            item.siglaTribunal || court?.acronym || "CNJ"
          }`,
          rawContent:
            cleanText.slice(0, 650) ||
            `Disponibilizado no Diário de Justiça Eletrônico Nacional em ${dateStr}.`,
          source: "DJEN_CNJ",
          sourceLabel: "DJEN / Comunica PJe",
          sourceUrl: item.link || portalInfo.publicConsultationUrl,
          code: null,
        });
      }

      const authorsArr = Array.from(authors);
      const defendantsArr = Array.from(defendants);
      const lawyersArr = Array.from(lawyers);

      if (authorsArr.length > 0) processData.authorName = authorsArr.slice(0, 2).join(", ");
      if (defendantsArr.length > 0) processData.defendantName = defendantsArr.slice(0, 2).join(", ");
      if (authorsArr.length > 0 && defendantsArr.length > 0) {
        processData.partiesSummary = `${authorsArr[0]} × ${defendantsArr[0]}`;
      } else if (authorsArr.length > 0) {
        processData.partiesSummary = authorsArr.slice(0, 2).join(" × ");
      }
      if (lawyersArr.length > 0) {
        processData.authorLawyer = lawyersArr[0];
        if (lawyersArr.length > 1) {
          processData.defendantLawyer = lawyersArr.slice(1, 3).join("; ");
        }
      }

      portalStatuses.push({
        portal: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe",
        status: "LIVE_OK",
        recordsCount: items.length,
        message: `${items.length} publicação(ões) oficial(is) e partes/advogados sincronizados.`,
      });
    } catch {
      portalStatuses.push({
        portal: "DJEN_CNJ",
        label: "CNJ DJEN / Comunica PJe",
        status: "UNAVAILABLE",
        recordsCount: 0,
        message: "Timeout ao consultar DJEN/CNJ.",
      });
    }
  };

  // 3. Consulta Jusbrasil / Digesto API Oficial (quando Bearer Token estiver configurado)
  const fetchJusbrasil = async () => {
    if (!effectiveJbToken) {
      portalStatuses.push({
        portal: "JUSBRASIL_DIGESTO",
        label: "Jusbrasil / Digesto API",
        status: "NEEDS_TOKEN",
        recordsCount: 0,
        message:
          "Links diretos Jusbrasil ativos. Configure o Bearer Token Jusbrasil/Digesto em Publicações → Jusbrasil para enriquecimento JSON adicional.",
      });
      return;
    }

    try {
      const endpoint = `${DIGESTO_JUSBRASIL_BASE_URL}/tribproc/${encodeURIComponent(
        cnjFormatted
      )}?tipo_numero=8`;
      const res = await fetch(endpoint, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${effectiveJbToken}`,
        },
        signal: AbortSignal.timeout(9_000),
      });

      if (!res.ok) {
        portalStatuses.push({
          portal: "JUSBRASIL_DIGESTO",
          label: "Jusbrasil / Digesto API",
          status: "UNAVAILABLE",
          recordsCount: 0,
          message: `API Jusbrasil/Digesto retornou HTTP ${res.status}.`,
        });
        return;
      }

      const raw = (await res.json()) as {
        classeNatureza?: string;
        assuntoExtra?: string;
        vara?: string;
        foro?: string;
        distribuicaoData?: string;
        valor?: number | string | null;
        partes?: Array<[unknown, unknown, string?, unknown?, unknown?, string?]>;
        movs?: Array<[string?, string?, string?]>;
      };

      if (!processData.proceduralClass && raw.classeNatureza) {
        processData.proceduralClass = raw.classeNatureza;
      }
      if (!processData.subject && raw.assuntoExtra) {
        processData.subject = raw.assuntoExtra;
      }
      if (!processData.courtUnit && (raw.vara || raw.foro)) {
        processData.courtUnit = [raw.vara, raw.foro].filter(Boolean).join(" — ");
      }
      if (!processData.distributedAt && raw.distribuicaoData) {
        processData.distributedAt = normalizeIsoDate(raw.distribuicaoData);
      }
      if (raw.valor !== undefined && raw.valor !== null) {
        const val = Number(raw.valor);
        if (Number.isFinite(val) && val > 0) processData.caseValueBrl = val;
      }

      const movs = Array.isArray(raw.movs) ? raw.movs : [];
      for (let i = 0; i < Math.min(movs.length, 30); i++) {
        const m = movs[i];
        const dt = normalizeIsoDate(m?.[0]) || enrichedAt.slice(0, 10);
        const title = (m?.[1] || "Andamento Jusbrasil").trim();
        const desc = (m?.[2] || title).trim();
        histories.push({
          id: `jb-mov-${dt}-${i}`,
          occurredAt: `${dt}T12:00:00.000Z`,
          title,
          rawContent: desc.slice(0, 650),
          source: "JUSBRASIL_DIGESTO",
          sourceLabel: "Jusbrasil / Digesto",
          sourceUrl: portalInfo.jusbrasilProcessUrl,
          code: null,
        });
      }

      portalStatuses.push({
        portal: "JUSBRASIL_DIGESTO",
        label: "Jusbrasil / Digesto API",
        status: "LIVE_OK",
        recordsCount: movs.length,
        message: `${movs.length} andamento(s) e metadados enriquecidos via Jusbrasil/Digesto.`,
      });
    } catch {
      portalStatuses.push({
        portal: "JUSBRASIL_DIGESTO",
        label: "Jusbrasil / Digesto API",
        status: "UNAVAILABLE",
        recordsCount: 0,
        message: "Timeout ao consultar API Jusbrasil/Digesto.",
      });
    }
  };

  await Promise.all([fetchDataJud(), fetchDjen(), fetchJusbrasil()]);

  // Deduplica históricos por data + título normalizado e ordena do mais recente ao mais antigo
  const seen = new Set<string>();
  const uniqueHistories = histories
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .filter((item) => {
      const key = `${item.occurredAt.slice(0, 10)}|${item.title.toLowerCase().slice(0, 48)}|${item.source}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 60);

  const livePortalsOk = portalStatuses.filter((p) => p.status === "LIVE_OK");
  const jbLinks = buildJusbrasilDirectLinks({
    cnjNumber: cnjFormatted,
    queryText: processData.proceduralClass || undefined,
  });

  return {
    cnjNumber: cnjFormatted,
    found: uniqueHistories.length > 0 || Boolean(processData.proceduralClass || processData.authorName),
    enrichedAt,
    readOnlySafeMode: true,
    court: court
      ? {
          acronym: court.acronym,
          name: court.name,
          uf: court.uf,
          system: court.primarySystem,
          countingRegime: court.defaultCountingRegime,
          officialDomain: court.officialDomain,
        }
      : null,
    processData,
    histories: uniqueHistories,
    portalStatuses,
    links: {
      tokenA3LoginUrl: portalInfo.tokenA3LoginUrl,
      publicConsultationUrl: portalInfo.publicConsultationUrl,
      jusbrasilProcessUrl: jbLinks.processUrl || portalInfo.jusbrasilProcessUrl,
      jusbrasilJurisprudenceUrl:
        jbLinks.jurisprudenceUrl || portalInfo.jusbrasilJurisprudenceUrl,
    },
    notice:
      livePortalsOk.length > 0
        ? `Dados e ${uniqueHistories.length} histórico(s) real(is) sincronizados em tempo real via ${livePortalsOk.map((p) => p.label).join(" + ")}.`
        : "Nenhum registro público localizado nos portais abertos (processo pode estar sob segredo de justiça — utilize o acesso via Token A3).",
  };
}
