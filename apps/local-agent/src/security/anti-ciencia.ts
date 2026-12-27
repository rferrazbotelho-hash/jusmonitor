import type { Locator, Page, Request, Route } from "playwright";

/**
 * REGRA INEGOCIÁVEL #1 — TRAVA ANTI-CIÊNCIA UNIVERSAL (TODOS OS TRIBUNAIS DO BRASIL)
 *
 * Por padrão, o local-agent opera SEMPRE em `READ_ONLY_SAFE_MODE = true`.
 * Bloqueia interações DOM, requisições HTTP e navegações que possam:
 * 1. Registrar ciência eletrônica ou abrir intimações pendentes (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI).
 * 2. Navegar fora de domínios oficiais do Poder Judiciário brasileiro (proteção anti-SSRF `.jus.br` / `.gov.br`).
 */
export const DEFAULT_READ_ONLY_SAFE_MODE = true as const;

export interface BlockedAttemptEvent {
  timestamp: string;
  layer: "DOM_INTERACTION" | "NETWORK_REQUEST" | "NAVIGATION" | "DOMAIN_ALLOWLIST";
  target: string;
  matchedRule: string;
  reason: string;
}

export class AntiCienciaViolationError extends Error {
  public readonly event: BlockedAttemptEvent;

  constructor(event: BlockedAttemptEvent) {
    super(
      `[TRAVA ANTI-CIÊNCIA BLOQUEADA] (${event.layer}) ${event.reason} — alvo: "${event.target}" (regra: ${event.matchedRule})`
    );
    this.name = "AntiCienciaViolationError";
    this.event = event;
  }
}

/**
 * Padrões de texto/rótulos proibidos em botões, links e atributos DOM.
 * Cobre PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI, Tucujuris e Portais Superiores.
 */
export const FORBIDDEN_DOM_PATTERNS: ReadonlyArray<{ name: string; regex: RegExp }> = [
  { name: "TOMAR_CIENCIA", regex: /\btomar\s+ci[eê]ncia\b/i },
  { name: "ABRIR_INTIMACAO_PENDENTE", regex: /\babrir\s+intima[cç][aã]o(\s+pendente)?\b/i },
  { name: "REGISTRAR_CIENCIA", regex: /\bregistrar\s+ci[eê]ncia\b/i },
  { name: "CONFIRMAR_CIENCIA", regex: /\bconfirmar\s+(ci[eê]ncia|leitura|recebimento)\b/i },
  { name: "DAR_CIENCIA", regex: /\bdar\s+ci[eê]ncia\b/i },
  { name: "ACEITAR_INTIMACAO", regex: /\baceitar\s+intima[cç][aã]o\b/i },
  { name: "LER_INTIMACAO_PENDENTE", regex: /\bler\s+intima[cç][aã]o\b/i },
  { name: "VISUALIZAR_ATO_CIENCIA", regex: /\bvisualizar\s+ato\s+de\s+comunica[cç][aã]o\b/i },
  { name: "ESAJ_CONFIRMAR_INTIMACAO", regex: /\b(ciente\s+da\s+intima[cç][aã]o|abrir\s+teor\s+da\s+intima[cç][aã]o)\b/i },
  { name: "PROJUDI_LEITURA_INTIMACAO", regex: /\b(efetuar\s+leitura|registrar\s+leitura|ciente\s+do\s+ato)\b/i },
  { name: "PROTOCOLAR_OU_ASSINAR", regex: /\b(assinar\s+e\s+protocolar|protocolar\s+peti[cç][aã]o)\b/i },
];

/**
 * Padrões de URL/endpoint proibidos em requisições HTTP no navegador.
 */
export const FORBIDDEN_URL_PATTERNS: ReadonlyArray<{ name: string; regex: RegExp }> = [
  { name: "URL_TOMAR_CIENCIA", regex: /(tomar[-_]?ciencia|registrar[-_]?ciencia|dar[-_]?ciencia)/i },
  { name: "URL_ABRIR_INTIMACAO", regex: /(abrir[-_]?intimacao|ciencia[-_]?expediente|confirmar[-_]?ciencia)/i },
  { name: "URL_MARCAR_LIDA", regex: /(marcar[-_]?lida|confirmar[-_]?leitura|ciencia[-_]?ato)/i },
  { name: "URL_EPROC_CIENCIA", regex: /acao=(intimar|abrir_intimacao|registrar_ciencia)/i },
  { name: "URL_SEEU_CIENCIA", regex: /(intimacao\/abrir|ciencia\/confirmar)/i },
  { name: "URL_ESAJ_CIENCIA", regex: /(abrirIntimacao|registrarCienciaIntimacao|confirmarIntimacao)/i },
  { name: "URL_PROJUDI_CIENCIA", regex: /(intimacaoAction.*ler|registrarLeitura|confirmarLeitura)/i },
];

/**
 * Valida se o hostname pertence a um domínio oficial do Judiciário brasileiro
 * ou localhost (PJeOffice local), prevenindo ataques SSRF / phishing.
 */
export function isAllowedJudicialUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") {
      return true;
    }
    return (
      host.endsWith(".jus.br") ||
      host === "jus.br" ||
      host.endsWith(".gov.br") ||
      host.endsWith(".jus.local")
    );
  } catch {
    return false;
  }
}

export interface ElementMetadata {
  text?: string | null;
  ariaLabel?: string | null;
  title?: string | null;
  id?: string | null;
  name?: string | null;
  href?: string | null;
  onclick?: string | null;
  dataAction?: string | null;
}

export function inspectElementMetadataForCiencia(
  meta: ElementMetadata
): { blocked: false } | { blocked: true; matchedRule: string; matchedText: string } {
  const candidates = [
    meta.text,
    meta.ariaLabel,
    meta.title,
    meta.id,
    meta.name,
    meta.href,
    meta.onclick,
    meta.dataAction,
  ].filter((v): v is string => typeof v === "string" && v.trim().length > 0);

  for (const candidate of candidates) {
    for (const rule of FORBIDDEN_DOM_PATTERNS) {
      if (rule.regex.test(candidate)) {
        return { blocked: true, matchedRule: rule.name, matchedText: candidate.trim() };
      }
    }
    for (const urlRule of FORBIDDEN_URL_PATTERNS) {
      if (urlRule.regex.test(candidate)) {
        return { blocked: true, matchedRule: urlRule.name, matchedText: candidate.trim() };
      }
    }
  }

  return { blocked: false };
}

export function inspectNetworkRequestForCiencia(params: {
  url: string;
  method: string;
  postData?: string | null;
}): { blocked: false } | { blocked: true; matchedRule: string; reason: string } {
  for (const rule of FORBIDDEN_URL_PATTERNS) {
    if (rule.regex.test(params.url)) {
      return {
        blocked: true,
        matchedRule: rule.name,
        reason: `Requisição ${params.method} para URL potencialmente geradora de ciência bloqueada.`,
      };
    }
  }

  if (params.postData) {
    for (const rule of FORBIDDEN_DOM_PATTERNS) {
      if (rule.regex.test(params.postData)) {
        return {
          blocked: true,
          matchedRule: rule.name,
          reason: "Payload POST contendo ação de ciência eletrônica bloqueado.",
        };
      }
    }
    for (const rule of FORBIDDEN_URL_PATTERNS) {
      if (rule.regex.test(params.postData)) {
        return {
          blocked: true,
          matchedRule: rule.name,
          reason: "Payload POST contendo parâmetro de ciência/abertura de intimação bloqueado.",
        };
      }
    }
  }

  return { blocked: false };
}

export class AntiCienciaGuard {
  public readonly readOnlySafeMode: true;
  private readonly blockedEvents: BlockedAttemptEvent[] = [];

  constructor(readOnlySafeMode: boolean = DEFAULT_READ_ONLY_SAFE_MODE) {
    if (!readOnlySafeMode) {
      throw new Error(
        "Segurança violada: JusMonitor local-agent exige READ_ONLY_SAFE_MODE = true."
      );
    }
    this.readOnlySafeMode = true;
  }

  public getBlockedAttempts(): ReadonlyArray<BlockedAttemptEvent> {
    return this.blockedEvents;
  }

  public getBlockedCount(): number {
    return this.blockedEvents.length;
  }

  public async attachToPage(page: Page): Promise<void> {
    await page.route("**/*", async (route: Route) => {
      const req: Request = route.request();
      const verdict = inspectNetworkRequestForCiencia({
        url: req.url(),
        method: req.method(),
        postData: req.postData(),
      });

      if (verdict.blocked) {
        this.recordBlock({
          timestamp: new Date().toISOString(),
          layer: "NETWORK_REQUEST",
          target: `${req.method()} ${req.url()}`,
          matchedRule: verdict.matchedRule,
          reason: verdict.reason,
        });
        await route.abort("blockedbyclient");
        return;
      }

      await route.continue();
    });

    await page.addInitScript(() => {
      const forbidden = [
        /tomar\s+ci[eê]ncia/i,
        /abrir\s+intima[cç][aã]o/i,
        /registrar\s+ci[eê]ncia/i,
        /confirmar\s+(ci[eê]ncia|leitura)/i,
        /dar\s+ci[eê]ncia/i,
        /efetuar\s+leitura/i,
        /ciente\s+da\s+intima[cç][aã]o/i,
      ];
      document.addEventListener(
        "click",
        (ev) => {
          const el = ev.target as HTMLElement | null;
          if (!el) return;
          const clickable = el.closest("a, button, [role='button'], input[type='submit']") as
            | HTMLElement
            | null;
          const targetEl = clickable ?? el;
          const fingerprint = [
            targetEl.innerText,
            targetEl.getAttribute("title"),
            targetEl.getAttribute("aria-label"),
            targetEl.getAttribute("href"),
            targetEl.getAttribute("onclick"),
          ]
            .filter(Boolean)
            .join(" ");

          if (forbidden.some((rx) => rx.test(fingerprint))) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
          }
        },
        true
      );
    });
  }

  public async safeClick(locator: Locator): Promise<void> {
    const meta = await locator.evaluate((el): ElementMetadata => ({
      text: el.textContent,
      ariaLabel: el.getAttribute("aria-label"),
      title: el.getAttribute("title"),
      id: el.getAttribute("id"),
      name: el.getAttribute("name"),
      href: el.getAttribute("href"),
      onclick: el.getAttribute("onclick"),
      dataAction: el.getAttribute("data-action"),
    }));

    const verdict = inspectElementMetadataForCiencia(meta);
    if (verdict.blocked) {
      const event: BlockedAttemptEvent = {
        timestamp: new Date().toISOString(),
        layer: "DOM_INTERACTION",
        target: verdict.matchedText,
        matchedRule: verdict.matchedRule,
        reason:
          "Clique bloqueado preventivamente em READ_ONLY_SAFE_MODE para impedir ciência automática indevida.",
      };
      this.recordBlock(event);
      throw new AntiCienciaViolationError(event);
    }

    await locator.click();
  }

  public assertSafeNavigationUrl(url: string): void {
    if (!isAllowedJudicialUrl(url)) {
      const event: BlockedAttemptEvent = {
        timestamp: new Date().toISOString(),
        layer: "DOMAIN_ALLOWLIST",
        target: url,
        matchedRule: "NON_OFFICIAL_JUDICIAL_DOMAIN",
        reason:
          "Navegação bloqueada: apenas domínios oficiais do Judiciário brasileiro (.jus.br / .gov.br) ou localhost são permitidos.",
      };
      this.recordBlock(event);
      throw new AntiCienciaViolationError(event);
    }

    const verdict = inspectNetworkRequestForCiencia({ url, method: "GET" });
    if (verdict.blocked) {
      const event: BlockedAttemptEvent = {
        timestamp: new Date().toISOString(),
        layer: "NAVIGATION",
        target: url,
        matchedRule: verdict.matchedRule,
        reason: verdict.reason,
      };
      this.recordBlock(event);
      throw new AntiCienciaViolationError(event);
    }
  }

  private recordBlock(event: BlockedAttemptEvent): void {
    this.blockedEvents.push(event);
  }
}
