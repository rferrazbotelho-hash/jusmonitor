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
  { name: "iPhone Pro Max (430x932)", viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true },
  { name: "iPhone 14/15 (390x844)", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "Android Compacto (360x800)", viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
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
    // TESTE 1: Login (master/master) + Configuração OAB limpa (somente OAB + Estado) + Farol + Relatório A4
    // ---------------------------------------------------------
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByTestId("login-identifier").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Login`);

    // Valida remoção do aviso "Acesso Master disponível" na tela de login
    const loginText = await page.locator("body").innerText();
    if (/Acesso Master dispon/i.test(loginText)) {
      throw new Error('Aviso "Acesso Master disponível" ainda está visível na tela de login!');
    }

    // Valida rejeição de senha incorreta
    await page.getByTestId("login-identifier").fill("master");
    await page.getByTestId("login-password").fill("errada");
    await page.getByTestId("login-submit").click();
    await page.getByTestId("login-error").waitFor({ state: "visible" });

    // Login Master válido
    await page.getByTestId("login-password").fill("master");
    await page.getByTestId("login-submit").click();

    // Tela inicial de configuração OAB em 3 etapas:
    // Etapa 1: Informar OAB + Estado (27 UFs)
    await page.getByTestId("setup-oab-input").waitFor({ state: "visible" });
    const ufCount = await page.getByTestId("setup-uf-select").locator("option").count();
    if (ufCount !== 27) {
      throw new Error(`Esperados 27 estados no setup OAB, encontrados ${ufCount}`);
    }
    await page.getByTestId("setup-oab-input").fill("148359");
    await page.getByTestId("setup-uf-select").selectOption("MG");
    await page.getByTestId("setup-oab-submit").click();

    // Etapa 2: Verificação OAB/CNJ + Confirmação com amostragem do NOME
    await page.getByTestId("oab-confirmation-card").waitFor({ state: "visible", timeout: 15_000 });
    const displayedName = (await page.getByTestId("oab-verified-name").innerText()).trim();
    if (!displayedName) {
      throw new Error("Nome da OAB não foi exibido na etapa de confirmação!");
    }
    await assertNoHorizontalOverflow(page, `${device.name} - Etapa 2 Confirmar Nome OAB`);
    await page.getByTestId("setup-oab-confirm-name").click();

    // Etapa 3: Próximas etapas com nome confirmado
    await page.getByTestId("oab-confirmed-summary-name").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Etapa 3 Próximas Etapas`);
    await page.getByTestId("setup-oab-finish").click();

    // Dashboard carregado filtrado para OAB/MG 148359 (100% dados reais — sem botão Restaurar dados demo!)
    await page.getByTestId("topbar-oab-btn").getByText(/OAB\/MG 148359/).waitFor({ state: "visible" });
    const homeText = await page.locator("body").innerText();
    if (/Restaurar dados demo/i.test(homeText)) {
      throw new Error('Botão "Restaurar dados demo" ainda está visível na interface!');
    }
    // Valida detecção automática de aparelho + barra inferior nativa em celulares (< 768px)
    const detectedDeviceAttr = await page.evaluate(() => document.documentElement.dataset.device);
    if (device.viewport.width < 375 && detectedDeviceAttr !== "phone-compact") {
      throw new Error(`Esperado data-device=phone-compact, recebido ${detectedDeviceAttr}`);
    }
    if (device.viewport.width < 768) {
      await page.getByTestId("mobile-bottom-nav").waitFor({ state: "visible" });
    }
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 1 Home`);

    await page.getByTestId("topbar-report-btn").click();
    await page.getByRole("dialog").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Fechar" }).click();

    // Valida botão Anti-Ciência: inicia Verde ON -> clique muda para Vermelho OFF (Pesquisa Profunda) -> clique volta Verde ON
    const antiToggle = page.getByTestId("anti-ciencia-toggle");
    await antiToggle.waitFor({ state: "visible" });
    if ((await antiToggle.getAttribute("data-state")) !== "on") {
      throw new Error("Botão Anti-Ciência deve iniciar em estado ON (verde)!");
    }
    await antiToggle.click();
    if ((await antiToggle.getAttribute("data-state")) !== "off") {
      throw new Error("Botão Anti-Ciência não mudou para OFF (vermelho) após clique!");
    }
    await page.getByTestId("anti-ciencia-off-banner").waitFor({ state: "visible" });
    await antiToggle.click();
    if ((await antiToggle.getAttribute("data-state")) !== "on") {
      throw new Error("Botão Anti-Ciência não retornou para ON (verde) após segundo clique!");
    }
    console.log(`  ✓ Teste 1 (Login limpo + Integração OAB [${displayedName}] + Anti-Ciência ON/OFF + Relatório A4) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 2: Documentos (Contratos + Modelos p/ Clientes + Upload c/ "Do que se trata" + Isolamento por OAB)
    // ---------------------------------------------------------
    await clickNav(page, "documentos", device);
    await page.getByText("Documentos e Modelos").waitFor({ state: "visible" });

    // Upload real de documento com "Do que se trata"
    await page.getByTestId("btn-upload-document").click();
    await page.getByTestId("upload-file-input").setInputFiles({
      name: "comprovante-residencia-cliente.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 JusMonitor E2E Test File"),
    });
    await page
      .getByTestId("upload-about-input")
      .fill("Comprovante de residência atualizado do cliente para pedido de Justiça Gratuita");
    await page.getByTestId("upload-submit-btn").click();
    await page
      .getByText("Comprovante de residência atualizado do cliente para pedido de Justiça Gratuita")
      .waitFor({ state: "visible" });

    // Modelos de Contratos (gerar e salvar na pasta da OAB/MG 148359)
    await page.getByTestId("docs-tab-contratos").click();
    await page.getByTestId("use-template-tpl-contrato-honorarios-geral").click();
    await page.getByTestId("save-template-to-oab").click();
    await page.getByText(/Contrato de Prestação de Serviços Advocatícios/i).first().waitFor({ state: "visible" });

    // Modelos para Clientes
    await page.getByTestId("docs-tab-clientes").click();
    await page.getByTestId("use-template-tpl-cliente-procuracao").waitFor({ state: "visible" });

    // Raio X Pré-Protocolo (auditoria determinística local)
    await page.getByTestId("docs-tab-raio-x").click();
    await page.getByTestId("raio-x-panel").waitFor({ state: "visible" });
    await page.getByTestId("raio-x-label-input").fill("Petição Teste E2E");
    await page.getByTestId("raio-x-text-input").fill(
      [
        "EXCELENTÍSSIMO SENHOR JUIZ DA VARA CÍVEL DE [CIDADE]",
        "JOÃO DA SILVA, brasileiro, CPF 123.456.789-00, propõe ação contra EMPRESA MODELO LTDA, CNPJ 11.222.333/0001-99.",
        "1. DOS FATOS",
        "No dia 31/02/2026 o autor pagou a quantia de R$ 5.000,00 (quatro mil reais), conforme doc. 3.",
        "A Súmula 479 do STJ ampara o pedido inicial apresentado neste processo judicial brasileiro.",
        "3. DOS PEDIDOS",
        "a) citação da ré para contestar a ação;",
        "c) condenação ao pagamento total da obrigação.",
        "Belo Horizonte/MG, 15 de maio de 2025.",
        "OAB/MG 000000",
      ].join("\n")
    );
    await page.getByTestId("raio-x-attachments-input").fill("1 - Procuração");
    await page.getByTestId("raio-x-run-btn").click();
    await page.getByTestId("raio-x-report").waitFor({ state: "visible" });
    const gravesCount = Number(await page.getByTestId("raio-x-graves-count").innerText());
    if (!(gravesCount >= 5)) {
      throw new Error(`Raio X esperava >= 5 achados graves, encontrou ${gravesCount}`);
    }
    await page.getByTestId("raio-x-closing-notice").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Raio X Pré-Protocolo`);

    // Testar isolamento rigoroso por OAB: trocar para OAB/SP 222333 (fluxo completo 3 etapas)
    await page.getByTestId("topbar-oab-btn").click();
    await page.getByTestId("setup-oab-input").fill("222333");
    await page.getByTestId("setup-uf-select").selectOption("SP");
    await page.getByTestId("setup-oab-submit").click();
    await page.getByTestId("oab-confirmation-card").waitFor({ state: "visible", timeout: 15_000 });
    await page.getByTestId("setup-oab-confirm-name").click();
    await page.getByTestId("next-stage-documentos").click();
    await page.getByTestId("setup-oab-finish").click();
    await page.getByTestId("topbar-oab-btn").getByText(/OAB\/SP 222333/).waitFor({ state: "visible" });
    await page.getByTestId("docs-tab-meus").click();
    const spBody = await page.locator("body").innerText();
    if (spBody.includes("Comprovante de residência atualizado do cliente para pedido de Justiça Gratuita")) {
      throw new Error("Falha de filtragem OAB: documento da OAB/MG vazou para OAB/SP!");
    }
    await assertNoHorizontalOverflow(page, `${device.name} - Teste 2 Documentos OAB`);
    console.log(`  ✓ Teste 2 (Upload c/ descrição + Contratos + Modelos Clientes + Isolamento por OAB) PASSOU`);

    // ---------------------------------------------------------
    // TESTE 3: Processos (apenas Minha Carteira) + Busca Automática + Token A3 + Publicações/OAB (93 tribunais) + Jusbrasil + Agenda (Criar/Apagar) + Logout
    // ---------------------------------------------------------
    await clickNav(page, "processos", device);
    // Garante que "Processos Localizados para OAB" foi removido de Processos e Casos (apenas Minha Carteira)
    if ((await page.getByTestId("oab-93-courts-discovery").count()) !== 0) {
      throw new Error("oab-93-courts-discovery não deve aparecer na aba Processos e Casos!");
    }
    await assertNoHorizontalOverflow(page, `${device.name} - Processos e Casos Minha Carteira`);

    // 3A. Busca Automática Multi-Sistemas (3 passos Em lote pela OAB + 100% visíveis + Restrições/Sigilosos)
    await page.getByTestId("btn-auto-search").click();
    await page.getByTestId("auto-include-confidential").waitFor({ state: "visible" });
    await page.getByTestId("auto-oab-input").fill("148359");
    await page.getByTestId("auto-uf-select").selectOption("MG");
    await page.getByTestId("auto-step1-next").click();
    await page.getByTestId("auto-step2-next").click();
    await page.getByTestId("auto-search-execute-btn").click();
    await page.getByText(/processo\(s\) encontrado\(s\)/i).waitFor({ state: "visible", timeout: 25_000 });
    await page.getByTestId("auto-search-restrictions").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Fechar busca automática" }).click();

    // 3B. Acesso ao processo via site com Token A3 + Arquivar PDF baixado do tribunal
    await page.getByTestId("btn-novo-processo").click();
    await page.getByRole("button", { name: "Ex. TJSP" }).click();
    await page.getByText("DV OK").waitFor({ state: "visible" });
    await page.getByPlaceholder(/Partes \(ex\.:/i).fill("Empresa Teste SP × Banco Teste");
    await page.getByPlaceholder(/Juízo \/ Vara/i).fill("10ª Vara Cível SP");
    await page.getByRole("button", { name: /Salvar Processo Monitorado/i }).click();

    await page.locator('[data-testid="row-token-a3-btn"] >> visible=true').first().click();
    await page.getByTestId("token-a3-open-portal-btn").waitFor({ state: "visible" });
    await page.getByTestId("token-a3-attach-file-input").setInputFiles({
      name: "autos-oficiais-tribunal-a3.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 Autos baixados com Token A3"),
    });
    await page.getByTestId("token-a3-upload-success").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Fechar modal Token A3" }).click();

    // 3C. Abrir detalhe do processo + Sincronização automática de Dados & Últimos Históricos + Atividade
    await page.locator('text=Empresa Teste SP × Banco Teste >> visible=true').first().click();
    await page.getByText("Dados do Processo").waitFor({ state: "visible" });
    await page.getByTestId("detail-sync-portals-btn").waitFor({ state: "visible" });
    await page.getByTestId("detail-enrichment-status").waitFor({ state: "visible", timeout: 20_000 });
    await page.getByTestId("detail-token-a3-btn").waitFor({ state: "visible" });
    await page.getByTestId("detail-activity-input").fill("Juntar contrato assinado E2E");
    await page.getByTestId("detail-activity-submit").click();
    await page.getByText("Juntar contrato assinado E2E").waitFor({ state: "visible" });
    await page.getByTestId("process-detail-back").click();

    // 3D. Publicações & OAB: Seleção/Importação 93 Tribunais + Sem READ_ONLY_SAFE_MODE + DataJud + MCP + Jusbrasil (sem "master") + PJe API
    await clickNav(page, "publicacoes", device);
    await page.getByTestId("oab-93-courts-discovery").waitFor({ state: "visible" });
    await page.getByTestId("coverage-93-badge").waitFor({ state: "visible" });
    await page.getByTestId("toggle-93-branches-btn").click();
    await page.getByTestId("branches-93-grid").waitFor({ state: "visible" });
    const pubBody = await page.locator("body").innerText();
    if (/READ_ONLY_SAFE_MODE\s*=\s*true/i.test(pubBody)) {
      throw new Error("Texto READ_ONLY_SAFE_MODE = true ainda aparece em Publicações & OAB!");
    }
    await assertNoHorizontalOverflow(page, `${device.name} - Painel 93 Tribunais Publicações`);

    await page.getByTestId("pub-subtab-datajud").click();
    await page.getByTestId("datajud-panel").waitFor({ state: "visible" });
    await page.getByTestId("pub-subtab-mcp-juridico").click();
    await page.getByTestId("mcp-juridico-panel").waitFor({ state: "visible" });
    await page.getByTestId("mcp-run-tool-btn").click();
    await page.getByTestId("mcp-tool-result").waitFor({ state: "visible" });
    await page.getByTestId("pub-subtab-jusbrasil").click();
    await page.getByRole("button", { name: /Por Nome \/ Jurisprudência/i }).click();
    const jusNameVal = await page.getByTestId("jusbrasil-name-input").inputValue();
    if (/master/i.test(jusNameVal)) {
      throw new Error(`Campo de busca Jusbrasil veio preenchido com "${jusNameVal}"!`);
    }
    await page.getByRole("button", { name: /Por OAB \+ Estado/i }).click();
    await page.getByTestId("jusbrasil-search-submit").click();
    await page.getByTestId("jusbrasil-search-notice").waitFor({ state: "visible" });

    await page.getByTestId("pub-subtab-pje-api").click();
    await page.getByTestId("pje-api-run-btn").click();
    await page.getByTestId("pje-api-response").getByText(/"page-info"/).waitFor({ state: "visible" });
    await page.getByTestId("pje-event-test-btn").click();
    await page.getByTestId("pje-event-response").getByText(/"pje-exchange"/).waitFor({ state: "visible" });

    // 3E. Agenda (Google + WhatsApp, sem iCloud/E-mail, com Criar e Apagar) + Calculadora Determinística
    await clickNav(page, "agenda", device);
    await page.getByTestId("agenda-cloud-sync-card").waitFor({ state: "visible" });
    await page.getByTestId("calendar-new-event-btn").click();
    await page.getByPlaceholder(/Título \(ex\.:/i).fill("Audiência Teste E2E");
    await page.getByPlaceholder(/Local ou link/i).fill("Sala Virtual 1");
    await page.getByRole("button", { name: /Salvar Evento/i }).click();
    await page.getByText("Audiência Teste E2E").first().waitFor({ state: "visible" });
    const agendaText = await page.getByTestId("agenda-cloud-sync-card").innerText();
    if (/\biCloud\b/i.test(agendaText)) {
      throw new Error("Opção iCloud ainda aparece na Agenda!");
    }
    await page.getByTestId("calendar-delete-event-btn").first().click();
    await page.getByText(/apagado da agenda/i).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Agenda Integrações`);
    await page.getByTestId("subtab-calculadora").click();
    await page.getByRole("button", { name: /Calcular Data Fatal Determinística/i }).click();
    await page.getByText("1º Dia do Prazo").waitFor({ state: "visible" });

    // 3E-2. Contatos (Integrações Google Contatos/iCloud/Drive/Email/WhatsApp)
    await clickNav(page, "contatos", device);
    await page.getByTestId("contacts-cloud-sync-card").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Contatos Integrações`);

    // 3E-3. Alça Usuário (dados do usuário, telefone de contato e e-mail)
    await clickNav(page, "usuario", device);
    await page.getByTestId("user-profile-panel").waitFor({ state: "visible" });
    await page.getByTestId("user-profile-phone").fill("(31) 99888-7766");
    await page.getByTestId("user-profile-save-btn").click();
    await page.getByTestId("user-profile-saved-notice").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Alça Usuário`);

    // 3E-4. Alça WhatsApp (espelho Web + API interna + configuração simplificada)
    await clickNav(page, "whatsapp", device);
    await page.getByTestId("whatsapp-config-panel").waitFor({ state: "visible" });
    await page.getByTestId("whatsapp-open-mirror-btn").waitFor({ state: "visible" });
    await page.getByTestId("whatsapp-tab-config").click();
    await page.getByTestId("whatsapp-contact-name").fill("Atendimento JusMonitor");
    await page.getByTestId("whatsapp-contact-number").fill("(31) 99888-7766");
    await page.getByTestId("whatsapp-save-btn").click();
    await page.getByTestId("whatsapp-saved-notice").waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, `${device.name} - Alça WhatsApp`);

    // 3E-5. Alça Alertas unificados (Movimentação de Processos + Agenda + Contatos)
    await clickNav(page, "alertas", device);
    await page.getByTestId("alerts-unified-panel").waitFor({ state: "visible" });
    await page.getByTestId("alerts-filter-processo").click();
    await page.getByTestId("alerts-filter-agenda").click();
    await page.getByTestId("alerts-filter-contato").click();
    await page.getByTestId("alerts-filter-all").click();
    await assertNoHorizontalOverflow(page, `${device.name} - Alça Alertas`);

    // 3F. Painel Master: ver usuários, criar novo usuário, resetar senha, validar acesso individual isolado e desativar acesso
    await clickNav(page, "usuarios", device);
    await page.getByTestId("user-row-master").waitFor({ state: "visible" });
    await page.getByTestId("btn-master-new-user").click();
    await page.getByTestId("new-user-name").fill("Dra. Helena Individual");
    await page.getByTestId("new-user-email").fill("helena@escritorio.adv.br");
    await page.getByTestId("new-user-password").fill("senha123");
    await page.getByTestId("new-user-submit").click();
    await page.getByTestId("user-row-helena@escritorio.adv.br").waitFor({ state: "visible" });

    // Master reseta senha da Helena
    await page.getByTestId("btn-reset-pw-helena@escritorio.adv.br").click();
    await page.getByTestId("reset-password-input").fill("nova456");
    await page.getByTestId("reset-password-submit").click();
    await page.getByTestId("master-users-feedback").waitFor({ state: "visible" });

    // Logout Master -> Login como Helena com a NOVA senha resetada
    await page.getByTestId("topbar-logout-btn").click();
    await page.getByTestId("login-identifier").fill("helena@escritorio.adv.br");
    await page.getByTestId("login-password").fill("nova456");
    await page.getByTestId("login-submit").click();

    // Helena deve cair na própria tela limpa de configuração OAB (acesso individual!) e NÃO ver menu Master
    await page.getByTestId("setup-oab-input").waitFor({ state: "visible" });
    await page.getByTestId("setup-oab-input").fill("998877");
    await page.getByTestId("setup-uf-select").selectOption("PR");
    await page.getByTestId("setup-oab-submit").click();
    await page.getByTestId("oab-confirmation-card").waitFor({ state: "visible", timeout: 15_000 });
    await page.getByTestId("cna-oab-official-link").waitFor({ state: "visible" });
    await page.getByTestId("setup-oab-confirm-name").click();
    await page.getByTestId("setup-oab-finish").click();
    await page.getByTestId("topbar-oab-btn").getByText(/OAB\/PR 998877/).waitFor({ state: "visible" });
    const helenaHasMasterNav = await page.getByTestId("nav-usuarios").count();
    if (helenaHasMasterNav !== 0) {
      throw new Error("Usuário comum NÃO deve ter acesso ao painel Usuários (Master)!");
    }

    // Helena faz logout -> Master faz login -> Desativa acesso de Helena
    await page.getByTestId("topbar-logout-btn").click();
    await page.getByTestId("login-identifier").fill("master");
    await page.getByTestId("login-password").fill("master");
    await page.getByTestId("login-submit").click();
    await clickNav(page, "usuarios", device);
    await page.getByTestId("btn-toggle-active-helena@escritorio.adv.br").click();
    await page.getByTestId("master-users-feedback").waitFor({ state: "visible" });

    // Logout Master -> Helena tenta logar desativada e deve ser bloqueada
    await page.getByTestId("topbar-logout-btn").click();
    await page.getByTestId("login-identifier").fill("helena@escritorio.adv.br");
    await page.getByTestId("login-password").fill("nova456");
    await page.getByTestId("login-submit").click();
    await page.getByTestId("login-error").getByText(/desativado/i).waitFor({ state: "visible" });

    console.log(`  ✓ Teste 3 (Busca Auto + Token A3 + Jusbrasil + Master Admin + Isolamento Individual + Bloqueio) PASSOU`);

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
      console.log(`\n🎉 TODOS OS ${DEVICES.length * 3} TESTES E2E (APP MOBILE + 3 CELULARES + TABLET + DESKTOP) PASSARAM 100%!`);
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
