/**
 * Raio X Pré-Protocolo — motor 100% determinístico de auditoria de erros de desatenção
 * em petições e peças jurídicas (baseado na skill `.agents/skills/raio-x-pre-protocolo`).
 *
 * - NÃO avalia mérito, tese ou estratégia.
 * - NÃO valida a existência de julgados (apenas lista as citações para conferência manual).
 * - NUNCA declara a peça "aprovada" ou "pronta para protocolar".
 * - NUNCA altera o texto: apenas aponta, localiza e sugere.
 * - Roda localmente (navegador / desktop), sem enviar o conteúdo da peça a terceiros.
 */

export type RaioXSeverity = "GRAVE" | "CONFERIR";

export type RaioXBlockKey =
  | "PLACEHOLDERS"
  | "CPF_CNPJ"
  | "ANEXOS"
  | "DATAS"
  | "VALORES"
  | "NUMERACAO"
  | "FECHAMENTO"
  | "SOBRAS_OUTRO_CASO"
  | "CITACOES"
  | "TEXTO_IA";

export const RAIO_X_BLOCKS: ReadonlyArray<{ key: RaioXBlockKey; label: string; layer: 1 | 2 }> = [
  { key: "PLACEHOLDERS", label: "Placeholders de modelo esquecidos", layer: 1 },
  { key: "CPF_CNPJ", label: "CPF e CNPJ (dígito verificador)", layer: 1 },
  { key: "ANEXOS", label: "Referências cruzadas de anexos", layer: 1 },
  { key: "DATAS", label: "Datas", layer: 1 },
  { key: "VALORES", label: "Valores (número × extenso e somas)", layer: 1 },
  { key: "NUMERACAO", label: "Numeração de tópicos e pedidos", layer: 1 },
  { key: "FECHAMENTO", label: "Campos de fechamento", layer: 1 },
  { key: "SOBRAS_OUTRO_CASO", label: "Sobras de outro caso", layer: 2 },
  { key: "CITACOES", label: "Citações de jurisprudência e doutrina", layer: 2 },
  { key: "TEXTO_IA", label: "Instruções de IA esquecidas no texto", layer: 2 },
];

export const RAIO_X_CLOSING_NOTICE =
  "Auditoria de desatenção concluída. O mérito, a tese e a decisão de protocolar são seus. Esta skill não substitui a revisão do advogado que assina.";

export const RAIO_X_CITATIONS_NOTICE =
  "Confira cada citação na base oficial do tribunal antes do protocolo. Esta skill não verifica a existência de julgados.";

export interface RaioXLocation {
  line: number;
  excerpt: string;
}

export interface RaioXFinding {
  id: string;
  severity: RaioXSeverity;
  block: RaioXBlockKey;
  what: string;
  where: RaioXLocation | null;
  /** GRAVE: como corrigir · CONFERIR: por que chamou atenção */
  guidance: string;
}

export interface RaioXCitation {
  id: string;
  citation: string;
  where: RaioXLocation;
}

export interface RaioXBlockSummary {
  key: RaioXBlockKey;
  label: string;
  layer: 1 | 2;
  graves: number;
  conferir: number;
  citations: number;
  nothingFound: boolean;
}

export interface RaioXReport {
  documentLabel: string;
  analyzedAt: string;
  referenceDate: string;
  documentDate: string | null;
  lineCount: number;
  wordCount: number;
  attachmentsListProvided: boolean;
  incompleteReason: string | null;
  graves: RaioXFinding[];
  conferir: RaioXFinding[];
  citations: RaioXCitation[];
  blocks: RaioXBlockSummary[];
  citationsNotice: string;
  closingNotice: string;
}

export interface RaioXInput {
  text: string;
  /** Lista de documentos que acompanha a peça (um por linha). Opcional. */
  attachmentsList?: string;
  documentLabel?: string;
  /** Data de referência (hoje). Injetável para testes determinísticos. */
  referenceDate?: Date;
}

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

const LB = "(?<![\\p{L}\\p{N}])";
const RB = "(?![\\p{L}\\p{N}])";

function rx(source: string, flags = "giu"): RegExp {
  return new RegExp(source, flags);
}

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function formatBr(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function brl(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

class DocContext {
  readonly text: string;
  readonly folded: string;
  readonly lines: string[];
  private readonly lineStarts: number[];

  constructor(text: string) {
    this.text = text;
    const folded = stripAccents(text).toLowerCase();
    this.folded = folded.length === text.length ? folded : text.toLowerCase();
    this.lines = text.split("\n");
    this.lineStarts = [];
    let acc = 0;
    for (const l of this.lines) {
      this.lineStarts.push(acc);
      acc += l.length + 1;
    }
  }

  lineAt(index: number): number {
    let lo = 0;
    let hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  }

  lineStart(line: number): number {
    return this.lineStarts[line - 1] ?? 0;
  }

  loc(index: number, length = 0): RaioXLocation {
    const line = this.lineAt(index);
    const raw = this.lines[line - 1] ?? "";
    const col = index - this.lineStart(line);
    let excerpt: string;
    if (raw.trim().length <= 180) {
      excerpt = raw.trim();
    } else {
      const start = Math.max(0, col - 70);
      const end = Math.min(raw.length, col + Math.max(length, 1) + 90);
      excerpt = `${start > 0 ? "…" : ""}${raw.slice(start, end).trim()}${end < raw.length ? "…" : ""}`;
    }
    return { line, excerpt };
  }

  locLine(line: number): RaioXLocation {
    return { line, excerpt: (this.lines[line - 1] ?? "").trim().slice(0, 180) };
  }
}

type DraftFinding = Omit<RaioXFinding, "id">;

class FindingCollector {
  readonly items: DraftFinding[] = [];
  private readonly seen = new Set<string>();

  add(f: DraftFinding): void {
    const key = `${f.block}|${f.severity}|${f.where?.line ?? "-"}|${f.what}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.items.push(f);
  }
}

// ---------------------------------------------------------------------------
// CPF / CNPJ (dígito verificador — inclui CNPJ alfanumérico IN RFB 2.229/2024)
// ---------------------------------------------------------------------------

export function isValidCpf(input: string): boolean {
  const d = input.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function isValidCnpj(input: string): boolean {
  const c = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (c.length !== 14 || !/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const val = (ch: string): number => ch.charCodeAt(0) - 48;
  const calc = (len: 12 | 13): number => {
    const weights =
      len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += val(c[i]) * weights[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

// ---------------------------------------------------------------------------
// Número por extenso (pt-BR)
// ---------------------------------------------------------------------------

const NUM_WORDS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
  oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14,
  quinze: 15, dezesseis: 16, dezasseis: 16, dezessete: 17, dezassete: 17, dezoito: 18,
  dezenove: 19, dezanove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
  cincoenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400,
  quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900,
  novecentas: 900,
};

const SCALE_WORDS: Record<string, number> = {
  mil: 1e3, milhao: 1e6, milhoes: 1e6, bilhao: 1e9, bilhoes: 1e9, trilhao: 1e12, trilhoes: 1e12,
};

const EXTENSO_FILLER = new Set(["e", "de", "do", "da"]);

function hasNumberWord(raw: string): boolean {
  const tokens = stripAccents(raw.toLowerCase()).split(/[^a-z]+/);
  return tokens.some((t) => t in NUM_WORDS || t in SCALE_WORDS);
}

/** Converte um valor por extenso (pt-BR) em número. Retorna null quando não interpretável. */
export function parseExtensoPtBr(raw: string): { value: number; kind: "MONEY" | "NUMBER" } | null {
  const norm = stripAccents(raw.toLowerCase())
    .replace(/[-,;:.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!norm) return null;
  let total = 0;
  let current = 0;
  let integerPart: number | null = null;
  let cents: number | null = null;
  let any = false;
  let money = false;
  for (const t of norm.split(" ")) {
    if (EXTENSO_FILLER.has(t)) continue;
    if (t in NUM_WORDS) {
      current += NUM_WORDS[t];
      any = true;
    } else if (t in SCALE_WORDS) {
      total += (current === 0 ? 1 : current) * SCALE_WORDS[t];
      current = 0;
      any = true;
    } else if (t === "real" || t === "reais") {
      integerPart = total + current;
      total = 0;
      current = 0;
      money = true;
    } else if (t === "centavo" || t === "centavos") {
      cents = total + current;
      total = 0;
      current = 0;
      money = true;
    } else {
      return null;
    }
  }
  if (!any) return null;
  if (money) {
    if (total + current !== 0) return null;
    const c = cents ?? 0;
    if (c >= 100) return null;
    return { value: Math.round(((integerPart ?? 0) + c / 100) * 100) / 100, kind: "MONEY" };
  }
  return { value: total + current, kind: "NUMBER" };
}

function parseBrNumber(raw: string): number {
  const s = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/\./g, "");
  return Number(s);
}

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8,
  setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

const MONTH_RX = "janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";

interface FoundDate {
  index: number;
  length: number;
  raw: string;
  y: number;
  m: number;
  d: number;
  valid: boolean;
  iso: string | null;
}

function collectDates(ctx: DocContext): FoundDate[] {
  const out: FoundDate[] = [];
  const push = (index: number, raw: string, d: number, m: number, y: number) => {
    const valid = m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, Math.min(Math.max(m, 1), 12));
    out.push({ index, length: raw.length, raw, y, m, d, valid, iso: valid ? toIsoDate(y, m, d) : null });
  };
  for (const mt of ctx.text.matchAll(rx(`${LB}(\\d{1,2})([\\/-])(\\d{1,2})\\2(\\d{4})${RB}`))) {
    const y = Number(mt[4]);
    if (y < 1900 || y > 2100) continue;
    push(mt.index ?? 0, mt[0], Number(mt[1]), Number(mt[3]), y);
  }
  for (const mt of ctx.text.matchAll(
    rx(`${LB}(\\d{1,2}|1º|1°|primeiro)\\s+de\\s+(${MONTH_RX})\\s+de\\s+(\\d{4})${RB}`)
  )) {
    const dRaw = mt[1].toLowerCase();
    const d = dRaw === "primeiro" || dRaw.startsWith("1º") || dRaw.startsWith("1°") ? 1 : Number(dRaw);
    const m = MONTHS[stripAccents(mt[2].toLowerCase())] ?? 0;
    push(mt.index ?? 0, mt[0], d, m, Number(mt[3]));
  }
  return out.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------
// Blocos de verificação
// ---------------------------------------------------------------------------

const BRACKET_ALLOWED = new Set([
  "...", "…", "sic", "sic!", "grifo", "grifos", "grifo nosso", "grifos nossos", "g.n.", "g.n",
  "gn", "destaque", "destaques", "destaque nosso", "destaques nossos", "negrito nosso",
  "nosso", "original", "omissis", "x", " ", "",
]);

function checkPlaceholders(ctx: DocContext, out: FindingCollector): void {
  const add = (index: number, length: number, what: string) =>
    out.add({
      severity: "GRAVE",
      block: "PLACEHOLDERS",
      what,
      where: ctx.loc(index, length),
      guidance: "Substitua o campo pelo dado real do caso ou remova o trecho do modelo.",
    });

  for (const mt of ctx.text.matchAll(/\[([^\]\n]{0,80})\]/g)) {
    const inner = stripAccents(mt[1].trim().toLowerCase());
    if (BRACKET_ALLOWED.has(inner) || /^\d{1,3}$/.test(inner) || /^[a-z]$/.test(inner)) continue;
    add(mt.index ?? 0, mt[0].length, `Campo de modelo entre colchetes: "${mt[0]}"`);
  }
  for (const mt of ctx.text.matchAll(/\{\{[^}\n]{0,80}\}\}|<<[^>\n]{1,60}>>/g)) {
    add(mt.index ?? 0, mt[0].length, `Variável de template não preenchida: "${mt[0]}"`);
  }
  for (const mt of ctx.text.matchAll(rx(`${LB}(?:X{4,}|x{3,})${RB}`, "gu"))) {
    add(mt.index ?? 0, mt[0].length, `Marcador "${mt[0]}" esquecido`);
  }
  for (const mt of ctx.text.matchAll(/_{4,}/g)) {
    const line = ctx.lineAt(mt.index ?? 0);
    const raw = (ctx.lines[line - 1] ?? "").trim();
    if (/^[_\s]+$/.test(raw)) continue; // linha de assinatura
    add(mt.index ?? 0, mt[0].length, `Lacuna "${mt[0]}" não preenchida`);
  }
  for (const mt of ctx.folded.matchAll(
    rx(
      `${LB}(digite aqui|completar aqui|nome do cliente|nome da parte|fulano de tal|fulano|beltrano|ciclano|lorem ipsum)${RB}`
    )
  )) {
    add(mt.index ?? 0, mt[0].length, `Expressão típica de modelo: "${ctx.text.slice(mt.index ?? 0, (mt.index ?? 0) + mt[0].length)}"`);
  }
  for (const mt of ctx.folded.matchAll(rx(`${LB}(inserir|preencher)${RB}`))) {
    out.add({
      severity: "CONFERIR",
      block: "PLACEHOLDERS",
      what: `Instrução de preenchimento: "${ctx.text.slice(mt.index ?? 0, (mt.index ?? 0) + mt[0].length)}"`,
      where: ctx.loc(mt.index ?? 0, mt[0].length),
      guidance: "Palavra comum em modelos (\"inserir/preencher\"). Confirme que não é sobra de instrução do template.",
    });
  }
}

function checkCpfCnpj(ctx: DocContext, out: FindingCollector): void {
  const seen = new Set<number>();
  const report = (index: number, raw: string, type: "CPF" | "CNPJ") => {
    if (seen.has(index)) return;
    seen.add(index);
    const digits = raw.toUpperCase().replace(/[^0-9A-Z]/g, "");
    const valid = type === "CPF" ? isValidCpf(digits) : isValidCnpj(digits);
    if (valid) return;
    const generic = /^(.)\1+$/.test(digits);
    out.add({
      severity: "GRAVE",
      block: "CPF_CNPJ",
      what: generic
        ? `${type} genérico/zerado "${raw}" (provável sobra de modelo)`
        : `${type} "${raw}" com dígito verificador inválido`,
      where: ctx.loc(index, raw.length),
      guidance: `Confira o ${type} no documento original da parte e corrija os dígitos.`,
    });
  };
  for (const mt of ctx.text.matchAll(rx(`${LB}\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}${RB}`))) {
    report(mt.index ?? 0, mt[0], "CPF");
  }
  for (const mt of ctx.text.matchAll(rx(`${LB}CPF(?:\\/MF)?\\s*(?:n[º°o.]*|sob\\s+o\\s+n[º°o.]*|:)?\\s*(\\d{11})${RB}`))) {
    const idx = (mt.index ?? 0) + mt[0].lastIndexOf(mt[1]);
    report(idx, mt[1], "CPF");
  }
  for (const mt of ctx.text.matchAll(rx(`${LB}[0-9A-Z]{2}\\.[0-9A-Z]{3}\\.[0-9A-Z]{3}\\/[0-9A-Z]{4}-\\d{2}${RB}`, "gu"))) {
    report(mt.index ?? 0, mt[0], "CNPJ");
  }
  for (const mt of ctx.text.matchAll(rx(`${LB}CNPJ(?:\\/MF)?\\s*(?:n[º°o.]*|sob\\s+o\\s+n[º°o.]*|:)?\\s*(\\d{14})${RB}`))) {
    const idx = (mt.index ?? 0) + mt[0].lastIndexOf(mt[1]);
    report(idx, mt[1], "CNPJ");
  }
}

function romanToInt(value: string): number | null {
  const s = value.toUpperCase();
  if (!s || !/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) return null;
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]];
    const next = map[s[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

function checkAttachments(ctx: DocContext, attachmentsList: string, out: FindingCollector): void {
  interface Ref { key: string; label: string; index: number; length: number }
  const refs: Ref[] = [];
  for (const mt of ctx.text.matchAll(
    rx(`${LB}(doc(?:umento)?s?\\.?|anexo)\\s*(?:n[º°o.]*\\s*)?(\\d{1,3}|[IVXLC]{1,6})${RB}`)
  )) {
    const rawId = mt[2];
    const num = /^\d+$/.test(rawId) ? Number(rawId) : romanToInt(rawId);
    if (num === null || num === 0) continue;
    refs.push({ key: String(num), label: mt[0].trim(), index: mt.index ?? 0, length: mt[0].length });
  }
  const genericMatches = [
    ...ctx.folded.matchAll(rx(`${LB}(?:documentos?|comprovantes?)\\s+(?:em\\s+)?anex[oa]s?${RB}|${LB}(?:em|no)\\s+anexo${RB}`)),
  ];

  const listLines = attachmentsList
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (listLines.length === 0) {
    const byKey = new Map<string, Ref>();
    for (const r of refs) if (!byKey.has(r.key)) byKey.set(r.key, r);
    for (const r of byKey.values()) {
      out.add({
        severity: "CONFERIR",
        block: "ANEXOS",
        what: `Referência a anexo "${r.label}" — lista de documentos não fornecida`,
        where: ctx.loc(r.index, r.length),
        guidance: "Sem a lista de anexos não é possível confirmar se este documento existe. Informe a lista para a conferência cruzada.",
      });
    }
    if (genericMatches.length > 0) {
      const first = genericMatches[0];
      out.add({
        severity: "CONFERIR",
        block: "ANEXOS",
        what: `${genericMatches.length} menção(ões) genérica(s) a documento anexo sem identificação`,
        where: ctx.loc(first.index ?? 0, first[0].length),
        guidance: "Confira se todos os documentos mencionados \"em anexo\" de fato acompanham a peça.",
      });
    }
    return;
  }

  const listed = new Map<string, string>();
  listLines.forEach((line, i) => {
    const mt =
      line.match(rx(`^(?:doc(?:umento)?s?\\.?|anexo)?\\s*(?:n[º°o.]*\\s*)?(\\d{1,3}|[IVXLC]{1,6})${RB}`, "iu")) ??
      null;
    let key = String(i + 1);
    if (mt) {
      const num = /^\d+$/.test(mt[1]) ? Number(mt[1]) : romanToInt(mt[1]);
      if (num) key = String(num);
    }
    if (!listed.has(key)) listed.set(key, line);
  });

  const cited = new Set<string>();
  for (const r of refs) {
    cited.add(r.key);
    if (!listed.has(r.key)) {
      out.add({
        severity: "GRAVE",
        block: "ANEXOS",
        what: `Referência órfã: "${r.label}" não consta na lista de documentos`,
        where: ctx.loc(r.index, r.length),
        guidance: "Junte o documento citado à lista de anexos ou corrija a numeração da referência.",
      });
    }
  }
  for (const [key, line] of listed) {
    if (!cited.has(key) && refs.length > 0) {
      out.add({
        severity: "CONFERIR",
        block: "ANEXOS",
        what: `Documento listado nunca citado no corpo da peça: "${line.slice(0, 90)}"`,
        where: null,
        guidance: "Documento na lista sem referência no texto. Verifique se faltou a citação ou se o anexo é desnecessário.",
      });
    }
  }
}

const FUTURE_CONTEXT = [
  "ate", "prazo", "vencimento", "vence", "designad", "audiencia", "proxim", "a partir",
  "vigencia", "sera", "devera", "agendad", "previst", "termino", "expira", "pauta", "pericia",
];

function checkDates(
  ctx: DocContext,
  dates: FoundDate[],
  closing: { iso: string; index: number } | null,
  ref: Date,
  out: FindingCollector
): void {
  const refIso = toIsoDate(ref.getFullYear(), ref.getMonth() + 1, ref.getDate());
  for (const dt of dates) {
    if (!dt.valid) {
      out.add({
        severity: "GRAVE",
        block: "DATAS",
        what: `Data impossível: "${dt.raw}"`,
        where: ctx.loc(dt.index, dt.length),
        guidance: "Corrija o dia/mês — esta data não existe no calendário.",
      });
    }
  }
  const baseIso = closing?.iso ?? refIso;
  if (closing) {
    const doc = new Date(`${closing.iso}T12:00:00`);
    const refNoon = new Date(`${refIso}T12:00:00`);
    const diffDays = Math.round((refNoon.getTime() - doc.getTime()) / 86400000);
    const docYear = Number(closing.iso.slice(0, 4));
    if (docYear < ref.getFullYear()) {
      out.add({
        severity: "GRAVE",
        block: "DATAS",
        what: `Peça datada de ${formatBr(closing.iso)} — ano anterior ao atual (${ref.getFullYear()})`,
        where: ctx.loc(closing.index),
        guidance: "Atualize a data de fechamento para a data do protocolo.",
      });
    } else if (diffDays < -1) {
      out.add({
        severity: "CONFERIR",
        block: "DATAS",
        what: `Data de fechamento no futuro (${formatBr(closing.iso)})`,
        where: ctx.loc(closing.index),
        guidance: "A peça está datada depois de hoje. Confirme se a data é intencional.",
      });
    } else if (diffDays > 30) {
      out.add({
        severity: "CONFERIR",
        block: "DATAS",
        what: `Data de fechamento há ${diffDays} dias (${formatBr(closing.iso)})`,
        where: ctx.loc(closing.index),
        guidance: "A data de fechamento parece antiga para um protocolo agora.",
      });
    }
  }
  for (const dt of dates) {
    if (!dt.valid || !dt.iso || (closing && dt.index === closing.index)) continue;
    if (dt.iso <= baseIso) continue;
    const before = ctx.folded.slice(Math.max(0, dt.index - 90), dt.index);
    if (FUTURE_CONTEXT.some((w) => before.includes(w))) continue;
    out.add({
      severity: "CONFERIR",
      block: "DATAS",
      what: `Data ${formatBr(dt.iso)} posterior à data da peça (${formatBr(baseIso)})`,
      where: ctx.loc(dt.index, dt.length),
      guidance: "Se a data se refere a um fato já ocorrido, há incoerência cronológica.",
    });
  }
}

function checkValues(ctx: DocContext, out: FindingCollector): void {
  // Moeda: R$ 1.234,56 (mil duzentos e trinta e quatro reais e cinquenta e seis centavos)
  for (const mt of ctx.text.matchAll(
    /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*\(\s*([^()]{3,260}?)\s*\)/g
  )) {
    const numeric = parseBrNumber(mt[1]);
    const ext = mt[2];
    if (!hasNumberWord(ext)) continue;
    const parsed = parseExtensoPtBr(ext);
    const where = ctx.loc(mt.index ?? 0, mt[0].length);
    if (!parsed) {
      out.add({
        severity: "CONFERIR",
        block: "VALORES",
        what: `Não foi possível interpretar o extenso de R$ ${mt[1]}`,
        where,
        guidance: "Releia o valor por extenso — pode haver erro de digitação ou palavra fora do padrão.",
      });
      continue;
    }
    if (Math.abs(parsed.value - numeric) > 0.005) {
      out.add({
        severity: "GRAVE",
        block: "VALORES",
        what: `Valor em número (${brl(numeric)}) não bate com o extenso (${brl(parsed.value)})`,
        where,
        guidance: "Corrija o número ou o extenso para que representem o mesmo valor.",
      });
    }
  }
  // Percentuais: 10% (dez por cento)
  for (const mt of ctx.text.matchAll(/(\d{1,3})\s*%\s*\(\s*([^()]{3,80}?)\s*\)/g)) {
    const ext = stripAccents(mt[2].toLowerCase()).replace(/por\s*cento/g, "").trim();
    if (!hasNumberWord(ext) || /virgula/.test(ext)) continue;
    const parsed = parseExtensoPtBr(ext);
    if (parsed && parsed.kind === "NUMBER" && parsed.value !== Number(mt[1])) {
      out.add({
        severity: "GRAVE",
        block: "VALORES",
        what: `Percentual ${mt[1]}% não bate com o extenso (${parsed.value}%)`,
        where: ctx.loc(mt.index ?? 0, mt[0].length),
        guidance: "Ajuste o número ou o extenso do percentual.",
      });
    }
  }
  // Quantidades: 15 (quinze) dias
  for (const mt of ctx.text.matchAll(
    rx(
      `${LB}(\\d{1,4})\\s*\\(\\s*([\\p{L}\\s-]{3,120}?)\\s*\\)\\s*(dias?|meses|m[eê]s|anos?|horas?|parcelas?|presta[cç][oõ]es|sal[aá]rios?|vezes|vias|testemunhas|laudas|p[aá]ginas)${RB}`
    )
  )) {
    const before = ctx.text.slice(Math.max(0, (mt.index ?? 0) - 4), mt.index ?? 0);
    if (/R\$\s*$/.test(before)) continue;
    if (!hasNumberWord(mt[2])) continue;
    const parsed = parseExtensoPtBr(mt[2]);
    if (parsed && parsed.kind === "NUMBER" && parsed.value !== Number(mt[1])) {
      out.add({
        severity: "GRAVE",
        block: "VALORES",
        what: `"${mt[1]} (${mt[2].trim()}) ${mt[3]}": número e extenso divergem (${mt[1]} × ${parsed.value})`,
        where: ctx.loc(mt.index ?? 0, mt[0].length),
        guidance: "Corrija a quantidade para que número e extenso coincidam.",
      });
    }
  }
  // Somas: parcelas consecutivas seguidas de linha "total"
  const moneyInLine = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g;
  let running: number[] = [];
  ctx.lines.forEach((line, i) => {
    const values = [...line.matchAll(moneyInLine)].map((m) => parseBrNumber(m[1]));
    const isTotal = /total/i.test(line);
    if (values.length === 0) {
      if (line.trim() !== "") running = [];
      return;
    }
    if (isTotal) {
      if (running.length >= 2 && values.length >= 1) {
        const sum = Math.round(running.reduce((a, b) => a + b, 0) * 100) / 100;
        const declared = values[values.length - 1];
        if (Math.abs(sum - declared) > 0.005) {
          out.add({
            severity: "CONFERIR",
            block: "VALORES",
            what: `Total declarado ${brl(declared)} difere da soma das ${running.length} parcelas anteriores (${brl(sum)})`,
            where: ctx.locLine(i + 1),
            guidance: "Confira a soma: se houver correção, juros ou parcelas não listadas, deixe isso explícito no texto.",
          });
        }
      }
      running = [];
      return;
    }
    if (values.length === 1) running.push(values[0]);
    else running = [];
  });
}

function checkNumbering(ctx: DocContext, out: FindingCollector): void {
  type Kind = "ARABIC" | "ROMAN" | "LETTER";
  const state: Record<Kind, { last: number; line: number } | null> = { ARABIC: null, ROMAN: null, LETTER: null };
  const label = (k: Kind, n: number): string =>
    k === "ARABIC" ? String(n) : k === "LETTER" ? `${String.fromCharCode(96 + n)})` : (["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"][n] ?? String(n));

  ctx.lines.forEach((rawLine, i) => {
    const line = rawLine.trim();
    const lineNo = i + 1;
    let kind: Kind | null = null;
    let value = 0;
    let token = "";
    const ar = line.match(/^(\d{1,3})(?:\s*[.)]|\s+[-–—])\s+(?=\S)/);
    const ro = line.match(/^([IVXLCDM]{1,8})(?:\s*[.)]|\s+[-–—])\s+(?=\S)/);
    const le = line.match(/^([a-zA-Z])\)\s+(?=\S)/);
    if (ar) {
      kind = "ARABIC";
      value = Number(ar[1]);
      token = ar[1];
    } else if (
      le &&
      ro &&
      ro[1].length === 1 &&
      state.LETTER &&
      lineNo - state.LETTER.line <= 40 &&
      state.LETTER.last + 1 === le[1].toLowerCase().charCodeAt(0) - 96
    ) {
      kind = "LETTER";
      value = state.LETTER.last + 1;
      token = `${le[1]})`;
    } else if (ro && !/^[IVXLCDM]{1,8}\.\s+(Ex|Sa|S\.)/.test(line)) {
      const n = romanToInt(ro[1]);
      if (n) {
        kind = "ROMAN";
        value = n;
        token = ro[1];
      }
    } else if (le) {
      kind = "LETTER";
      value = le[1].toLowerCase().charCodeAt(0) - 96;
      token = `${le[1]})`;
    }
    if (!kind) return;
    const prev = state[kind];
    if (prev && lineNo - prev.line > 40) state[kind] = null;
    const current = state[kind];
    if (current && value !== 1) {
      if (value === current.last) {
        out.add({
          severity: "GRAVE",
          block: "NUMERACAO",
          what: `Numeração repetida: "${token}" aparece em sequência (linha ${current.line} e ${lineNo})`,
          where: ctx.locLine(lineNo),
          guidance: `Renumere a sequência (esperado ${label(kind, current.last + 1)}).`,
        });
      } else if (value > current.last + 1) {
        out.add({
          severity: "GRAVE",
          block: "NUMERACAO",
          what: `Salto na numeração: de ${label(kind, current.last)} para "${token}"`,
          where: ctx.locLine(lineNo),
          guidance: `Faltou o item ${label(kind, current.last + 1)} ou a numeração precisa ser ajustada.`,
        });
      } else if (value < current.last) {
        out.add({
          severity: "GRAVE",
          block: "NUMERACAO",
          what: `Numeração fora de ordem: "${token}" depois de ${label(kind, current.last)}`,
          where: ctx.locLine(lineNo),
          guidance: "Reordene ou renumere os itens.",
        });
      }
    }
    state[kind] = { last: value, line: lineNo };
  });
}

const VALID_UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR",
  "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

function findClosingDate(ctx: DocContext, dates: FoundDate[]): { iso: string; index: number; hasPlace: boolean } | null {
  const tailStartLine = Math.max(1, ctx.lines.length - 45);
  const tailStart = ctx.lineStart(tailStartLine);
  const candidates = dates.filter((d) => d.index >= tailStart && d.valid && d.iso);
  for (let i = candidates.length - 1; i >= 0; i--) {
    const d = candidates[i];
    const line = ctx.lineAt(d.index);
    const before = ctx.text.slice(ctx.lineStart(line), d.index);
    if (/[\p{Lu}][\p{L}' .-]{1,50}(?:\s*[\/-]\s*[A-Z]{2})?\s*,\s*(?:em\s+)?$/u.test(before)) {
      return { iso: d.iso as string, index: d.index, hasPlace: true };
    }
  }
  const last = candidates[candidates.length - 1];
  if (last) {
    const line = ctx.lineAt(last.index);
    const raw = (ctx.lines[line - 1] ?? "").trim();
    if (raw.length <= last.raw.length + 6) return { iso: last.iso as string, index: last.index, hasPlace: false };
  }
  return null;
}

function checkClosing(
  ctx: DocContext,
  closing: { iso: string; index: number; hasPlace: boolean } | null,
  out: FindingCollector
): string | null {
  if (!closing) {
    out.add({
      severity: "GRAVE",
      block: "FECHAMENTO",
      what: "Local e data de fechamento não encontrados (ex.: \"Belo Horizonte/MG, 29 de dezembro de 2026\")",
      where: null,
      guidance: "Inclua local e data ao final da peça, antes da assinatura.",
    });
  } else if (!closing.hasPlace) {
    out.add({
      severity: "CONFERIR",
      block: "FECHAMENTO",
      what: "Data de fechamento sem indicação do local",
      where: ctx.loc(closing.index),
      guidance: "Normalmente o fechamento traz \"Cidade/UF, data\". Confira se o local foi omitido.",
    });
  }

  const tailStartLine = Math.max(1, ctx.lines.length - 35);
  const tailStart = ctx.lineStart(tailStartLine);
  const oabAll = [...ctx.text.matchAll(rx(`${LB}OAB${RB}`, "gu"))];
  const oabTail = oabAll.filter((m) => (m.index ?? 0) >= tailStart);
  let lawyerName: string | null = null;

  if (oabAll.length === 0) {
    out.add({
      severity: "GRAVE",
      block: "FECHAMENTO",
      what: "Número de inscrição na OAB ausente",
      where: null,
      guidance: "Inclua \"OAB/UF nº\" do(a) advogado(a) que assina.",
    });
  } else if (oabTail.length === 0) {
    out.add({
      severity: "CONFERIR",
      block: "FECHAMENTO",
      what: "Inscrição OAB aparece apenas no início da peça, não no bloco de assinatura",
      where: ctx.loc(oabAll[0].index ?? 0, 3),
      guidance: "Confira se o bloco de assinatura final traz nome e OAB do(a) advogado(a).",
    });
  }

  for (const m of oabTail) {
    const idx = m.index ?? 0;
    const window = ctx.text.slice(idx, idx + 45).split("\n")[0];
    const ufMatch = window.match(/(?<![A-Za-z])([A-Z]{2})(?![A-Za-z])/g)?.filter((t) => t !== "OA") ?? [];
    const uf = ufMatch.find((t) => VALID_UFS.has(t)) ?? null;
    const numMatch = window.match(/\d{1,3}(?:\.\d{3})+|\d{2,7}/);
    const where = ctx.loc(idx, window.length);
    if (!numMatch) {
      out.add({
        severity: "GRAVE",
        block: "FECHAMENTO",
        what: `Inscrição OAB sem número: "${window.trim()}"`,
        where,
        guidance: "Informe o número de inscrição completo (ex.: OAB/MG 123.456).",
      });
    } else if (/^0+$/.test(numMatch[0].replace(/\./g, ""))) {
      out.add({
        severity: "GRAVE",
        block: "FECHAMENTO",
        what: `Número OAB zerado "${numMatch[0]}" (sobra de modelo)`,
        where,
        guidance: "Substitua pelo número real de inscrição.",
      });
    }
    if (!uf) {
      const badUf = ufMatch[0];
      out.add({
        severity: "GRAVE",
        block: "FECHAMENTO",
        what: badUf
          ? `Seccional "${badUf}" inválida na inscrição OAB`
          : `Inscrição OAB sem a seccional (UF): "${window.trim()}"`,
        where,
        guidance: "Use o formato OAB/UF nº (ex.: OAB/SP 123.456).",
      });
    }
    // Nome do advogado: na mesma linha antes de "OAB" ou nas 3 linhas anteriores
    const line = ctx.lineAt(idx);
    const sameLineBefore = ctx.text.slice(ctx.lineStart(line), idx).replace(/[,–—-]+\s*$/, "").trim();
    const isName = (s: string) =>
      /^(?:Dra?\.\s*)?[\p{Lu}][\p{L}'.]+(?:\s+(?:de|da|do|dos|das|e|[\p{Lu}][\p{L}'.]+)){1,7}$/u.test(s) &&
      !/\d/.test(s);
    if (isName(sameLineBefore)) lawyerName = sameLineBefore;
    else {
      for (let k = line - 1; k >= Math.max(1, line - 3); k--) {
        const cand = (ctx.lines[k - 1] ?? "").trim().replace(/[,]+$/, "");
        if (!cand || /^_+$/.test(cand)) continue;
        if (isName(cand)) {
          lawyerName = cand;
          break;
        }
      }
    }
  }
  if (oabTail.length > 0 && !lawyerName) {
    out.add({
      severity: "CONFERIR",
      block: "FECHAMENTO",
      what: "Nome do(a) advogado(a) não identificado junto à inscrição OAB",
      where: ctx.loc(oabTail[0].index ?? 0, 3),
      guidance: "Confira se o nome completo de quem assina aparece no bloco de assinatura.",
    });
  }
  const tailFolded = ctx.folded.slice(tailStart);
  if (!/_{5,}|assinad|assinatura|advogad|p\.\s?p\.|procurador/.test(tailFolded)) {
    out.add({
      severity: "CONFERIR",
      block: "FECHAMENTO",
      what: "Espaço/indicação de assinatura não identificado no fechamento",
      where: null,
      guidance: "Confira se há linha de assinatura ou indicação de assinatura eletrônica.",
    });
  }
  return lawyerName;
}

const GENDER_ROLES: Array<[string, string]> = [
  ["autor", "autora"], ["reu", "re"], ["requerido", "requerida"], ["reclamado", "reclamada"],
  ["executado", "executada"], ["embargado", "embargada"], ["apelado", "apelada"],
  ["agravado", "agravada"], ["recorrido", "recorrida"], ["acusado", "acusada"],
  ["denunciado", "denunciada"], ["querelado", "querelada"], ["investigado", "investigada"],
  ["requerente", "requerente"], ["reclamante", "reclamante"], ["exequente", "exequente"],
  ["impetrante", "impetrante"], ["embargante", "embargante"], ["apelante", "apelante"],
  ["agravante", "agravante"], ["recorrente", "recorrente"], ["paciente", "paciente"],
];

const NAME_CONNECTORS = new Set(["de", "da", "do", "dos", "das", "e"]);
const NAME_STOP_FIRST = new Set([
  "doutor", "doutora", "juiz", "juiza", "desembargador", "desembargadora", "ministro", "ministra",
  "presidente", "relator", "relatora", "promotor", "promotora", "excelentissimo", "excelentissima",
]);

function nameTokens(name: string): string[] {
  return stripAccents(name.toLowerCase())
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z]/g, ""))
    .filter((t) => t && !NAME_CONNECTORS.has(t));
}

function namesMatch(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (short.every((t) => long.includes(t))) return true;
  return ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1];
}

function trimName(raw: string): string {
  const parts = raw.trim().split(/\s+/);
  while (parts.length > 0 && NAME_CONNECTORS.has(parts[parts.length - 1].toLowerCase())) parts.pop();
  return parts.join(" ");
}

function checkLeftovers(ctx: DocContext, lawyerName: string | null, out: FindingCollector): void {
  // 1) Gênero trocado para a mesma posição processual
  for (const [m, f] of GENDER_ROLES) {
    const masc = [...ctx.folded.matchAll(rx(`${LB}(?:o|do|ao|pelo|no)\\s+${m}${RB}`))];
    const fem = [...ctx.folded.matchAll(rx(`${LB}(?:a|da|pela|na)\\s+${f}${RB}`))];
    if (masc.length === 0 || fem.length === 0) continue;
    const minority = masc.length <= fem.length ? masc : fem;
    const first = minority[0];
    out.add({
      severity: "CONFERIR",
      block: "SOBRAS_OUTRO_CASO",
      what: `Gênero divergente para a mesma parte: "${m === f ? `o/a ${m}` : `${m}/${f}`}" (${masc.length} masc. × ${fem.length} fem.)`,
      where: ctx.loc(first.index ?? 0, first[0].length),
      guidance: "Pode ser sobra de outro caso. Se houver mais de uma parte nessa posição, desconsidere.",
    });
  }

  // 2) Partes citadas no corpo que não constam no cabeçalho/qualificação
  const halfIdx = Math.floor(ctx.text.length * 0.45);
  const head = ctx.text.slice(0, halfIdx);
  const parties: string[] = [];
  for (const mt of head.matchAll(
    rx(
      `(?<![\\p{L}])([\\p{Lu}]{2,}(?:\\s+(?:DE|DA|DO|DOS|DAS|E|[\\p{Lu}]{2,}))+)\\s*,\\s*(?=[^\\n]{0,140}?(?:brasileir|nacionalidade|inscrit|pessoa jur[ií]dica|portador|solteir|casad|divorciad|vi[uú]v|empres[aá]ri|aposentad|CPF|CNPJ|residente|domiciliad|sociedade|empresa))`,
      "gu"
    )
  )) {
    parties.push(mt[1]);
  }
  for (const mt of head.matchAll(
    rx(
      `([\\p{Lu}][\\p{Ll}]+(?:\\s+(?:de|da|do|dos|das|e|[\\p{Lu}][\\p{Ll}]+)){1,6})\\s*,\\s*(?=brasileir|portador|inscrit|pessoa jur)`,
      "gu"
    )
  )) {
    parties.push(mt[1]);
  }
  if (parties.length === 0) return;

  const mentions: Array<{ name: string; index: number }> = [];
  const roleRx = rx(
    `${LB}(?:o|a)\\s+(?:autor|autora|réu|ré|requerente|requerid[oa]|reclamante|reclamad[oa]|exequente|executad[oa]|impetrante|paciente|cliente|apelante|apelad[oa]|agravante|agravad[oa]|recorrente|recorrid[oa]|embargante|embargad[oa])\\s*,?\\s+(?:Sra?\\.?\\s+)?([\\p{Lu}][\\p{L}]+(?:\\s+(?:de|da|do|dos|das|e|[\\p{Lu}][\\p{L}]+)){1,5})`,
    "gu"
  );
  const titleRx = rx(
    `${LB}(?:Sra?\\.|Senhora?)\\s+([\\p{Lu}][\\p{L}]+(?:\\s+(?:de|da|do|dos|das|[\\p{Lu}][\\p{L}]+)){1,5})`,
    "gu"
  );
  for (const r of [roleRx, titleRx]) {
    for (const mt of ctx.text.matchAll(r)) {
      const name = trimName(mt[1]);
      const first = stripAccents(name.split(/\s+/)[0].toLowerCase());
      if (NAME_STOP_FIRST.has(first) || nameTokens(name).length < 2) continue;
      mentions.push({ name, index: (mt.index ?? 0) + mt[0].lastIndexOf(mt[1]) });
    }
  }
  const reported = new Set<string>();
  for (const mention of mentions) {
    if (parties.some((p) => namesMatch(p, mention.name))) continue;
    if (lawyerName && namesMatch(lawyerName, mention.name)) continue;
    const key = nameTokens(mention.name).join(" ");
    if (reported.has(key)) continue;
    reported.add(key);
    out.add({
      severity: "CONFERIR",
      block: "SOBRAS_OUTRO_CASO",
      what: `Nome "${mention.name}" citado como parte não consta na qualificação do cabeçalho`,
      where: ctx.loc(mention.index, mention.name.length),
      guidance: `Partes identificadas no cabeçalho: ${[...new Set(parties)].slice(0, 4).join("; ")}. Pode ser nome de outro processo.`,
    });
  }
}

function collectCitations(ctx: DocContext): Array<{ line: number; text: string; index: number }> {
  const raw: Array<{ index: number; text: string }> = [];

  const cnjRx = /\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/g;
  const ownCnj = new Set<string>();
  for (const mt of ctx.text.matchAll(cnjRx)) {
    const idx = mt.index ?? 0;
    const before = ctx.folded.slice(Math.max(0, idx - 35), idx);
    if (ctx.lineAt(idx) <= 20 || /(processo|autos|feito)\b[^\n]{0,20}$/.test(before)) ownCnj.add(mt[0]);
  }
  for (const mt of ctx.text.matchAll(cnjRx)) {
    if (!ownCnj.has(mt[0])) raw.push({ index: mt.index ?? 0, text: mt[0] });
  }
  const patterns: RegExp[] = [
    rx(
      `(?<![\\p{L}\\/])(?:REsp|AREsp|EREsp|AgInt|AgRg|EDcl|RE|ARE|AI|HC|RHC|MS|RMS|ADI|ADC|ADO|ADPF|Rcl|RR|AIRR|Apela[cç][aã]o(?:\\s+C[ií]vel|\\s+Criminal)?|Ap\\.?\\s*C[ií]v(?:el)?\\.?|Agravo\\s+de\\s+Instrumento|Recurso\\s+Especial|Recurso\\s+Extraordin[aá]rio|Habeas\\s+Corpus|Mandado\\s+de\\s+Seguran[cç]a)(?:\\s+(?:no|na|nos)\\s+[A-Za-z]+)*\\s*(?:n[º°o.]*\\s*)?\\d[\\d.\\/-]*\\d(?:\\s*\\/\\s*[A-Z]{2})?`,
      "gu"
    ),
    rx(`(?<![\\p{L}])S[uú]mula(?:\\s+Vinculante)?\\s*(?:n[º°o.]*\\s*)?\\d+(?:\\s+(?:do|da)\\s+(?:STF|STJ|TST|TSE|STM|TNU|TRF\\d|TJ[A-Z]{2}|TRT\\d+))?`, "gu"),
    rx(`(?<![\\p{L}])Tema(?:\\s+Repetitivo|\\s+de\\s+Repercuss[aã]o\\s+Geral)?\\s*(?:n[º°o.]*\\s*)?\\d+(?:\\s+(?:do|da)\\s+(?:STF|STJ|TST|TNU))?`, "gu"),
    rx(
      `(?<![\\p{L}])Rel(?:ator|atora)?\\.?\\s*(?:Min(?:istro|istra)?\\.?|Des(?:embargador|embargadora)?\\.?|Juiz(?:a)?(?:\\s+Federal)?)\\s+[\\p{Lu}][\\p{L}.]+(?:\\s+(?:de|da|do|dos|das|[\\p{Lu}][\\p{L}.]+))*`,
      "gu"
    ),
    rx(
      `(?<![\\p{L}])[\\p{Lu}]{3,}(?:\\s+[\\p{Lu}]{2,})*,\\s+(?!Brasileir|Portador|Inscrit|Solteir|Casad)[\\p{Lu}][\\p{Ll}]+(?:\\s+[\\p{Lu}][\\p{L}.]*)*\\.\\s+[^\\n]{3,200}?(?:\\bed\\.|[Ee]ditora|:\\s*[\\p{Lu}][\\p{L} ]+,\\s*\\d{4})`,
      "gu"
    ),
  ];
  for (const p of patterns) for (const mt of ctx.text.matchAll(p)) raw.push({ index: mt.index ?? 0, text: mt[0].trim() });

  const byLine = new Map<number, { index: number; texts: string[] }>();
  for (const r of raw.sort((a, b) => a.index - b.index)) {
    const line = ctx.lineAt(r.index);
    const entry = byLine.get(line) ?? { index: r.index, texts: [] };
    if (!entry.texts.some((t) => t.includes(r.text) || r.text.includes(t))) entry.texts.push(r.text);
    byLine.set(line, entry);
  }
  return [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([line, e]) => ({ line, index: e.index, text: e.texts.join(" · ") }));
}

const AI_GRAVE_PATTERNS: Array<[RegExp, string]> = [
  [rx(`como\\s+(?:um\\s+)?modelo\\s+de\\s+linguagem`), "Frase de modelo de linguagem"],
  [rx(`como\\s+uma?\\s+(?:inteligencia\\s+artificial|ia|assistente(?:\\s+virtual)?)${RB}`), "Autodeclaração de IA"],
  [rx(`nao\\s+(?:posso|consigo)\\s+(?:fornecer|oferecer|dar|prestar)\\s+(?:aconselhamento|orientacao|consultoria|assessoria)`), "Ressalva típica de chatbot"],
  [rx(`(?:recomendo|recomenda-se|sugiro|e\\s+importante)\\s+(?:que\\s+(?:voce|o\\s+usuario)\\s+)?(?:consulte|procure|verifique|confira|revise)`), "Recomendação de assistente de IA"],
  [rx(`consulte\\s+(?:um|uma|seu|sua)\\s+(?:advogad|profissional|especialista)`), "Recomendação de assistente de IA"],
  [rx(`espero\\s+(?:que\\s+)?(?:isso|isto|ter|este|esta)\\s+(?:ajud|seja\\s+util|tenha\\s+ajudado)`), "Fecho de chatbot"],
  [rx(`(?:claro|certamente|com\\s+certeza|perfeito)\\s*[!,.]\\s*(?:aqui\\s+(?:esta|vai)|segue|abaixo)`), "Abertura de resposta de chatbot"],
  [rx(`aqui\\s+(?:esta|segue|vai)\\s+(?:a|uma|o|um)\\s+(?:minuta|peticao|versao|modelo|sugestao|texto|proposta)`), "Abertura de resposta de chatbot"],
  [rx(`(?:posso|gostaria\\s+de)\\s+ajudar\\s+(?:em|com)\\s+(?:mais\\s+)?(?:algo|alguma)`), "Oferta de ajuda de chatbot"],
  [rx(`(?:se\\s+precisar|caso\\s+precise|se\\s+quiser|caso\\s+queira)\\s+(?:de\\s+)?(?:mais\\s+)?(?:ajuda|ajustes|alteracoes|que\\s+eu)`), "Oferta de ajuda de chatbot"],
  [rx(`(?:verifique|confira|cheque|valide)\\s+(?:sempre\\s+)?(?:as|a|os|o)\\s+(?:informacoes|jurisprudencia|legislacao|citacoes|dados|julgados)\\s+(?:antes|em|na|nas)`), "Aviso de IA para conferir informações"],
  [rx(`(?:minha|meu)\\s+(?:data\\s+de\\s+corte|base\\s+de\\s+conhecimento|treinamento)`), "Referência a treinamento de IA"],
  [rx(`(?:esta|este)\\s+(?:minuta|modelo|texto|peticao)\\s+(?:e|foi)\\s+(?:gerad|elaborad|criad)[oa]\\s+(?:por|com)`), "Aviso de texto gerado por IA"],
  [rx(`nao\\s+sou\\s+(?:um\\s+|uma\\s+)?advogad`), "Ressalva típica de chatbot"],
  [rx(`lembre-se\\s+de\\s+(?:adaptar|revisar|verificar|ajustar|personalizar)`), "Lembrete de assistente de IA"],
];

function checkAiLeftovers(ctx: DocContext, out: FindingCollector): void {
  for (const [pattern, label] of AI_GRAVE_PATTERNS) {
    for (const mt of ctx.folded.matchAll(pattern)) {
      out.add({
        severity: "GRAVE",
        block: "TEXTO_IA",
        what: `${label}: "${ctx.text.slice(mt.index ?? 0, (mt.index ?? 0) + mt[0].length)}"`,
        where: ctx.loc(mt.index ?? 0, mt[0].length),
        guidance: "Remova o trecho: é resposta/aviso de assistente de IA colado no corpo da peça.",
      });
    }
  }
  for (const mt of ctx.text.matchAll(/\*\*[^*\n]{2,80}\*\*|^#{1,6}\s+\S[^\n]*/gm)) {
    out.add({
      severity: "GRAVE",
      block: "TEXTO_IA",
      what: `Formatação Markdown de IA no texto: "${mt[0].slice(0, 60)}"`,
      where: ctx.loc(mt.index ?? 0, mt[0].length),
      guidance: "Remova asteriscos/cerquilhas e aplique a formatação no editor de texto.",
    });
  }
  for (const mt of ctx.text.matchAll(rx(`${LB}(ChatGPT|GPT-?\\d[\\w.]*|OpenAI|Anthropic|Claude|Gemini|Copilot)${RB}`, "gu"))) {
    out.add({
      severity: "CONFERIR",
      block: "TEXTO_IA",
      what: `Menção a ferramenta de IA: "${mt[0]}"`,
      where: ctx.loc(mt.index ?? 0, mt[0].length),
      guidance: "Se não fizer parte da tese, pode ser sobra de conversa com assistente de IA.",
    });
  }
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

export function runRaioXPreProtocolo(input: RaioXInput): RaioXReport {
  const ref = input.referenceDate ?? new Date();
  const text = (input.text ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2007\u202f]/g, " ");
  const ctx = new DocContext(text);
  const words = text.split(/\s+/).filter(Boolean);
  const attachmentsList = input.attachmentsList ?? "";
  const refIso = toIsoDate(ref.getFullYear(), ref.getMonth() + 1, ref.getDate());

  const base = {
    documentLabel: input.documentLabel?.trim() || "Peça sem identificação",
    analyzedAt: new Date().toISOString(),
    referenceDate: refIso,
    lineCount: ctx.lines.length,
    wordCount: words.length,
    attachmentsListProvided: attachmentsList.trim().length > 0,
    citationsNotice: RAIO_X_CITATIONS_NOTICE,
    closingNotice: RAIO_X_CLOSING_NOTICE,
  };

  let incompleteReason: string | null = null;
  const replacementChars = (text.match(/\uFFFD/g) ?? []).length;
  if (words.length < 40) {
    incompleteReason = `O texto recebido tem apenas ${words.length} palavra(s). Envie a peça completa (do cabeçalho à assinatura) para a auditoria.`;
  } else if (replacementChars > Math.max(5, text.length * 0.02)) {
    incompleteReason = `O texto contém ${replacementChars} caracteres ilegíveis (problema de codificação/extração). Cole o texto diretamente ou envie o arquivo .docx/.txt.`;
  }
  if (incompleteReason) {
    return {
      ...base,
      documentDate: null,
      incompleteReason,
      graves: [],
      conferir: [],
      citations: [],
      blocks: RAIO_X_BLOCKS.map((b) => ({ ...b, graves: 0, conferir: 0, citations: 0, nothingFound: false })),
    };
  }

  const out = new FindingCollector();
  const dates = collectDates(ctx);
  const closing = findClosingDate(ctx, dates);

  checkPlaceholders(ctx, out);
  checkCpfCnpj(ctx, out);
  checkAttachments(ctx, attachmentsList, out);
  checkDates(ctx, dates, closing, ref, out);
  checkValues(ctx, out);
  checkNumbering(ctx, out);
  const lawyerName = checkClosing(ctx, closing, out);
  checkLeftovers(ctx, lawyerName, out);
  checkAiLeftovers(ctx, out);
  const rawCitations = collectCitations(ctx);

  const byLine = (a: DraftFinding, b: DraftFinding) => (a.where?.line ?? 1e9) - (b.where?.line ?? 1e9);
  const graves = out.items
    .filter((f) => f.severity === "GRAVE")
    .sort(byLine)
    .map((f, i) => ({ ...f, id: `G${i + 1}` }));
  const conferir = out.items
    .filter((f) => f.severity === "CONFERIR")
    .sort(byLine)
    .map((f, i) => ({ ...f, id: `C${i + 1}` }));
  const citations: RaioXCitation[] = rawCitations.map((c, i) => ({
    id: `J${i + 1}`,
    citation: c.text,
    where: ctx.locLine(c.line),
  }));

  const blocks: RaioXBlockSummary[] = RAIO_X_BLOCKS.map((b) => {
    const g = graves.filter((f) => f.block === b.key).length;
    const c = conferir.filter((f) => f.block === b.key).length;
    const j = b.key === "CITACOES" ? citations.length : 0;
    return { ...b, graves: g, conferir: c, citations: j, nothingFound: g + c + j === 0 };
  });

  return { ...base, documentDate: closing?.iso ?? null, incompleteReason: null, graves, conferir, citations, blocks };
}

/** Relatório em texto puro, no formato fixo da skill Raio X Pré-Protocolo. */
export function formatRaioXReportText(report: RaioXReport): string {
  const where = (w: RaioXLocation | null) => (w ? `Linha ${w.line}: "${w.excerpt}"` : "Documento (geral)");
  const lines: string[] = [];
  lines.push("RAIO X PRÉ-PROTOCOLO");
  lines.push(`Peça analisada: ${report.documentLabel}`);
  if (report.incompleteReason) {
    lines.push("");
    lines.push(`AUDITORIA NÃO REALIZADA: ${report.incompleteReason}`);
    lines.push("");
    lines.push("FECHAMENTO");
    lines.push(`"${report.closingNotice}"`);
    return lines.join("\n");
  }
  lines.push(
    `Achados graves: ${report.graves.length} | Pra conferir: ${report.conferir.length} | Citações listadas: ${report.citations.length}`
  );
  lines.push("");
  lines.push("ACHADOS GRAVES (impedem o protocolo)");
  if (report.graves.length === 0) lines.push("Nada encontrado nos blocos de achados graves.");
  lines.push("| # | O que | Onde (página/trecho citado) | Como corrigir |");
  for (const f of report.graves) lines.push(`| ${f.id} | ${f.what} | ${where(f.where)} | ${f.guidance} |`);
  lines.push("");
  lines.push("PRA CONFERIR (decisão do advogado)");
  if (report.conferir.length === 0) lines.push("Nada encontrado para conferência.");
  lines.push("| # | O que | Onde | Por que chamou atenção |");
  for (const f of report.conferir) lines.push(`| ${f.id} | ${f.what} | ${where(f.where)} | ${f.guidance} |`);
  lines.push("");
  lines.push("CITAÇÕES PRA CONFERÊNCIA MANUAL OBRIGATÓRIA");
  if (report.citations.length === 0) lines.push("Nenhuma citação de jurisprudência ou doutrina identificada.");
  lines.push("| # | Citação | Onde |");
  for (const c of report.citations) lines.push(`| ${c.id} | ${c.citation} | Linha ${c.where.line} |`);
  lines.push(`Aviso fixo: ${report.citationsNotice}`);
  lines.push("");
  lines.push("BLOCOS VERIFICADOS");
  for (const b of report.blocks) {
    lines.push(
      `- ${b.label}: ${b.nothingFound ? "nada encontrado neste bloco" : `${b.graves} grave(s), ${b.conferir} pra conferir${b.key === "CITACOES" ? `, ${b.citations} citação(ões)` : ""}`}`
    );
  }
  lines.push("");
  lines.push("FECHAMENTO");
  lines.push(`"${report.closingNotice}"`);
  return lines.join("\n");
}
