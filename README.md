# JusMonitor — Suíte Jurídica Nacional, Coletor Multi-Sistemas e Relatório de Prazos

Plataforma jurídica em **monorepo TypeScript** com **cobertura nacional dos 93 órgãos/tribunais oficiais do Brasil (Resolução CNJ nº 65/2008)**, gestão completa inspirada no **Astrea (Aurum)** (Processos, Farol de Prazos, Agenda, CRM de Clientes, Financeiro e Tradutor de Juridiquês) e conformidade jurídica superior: **Trava Anti-Ciência**, **Token A3 local**, **Motor Determinístico (CPC, CLT e CPP/SEEU)** e **Rastreabilidade SHA-256**.

---

## Acesso Individual por Usuário, Gestão Master, Integração OAB, Busca Multi-Sistemas, Token A3 & Jusbrasil (v1.4.0)

1. **Autenticação Individual & Controle de Usuários Master (`master` / `master`):**
   - Cada usuário possui **espaço e carteira 100% individuais e isolados** conforme sua própria OAB configurada no primeiro acesso.
   - O **Usuário Master** (`master` / `master`) possui a área exclusiva **Usuários (Master)** para:
     - **Ver todos os usuários cadastrados** (e-mail, perfil, OAB configurada, nome confirmado, status e último acesso);
     - **Cadastrar novos usuários** (com geração automática de senha e OAB inicial opcional);
     - **Resetar senhas** de qualquer usuário;
     - **Ativar e desativar acessos** com bloqueio imediato no login.
2. **Integração OAB + Verificação e Confirmação do Nome (3 Etapas Limpas):**
   - **Etapa 1 (Informar OAB):** solicita apenas o **Número da OAB** e o **Estado (27 UFs)** — nenhum outro campo obrigatório.
   - **Etapa 2 (Confirmar Nome):** consulta a API pública oficial do **CNJ / DJEN** (`POST /api/oab/verify`, modo somente leitura, sem ciência e sem bypass de CAPTCHA), exibe o **NOME completo** localizado (`Inscrição`, `UF`, `Tipo: ADVOGADO`, total de publicações e tribunais) e pede confirmação antes de prosseguir (com opção de importar os processos públicos encontrados).
   - **Etapa 3 (Próximas Etapas):** exibe o resumo confirmado com o nome do(a) advogado(a) e permite escolher o módulo inicial (`Painel Inicial`, `Processos da OAB`, `Documentos & Modelos` ou `Publicações`).
   - Toda a suíte (Processos, Prazos, Publicações/Intimações, Movimentações, Relatório A4 e Modelos de Documentos) é automaticamente **filtrada pela OAB e pré-preenchida com o nome confirmado**.
3. **Hub de Documentos por OAB (`apps/web/src/components/workspace/documents-hub.tsx`):**
   - **Upload real de documentos** com campo **"Do que se trata este documento?"**, categoria, vínculo opcional a processo CNJ e download direto.
   - **Modelos de Contratos:** Honorários Advocatícios Geral, Êxito (*Ad Exitum*), Consultoria Mensal (*Retainer*) e Distrato — preenchidos automaticamente com a OAB ativa, editáveis e prontos para baixar em Word (`.doc`), copiar, imprimir ou salvar na pasta da OAB.
   - **Modelos de Documentos para Clientes:** Procuração *Ad Judicia* (Art. 105 CPC), Declaração de Hipossuficiência, Termo de Consentimento LGPD, Recibo de Honorários e Checklist de Documentos Iniciais.

4. **Busca de Processo Automática (Todos os Sistemas):**
   - Modal completo com 3 modos (*Seleção de tribunal/órgão*, *Pelo número CNJ* e *Em lote pela OAB* em 3 passos) agregando **CNJ DJEN/Comunica PJe**, **DataJud Pública (93 tribunais)**, **Jusbrasil / Digesto API** e portais **PJe, JPE, eproc, SEEU, e-SAJ e PROJUDI**, com importação em lote para a listagem.
5. **Acesso ao Processo via Site com Token A3 (Download de Documentos):**
   - Botão dedicado em cada linha da listagem e no detalhe do processo: abre o portal oficial `.jus.br` com autenticação via **Certificado Digital Token A3** (Windows CAPI, PJeOffice ou Agente Desktop `127.0.0.1:43110`), gera dossiê de movimentações DataJud e arquiva o PDF baixado na pasta da OAB com **Trava Anti-Ciência ativa** e **zero persistência de PIN**.
6. **Integração Jusbrasil / Digesto (`op.digesto.com.br`):**
   - Cliente REST oficial com Bearer Token + receptor de **Webhook** (`/api/integrations/jusbrasil/webhook`, rastreabilidade SHA-256) + links diretos para processos, OAB, perfil e jurisprudência em toda a listagem.

---

## Cobertura Nacional (100% dos Tribunais do Brasil)

O catálogo oficial (`packages/shared/src/courts-catalog.ts`) e o parser CNJ Módulo 97 (`packages/shared/src/cnj.ts`) cobrem todos os **93 tribunais e órgãos do CNJ**:
- **Tribunais Superiores & CNJ (6):** STF, STJ, TST, TSE, STM, CNJ
- **Justiça Federal (6):** TRF1, TRF2, TRF3, TRF4, TRF5, TRF6
- **Justiça Estadual e DF (27):** TJAC até TJTO (incluindo TJSP, TJMG, TJRJ, TJRS, TJPR, TJDFT, TJSC, TJBA, etc.)
- **Justiça do Trabalho (24):** TRT1 até TRT24
- **Justiça Eleitoral (27):** TRE-AC até TRE-TO
- **Justiça Militar Estadual (3):** TJMMG, TJMRS, TJMSP

Sistemas suportados: **PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI, Tucujuris, Portais Superiores e API Pública DataJud (CNJ)**.

---

## Segurança & Conformidade Jurídica

1. **Trava Anti-Ciência Universal (`READ_ONLY_SAFE_MODE = true`):**
   - `apps/local-agent/src/security/anti-ciencia.ts` bloqueia interações DOM, requisições HTTP e navegações que possam disparar ciência (*"Tomar Ciência"*, *"Abrir Intimação Pendente"*, *"Ciente da intimação"*, *"Efetuar leitura"*, etc.) em PJe, JPE, eproc, SEEU, e-SAJ e PROJUDI.
   - **Allowlist Anti-SSRF:** o agente só navega em domínios oficiais `.jus.br` / `.gov.br` (ou `localhost` para PJeOffice).
2. **Zero Alucinação em Prazos:**
   - `apps/api/src/domain/prazo-calculator.ts` calcula datas exclusivamente por código determinístico (**CPC Arts. 219/220/224**, **CLT Arts. 775/775-A**, **CPP/LEP/SEEU Art. 798**) com trilha auditável dia a dia e `conferido_por_humano: false` obrigatório até revisão humana.
3. **Hardening da API & LGPD:**
   - Headers defensivos OWASP (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`), Rate Limiting por IP, limite de payload (2 MB), CORS restrito por whitelist.
   - Autenticação Bearer em tempo constante (`timingSafeEqual`), assinatura **HMAC-SHA256**, proteção **anti-replay** (janela temporal + hash único `payloadSha256`), mascaramento LGPD de CPF/CNPJ e logs sanitizados.
4. **Proteção de Credenciais (Token A3):**
   - `apps/local-agent/src/security/cert-session.ts` mantém PIN apenas em Buffer na RAM com **TTL automático (15 min)** e `zero-fill` no encerramento.

---

## Como Executar (100% Funcional)

> **Windows PowerShell:** caso a política de execução bloqueie `npm.ps1`, use `npm.cmd` (ex.: `npm.cmd install`, `npm.cmd run dev:api`).

```bash
# 1. Instalar dependências
npm install

# 2. Compilar @jusmonitor/shared e gerar Prisma Client
npm run build --workspace=@jusmonitor/shared
npm run prisma:generate

# 3. Rodar TODOS os testes (Motor CPC/CLT/CPP + 93 Tribunais + Segurança + Anti-Ciência)
npm test

# 4. Iniciar a API REST (porta 4000 — persistência local automática pronta de fábrica)
npm run dev:api

# 5. Em outro terminal, iniciar a Suíte Web (porta 3000)
npm run dev:web

# 6. (Opcional) Iniciar o Agente Local Desktop (127.0.0.1:43110)
npm run dev:agent
```

### URLs Principais
- **Suíte Web JusMonitor:** `http://localhost:3000`
- **Relatório A4 (Imprimir PDF / Word `.doc` / HTML / CSV):** `http://localhost:3000/relatorio`
- **API REST & Healthcheck:** `http://localhost:4000/health` · `http://localhost:4000/v1/courts` · `http://localhost:4000/v1/dashboard`
- **Agente Local (Certificado A3 / Trava Anti-Ciência):** `http://127.0.0.1:43110`

### Build & Validação de Tipos
```bash
npm run typecheck
npm run build
```

### Instalador Desktop Windows (Arquivo Único `.exe`)
O pacote `apps/desktop` empacota toda a aplicação (interface + servidor Next.js embarcado + motor determinístico CPC/CLT/CPP + 93 tribunais CNJ + Local Agent Anti-Ciência) em um **único instalador Windows (`.exe`)** que não exige Node.js instalado na máquina do advogado:

```bash
# Gerar instalador único Windows x64 (NSIS)
npm run build:desktop
```

Saída gerada: `apps/desktop/dist/JusMonitor-Setup-1.5.0.exe` (inclui atalho na Área de Trabalho, Menu Iniciar e desinstalador).
