import type * as BuscaProcessosSdkType from "@buscaprocessos/sdk";
import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import { findCourtByAcronym } from "./courts-catalog.js";
import { resolveCourtPortalAccess } from "./court-portals.js";
import type { CountingRegime, JudicialSystem } from "./enums.js";
import { BRAZILIAN_UFS, normalizeOabNumber } from "./states.js";

export const BUSCAPROCESSOS_REPO_URL = "https://github.com/claujs/buscaprocessos-api";
export const BUSCAPROCESSOS_API_BASE_URL = "https://api.buscaprocessos.app.br";
export const BUSCAPROCESSOS_SIGNUP_URL =
  "https://buscaprocessos.app.br/contratar?plano=free&produto=api";
export const BUSCAPROCESSOS_DOCS_URL = "https://docs.buscaprocessos.app.br/docs/sdk";

async function loadBuscaProcessosSdk(): Promise<typeof BuscaProcessosSdkType> {
  const pkgName = "@buscaprocessos/sdk";
  return (await import(/* webpackIgnore: true */ pkgName)) as typeof BuscaProcessosSdkType;
}

export async function verifyBuscaProcessosWebhook(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string
): Promise<boolean> {
  const sdk = await loadBuscaProcessosSdk();
  return sdk.verifyWebhookSignature(rawBody, signatureHeader, secret);
}

export const buscaProcessosInputSchema = z.object({
  mode: z
    .enum(["BALANCE", "OAB", "CNJ", "CPF_CNPJ", "PRECATORIOS", "MONITOR"])
    .default("OAB"),
  oabNumber: z.string().trim().max(20).optional(),
  uf: z.enum(BRAZILIAN_UFS).optional(),
  cnjNumber: z.string().trim().max(40).optional(),
  cpfCnpj: z.string().trim().max(25).optional(),
  apiKey: z.string().trim().max(512).optional(),
  page: z.number().int().min(1).max(50).default(1),
});

export type BuscaProcessosInput = z.input<typeof buscaProcessosInputSchema>;

export interface BuscaProcessosNormalizedHit {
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
  lastMovementAt: string;
  lastMovementSummary: string;
  tokenA3LoginUrl: string;
  publicConsultationUrl: string;
  jusbrasilProcessUrl: string;
}

export interface BuscaProcessosResponse {
  ok: boolean;
  mode: "API_LIVE" | "NEEDS_API_KEY" | "API_ERROR";
  action: z.infer<typeof buscaProcessosInputSchema>["mode"];
  sdkPackage: "@buscaprocessos/sdk@1.0.0";
  baseUrl: string;
  searchedAt: string;
  readOnlySafeMode: true;
  balance?: {
    credits: number;
    currency: string;
    accountStatus: string;
  };
  monitorCreated?: {
    cnjNumber: string;
    frequency: string;
    rawId?: string;
  };
  hits: BuscaProcessosNormalizedHit[];
  rawSummaryCount: number;
  notice: string;
}

function extractRawRows(payload: Record<string, unknown>): Array<Record<string, unknown>> {
  const data = payload.data;
  if (Array.isArray(data)) {
    return data.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"));
  }
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as Array<Record<string, unknown>>;
    if (Array.isArray(obj.processos)) return obj.processos as Array<Record<string, unknown>>;
    if (Array.isArray(obj.intimacoes)) return obj.intimacoes as Array<Record<string, unknown>>;
    if (Array.isArray(obj.precatorios)) return obj.precatorios as Array<Record<string, unknown>>;
    if (obj.numero_cnj || obj.numeroProcesso || obj.cnj || obj.numero_processo) {
      return [obj];
    }
  }
  if (Array.isArray(payload.items)) return payload.items as Array<Record<string, unknown>>;
  return [];
}

function normalizeRecord(
  row: Record<string, unknown>,
  fallbackIndex: number,
  fallbackCnj?: string
): BuscaProcessosNormalizedHit | null {
  const rawCnj = String(
    row.numero_cnj ??
      row.numeroProcesso ??
      row.numero_processo ??
      row.cnj ??
      fallbackCnj ??
      ""
  ).trim();
  if (!rawCnj) return null;

  const parsed = parseCnjNumber(rawCnj);
  const cnjFormatted = parsed?.formatted || rawCnj;
  const tribunalSigla = String(row.tribunal ?? row.sigla_tribunal ?? "").trim();
  const court =
    parsed?.court || (tribunalSigla ? findCourtByAcronym(tribunalSigla) ?? null : null);
  const portal = resolveCourtPortalAccess({
    cnjNumber: cnjFormatted,
    courtAcronym: court?.acronym || tribunalSigla || undefined,
    system: court?.primarySystem,
    proceduralClass: String(row.classe ?? ""),
  });

  const parties =
    String(row.partes ?? row.titulo ?? "").trim() ||
    [row.autor, row.reu].filter(Boolean).join(" × ") ||
    `Processo ${cnjFormatted} (${portal.courtAcronym})`;

  const excerpt = String(
    row.conteudo ??
      row.texto ??
      row.ultima_movimentacao ??
      row.resumo ??
      row.assunto ??
      "Registro retornado via SDK oficial @buscaprocessos/sdk."
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);

  return {
    id: String(row.id ?? row.uuid ?? `bp-${fallbackIndex}-${cnjFormatted}`),
    cnjNumber: cnjFormatted,
    checkDigitValid: parsed?.checkDigitValid ?? false,
    courtAcronym: portal.courtAcronym,
    courtName: portal.courtName,
    uf: court?.uf || "BR",
    system: portal.system,
    countingRegime: court?.defaultCountingRegime || "CPC_BUSINESS_DAYS",
    courtUnit: String(row.orgao_julgador ?? row.vara ?? `Órgão Julgador — ${portal.courtAcronym}`),
    proceduralClass: String(row.classe ?? row.tipo ?? "Processo Judicial"),
    subject: String(row.assunto ?? "BuscaProcessos API"),
    partiesSummary: parties,
    lastMovementAt: String(
      row.data_disponibilizacao ??
        row.data_ultima_movimentacao ??
        row.data_distribuicao ??
        new Date().toISOString()
    ).slice(0, 10),
    lastMovementSummary: excerpt,
    tokenA3LoginUrl: portal.tokenA3LoginUrl,
    publicConsultationUrl: portal.publicConsultationUrl,
    jusbrasilProcessUrl: portal.jusbrasilProcessUrl,
  };
}

/**
 * Conector oficial usando `@buscaprocessos/sdk` (https://github.com/claujs/buscaprocessos-api).
 * Suporta consulta de saldo (0 créditos), processos por CPF/CNPJ, capa por CNJ,
 * intimações por OAB, triagem de precatórios/RPVs e monitoramento diário com webhook.
 */
export async function queryBuscaProcessosIntegration(
  rawInput: BuscaProcessosInput,
  serverApiKey?: string
): Promise<BuscaProcessosResponse> {
  const input = buscaProcessosInputSchema.parse(rawInput);
  const searchedAt = new Date().toISOString();
  const effectiveKey = (input.apiKey || serverApiKey || "").trim();

  if (!effectiveKey) {
    return {
      ok: true,
      mode: "NEEDS_API_KEY",
      action: input.mode,
      sdkPackage: "@buscaprocessos/sdk@1.0.0",
      baseUrl: BUSCAPROCESSOS_API_BASE_URL,
      searchedAt,
      readOnlySafeMode: true,
      hits: [],
      rawSummaryCount: 0,
      notice:
        "SDK @buscaprocessos/sdk v1.0.0 instalado e pronto! Informe sua chave BUSCAPROCESSOS_API_KEY (plano gratuito disponível em buscaprocessos.app.br) para consultas ao vivo de processos, CPF/CNPJ, OAB, precatórios e monitoramento diário.",
    };
  }

  const sdk = await loadBuscaProcessosSdk();
  const client = new sdk.BuscaProcessosClient({
    apiKey: effectiveKey,
    maxWaitMs: 12_000,
  });

  try {
    if (input.mode === "BALANCE") {
      const res = await client.consultarSaldo();
      return {
        ok: true,
        mode: "API_LIVE",
        action: "BALANCE",
        sdkPackage: "@buscaprocessos/sdk@1.0.0",
        baseUrl: BUSCAPROCESSOS_API_BASE_URL,
        searchedAt,
        readOnlySafeMode: true,
        balance: res.data,
        hits: [],
        rawSummaryCount: 0,
        notice: `Conexão BuscaProcessos ATIVA! Saldo: ${res.data.credits} crédito(s) (${res.data.currency}) · Status: ${res.data.accountStatus}.`,
      };
    }

    if (input.mode === "MONITOR") {
      const cnj = (input.cnjNumber || "").trim();
      if (!cnj || !sdk.isValidCnj(cnj)) {
        return {
          ok: false,
          mode: "API_ERROR",
          action: "MONITOR",
          sdkPackage: "@buscaprocessos/sdk@1.0.0",
          baseUrl: BUSCAPROCESSOS_API_BASE_URL,
          searchedAt,
          readOnlySafeMode: true,
          hits: [],
          rawSummaryCount: 0,
          notice: "Informe um número CNJ válido (20 dígitos) para ativar o monitoramento diário.",
        };
      }
      const res = await client.criarMonitoramentoProcesso({
        numero_cnj: cnj,
        frequencia: "DIARIA",
      });
      const dataObj = (res.data ?? res) as Record<string, unknown>;
      return {
        ok: true,
        mode: "API_LIVE",
        action: "MONITOR",
        sdkPackage: "@buscaprocessos/sdk@1.0.0",
        baseUrl: BUSCAPROCESSOS_API_BASE_URL,
        searchedAt,
        readOnlySafeMode: true,
        monitorCreated: {
          cnjNumber: cnj,
          frequency: "DIARIA",
          rawId: dataObj.id ? String(dataObj.id) : undefined,
        },
        hits: [],
        rawSummaryCount: 1,
        notice: `Monitoramento diário ativado na BuscaProcessos API para ${cnj} (webhook nova_movimentacao).`,
      };
    }

    let rawPayload: Record<string, unknown> = {};
    let fallbackCnj: string | undefined;

    if (input.mode === "CNJ") {
      const cnj = (input.cnjNumber || "").trim();
      if (!cnj) throw new Error("Informe um número CNJ para consultar na BuscaProcessos API.");
      fallbackCnj = cnj;
      rawPayload = await client.consultarProcessoPorCnj(cnj);
    } else if (input.mode === "CPF_CNPJ") {
      const doc = (input.cpfCnpj || "").replace(/\D/g, "");
      if (doc.length < 11) {
        throw new Error("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      }
      rawPayload = await client.listarProcessosPorDocumento({
        cpfCnpj: doc,
        limit: 100,
        page: input.page,
      });
    } else if (input.mode === "PRECATORIOS") {
      const doc = (input.cpfCnpj || "").replace(/\D/g, "");
      rawPayload = await client.listarPrecatorios(doc ? { cpf_cnpj: doc } : {});
    } else {
      const oab = normalizeOabNumber(input.oabNumber || "");
      const uf = input.uf || "MG";
      if (!oab) throw new Error("Informe o número da OAB para consultar intimações.");
      rawPayload = await client.listarIntimacoesOab({
        uf,
        numero: oab,
        page: input.page,
      });
    }

    const rows = extractRawRows(rawPayload);
    const hits = rows
      .map((r, idx) => normalizeRecord(r, idx, fallbackCnj))
      .filter((v): v is BuscaProcessosNormalizedHit => Boolean(v));

    return {
      ok: true,
      mode: "API_LIVE",
      action: input.mode,
      sdkPackage: "@buscaprocessos/sdk@1.0.0",
      baseUrl: BUSCAPROCESSOS_API_BASE_URL,
      searchedAt,
      readOnlySafeMode: true,
      hits,
      rawSummaryCount: rows.length,
      notice:
        hits.length > 0
          ? `BuscaProcessos API retornou ${hits.length} registro(s) prontos para seleção e importação.`
          : "Consulta concluída na BuscaProcessos API sem registros para os critérios informados.",
    };
  } catch (err) {
    const apiErr = err instanceof sdk.BuscaProcessosApiError ? err : null;
    return {
      ok: false,
      mode: "API_ERROR",
      action: input.mode,
      sdkPackage: "@buscaprocessos/sdk@1.0.0",
      baseUrl: BUSCAPROCESSOS_API_BASE_URL,
      searchedAt,
      readOnlySafeMode: true,
      hits: [],
      rawSummaryCount: 0,
      notice: apiErr
        ? `BuscaProcessos API retornou HTTP ${apiErr.status} (${apiErr.code}): ${apiErr.message}`
        : `Erro na BuscaProcessos API: ${err instanceof Error ? err.message : "indisponível"}`,
    };
  }
}
