import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import { findCourtByAcronym } from "./courts-catalog.js";
import {
  buildJusbrasilJurisprudenceUrl,
  buildJusbrasilLawyerUrl,
  buildJusbrasilOabUrl,
  buildJusbrasilProcessUrl,
} from "./court-portals.js";
import type { CountingRegime, JudicialSystem } from "./enums.js";
import { BRAZILIAN_UFS, normalizeOabNumber, type BrazilianUf } from "./states.js";

/**
 * Integração Oficial Jusbrasil / Digesto Operações API
 * Documentação oficial: https://op.digesto.com.br/doc_api/
 * Referência oficial: https://github.com/jusbrasil/op-cliente
 *
 * Opera exclusivamente via API oficial autenticada (Bearer Token fornecido pelo cliente)
 * + Deep-Links oficiais jusbrasil.com.br — sem scraping nem contorno de CAPTCHA/WAF.
 */
export const DIGESTO_JUSBRASIL_BASE_URL = "https://op.digesto.com.br/api";

export const jusbrasilSearchInputSchema = z.object({
  mode: z.enum(["CNJ", "OAB", "NAME"]).default("CNJ"),
  cnjNumber: z.string().trim().max(40).optional(),
  oabNumber: z.string().trim().max(20).optional(),
  uf: z.enum(BRAZILIAN_UFS).optional(),
  queryText: z.string().trim().max(160).optional(),
  apiToken: z.string().trim().max(512).optional(),
});

export type JusbrasilSearchInput = z.infer<typeof jusbrasilSearchInputSchema>;

export interface JusbrasilProcessHit {
  id: string;
  cnjNumber: string;
  courtAcronym: string;
  courtName: string;
  uf: string;
  system: JudicialSystem;
  countingRegime: CountingRegime;
  courtUnit: string;
  proceduralClass: string;
  subject: string;
  partiesSummary: string;
  caseValueBrl: number | null;
  lastMovementAt: string;
  lastMovementSummary: string;
  movementsCount: number;
  jusbrasilUrl: string;
  jurisprudenceUrl: string;
  source: "JUSBRASIL_DIGESTO_API";
}

export interface JusbrasilIntegrationResponse {
  connected: boolean;
  mode: "API_LIVE" | "PORTAL_LINKS_ONLY" | "API_ERROR";
  searchedAt: string;
  readOnlySafeMode: true;
  provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)";
  docsUrl: string;
  directLinks: {
    processUrl: string | null;
    oabUrl: string | null;
    lawyerUrl: string | null;
    jurisprudenceUrl: string | null;
  };
  hits: JusbrasilProcessHit[];
  totalCount: number;
  notice: string;
}

export const jusbrasilWebhookPayloadSchema = z.object({
  eventId: z.string().trim().min(1).max(120).optional(),
  numero: z.string().trim().min(10).max(40),
  tribunal: z.string().trim().max(30).optional(),
  classe: z.string().trim().max(180).optional(),
  orgao: z.string().trim().max(240).optional(),
  movimentacao: z.string().trim().max(4000).optional(),
  data: z.string().trim().max(40).optional(),
  oab: z.string().trim().max(30).optional(),
  uf: z.enum(BRAZILIAN_UFS).optional(),
});

export type JusbrasilWebhookPayload = z.infer<typeof jusbrasilWebhookPayloadSchema>;

interface DigestoTribProcPayload {
  numero?: string;
  tribunal?: string;
  foro?: string;
  vara?: string;
  classeNatureza?: string;
  assuntoExtra?: string;
  valor?: number | string | null;
  partes?: Array<[unknown, unknown, string?, unknown?, unknown?, string?]>;
  movs?: Array<[string?, string?, string?]>;
}

function mapDigestoProcessToHit(raw: DigestoTribProcPayload): JusbrasilProcessHit | null {
  const rawCnj = (raw.numero || "").trim();
  if (!rawCnj) return null;
  const parsed = parseCnjNumber(rawCnj);
  const cnjFormatted = parsed?.formatted || rawCnj;
  const court =
    parsed?.court ||
    (raw.tribunal ? findCourtByAcronym(raw.tribunal) : undefined) ||
    null;

  const parties = Array.isArray(raw.partes)
    ? raw.partes
        .map((p) => (typeof p?.[2] === "string" ? p[2].trim() : ""))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const movs = Array.isArray(raw.movs) ? raw.movs : [];
  const latestMov = movs[0];
  const lastMovementAt =
    (typeof latestMov?.[0] === "string" && latestMov[0].slice(0, 10)) ||
    new Date().toISOString().slice(0, 10);
  const lastMovementSummary =
    [latestMov?.[1], latestMov?.[2]]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .join(" — ")
      .slice(0, 320) || "Movimentação sincronizada via API Jusbrasil / Digesto.";

  const parsedValue =
    typeof raw.valor === "number"
      ? raw.valor
      : typeof raw.valor === "string" && Number.isFinite(Number(raw.valor))
        ? Number(raw.valor)
        : null;

  return {
    id: `jb-${cnjFormatted}`,
    cnjNumber: cnjFormatted,
    courtAcronym: court?.acronym || raw.tribunal || "CNJ",
    courtName: court?.name || `Tribunal ${raw.tribunal || "CNJ"}`,
    uf: court?.uf || "BR",
    system: court?.primarySystem || "PJE",
    countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
    courtUnit:
      [raw.vara, raw.foro].filter(Boolean).join(" — ") ||
      "Órgão Julgador (Jusbrasil / Digesto)",
    proceduralClass: raw.classeNatureza || "Processo Judicial",
    subject: raw.assuntoExtra || "Sincronizado via Jusbrasil / Digesto",
    partiesSummary:
      parties.length > 0 ? parties.join(" × ") : `Autos ${cnjFormatted}`,
    caseValueBrl: parsedValue,
    lastMovementAt,
    lastMovementSummary,
    movementsCount: movs.length,
    jusbrasilUrl: buildJusbrasilProcessUrl(cnjFormatted),
    jurisprudenceUrl: buildJusbrasilJurisprudenceUrl(
      raw.classeNatureza || cnjFormatted
    ),
    source: "JUSBRASIL_DIGESTO_API",
  };
}

export function buildJusbrasilDirectLinks(params: {
  cnjNumber?: string;
  oabNumber?: string;
  uf?: BrazilianUf;
  queryText?: string;
}) {
  const cleanOab = params.oabNumber ? normalizeOabNumber(params.oabNumber) : "";
  return {
    processUrl: params.cnjNumber?.trim()
      ? buildJusbrasilProcessUrl(params.cnjNumber)
      : null,
    oabUrl:
      cleanOab && params.uf ? buildJusbrasilOabUrl(cleanOab, params.uf) : null,
    lawyerUrl: params.queryText?.trim()
      ? buildJusbrasilLawyerUrl(params.queryText)
      : null,
    jurisprudenceUrl:
      params.queryText?.trim() || params.cnjNumber?.trim()
        ? buildJusbrasilJurisprudenceUrl(
            params.queryText?.trim() || params.cnjNumber?.trim() || ""
          )
        : null,
  };
}

/**
 * Testa a credencial oficial Jusbrasil / Digesto (Bearer Token) em modo somente leitura.
 */
export async function testJusbrasilConnection(apiToken?: string): Promise<{
  ok: boolean;
  status: "CONNECTED" | "NO_TOKEN" | "UNAUTHORIZED" | "UNAVAILABLE";
  message: string;
}> {
  const token = (apiToken || "").trim();
  if (!token) {
    return {
      ok: false,
      status: "NO_TOKEN",
      message:
        "Nenhum Token API Jusbrasil / Digesto configurado. Os links diretos para o portal Jusbrasil já funcionam; insira seu Bearer Token corporativo para captura JSON automática.",
    };
  }

  try {
    const res = await fetch(`${DIGESTO_JUSBRASIL_BASE_URL}/base-tribproc/status`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8_000),
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: "UNAUTHORIZED",
        message:
          "Token Jusbrasil / Digesto recusado (HTTP 401/403). Verifique a chave em op.digesto.com.br.",
      };
    }
    if (res.ok || res.status === 404) {
      return {
        ok: true,
        status: "CONNECTED",
        message:
          "Conexão autenticada com a API oficial Jusbrasil / Digesto (op.digesto.com.br) ativa!",
      };
    }
    return {
      ok: false,
      status: "UNAVAILABLE",
      message: `API Jusbrasil / Digesto retornou HTTP ${res.status}.`,
    };
  } catch {
    return {
      ok: false,
      status: "UNAVAILABLE",
      message:
        "Não foi possível alcançar op.digesto.com.br neste momento (timeout/rede).",
    };
  }
}

/**
 * Executa consulta oficial na API Jusbrasil / Digesto (quando Bearer Token está configurado)
 * e sempre retorna os links oficiais diretos do Jusbrasil para processo, OAB e jurisprudência.
 */
export async function queryJusbrasilIntegration(
  rawInput: JusbrasilSearchInput,
  serverEnvToken?: string
): Promise<JusbrasilIntegrationResponse> {
  const input = jusbrasilSearchInputSchema.parse(rawInput);
  const searchedAt = new Date().toISOString();
  const effectiveToken = (input.apiToken || serverEnvToken || "").trim();
  const directLinks = buildJusbrasilDirectLinks({
    cnjNumber: input.cnjNumber,
    oabNumber: input.oabNumber,
    uf: input.uf,
    queryText: input.queryText,
  });

  if (!effectiveToken) {
    return {
      connected: false,
      mode: "PORTAL_LINKS_ONLY",
      searchedAt,
      readOnlySafeMode: true,
      provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)",
      docsUrl: "https://op.digesto.com.br/doc_api/",
      directLinks,
      hits: [],
      totalCount: 0,
      notice:
        "Links oficiais Jusbrasil gerados com sucesso. Para captura automática de dados JSON/andamentos diretamente na listagem, informe seu Bearer Token corporativo da API Jusbrasil / Digesto (op.digesto.com.br).",
    };
  }

  try {
    let endpoint = "";
    if (input.mode === "CNJ" && input.cnjNumber) {
      const parsed = parseCnjNumber(input.cnjNumber);
      const cnjClean = parsed?.formatted || input.cnjNumber.trim();
      endpoint = `${DIGESTO_JUSBRASIL_BASE_URL}/tribproc/${encodeURIComponent(cnjClean)}?tipo_numero=8`;
    } else if (input.mode === "OAB" && input.oabNumber && input.uf) {
      const cleanOab = normalizeOabNumber(input.oabNumber);
      endpoint = `${DIGESTO_JUSBRASIL_BASE_URL}/tribproc?oab=${encodeURIComponent(cleanOab)}&uf=${encodeURIComponent(input.uf)}`;
    } else if (input.queryText) {
      endpoint = `${DIGESTO_JUSBRASIL_BASE_URL}/tribproc?q=${encodeURIComponent(input.queryText)}`;
    } else {
      return {
        connected: true,
        mode: "API_LIVE",
        searchedAt,
        readOnlySafeMode: true,
        provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)",
        docsUrl: "https://op.digesto.com.br/doc_api/",
        directLinks,
        hits: [],
        totalCount: 0,
        notice: "Informe um número CNJ, OAB + UF ou nome para consultar na API Jusbrasil / Digesto.",
      };
    }

    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${effectiveToken}`,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return {
        connected: false,
        mode: "API_ERROR",
        searchedAt,
        readOnlySafeMode: true,
        provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)",
        docsUrl: "https://op.digesto.com.br/doc_api/",
        directLinks,
        hits: [],
        totalCount: 0,
        notice: `API Jusbrasil / Digesto retornou HTTP ${res.status}. Confira seu Bearer Token ou abra diretamente pelos links oficiais Jusbrasil.`,
      };
    }

    const payload = (await res.json()) as
      | DigestoTribProcPayload
      | DigestoTribProcPayload[]
      | { items?: DigestoTribProcPayload[]; processos?: DigestoTribProcPayload[] };

    const rawList: DigestoTribProcPayload[] = Array.isArray(payload)
      ? payload
      : Array.isArray((payload as { items?: DigestoTribProcPayload[] }).items)
        ? (payload as { items: DigestoTribProcPayload[] }).items
        : Array.isArray((payload as { processos?: DigestoTribProcPayload[] }).processos)
          ? (payload as { processos: DigestoTribProcPayload[] }).processos
          : (payload as DigestoTribProcPayload).numero
            ? [payload as DigestoTribProcPayload]
            : [];

    const hits = rawList
      .map(mapDigestoProcessToHit)
      .filter((h): h is JusbrasilProcessHit => Boolean(h));

    return {
      connected: true,
      mode: "API_LIVE",
      searchedAt,
      readOnlySafeMode: true,
      provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)",
      docsUrl: "https://op.digesto.com.br/doc_api/",
      directLinks,
      hits,
      totalCount: hits.length,
      notice:
        hits.length > 0
          ? `API Jusbrasil / Digesto retornou ${hits.length} processo(s) enriquecido(s) prontos para importação.`
          : "Consulta na API Jusbrasil / Digesto concluída: nenhum registro encontrado para o critério informado.",
    };
  } catch {
    return {
      connected: false,
      mode: "API_ERROR",
      searchedAt,
      readOnlySafeMode: true,
      provider: "Jusbrasil / Digesto API Oficial (op.digesto.com.br)",
      docsUrl: "https://op.digesto.com.br/doc_api/",
      directLinks,
      hits: [],
      totalCount: 0,
      notice:
        "Timeout ou falha de rede ao consultar op.digesto.com.br. Use os links diretos Jusbrasil ou tente novamente.",
    };
  }
}
