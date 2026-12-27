import { describe, expect, it } from "vitest";
import {
  AntiCienciaGuard,
  AntiCienciaViolationError,
  DEFAULT_READ_ONLY_SAFE_MODE,
  inspectElementMetadataForCiencia,
  inspectNetworkRequestForCiencia,
  isAllowedJudicialUrl,
} from "./anti-ciencia.js";
import { EphemeralCertificateSession } from "./cert-session.js";
import { createConnectorForBrazilianCourt } from "../connectors/connector-factory.js";

describe("anti-ciencia.ts + cert-session + factory nacional (93 tribunais)", () => {
  it("opera por padrão em READ_ONLY_SAFE_MODE = true e recusa inicialização insegura", () => {
    expect(DEFAULT_READ_ONLY_SAFE_MODE).toBe(true);
    const guard = new AntiCienciaGuard();
    expect(guard.readOnlySafeMode).toBe(true);
    expect(() => new AntiCienciaGuard(false)).toThrow(/READ_ONLY_SAFE_MODE/);
  });

  it("bloqueia botões e links de ciência em PJe, JPE, eproc, SEEU, e-SAJ e PROJUDI", () => {
    expect(inspectElementMetadataForCiencia({ text: "  Tomar Ciência  " }).blocked).toBe(true);
    expect(inspectElementMetadataForCiencia({ title: "Abrir Intimação Pendente" }).blocked).toBe(true);
    expect(inspectElementMetadataForCiencia({ text: "Ciente da intimação" }).blocked).toBe(true);
    expect(inspectElementMetadataForCiencia({ text: "Efetuar leitura" }).blocked).toBe(true);
    expect(
      inspectElementMetadataForCiencia({
        text: "Expediente #4921",
        onclick: "registrarCienciaExpediente(4921)",
      }).blocked
    ).toBe(true);
  });

  it("permite navegação puramente de leitura e bloqueia domínios não oficiais (anti-SSRF)", () => {
    expect(
      inspectElementMetadataForCiencia({
        text: "Painel do Advogado — Expedientes (Listagem)",
        href: "/pje/Painel/painel_usuario/advogado.seam",
      }).blocked
    ).toBe(false);

    expect(isAllowedJudicialUrl("https://esaj.tjsp.jus.br/cpopg/open.do")).toBe(true);
    expect(isAllowedJudicialUrl("https://pje.trt2.jus.br/")).toBe(true);
    expect(isAllowedJudicialUrl("https://site-phishing-malicioso.com/pje")).toBe(false);

    const guard = new AntiCienciaGuard(true);
    expect(() =>
      guard.assertSafeNavigationUrl("https://evil.example.com/steal")
    ).toThrow(AntiCienciaViolationError);
  });

  it("bloqueia URLs de ciência eletrônica em múltiplos sistemas judiciais", () => {
    expect(
      inspectNetworkRequestForCiencia({
        url: "https://pje.tjmg.jus.br/pje/api/expedientes/123/tomar-ciencia",
        method: "POST",
      }).blocked
    ).toBe(true);

    expect(
      inspectNetworkRequestForCiencia({
        url: "https://eproc.trf4.jus.br/eproc/controlador.php?acao=abrir_intimacao&id=99",
        method: "GET",
      }).blocked
    ).toBe(true);

    expect(
      inspectNetworkRequestForCiencia({
        url: "https://esaj.tjsp.jus.br/intimacao/registrarCienciaIntimacao.do",
        method: "POST",
      }).blocked
    ).toBe(true);
  });

  it("nunca expõe o PIN do Token A3 na serialização JSON e instancia conectores de qualquer tribunal do Brasil", () => {
    const session = new EphemeralCertificateSession({
      mode: "WINDOWS_CAPI_A3",
      holderLabel: "Token A3 Teste",
    });
    session.setSessionPinInMemory("123456");
    const serialized = JSON.stringify(session);
    expect(serialized).not.toContain("123456");
    expect(session.getPublicInfo().hasInMemoryPin).toBe(true);

    const connSp = createConnectorForBrazilianCourt({
      courtAcronym: "TJSP",
      agentId: "agent-01",
      agentVersion: "0.2.0",
      authMode: "WINDOWS_CAPI_A3",
      certSession: session,
    });
    expect(connSp.system).toBe("ESAJ");

    const connPr = createConnectorForBrazilianCourt({
      courtAcronym: "TJPR",
      agentId: "agent-01",
      agentVersion: "0.2.0",
      authMode: "WINDOWS_CAPI_A3",
      certSession: session,
    });
    expect(connPr.system).toBe("PROJUDI");

    const connTrt = createConnectorForBrazilianCourt({
      courtAcronym: "TRT2",
      agentId: "agent-01",
      agentVersion: "0.2.0",
      authMode: "PJEOFFICE",
      certSession: session,
    });
    expect(connTrt.system).toBe("PJE");

    session.clearPin();
    expect(session.getPublicInfo().hasInMemoryPin).toBe(false);
  });
});
