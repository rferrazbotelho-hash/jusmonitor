import { z } from "zod";
import { parseCnjNumber } from "./cnj.js";
import { BRAZILIAN_COURTS_CATALOG } from "./courts-catalog.js";

/**
 * Implementação completa do Manual Oficial CNJ:
 * "Padrões de API do PJe" (https://docs.pje.jus.br/manuais-basicos/padroes-de-api-do-pje)
 *
 * Contempla:
 *  - Envelope de resposta padrão ({ status, code, messages, result, page-info })
 *  - Filtros simples (simpleFilter) e complexos (filter — JSON e inline)
 *  - Operadores: eq/==, ne/not-eq/!=, lt/<, gt/>, le/<=, ge/>=, in, not-in, like (*), not-like
 *  - Projeção de campos (fields — JSON e inline)
 *  - Ordenação (order — JSON e inline)
 *  - Paginação (page — JSON e inline -> page-info)
 *  - Mensageria RabbitMQ (exchange "pje-exchange", routingKey <JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO>)
 *  - Conector REST PJe / SSO Keycloak JWT com Allowlist .jus.br e Trava Anti-Ciência
 */

export type PjeResponseStatus = "ok" | "error" | "in-progress";

export interface PjePageInfo {
  current: number;
  last: number;
  size: number;
  count: number;
}

export interface PjeApiResponse<T = unknown> {
  status: PjeResponseStatus;
  code: string;
  messages: string[];
  result: T;
  "page-info"?: PjePageInfo;
}

export function buildPjeOkResponse<T>(
  result: T,
  options?: { code?: string; messages?: string[]; pageInfo?: PjePageInfo }
): PjeApiResponse<T> {
  const res: PjeApiResponse<T> = {
    status: "ok",
    code: options?.code ?? "200",
    messages: options?.messages ?? [],
    result,
  };
  if (options?.pageInfo) {
    res["page-info"] = options.pageInfo;
  }
  return res;
}

export function buildPjeInProgressResponse(
  statusLink: string,
  messages: string[] = []
): PjeApiResponse<{ link: string }> {
  return {
    status: "in-progress",
    code: "202",
    messages,
    result: { link: statusLink },
  };
}

export function buildPjeErrorResponse(
  code: string,
  messages: string[]
): PjeApiResponse<Record<string, never>> {
  return {
    status: "error",
    code,
    messages: messages.length > 0 ? messages : ["Erro ao processar requisição."],
    result: {},
  };
}

// =========================================================================
// OPERADORES E PARSERS OFICIAIS (simpleFilter, filter, fields, order, page)
// =========================================================================

export type PjeFilterOperator =
  | "eq"
  | "not-eq"
  | "lt"
  | "gt"
  | "le"
  | "ge"
  | "in"
  | "not-in"
  | "like"
  | "not-like";

export interface PjeFilterClause {
  field: string;
  operator: PjeFilterOperator;
  value: string | number | boolean | Array<string | number>;
}

export interface PjeOrderSpec {
  field: string;
  direction: "asc" | "desc";
}

export interface PjePaginationParams {
  page: number;
  size: number;
}

function normalizeOperator(raw: string): PjeFilterOperator | null {
  const op = raw.trim().toLowerCase();
  if (op === "eq" || op === "==") return "eq";
  if (op === "ne" || op === "not-eq" || op === "!=") return "not-eq";
  if (op === "lt" || op === "<") return "lt";
  if (op === "gt" || op === ">") return "gt";
  if (op === "le" || op === "<=") return "le";
  if (op === "ge" || op === ">=") return "ge";
  if (op === "in") return "in";
  if (op === "not-in") return "not-in";
  if (op === "like") return "like";
  if (op === "not-like") return "not-like";
  return null;
}

function coerceScalar(raw: string): string | number | boolean {
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (trimmed.toLowerCase() === "true") return true;
  if (trimmed.toLowerCase() === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed) && !/^0\d+/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

/**
 * Parseia ?simpleFilter={"numero":"00012345620182000000"}
 */
export function parsePjeSimpleFilter(raw: string | null | undefined): PjeFilterClause[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    const clauses: PjeFilterClause[] = [];
    for (const [k, v] of Object.entries(parsed)) {
      const field = k.trim();
      if (!field || v === undefined || v === null) continue;
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        clauses.push({ field, operator: "eq", value: v });
      }
    }
    return clauses;
  } catch {
    return [];
  }
}

/**
 * Parseia ?filter=... tanto no formato JSON quanto no formato inline do manual PJe:
 *  - JSON: {"justica-gratuita":{"eq":true},"data-da-distribuicao":[{"ge":"2015-01-01"},{"le":"2015-12-31"}]}
 *  - Inline: numero eq 0001234; situacao not-eq ARQ; classe.codigo in 20,30,40
 */
export function parsePjeComplexFilter(raw: string | null | undefined): PjeFilterClause[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();

  // Formato JSON
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const clauses: PjeFilterClause[] = [];
      for (const [rawField, spec] of Object.entries(obj)) {
        const field = rawField.trim();
        if (!field || !spec) continue;
        const specList = Array.isArray(spec) ? spec : [spec];
        for (const item of specList) {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            for (const [rawOp, val] of Object.entries(item as Record<string, unknown>)) {
              const op = normalizeOperator(rawOp);
              if (!op) continue;
              if (Array.isArray(val)) {
                clauses.push({
                  field,
                  operator: op,
                  value: val.map((x) => (typeof x === "number" ? x : String(x))),
                });
              } else if (
                typeof val === "string" ||
                typeof val === "number" ||
                typeof val === "boolean"
              ) {
                clauses.push({ field, operator: op, value: val });
              }
            }
          }
        }
      }
      return clauses;
    } catch {
      return [];
    }
  }

  // Formato inline: "campo op valor; campo2 op2 valor2"
  const clauses: PjeFilterClause[] = [];
  const segments = trimmed.split(";").map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const match = seg.match(
      /^([a-zA-Z0-9_.-]+)\s+(not-eq|not-in|not-like|eq|ne|lt|gt|le|ge|in|like|==|!=|<=|>=|<|>)\s+(.+)$/i
    );
    if (!match) continue;
    const field = match[1].trim();
    const op = normalizeOperator(match[2]);
    const rawVal = match[3].trim();
    if (!op) continue;
    if (op === "in" || op === "not-in") {
      clauses.push({
        field,
        operator: op,
        value: rawVal
          .replace(/^\[|\]$/g, "")
          .split(",")
          .map((v) => v.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean),
      });
    } else {
      clauses.push({ field, operator: op, value: coerceScalar(rawVal) });
    }
  }
  return clauses;
}

/**
 * Parseia ?fields=["numero","classe.nome"] ou ?fields=numero,classe.nome
 */
export function parsePjeFields(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed) as unknown[];
      return Array.isArray(arr)
        ? arr.map((v) => String(v).trim()).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  }
  return trimmed
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
}

/**
 * Parseia ?order={"data-da-distribuicao":"asc"} ou ?order=data-da-distribuicao asc
 */
export function parsePjeOrder(raw: string | null | undefined): PjeOrderSpec | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, string>;
      const first = Object.entries(obj)[0];
      if (!first) return null;
      return {
        field: first[0].trim(),
        direction: String(first[1]).toLowerCase() === "desc" ? "desc" : "asc",
      };
    } catch {
      return null;
    }
  }
  const parts = trimmed.split(/\s+/);
  if (!parts[0]) return null;
  return {
    field: parts[0].trim(),
    direction: (parts[1] || "asc").toLowerCase() === "desc" ? "desc" : "asc",
  };
}

/**
 * Parseia ?page={"size":20,"page":1} ou ?page=size:20,page:1
 */
export function parsePjePagination(
  raw: string | null | undefined,
  defaults: PjePaginationParams = { page: 1, size: 20 }
): PjePaginationParams {
  if (!raw || !raw.trim()) return defaults;
  const trimmed = raw.trim();
  let page = defaults.page;
  let size = defaults.size;

  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as { page?: number; size?: number };
      if (typeof obj.page === "number" && obj.page >= 1) page = Math.floor(obj.page);
      if (typeof obj.size === "number" && obj.size >= 1) size = Math.min(100, Math.floor(obj.size));
      return { page, size };
    } catch {
      return defaults;
    }
  }

  for (const token of trimmed.split(",")) {
    const [k, v] = token.split(":").map((s) => s.trim().toLowerCase());
    const n = Number(v);
    if (!Number.isFinite(n) || n < 1) continue;
    if (k === "page") page = Math.floor(n);
    if (k === "size") size = Math.min(100, Math.floor(n));
  }
  return { page, size };
}

function getNestedValue(record: Record<string, unknown>, path: string): unknown {
  if (path in record) return record[path];
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, record);
}

function matchesLike(candidate: string, pattern: string): boolean {
  const c = candidate.toLowerCase();
  const p = pattern.toLowerCase();
  const startsWild = p.startsWith("*");
  const endsWild = p.endsWith("*");
  const core = p.replace(/^\*+|\*+$/g, "");
  if (!core) return true;
  if (startsWild && endsWild) return c.includes(core);
  if (endsWild) return c.startsWith(core);
  if (startsWild) return c.endsWith(core);
  return c.includes(core);
}

export function applyPjeFilterToRecords<T extends Record<string, unknown>>(
  records: T[],
  clauses: PjeFilterClause[]
): T[] {
  if (clauses.length === 0) return records;
  return records.filter((rec) =>
    clauses.every((clause) => {
      const val = getNestedValue(rec, clause.field);
      if (val === undefined || val === null) {
        return clause.operator === "not-eq" || clause.operator === "not-in" || clause.operator === "not-like";
      }
      const valStr = String(val).toLowerCase();
      switch (clause.operator) {
        case "eq":
          return valStr === String(clause.value).toLowerCase();
        case "not-eq":
          return valStr !== String(clause.value).toLowerCase();
        case "lt":
          return Number(val) < Number(clause.value) || String(val) < String(clause.value);
        case "gt":
          return Number(val) > Number(clause.value) || String(val) > String(clause.value);
        case "le":
          return Number(val) <= Number(clause.value) || String(val) <= String(clause.value);
        case "ge":
          return Number(val) >= Number(clause.value) || String(val) >= String(clause.value);
        case "in": {
          const list = Array.isArray(clause.value)
            ? clause.value.map((x) => String(x).toLowerCase())
            : [String(clause.value).toLowerCase()];
          return list.includes(valStr);
        }
        case "not-in": {
          const list = Array.isArray(clause.value)
            ? clause.value.map((x) => String(x).toLowerCase())
            : [String(clause.value).toLowerCase()];
          return !list.includes(valStr);
        }
        case "like":
          return matchesLike(String(val), String(clause.value));
        case "not-like":
          return !matchesLike(String(val), String(clause.value));
        default:
          return true;
      }
    })
  );
}

export function applyPjeOrderToRecords<T extends Record<string, unknown>>(
  records: T[],
  order: PjeOrderSpec | null
): T[] {
  if (!order) return records;
  const dir = order.direction === "desc" ? -1 : 1;
  return [...records].sort((a, b) => {
    const va = String(getNestedValue(a, order.field) ?? "");
    const vb = String(getNestedValue(b, order.field) ?? "");
    return va.localeCompare(vb, "pt-BR", { numeric: true }) * dir;
  });
}

export function applyPjeFieldsProjection<T extends Record<string, unknown>>(
  records: T[],
  fields: string[]
): Record<string, unknown>[] {
  if (fields.length === 0) return records;
  return records.map((rec) => {
    const projected: Record<string, unknown> = {};
    for (const f of fields) {
      projected[f] = getNestedValue(rec, f) ?? null;
    }
    return projected;
  });
}

export function paginatePjeRecords<T>(
  records: T[],
  pagination: PjePaginationParams
): { items: T[]; pageInfo: PjePageInfo } {
  const count = records.length;
  const size = Math.max(1, pagination.size);
  const last = Math.max(1, Math.ceil(count / size));
  const current = Math.min(Math.max(1, pagination.page), last);
  const start = (current - 1) * size;
  return {
    items: records.slice(start, start + size),
    pageInfo: { current, last, size, count },
  };
}

// =========================================================================
// MENSAGERIA OFICIAL PJe (RabbitMQ — Exchange "pje-exchange")
// Formato da routingKey: <JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO>
// =========================================================================

export const PJE_EXCHANGE_NAME = "pje-exchange";

export interface ParsedPjeRoutingKey {
  jtr: string;
  grau: string;
  serviceId: string;
  model: string;
  verb: "GET" | "POST" | "PUT" | "DELETE";
  courtAcronym: string | null;
}

export function parsePjeRoutingKey(rawKey: string): ParsedPjeRoutingKey | null {
  const parts = rawKey.trim().split(".");
  if (parts.length !== 5) return null;
  const [jtr, grau, serviceId, model, verbRaw] = parts;
  if (!/^\d{3}$/.test(jtr)) return null;
  if (!/^\d+$/.test(grau)) return null;
  if (!serviceId || !model) return null;
  const verb = verbRaw.toUpperCase();
  if (verb !== "GET" && verb !== "POST" && verb !== "PUT" && verb !== "DELETE") {
    return null;
  }

  const seg = jtr[0];
  const trib = jtr.slice(1, 3);
  const court = BRAZILIAN_COURTS_CATALOG.find(
    (c) => c.segmentCode === seg && c.tribunalCode === trib
  );

  return {
    jtr,
    grau,
    serviceId,
    model,
    verb,
    courtAcronym: court?.acronym ?? null,
  };
}

export const pjeEventMessageSchema = z.object({
  uuid: z.string().trim().min(4).max(120),
  appName: z.string().trim().min(1).max(120),
  appVersion: z.string().trim().min(1).max(40),
  routingKey: z
    .string()
    .trim()
    .refine((k) => parsePjeRoutingKey(k) !== null, {
      message:
        "routingKey inválida. Esperado formato oficial PJe: <JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO> (ex.: 813.1.pje-legacy.ProcessoJudicial.POST)",
    }),
  timestamp: z.string().trim().min(8).max(64),
  "payload-hash": z.string().trim().min(8).max(128),
  payload: z.record(z.unknown()),
  links: z
    .array(
      z.object({
        rel: z.string().trim().min(1),
        link: z.string().trim().min(1),
      })
    )
    .default([]),
});

export type PjeEventMessage = z.infer<typeof pjeEventMessageSchema>;

// =========================================================================
// CONECTOR CLIENTE REST PADRÃO PJe + SSO KEYCLOAK JWT (Anti-SSRF + Anti-Ciência)
// =========================================================================

const FORBIDDEN_PJE_CUSTOM_VERBS = [
  ":intimar",
  ":tomar-ciencia",
  ":registrar-ciencia",
  ":dar-ciencia",
  ":abrir-intimacao",
  ":confirmar-leitura",
];

export const pjeConnectorQuerySchema = z.object({
  baseUrl: z.string().trim().url("URL base do tribunal PJe inválida"),
  moduleName: z.string().trim().min(1).max(60).default("pje-legacy"),
  apiVersion: z.string().trim().regex(/^v\d+$/, "Versão deve seguir v1, v2...").default("v1"),
  resourcePath: z.string().trim().min(1).max(200).default("processos"),
  simpleFilter: z.string().trim().max(400).optional(),
  filter: z.string().trim().max(600).optional(),
  fields: z.string().trim().max(400).optional(),
  order: z.string().trim().max(200).optional(),
  page: z.string().trim().max(100).optional(),
  ssoBearerToken: z.string().trim().max(4096).optional(),
});

export type PjeConnectorQueryInput = z.infer<typeof pjeConnectorQuerySchema>;

export function assertSafePjeEndpoint(fullUrl: string): void {
  const parsed = new URL(fullUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Apenas conexões HTTPS são permitidas no conector padrão PJe.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host.endsWith(".jus.br") && !host.endsWith(".gov.br")) {
    throw new Error(
      `Domínio "${host}" bloqueado pela allowlist Anti-SSRF (permitido somente .jus.br / .gov.br).`
    );
  }
  const lowerFull = fullUrl.toLowerCase();
  for (const verb of FORBIDDEN_PJE_CUSTOM_VERBS) {
    if (lowerFull.includes(verb)) {
      throw new Error(
        `Trava Anti-Ciência (READ_ONLY_SAFE_MODE = true): verbo personalizado "${verb}" bloqueado.`
      );
    }
  }
}

export function buildPjeStandardUrl(input: PjeConnectorQueryInput): string {
  const base = input.baseUrl.replace(/\/+$/, "");
  const mod = input.moduleName.replace(/^\/+|\/+$/g, "");
  const ver = input.apiVersion.replace(/^\/+|\/+$/g, "");
  const res = input.resourcePath.replace(/^\/+/, "");
  const url = new URL(`${base}/${mod}/api/${ver}/${res}`);

  if (input.simpleFilter) url.searchParams.set("simpleFilter", input.simpleFilter);
  if (input.filter) url.searchParams.set("filter", input.filter);
  if (input.fields) url.searchParams.set("fields", input.fields);
  if (input.order) url.searchParams.set("order", input.order);
  if (input.page) url.searchParams.set("page", input.page);

  assertSafePjeEndpoint(url.toString());
  return url.toString();
}

export async function callPjeStandardEndpoint(
  rawInput: PjeConnectorQueryInput
): Promise<PjeApiResponse<unknown> & { requestedUrl: string; readOnlySafeMode: true }> {
  const input = pjeConnectorQuerySchema.parse(rawInput);
  const requestedUrl = buildPjeStandardUrl(input);

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (input.ssoBearerToken?.trim()) {
      headers.Authorization = `Bearer ${input.ssoBearerToken.trim()}`;
    }
    if (typeof window === "undefined") {
      headers["User-Agent"] = "JusMonitor-PJeStandardClient/1.6";
    }

    const res = await fetch(requestedUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    const text = await res.text();
    let parsedJson: unknown = null;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      parsedJson = { rawPreview: text.slice(0, 500) };
    }

    if (
      parsedJson &&
      typeof parsedJson === "object" &&
      "status" in (parsedJson as Record<string, unknown>) &&
      "code" in (parsedJson as Record<string, unknown>)
    ) {
      return {
        ...(parsedJson as PjeApiResponse<unknown>),
        requestedUrl,
        readOnlySafeMode: true,
      };
    }

    if (res.status === 202) {
      return {
        ...buildPjeInProgressResponse(requestedUrl, [
          "Operação assíncrona aceita pelo serviço PJe (HTTP 202).",
        ]),
        requestedUrl,
        readOnlySafeMode: true,
      };
    }

    if (!res.ok) {
      return {
        ...buildPjeErrorResponse(String(res.status), [
          `Serviço PJe respondeu HTTP ${res.status}. Verifique se o tribunal exige Token JWT do SSO PJe-JC / Keycloak.`,
        ]),
        requestedUrl,
        readOnlySafeMode: true,
      };
    }

    return {
      ...buildPjeOkResponse(parsedJson, { code: String(res.status) }),
      requestedUrl,
      readOnlySafeMode: true,
    };
  } catch (err) {
    return {
      ...buildPjeErrorResponse("503", [
        err instanceof Error
          ? `Falha ao conectar ao endpoint PJe: ${err.message}`
          : "Serviço PJe indisponível no momento.",
      ]),
      requestedUrl,
      readOnlySafeMode: true,
    };
  }
}

export function extractCnjFromPjePayload(payload: Record<string, unknown>): string | null {
  const candidates = [
    payload.numero,
    payload.numeroProcesso,
    payload["numero-processo"],
    payload.cnj,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length >= 10) {
      const parsed = parseCnjNumber(c);
      return parsed?.formatted || c.trim();
    }
  }
  return null;
}
