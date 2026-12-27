import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

function resolveChromiumExecutable() {
  const defaultPath = chromium.executablePath();
  if (defaultPath && existsSync(defaultPath)) return undefined;
  const baseDir = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "ms-playwright")
    : null;
  if (!baseDir || !existsSync(baseDir)) return undefined;
  for (const dir of readdirSync(baseDir)) {
    if (dir.startsWith("chromium-")) {
      const candidate = join(baseDir, dir, "chrome-win64", "chrome.exe");
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const DEVICES = [
  { name: "Desktop (1440x900)", viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: "Tablet (768x1024)", viewport: { width: 768, height: 1024 }, isMobile: false, hasTouch: true },
  { name: "Mobile (390x844)", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Servidor Next.js não respondeu em ${url} dentro de ${timeoutMs}ms.`);
}

async function assertNoHorizontalOverflow(page, contextLabel) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  if (overflow > 2) {
    throw new Error(`[${contextLabel}] Overflow horizontal detectado: +${overflow}px`);
  }
}

async function clickNav(page, navId, device) {
  if (device.viewport.width < 768) {
    await page.getByTestId("mobile-menu-toggle").click();
  }
  await page.getByTestId(`nav-${navId}`).click();
}

async function runTestsForDevice(browser, device) {
  console.log(`\n=======================================================`);
  console.log(`DISPOSITIVO: ${device.name}`);
  console.log(`=======================================================`);

  const context = await browser.newContext({
    viewport: device.viewport,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
    locale: "pt-BR",
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  try {
    // ---------------------------------------------------------
    // TESTE 1: Página Inicial (Farol + Conferência + Persistência) + Onboarding 5 Passos + Relatório A4
    // ---------------------------------------------------------
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByText("Confirmar Conferência Humana").first().waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 1 Home`);

    await page.getByRole("button", { name: /Confirmar Conferência Humana/i }).first().click();
    await page.getByRole("button", { name: /Conferido \(desfazer\)/i }).first().waitFor({ state: "visible" });

    // Recarregar e validar persistência
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Conferido \(desfazer\)/i }).first().waitFor({ state: "visible" });

    // Testar Assistente de Onboarding (5 passos com OAB + Objetivos)
    await page.getByTestId("topbar-onboarding-btn").click();
    await page.getByText("O que você quer alcançar com o JusMonitor?").waitFor({ state: "visible" });
    await page.getByTestId("onboarding-continue-goals").click();
    await page.getByTestId("onboarding-oab-input").fill("148359");
    await page.getByTestId("onboarding-uf-select").selectOption("MG");
    await page.getByTestId("onboarding-search-oab").click();
    await page.getByTestId("onboarding-confirm-oab").waitFor({ state: "visible", timeout: 15_000 });
    await page.getByTestId("onboarding-confirm-oab").click();
    await page.getByTestId("onboarding-finish").click();

    // Relatório A4
    await page.getByTestId("topbar-report-btn").click();
    await page.getByRole("dialog").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Fechar" }).click();
    console.log(`  ✓ Teste 1 (Página Inicial + Onboarding 5 Passos + Relatório A4) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 2: Processos (Tabela + Detalhe do Processo + Tarefa/Doc/Atendimento inline) + Publicações OAB (27 UFs)
    // ---------------------------------------------------------
    await clickNav(page, "processos", device);
    await page.getByText("Processos e casos").first().waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Processos Tabela`);

    // Abrir Modal Novo Processo e criar CNJ válido do TJSP
    await page.getByTestId("btn-novo-processo").click();
    await page.getByRole("button", { name: "Ex. TJSP" }).click();
    await page.getByText("DV OK").waitFor({ state: "visible" });
    await page.getByPlaceholder(/Partes \(ex\.:/i).fill("Beta Engenharia Ltda. × Alfa Imóveis");
    await page.getByPlaceholder(/Juízo \/ Vara/i).fill("8ª Vara Cível Central SP");
    await page.getByRole("button", { name: /Salvar Processo Monitorado/i }).click();
    await page.getByText("Beta Engenharia Ltda. × Alfa Imóveis").first().waitFor({ state: "visible" });

    // Clicar no processo para abrir Tela de Detalhe (fiel às Imagens 5 e 6)
    await page.getByText("Beta Engenharia Ltda. × Alfa Imóveis").first().click();
    await page.getByText("Dados do Processo").waitFor({ state: "visible" });
    await page.getByTestId("detail-activity-input").fill("Protocolar manifestação urgente E2E");
    await page.getByTestId("detail-activity-submit").click();
    await page.getByText("Protocolar manifestação urgente E2E").waitFor({ state: "visible" });

    await page.getByTestId("detail-add-doc-btn").click();
    await page.getByTestId("detail-doc-input").fill("Procuração E2E");
    await page.getByTestId("detail-doc-submit").click();
    await page.getByText("Procuração E2E").waitFor({ state: "visible" });

    await page.getByTestId("detail-add-att-btn").click();
    await page.getByTestId("detail-att-input").fill("Reunião estratégica E2E");
    await page.getByTestId("detail-att-submit").click();
    await page.getByText("Reunião estratégica E2E").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Detalhe Processo`);
    await page.getByTestId("process-detail-back").click();

    // Publicações & Pesquisa OAB (27 UFs)
    await clickNav(page, "publicacoes", device);
    const stateOptionsCount = await page.getByTestId("oab-uf-select").locator("option").count();
    if (stateOptionsCount !== 27) {
      throw new Error(`Esperados 27 estados no select OAB, encontrados ${stateOptionsCount}`);
    }
    await page.getByTestId("oab-number-input").fill("148359");
    await page.getByTestId("oab-uf-select").selectOption("MG");
    await page.getByTestId("oab-search-submit").click();
    await page.getByText(/Resultados para OAB\/MG 148359/i).waitFor({ state: "visible", timeout: 15_000 });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Publicações OAB`);
    console.log(`  ✓ Teste 2 (Tabela + Detalhe do Processo + Tarefa/Doc/Atendimento + Pesquisa OAB 27 UFs) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 3: Calculadora + Contatos LGPD + Juridiquês + Indicadores + Alertas + 93 Tribunais + /relatorio
    // ---------------------------------------------------------
    await clickNav(page, "agenda", device);
    await page.getByTestId("subtab-calculadora").click();
    await page.getByRole("button", { name: /Calcular Data Fatal Determinística/i }).click();
    await page.getByText("1º Dia do Prazo").waitFor({ state: "visible" });

    await clickNav(page, "contatos", device);
    await page.getByPlaceholder(/Nome completo \/ Razão Social/i).fill("Fernanda Costa E2E");
    await page.getByPlaceholder("CPF ou CNPJ").fill("98765432100");
    await page.getByPlaceholder(/WhatsApp/i).fill("(11) 99988-7766");
    await page.getByRole("button", { name: /Cadastrar Cliente/i }).click();
    await page.locator("span", { hasText: "Fernanda Costa E2E" }).first().waitFor({ state: "visible" });
    await page.getByText("***.654.321-**").waitFor({ state: "visible" });
    await page.getByRole("button", { name: /Traduzir para Cliente/i }).click();
    await page.getByText(/Atualização sobre o seu processo/i).waitFor({ state: "visible" });

    await clickNav(page, "indicadores", device);
    await page.getByText("Distribuição de Processos por Sistema Judicial").waitFor({ state: "visible" });

    await clickNav(page, "alertas", device);
    await page.getByText(/Prazos Críticos/i).waitFor({ state: "visible" });

    await clickNav(page, "tribunais", device);
    await page.getByText(/93 \/ 93/).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 Tribunais`);

    await page.goto(`${BASE_URL}/relatorio`, { waitUntil: "networkidle" });
    await page.getByText("Relatório de Prazos e Atos Processuais").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 /relatorio`);
    console.log(`  ✓ Teste 3 (Calculadora + Contatos LGPD + Juridiquês + Indicadores + Alertas + 93 Tribunais) PASSOU`);

    if (consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0) {
      throw new Error(
        `[${device.name}] Erros detectados!\n` +
          `consoleErrors: ${JSON.stringify(consoleErrors)}\n` +
          `pageErrors: ${JSON.stringify(pageErrors)}\n` +
          `failedRequests: ${JSON.stringify(failedRequests)}`
      );
    }
    console.log(`  ✓ Zero erros de console, zero pageerrors, zero falhas HTTP, zero overflow!`);
  } finally {
    await context.close();
  }
}

async function main() {
  const webDir = resolve(process.cwd(), "apps", "web");
  const nextBin = resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

  const serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: webDir,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  });

  serverProc.stderr.on("data", (d) => process.stderr.write(d));

  try {
    await waitForServer(BASE_URL);
    const executablePath = resolveChromiumExecutable();
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
      for (const device of DEVICES) {
        await runTestsForDevice(browser, device);
      }
      console.log(`\n🎉 TODOS OS 9 TESTES E2E (3 TESTES × 3 DISPOSITIVOS) PASSARAM 100% SEM ERROS!`);
    } finally {
      await browser.close();
    }
  } finally {
    serverProc.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("\n❌ FALHA NA SUÍTE E2E:", err);
  process.exit(1);
});
