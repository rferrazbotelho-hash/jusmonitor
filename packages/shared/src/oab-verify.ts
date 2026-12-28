import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import { findCourtByAcronym } from "./courts-catalog.js";
import type { CountingRegime, JudicialSystem } from "./enums.js";
import {
  BRAZILIAN_UFS,
  getBrazilianStateInfo,
  normalizeOabNumber,
  type BrazilianUf,
} from "./states.js";

export const oabVerifyInputSchema = z.object({
  oabNumber: z
    .string()
    .trim()
    .min(1, "Informe o número da OAB")
    .max(20, "Número da OAB inválido"),
  uf: z.enum(BRAZILIAN_UFS),
});

export type OabVerifyInput = z.infer<typeof oabVerifyInputSchema>;

export interface OabVerifiedProcessSample {
  cnjNumber: string;
  courtAcronym: string;
  courtName: string;
  uf: string;
  system: JudicialSystem;
  countingRegime: CountingRegime;
  courtUnit: string;
  proceduralClass: string;
  partiesSummary: string;
  authorName?: string;
  defendantName?: string;
  authorLawyer?: string;
  defendantLawyer?: string;
  communicationType?: string;
  filedOrPublishedAt: string;
  excerpt: string;
  sourceUrl: string;
}

export interface OabVerificationResult {
  verified: boolean;
  status: "VERIFIED_CNJ_OAB" | "NOT_FOUND_PUBLIC" | "UNAVAILABLE";
  oabNumber: string;
  uf: BrazilianUf;
  stateName: string;
  oabFormatted: string;
  lawyerName: string | null;
  oabType: "ADVOGADO" | "ESTAGIARIO" | "SOCIEDADE";
  publicRecordsCount: number;
  courtsDetected: string[];
  sampleProcesses: OabVerifiedProcessSample[];
  source: string;
  cnaOfficialUrl: string;
  readOnlySafeMode: true;
  checkedAt: string;
  notice: string;
}

export interface ComunicaVerifyItem {
  id?: number | string;
  numero_processo?: string;
  numeroprocessocommascara?: string;
  siglaTribunal?: string;
  nomeOrgao?: string;
  nomeClasse?: string;
  data_disponibilizacao?: string;
  datadisponibilizacao?: string;
  texto?: string;
  link?: string;
  destinatarios?: Array<{ nome?: string; polo?: string }>;
  destinatarioadvogados?: Array<{
    advogado?: { nome?: string; numero_oab?: string; uf_oab?: string };
  }>;
}

const PORTUGUESE_LOWER_PARTICLES = new Set([
  "da",
  "das",
  "de",
  "do",
  "dos",
  "e",
]);

/**
 * Formata nome próprio brasileiro em Title Case preservando preposições
 * ("MANFRINE CHAVES DE ALMEIDA" -> "Manfrine Chaves de Almeida").
 */
export function formatBrazilianProperName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned
    .toLowerCase()
    .split(" ")
    .map((word, idx) => {
      if (idx > 0 && PORTUGUESE_LOWER_PARTICLES.has(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function inferOabType(oabNumber: string): "ADVOGADO" | "ESTAGIARIO" | "SOCIEDADE" {
  const upper = oabNumber.toUpperCase();
  if (upper.endsWith("E")) return "ESTAGIARIO";
  return "ADVOGADO";
}

/**
 * Extrai de forma determinística o nome oficial do advogado cuja inscrição (numero_oab + uf_oab)
 * coincide exatamente com a OAB pesquisada, ignorando advogados da parte contrária.
 */
export function extractVerifiedLawyerFromComunicaItems(
  items: ComunicaVerifyItem[],
  normalizedOab: string,
  uf: BrazilianUf
): {
  lawyerName: string | null;
  courtsDetected: string[];
  sampleProcesses: OabVerifiedProcessSample[];
} {
  const nameVotes = new Map<string, number>();
  const courtsSet = new Set<string>();
  const processesByCnj = new Map<string, OabVerifiedProcessSample>();

  const targetDigits = normalizedOab.replace(/[^0-9A-Z]/gi, "").replace(/^0+/, "");

  for (const item of items) {
    const lawyers = item.destinatarioadvogados ?? [];
    for (const entry of lawyers) {
      const adv = entry.advogado;
      if (!adv?.nome || !adv.numero_oab) continue;

      const advOab = normalizeOabNumber(adv.numero_oab).replace(/^0+/, "");
      const advUf = (adv.uf_oab || "").trim().toUpperCase();

      if (advOab === targetDigits && (!advUf || advUf === uf)) {
        const formatted = formatBrazilianProperName(adv.nome);
        if (formatted.length >= 3) {
          nameVotes.set(formatted, (nameVotes.get(formatted) ?? 0) + 1);
        }
      }
    }

    const rawCnj = item.numeroprocessocommascara || item.numero_processo || "";
    const parsed = parseCnjNumber(rawCnj);
    const cnjFormatted = parsed?.formatted || rawCnj.trim();
    const court =
      parsed?.court ||
      (item.siglaTribunal ? findCourtByAcronym(item.siglaTribunal) : undefined) ||
      null;
    const courtAcronym = court?.acronym || item.siglaTribunal || "CNJ";
    if (courtAcronym) courtsSet.add(courtAcronym);

    if (cnjFormatted && processesByCnj.size < 12 && !processesByCnj.has(cnjFormatted)) {
      const authors: string[] = [];
      const defendants: string[] = [];
      for (const d of item.destinatarios ?? []) {
        const nm = d.nome ? formatBrazilianProperName(d.nome) : "";
        if (!nm) continue;
        const polo = (d.polo || "").toUpperCase();
        if (polo === "A" || polo === "AUTOR" || polo === "RECLAMANTE") authors.push(nm);
        else if (polo === "P" || polo === "REU" || polo === "RÉU" || polo === "RECLAMADO") defendants.push(nm);
        else if (authors.length === 0) authors.push(nm);
        else defendants.push(nm);
      }
      const lawyerLabels = (item.destinatarioadvogados ?? [])
        .map((da) => {
          const a = da.advogado;
          if (!a?.nome) return "";
          const f = formatBrazilianProperName(a.nome);
          return a.numero_oab ? `${f} (OAB/${a.uf_oab || uf} ${a.numero_oab})` : f;
        })
        .filter(Boolean);
      const dateStr =
        item.data_disponibilizacao ||
        item.datadisponibilizacao ||
        new Date().toISOString().slice(0, 10);

      const authorName = authors[0] || undefined;
      const defendantName = defendants[0] || undefined;
      const partiesSummary =
        authorName && defendantName
          ? `${authorName} × ${defendantName}`
          : authorName || defendantName || `Autos ${cnjFormatted}`;

      processesByCnj.set(cnjFormatted, {
        cnjNumber: cnjFormatted,
        courtAcronym,
        courtName: court?.name || `Tribunal ${courtAcronym}`,
        uf: court?.uf || uf,
        system: court?.primarySystem || "PJE",
        countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
        courtUnit: item.nomeOrgao || `Órgão Julgador — ${courtAcronym}`,
        proceduralClass: item.nomeClasse || "Processo Judicial",
        partiesSummary,
        authorName,
        defendantName,
        authorLawyer: lawyerLabels[0] || undefined,
        defendantLawyer: lawyerLabels[1] || undefined,
        filedOrPublishedAt: dateStr,
        excerpt:
          stripHtml(item.texto || "").slice(0, 320) ||
          "Publicação localizada via DJEN / CNJ (somente leitura).",
        sourceUrl:
          item.link ||
          (court ? `https://${court.officialDomain}/` : "https://comunica.pje.jus.br/"),
      });
    }
  }

  let bestName: string | null = null;
  let bestCount = 0;
  for (const [candidate, count] of nameVotes.entries()) {
    if (count > bestCount || (count === bestCount && bestName && candidate.length > bestName.length)) {
      bestName = candidate;
      bestCount = count;
    }
  }

  return {
    lawyerName: bestName,
    courtsDetected: Array.from(courtsSet).slice(0, 10),
    sampleProcesses: Array.from(processesByCnj.values()),
  };
}

/**
 * Integração oficial somente leitura (READ_ONLY_SAFE_MODE = true) para verificar
 * o cadastro do(a) advogado(a) a partir do Número da OAB + UF consultando o
 * Diário de Justiça Eletrônico Nacional (CNJ / Comunica PJe), sem scraping ou bypass de CAPTCHA.
 */
export async function verifyOabRegistration(
  rawInput: OabVerifyInput
): Promise<OabVerificationResult> {
  const input = oabVerifyInputSchema.parse(rawInput);
  const normalizedOab = normalizeOabNumber(input.oabNumber);
  const state = getBrazilianStateInfo(input.uf);
  const checkedAt = new Date().toISOString();
  const oabFormatted = `OAB/${input.uf} ${normalizedOab}`;
  const oabType = inferOabType(normalizedOab);

  if (!normalizedOab) {
    return {
      verified: false,
      status: "NOT_FOUND_PUBLIC",
      oabNumber: "",
      uf: input.uf,
      stateName: state.name,
      oabFormatted: `OAB/${input.uf}`,
      lawyerName: null,
      oabType,
      publicRecordsCount: 0,
      courtsDetected: [],
      sampleProcesses: [],
      source: "CNJ / DJEN Oficial (Somente Leitura)",
      cnaOfficialUrl: "https://cna.oab.org.br/",
      readOnlySafeMode: true,
      checkedAt,
      notice: "Número da OAB inválido. Informe apenas os dígitos da inscrição.",
    };
  }

  const params = new URLSearchParams({
    numeroOab: normalizedOab,
    ufOab: input.uf,
    itensPorPagina: "20",
    pagina: "1",
  });
  const url = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?${params.toString()}`;

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (typeof window === "undefined") {
      headers["User-Agent"] = "JusMonitor-OABVerify/1.2";
    }
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(9_000),
    });

    if (!res.ok) {
      return {
        verified: false,
        status: "UNAVAILABLE",
        oabNumber: normalizedOab,
        uf: input.uf,
        stateName: state.name,
        oabFormatted,
        lawyerName: null,
        oabType,
        publicRecordsCount: 0,
        courtsDetected: [],
        sampleProcesses: [],
        source: "CNJ / DJEN Oficial (Somente Leitura)",
        cnaOfficialUrl: "https://cna.oab.org.br/",
        readOnlySafeMode: true,
        checkedAt,
        notice: `Serviço público CNJ/OAB retornou HTTP ${res.status}. Você pode confirmar os dados manualmente ou tentar novamente.`,
      };
    }

    const payload = (await res.json()) as {
      count?: number;
      items?: ComunicaVerifyItem[];
    };
    const items = Array.isArray(payload.items) ? payload.items : [];
    const totalCount = typeof payload.count === "number" ? payload.count : items.length;
    const extracted = extractVerifiedLawyerFromComunicaItems(items, normalizedOab, input.uf);

    if (extracted.lawyerName) {
      return {
        verified: true,
        status: "VERIFIED_CNJ_OAB",
        oabNumber: normalizedOab,
        uf: input.uf,
        stateName: state.name,
        oabFormatted,
        lawyerName: extracted.lawyerName,
        oabType,
        publicRecordsCount: totalCount,
        courtsDetected: extracted.courtsDetected,
        sampleProcesses: extracted.sampleProcesses,
        source: "Integração Oficial OAB / CNJ (DJEN — Somente Leitura)",
        cnaOfficialUrl: "https://cna.oab.org.br/",
        readOnlySafeMode: true,
        checkedAt,
        notice: `Cadastro localizado com sucesso! ${totalCount.toLocaleString("pt-BR")} registro(s) público(s) vinculado(s) à ${oabFormatted}.`,
      };
    }

    return {
      verified: false,
      status: "NOT_FOUND_PUBLIC",
      oabNumber: normalizedOab,
      uf: input.uf,
      stateName: state.name,
      oabFormatted,
      lawyerName: null,
      oabType,
      publicRecordsCount: totalCount,
      courtsDetected: extracted.courtsDetected,
      sampleProcesses: extracted.sampleProcesses,
      source: "Integração Oficial OAB / CNJ (DJEN — Somente Leitura)",
      cnaOfficialUrl: "https://cna.oab.org.br/",
      readOnlySafeMode: true,
      checkedAt,
      notice: `Não encontramos publicações públicas recentes vinculadas à ${oabFormatted} no DJEN/CNJ. Confira o número ou informe o nome opcionalmente para prosseguir.`,
    };
  } catch {
    return {
      verified: false,
      status: "UNAVAILABLE",
      oabNumber: normalizedOab,
      uf: input.uf,
      stateName: state.name,
      oabFormatted,
      lawyerName: null,
      oabType,
      publicRecordsCount: 0,
      courtsDetected: [],
      sampleProcesses: [],
      source: "Integração Oficial OAB / CNJ (DJEN — Somente Leitura)",
      cnaOfficialUrl: "https://cna.oab.org.br/",
      readOnlySafeMode: true,
      checkedAt,
      notice: `Não foi possível consultar o serviço público OAB/CNJ neste momento (sem conexão ou timeout). Você pode prosseguir confirmando sua ${oabFormatted}.`,
    };
  }
}
