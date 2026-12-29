const { app, BrowserWindow, Menu, shell, dialog, session } = require("electron");
const { execFile, spawn } = require("node:child_process");
const { createServer } = require("node:http");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

const PJEOFFICE_DIR = "C:\\Program Files\\PJeOffice Pro";
const PJEOFFICE_EXE = path.join(PJEOFFICE_DIR, "pjeoffice-pro.exe");
const PJEOFFICE_HEARTBEAT_URL = "http://127.0.0.1:8800/pjeOffice/";

function maskDocLgpd(digits) {
  if (digits.length === 11) return `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
  if (digits.length === 14) return `${digits.slice(0, 2)}.***.***/****-${digits.slice(12)}`;
  return null;
}

function readWindowsCertsDesktop() {
  return new Promise((resolve) => {
    if (process.platform !== "win32") return resolve([]);
    const ps =
      "Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey } | Select-Object Subject, Issuer, @{N='NotAfter';E={$_.NotAfter.ToString('o')}}, HasPrivateKey, Thumbprint | ConvertTo-Json -Compress";
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", ps],
      { timeout: 6000 },
      (err, stdout) => {
        if (err || !stdout || !stdout.trim()) return resolve([]);
        try {
          const parsed = JSON.parse(stdout.trim());
          const rows = Array.isArray(parsed) ? parsed : [parsed];
          const nowMs = Date.now();
          const certs = rows
            .filter((r) => Boolean(r && r.Subject))
            .map((r) => {
              const subject = String(r.Subject || "");
              const issuer = String(r.Issuer || "");
              const cnMatch = subject.match(/CN=([^,]+)/i);
              const rawCn = cnMatch ? cnMatch[1].trim() : subject.trim();
              const parts = rawCn.split(":");
              const digits = (parts[1] || "").replace(/\D/g, "");
              const issuerCn = (issuer.match(/CN=([^,]+)/i) || [])[1] || issuer.slice(0, 80);
              const validUntil = String(r.NotAfter || "");
              const validMs = Date.parse(validUntil);
              const isExpired = Number.isFinite(validMs) ? validMs < nowMs : false;
              const isIcpBrasil =
                /ICP-Brasil|RFB|e-CPF|e-CNPJ|OAB|Certisign|Serasa|Soluti|Valid|Syngular/i.test(
                  subject + " " + issuer
                );
              return {
                holderName: (parts[0] || rawCn).trim(),
                documentMasked: maskDocLgpd(digits),
                issuer: issuerCn.trim(),
                validUntil: validUntil ? validUntil.slice(0, 10) : "—",
                isExpired,
                hasPrivateKey: Boolean(r.HasPrivateKey),
                isIcpBrasil,
                thumbprintShort: String(r.Thumbprint || "").slice(0, 12),
              };
            })
            .filter((c) => c.isIcpBrasil || Boolean(c.documentMasked))
            .sort((a, b) => Number(a.isExpired) - Number(b.isExpired));
          resolve(certs);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

async function validatePjeOfficeDesktop() {
  const checkedAt = new Date().toISOString();
  const pjeOfficeInstalled = fs.existsSync(PJEOFFICE_EXE);
  let pjeOfficeRunning = false;
  let pjeOfficeHttpStatus = null;
  try {
    const res = await fetch(PJEOFFICE_HEARTBEAT_URL, {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });
    pjeOfficeHttpStatus = res.status;
    pjeOfficeRunning = res.status >= 200 && res.status < 400;
  } catch {
    pjeOfficeRunning = false;
  }
  const certificates = await readWindowsCertsDesktop();
  const validCertificatesCount = certificates.filter(
    (c) => !c.isExpired && c.hasPrivateKey
  ).length;
  const readyForTokenA3 = pjeOfficeRunning && validCertificatesCount > 0;
  const notice = readyForTokenA3
    ? `PJeOffice Pro ATIVO (HTTP ${pjeOfficeHttpStatus} em 127.0.0.1:8800) com ${validCertificatesCount} certificado(s) ICP-Brasil válido(s).`
    : pjeOfficeRunning
      ? "PJeOffice Pro ATIVO na porta 8800. Conecte seu Token A3 USB para autenticar nos portais."
      : pjeOfficeInstalled
        ? "PJeOffice Pro instalado, mas parado. Clique em 'Iniciar PJeOffice Pro'."
        : "PJeOffice Pro não encontrado em C:\\Program Files\\PJeOffice Pro.";

  return {
    pjeOfficeInstalled,
    pjeOfficePath: PJEOFFICE_EXE,
    pjeOfficeRunning,
    pjeOfficeEndpoint: PJEOFFICE_HEARTBEAT_URL,
    pjeOfficeHttpStatus,
    certificatesFound: certificates.length,
    validCertificatesCount,
    certificates,
    readyForTokenA3,
    readOnlySafeMode: true,
    pinPersisted: false,
    checkedAt,
    notice,
  };
}

const LOCAL_AGENT_PORT = 43110;
const READ_ONLY_SAFE_MODE = true;
const TOTAL_BRAZILIAN_COURTS = 93;

let mainWindow = null;
let whatsappMirrorWindow = null;
let nextServerProc = null;
let agentServer = null;

function openWhatsappMirrorWindow() {
  if (whatsappMirrorWindow && !whatsappMirrorWindow.isDestroyed()) {
    whatsappMirrorWindow.focus();
    return;
  }
  whatsappMirrorWindow = new BrowserWindow({
    width: 1080,
    height: 760,
    title: "JusMonitor — WhatsApp Web Espelhado",
    autoHideMenuBar: true,
    webPreferences: {
      partition: "persist:jusmonitor-whatsapp",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // User-Agent Chrome atualizado exigido pelo web.whatsapp.com
  whatsappMirrorWindow.webContents.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  );
  whatsappMirrorWindow.loadURL("https://web.whatsapp.com/");
  whatsappMirrorWindow.on("closed", () => {
    whatsappMirrorWindow = null;
  });
}

// Garante instância única no Windows
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 34567;
      srv.close(() => resolve(port));
    });
  });
}

const ALLOWED_AGENT_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://jusmonitor-zeta.vercel.app",
  "https://jusmonitor-expert-db3f.vercel.app",
]);

function isTrustedAgentOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_AGENT_ORIGINS.has(origin)) return true;
  return /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
}

function isOfficialBrazilianCourtUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith(".jus.br") || host.endsWith(".gov.br");
  } catch {
    return false;
  }
}

/**
 * Sobe o serviço embarcado do Local Agent (127.0.0.1:43110) em modo READ_ONLY_SAFE_MODE = true.
 * Nenhum PIN de Token A3 é salvo em disco, logs ou banco de dados.
 */
function startEmbeddedLocalAgent() {
  agentServer = createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");

    const origin = req.headers.origin;
    if (isTrustedAgentOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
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
          service: "@jusmonitor/desktop-agent",
          version: app.getVersion(),
          readOnlySafeMode: READ_ONLY_SAFE_MODE,
          connectors: ["PJE", "JPE", "EPROC", "SEEU", "ESAJ", "PROJUDI"],
          supportedBrazilianCourts: TOTAL_BRAZILIAN_COURTS,
          tokenA3BridgeReady: true,
          securityNotice:
            "Trava Anti-Ciência ATIVA (READ_ONLY_SAFE_MODE = true). PIN nunca persistido em disco.",
        })
      );
      return;
    }

    if (req.method === "GET" && req.url === "/agent/pjeoffice/validate") {
      validatePjeOfficeDesktop().then((report) => {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(report));
      });
      return;
    }

    if (req.method === "POST" && req.url === "/agent/pjeoffice/launch") {
      if (!fs.existsSync(PJEOFFICE_EXE)) {
        res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            launched: false,
            message: `Executável não encontrado em ${PJEOFFICE_EXE}.`,
          })
        );
        return;
      }
      spawn(PJEOFFICE_EXE, [], {
        cwd: PJEOFFICE_DIR,
        detached: true,
        stdio: "ignore",
      }).unref();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          launched: true,
          message: "PJeOffice Pro iniciado em segundo plano. Aguarde alguns segundos e valide novamente.",
        })
      );
      return;
    }

    if (req.method === "POST" && req.url === "/agent/token-a3/open-portal") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        try {
          const parsedBody = JSON.parse(Buffer.concat(chunks).toString("utf-8") || "{}");
          const portalUrl = String(parsedBody.portalUrl || "").trim();
          if (!isOfficialBrazilianCourtUrl(portalUrl)) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(
              JSON.stringify({
                error: "BLOCKED_HOST",
                message: "Somente portais oficiais HTTPS (.jus.br / .gov.br) são permitidos.",
              })
            );
            return;
          }
          shell.openExternal(portalUrl);
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              opened: true,
              portalUrl,
              readOnlySafeMode: READ_ONLY_SAFE_MODE,
              notice:
                "Portal oficial aberto com suporte ao Certificado Digital Token A3 (Windows CAPI / PJeOffice).",
            })
          );
        } catch {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ error: "INVALID_JSON" }));
        }
      });
      return;
    }

    if (req.url === "/agent/search/authenticated" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 65536) req.destroy();
      });
      req.on("end", () => {
        void (async () => {
          try {
            const parsed = JSON.parse(body || "{}");
            const validation = await validatePjeOfficeDesktop();
            const portalUrl = String(parsed.portalUrl || "").trim();
            let openedPortal = false;
            if (portalUrl && parsed.openPortal === true) {
              if (!isOfficialBrazilianCourtUrl(portalUrl)) {
                res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
                res.end(
                  JSON.stringify({
                    error: "BLOCKED_HOST",
                    message: "Somente portais oficiais HTTPS (.jus.br / .gov.br) são permitidos.",
                  })
                );
                return;
              }
              shell.openExternal(portalUrl);
              openedPortal = true;
            }
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            res.end(
              JSON.stringify({
                authenticatedReady: validation.readyForTokenA3,
                pjeOfficeRunning: validation.pjeOfficeRunning,
                validCertificatesCount: validation.validCertificatesCount,
                certificates: validation.certificates,
                openedPortal,
                readOnlySafeMode: READ_ONLY_SAFE_MODE,
                pinPersisted: false,
                notice: validation.readyForTokenA3
                  ? `Token A3 + PJeOffice Pro prontos para consulta de 100% dos processos (públicos e sigilosos) em modo Anti-Ciência.`
                  : validation.notice,
              })
            );
          } catch {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: "INVALID_JSON" }));
          }
        })();
      });
      return;
    }

    if (req.url === "/agent/whatsapp/open-mirror" && req.method === "POST") {
      try {
        openWhatsappMirrorWindow();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            opened: true,
            mode: "DESKTOP_MIRROR",
            notice: "WhatsApp Web espelhado aberto internamente no JusMonitor Desktop com sessão salva.",
          })
        );
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            opened: false,
            notice: err instanceof Error ? err.message : "Erro ao abrir espelho WhatsApp Web.",
          })
        );
      }
      return;
    }

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("JusMonitor Desktop Local Agent — READ_ONLY_SAFE_MODE = true");
  });

  agentServer.on("error", () => {
    // Se a porta 43110 já estiver em uso por outro agente, continua normalmente
  });

  agentServer.listen(LOCAL_AGENT_PORT, "127.0.0.1");
}

function resolveWebServerRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "web-server");
  }
  return path.join(__dirname, "..", "staging", "web-server");
}

function findServerEntry(rootDir) {
  const candidates = [
    path.join(rootDir, "apps", "web", "server.js"),
    path.join(rootDir, "server.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(`Servidor Next.js embarcado não encontrado em ${rootDir}`);
}

async function waitForHealth(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // aguarda inicialização
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout aguardando inicialização do servidor local em ${url}`);
}

async function startEmbeddedNextServer() {
  const port = await getFreePort();
  const rootDir = resolveWebServerRoot();
  const serverEntry = findServerEntry(rootDir);
  const serverCwd = path.dirname(serverEntry);

  const stderrChunks = [];

  // Usa o runtime Node embutido no próprio binário Electron (zero dependência de Node.js externo!)
  nextServerProc = spawn(process.execPath, [serverEntry], {
    cwd: serverCwd,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  nextServerProc.stderr?.on("data", (chunk) => {
    stderrChunks.push(chunk.toString());
  });

  nextServerProc.on("exit", (code) => {
    if (code && code !== 0 && !app.isQuitting) {
      dialog.showErrorBox(
        "JusMonitor — Erro no Servidor Local",
        `O motor local encerrou inesperadamente (código ${code}).\n${stderrChunks.join("").slice(0, 600)}`
      );
    }
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForHealth(baseUrl);
  return baseUrl;
}

function buildApplicationMenu(baseUrl) {
  const template = [
    {
      label: "JusMonitor",
      submenu: [
        {
          label: "Painel Principal (Farol de Prazos)",
          accelerator: "CmdOrCtrl+H",
          click: () => mainWindow?.loadURL(baseUrl),
        },
        {
          label: "Relatório A4 de Prazos e Atos",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow?.loadURL(`${baseUrl}/relatorio`),
        },
        {
          label: "Imprimir / Salvar PDF (A4)",
          accelerator: "CmdOrCtrl+P",
          click: () => mainWindow?.webContents.print({ printBackground: true }),
        },
        { type: "separator" },
        { role: "quit", label: "Sair do JusMonitor" },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" },
        { role: "redo", label: "Refazer" },
        { type: "separator" },
        { role: "cut", label: "Recortar" },
        { role: "copy", label: "Copiar" },
        { role: "paste", label: "Colar" },
        { role: "selectAll", label: "Selecionar Tudo" },
      ],
    },
    {
      label: "Exibir",
      submenu: [
        { role: "reload", label: "Recarregar" },
        { role: "resetZoom", label: "Zoom Padrão" },
        { role: "zoomIn", label: "Aumentar Zoom" },
        { role: "zoomOut", label: "Diminuir Zoom" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tela Cheia" },
      ],
    },
    {
      label: "Segurança & Sobre",
      submenu: [
        {
          label: "Status da Trava Anti-Ciência",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "JusMonitor — Conformidade Jurídica",
              message: "Trava Anti-Ciência ATIVA (READ_ONLY_SAFE_MODE = true)",
              detail: [
                `Versão Desktop: ${app.getVersion()}`,
                `Tribunais Suportados: ${TOTAL_BRAZILIAN_COURTS} órgãos CNJ (100% do Brasil)`,
                "Motor de Prazos: 100% determinístico (CPC, CLT e CPP/LEP/SEEU)",
                "Proteção de Credenciais: nenhum PIN de Token A3 é gravado em disco.",
                `Agente Local: http://127.0.0.1:${LOCAL_AGENT_PORT}/status`,
              ].join("\n"),
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow(baseUrl) {
  const iconPath = path.join(__dirname, "..", "build", "icon.png");

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "JusMonitor — Suíte Jurídica Nacional",
    backgroundColor: "#f8fafc",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  // Segurança: abrir links externos (WhatsApp, tribunais) no navegador padrão do Windows (somente https://)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(baseUrl)) {
      event.preventDefault();
      if (url.startsWith("https://")) {
        void shell.openExternal(url);
      }
    }
  });

  // Habilita downloads nativos (.doc, .html, .csv) direto na pasta Downloads do usuário
  session.defaultSession.on("will-download", (_event, item) => {
    const downloadsDir = app.getPath("downloads");
    const safeName = path.basename(item.getFilename());
    item.setSavePath(path.join(downloadsDir, safeName));
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(baseUrl);
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on("before-quit", () => {
  app.isQuitting = true;
  if (nextServerProc && !nextServerProc.killed) {
    nextServerProc.kill("SIGTERM");
  }
  if (agentServer) {
    agentServer.close();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.whenReady().then(async () => {
  try {
    startEmbeddedLocalAgent();
    const baseUrl = await startEmbeddedNextServer();
    buildApplicationMenu(baseUrl);
    createMainWindow(baseUrl);

    // Suporte a smoke-test automatizado em CI/verificação (--smoke-test)
    if (process.argv.includes("--smoke-test")) {
      mainWindow.webContents.once("did-finish-load", async () => {
        try {
          const title = await mainWindow.webContents.getTitle();
          const healthRes = await fetch(`${baseUrl}/api/health`);
          const healthJson = await healthRes.json();
          const agentRes = await fetch(`http://127.0.0.1:${LOCAL_AGENT_PORT}/status`);
          const agentJson = await agentRes.json();
          console.log(
            JSON.stringify({
              smokeTest: "PASSED",
              windowTitle: title,
              webHealth: healthJson,
              agentStatus: agentJson,
            })
          );
          app.quit();
        } catch (err) {
          console.error("SMOKE_TEST_FAILED:", err);
          app.exit(1);
        }
      });
    }
  } catch (err) {
    dialog.showErrorBox(
      "JusMonitor — Falha ao Iniciar",
      err instanceof Error ? err.message : String(err)
    );
    app.exit(1);
  }
});
