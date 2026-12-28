import { BRAZILIAN_COURTS_CATALOG } from "@jusmonitor/shared";
import { spawn } from "node:child_process";
import { createServer, type IncomingMessage } from "node:http";
import {
  DEFAULT_READ_ONLY_SAFE_MODE,
  inspectNetworkRequestForCiencia,
  isAllowedJudicialUrl,
} from "./security/anti-ciencia.js";
import { EphemeralCertificateSession } from "./security/cert-session.js";
import {
  launchPjeOfficeProExecutable,
  validatePjeOfficeProAndCertificates,
} from "./security/pjeoffice-validator.js";

const PORT = Number(process.env.LOCAL_AGENT_PORT ?? 43110);
const HOST = "127.0.0.1";

const ALLOWED_CORS_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://jusmonitor-zeta.vercel.app",
  "https://jusmonitor-expert-db3f.vercel.app",
]);

const certSession = new EphemeralCertificateSession({
  mode: "WINDOWS_CAPI_A3",
  holderLabel: "Token A3 (Sessão Efêmera em Memória — TTL 15 min)",
  pjeOfficeBaseUrl: process.env.PJEOFFICE_BASE_URL ?? "http://localhost:8800",
  pinTtlMinutes: 15,
});

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  if (ALLOWED_CORS_ORIGINS.has(origin)) return true;
  return /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 64 * 1024) {
        reject(new Error("Payload excede limite de 64KB."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf-8").trim();
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("JSON inválido."));
      }
    });
    req.on("error", reject);
  });
}

function openExternalUrlSafely(url: string): void {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    certSession.clearPin();
    process.exit(0);
  });
}

const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");

  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin!);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/status") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        service: "@jusmonitor/local-agent",
        version: "1.3.0",
        readOnlySafeMode: DEFAULT_READ_ONLY_SAFE_MODE,
        connectors: ["PJE", "JPE", "EPROC", "SEEU", "ESAJ", "PROJUDI"],
        supportedBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
        certificateSession: certSession.getPublicInfo(),
        tokenA3BridgeReady: true,
        securityNotice:
          "Trava Anti-Ciência ATIVA + Allowlist .jus.br/.gov.br. O PIN do Token A3 nunca é salvo em disco, logs ou banco.",
      })
    );
    return;
  }

  if (req.method === "GET" && req.url === "/agent/pjeoffice/validate") {
    const report = await validatePjeOfficeProAndCertificates();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(report));
    return;
  }

  if (req.method === "POST" && req.url === "/agent/pjeoffice/launch") {
    const launched = launchPjeOfficeProExecutable();
    res.writeHead(launched.launched ? 200 : 404, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(launched));
    return;
  }

  // Abre o portal oficial do tribunal (.jus.br/.gov.br) com Certificado Digital Token A3
  if (req.method === "POST" && req.url === "/agent/token-a3/open-portal") {
    try {
      const body = await readJsonBody(req);
      const portalUrl = String(body.portalUrl ?? "").trim();
      const cnjNumber = String(body.cnjNumber ?? "").trim();

      if (!portalUrl || !portalUrl.startsWith("https://")) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "INVALID_URL", message: "Informe uma URL HTTPS oficial do tribunal." }));
        return;
      }

      // Valida estritamente allowlist .jus.br/.gov.br + Trava Anti-Ciência
      if (!isAllowedJudicialUrl(portalUrl)) {
        throw new Error(
          "URL bloqueada pela allowlist Anti-SSRF: apenas portais oficiais .jus.br / .gov.br são permitidos."
        );
      }
      const inspection = inspectNetworkRequestForCiencia({
        url: portalUrl,
        method: "GET",
      });
      if (inspection.blocked) {
        throw new Error(`Trava Anti-Ciência bloqueou a URL (${inspection.matchedRule}): ${inspection.reason}`);
      }

      openExternalUrlSafely(portalUrl);

      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          opened: true,
          portalUrl,
          cnjNumber,
          readOnlySafeMode: DEFAULT_READ_ONLY_SAFE_MODE,
          certificateMode: certSession.getPublicInfo().mode,
          notice:
            "Portal oficial aberto no navegador do sistema para autenticação com seu Token A3 (Windows CAPI / PJeOffice). Trava Anti-Ciência mantida.",
        })
      );
      return;
    } catch (err) {
      res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          error: "BLOCKED_BY_GUARD",
          message: err instanceof Error ? err.message : "URL bloqueada pela política Anti-Ciência.",
        })
      );
      return;
    }
  }

  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>JusMonitor Local Agent — Token A3</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; color: #0f172a; background: #f8fafc; }
    .card { background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #dcfce7; color: #166534; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">READ_ONLY_SAFE_MODE = true · ${BRAZILIAN_COURTS_CATALOG.length} TRIBUNAIS DO BRASIL · TOKEN A3</span>
    <h1>JusMonitor — Agente Desktop Local</h1>
    <p>Operando estritamente em <code>127.0.0.1:${PORT}</code> para autenticação via Certificado Digital A3/A1 e coleta somente leitura em <strong>PJe, JPE, eproc, SEEU, e-SAJ e PROJUDI</strong>.</p>
    <ul>
      <li><strong>Trava Anti-Ciência Universal:</strong> bloqueia automaticamente cliques e requisições de <em>Tomar Ciência</em> ou <em>Abrir Intimação Pendente</em>.</li>
      <li><strong>Allowlist Anti-SSRF:</strong> navega exclusivamente em domínios oficiais <code>.jus.br</code> e <code>.gov.br</code>.</li>
      <li><strong>Proteção de Credenciais:</strong> PIN mantido apenas em RAM com expiração automática (zero-fill).</li>
      <li><strong>Status JSON:</strong> <a href="/status">/status</a></li>
    </ul>
  </div>
</body>
</html>`);
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "NOT_FOUND" }));
});

server.listen(PORT, HOST, () => {
  console.log(
    `[JusMonitor Local Agent] Ativo em http://${HOST}:${PORT} (${BRAZILIAN_COURTS_CATALOG.length} tribunais | READ_ONLY_SAFE_MODE=${DEFAULT_READ_ONLY_SAFE_MODE})`
  );
});
