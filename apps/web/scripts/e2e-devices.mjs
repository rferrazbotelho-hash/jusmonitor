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
    // TESTE 1: Farol de Prazos, Conferência Humana, Persistência & Relatório A4
    // ---------------------------------------------------------
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByText("Confirmar Conferência Humana").first().waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 1 Home`);

    // Conferir 1º prazo e mudar status para FILED
    await page.getByRole("button", { name: /Confirmar Conferência Humana/i }).first().click();
    await page.getByRole("button", { name: /Conferido \(desfazer\)/i }).first().waitFor({ state: "visible" });
    await page.getByLabel("Status do prazo").first().selectOption("FILED");

    // Recarregar e validar persistência no navegador (localStorage)
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Conferido \(desfazer\)/i }).first().waitFor({ state: "visible" });

    // Abrir Modal Relatório A4
    await page.getByRole("button", { name: /Gerar Relatório de Prazos e Atos/i }).click();
    await page.getByRole("dialog").waitFor({ state: "visible" });
    await page.getByText("1. Prazos Fatais Determinísticos e Atos Processuais a Realizar").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Fechar" }).click();
    console.log(`  ✓ Teste 1 (Farol + Conferência + Persistência + Relatório A4) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 2: Pesquisa Nacional por OAB (27 Estados) + Cadastro CNJ Mod-97 & Calculadora
    // ---------------------------------------------------------
    await page.getByTestId("tab-pesquisa_oab").click();
    const stateOptionsCount = await page.getByTestId("oab-uf-select").locator("option").count();
    if (stateOptionsCount !== 27) {
      throw new Error(`Esperados 27 estados no select de OAB, encontrados ${stateOptionsCount}`);
    }
    await page.getByTestId("oab-number-input").fill("123456");
    await page.getByTestId("oab-uf-select").selectOption("MG");
    await page.getByTestId("oab-search-submit").click();
    await page.getByText(/Resultados para OAB\/MG 123456/i).waitFor({ state: "visible", timeout: 15_000 });
    await page.getByText(/Tribunais Cobertos para OAB\/MG 123456/i).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Pesquisa OAB`);

    await page.getByTestId("tab-processos").click();
    await page.getByRole("button", { name: "Ex. TJSP" }).click();
    await page.getByText("DV OK").waitFor({ state: "visible" });
    await page.getByPlaceholder(/Vara \/ Câmara/i).fill("8ª Vara Cível Central SP");
    await page.getByPlaceholder(/Partes \(ex\.:/i).fill("Beta Engenharia Ltda. × Alfa Imóveis");
    await page.getByRole("button", { name: /Salvar Processo Monitorado/i }).click();
    await page.getByText(/cadastrado!/i).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Processos`);

    // Ir para Calculadora Determinística
    await page.getByTestId("tab-calculadora").click();
    await page.getByRole("button", { name: /Calcular Data Fatal Determinística/i }).click();
    await page.getByText("1º Dia do Prazo").waitFor({ state: "visible" });
    await page.getByPlaceholder(/Título do prazo/i).fill("Apelação Cível E2E");
    await page.getByPlaceholder(/Ato processual a realizar/i).fill("Protocolar Apelação (Art. 1.009 CPC)");
    await page.getByRole("button", { name: /Adicionar ao Farol/i }).click();
    await page.getByText(/Prazo salvo no Farol/i).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Calculadora`);
    console.log(`  ✓ Teste 2 (Processos CNJ Mod-97 + Calculadora Determinística + Salvar no Farol) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 3: CRM LGPD + Tradutor Juridiquês + Agenda/Financeiro + 93 Tribunais + /relatorio
    // ---------------------------------------------------------
    await page.getByTestId("tab-clientes").click();
    await page.getByPlaceholder(/Nome completo \/ Razão Social/i).fill("Fernanda Costa E2E");
    await page.getByPlaceholder("CPF ou CNPJ").fill("98765432100");
    await page.getByPlaceholder(/WhatsApp/i).fill("(11) 99988-7766");
    await page.getByRole("button", { name: /Cadastrar Cliente/i }).click();
    await page.locator("span", { hasText: "Fernanda Costa E2E" }).first().waitFor({ state: "visible" });
    // Validar LGPD: CPF mascarado presente, CPF cru ausente
    await page.getByText("***.654.321-**").waitFor({ state: "visible" });
    const bodyTextClients = await page.locator("body").innerText();
    if (bodyTextClients.includes("98765432100")) {
      throw new Error("Falha LGPD: CPF sem máscara exposto na interface!");
    }

    // Tradutor de Juridiquês
    await page.getByRole("button", { name: /Traduzir para Cliente/i }).click();
    await page.getByText(/Atualização sobre o seu processo/i).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 Clientes`);

    // Agenda & Financeiro
    await page.getByTestId("tab-agenda_financeiro").click();
    await page.getByPlaceholder(/Título da audiência ou compromisso/i).fill("Audiência E2E Conciliação");
    await page.getByPlaceholder(/Local \/ Link Zoom/i).fill("Sala Virtual CNJ");
    await page.getByRole("button", { name: /Agendar Compromisso/i }).click();
    await page.getByText("Audiência E2E Conciliação").waitFor({ state: "visible" });

    await page.getByPlaceholder(/Cliente \/ Parte/i).fill("Fernanda Costa E2E");
    await page.getByPlaceholder(/Descrição \(ex\.:/i).fill("Honorários Consultoria E2E");
    await page.getByRole("button", { name: /Registrar Lançamento/i }).click();
    await page.getByText("Honorários Consultoria E2E").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 Agenda/Financeiro`);

    // 93 Tribunais & Auditoria + Rota /relatorio
    await page.getByTestId("tab-tribunais_auditoria").click();
    await page.getByText(/93 \/ 93/).waitFor({ state: "visible" });
    await page.getByPlaceholder(/Filtrar sigla, UF, sistema/i).fill("TRF6");
    await page.getByText("Tribunal Regional Federal da 6ª Região").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 Tribunais`);

    await page.goto(`${BASE_URL}/relatorio`, { waitUntil: "networkidle" });
    await page.getByText("Relatório de Prazos e Atos Processuais").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 3 /relatorio`);
    console.log(`  ✓ Teste 3 (CRM LGPD + Juridiquês + Agenda/Financeiro + 93 Tribunais + /relatorio) PASSOU`);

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
