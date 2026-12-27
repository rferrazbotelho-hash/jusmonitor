import { BRAZILIAN_COURTS_CATALOG } from "@jusmonitor/shared";
import { createServer } from "node:http";
import { DEFAULT_READ_ONLY_SAFE_MODE } from "./security/anti-ciencia.js";
import { EphemeralCertificateSession } from "./security/cert-session.js";

const PORT = Number(process.env.LOCAL_AGENT_PORT ?? 43110);
const HOST = "127.0.0.1";

const certSession = new EphemeralCertificateSession({
  mode: "WINDOWS_CAPI_A3",
  holderLabel: "Token A3 (Sessão Efêmera em Memória — TTL 15 min)",
  pjeOfficeBaseUrl: process.env.PJEOFFICE_BASE_URL ?? "http://localhost:8800",
  pinTtlMinutes: 15,
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    certSession.clearPin();
    process.exit(0);
  });
}

const server = createServer((req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET" && req.url === "/status") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        service: "@jusmonitor/local-agent",
        version: "0.2.0",
        readOnlySafeMode: DEFAULT_READ_ONLY_SAFE_MODE,
        connectors: ["PJE", "JPE", "EPROC", "SEEU", "ESAJ", "PROJUDI"],
        supportedBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
        certificateSession: certSession.getPublicInfo(),
        securityNotice:
          "Trava Anti-Ciência ATIVA + Allowlist .jus.br/.gov.br. O PIN do Token A3 nunca é salvo em disco, logs ou banco.",
      })
    );
    return;
  }

  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>JusMonitor Local Agent</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; color: #0f172a; background: #f8fafc; }
    .card { background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #dcfce7; color: #166534; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">READ_ONLY_SAFE_MODE = true · ${BRAZILIAN_COURTS_CATALOG.length} TRIBUNAIS DO BRASIL</span>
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
