import { describe, expect, it } from "vitest";
import {
  autoProcessSearchInputSchema,
  buildJusbrasilDirectLinks,
  jusbrasilWebhookPayloadSchema,
  resolveCourtPortalAccess,
  testJusbrasilConnection,
} from "@jusmonitor/shared";

describe("Integração Multi-Sistemas, Portais Token A3 e Jusbrasil", () => {
  it("resolve corretamente portais Token A3 (.jus.br) e links Jusbrasil para TJMG, TJSP, TRT3 e SEEU", () => {
    const tjmg = resolveCourtPortalAccess({
      cnjNumber: "5003105-63.2026.8.13.0352",
    });
    expect(tjmg.courtAcronym).toBe("TJMG");
    expect(tjmg.tokenA3LoginUrl).toContain("pje.tjmg.jus.br");
    expect(tjmg.supportsPjeOffice).toBe(true);
    expect(tjmg.jusbrasilProcessUrl).toContain("jusbrasil.com.br");
    expect(tjmg.jusbrasilProcessUrl).toContain("5003105-63.2026.8.13.0352");

    const tjsp = resolveCourtPortalAccess({
      cnjNumber: "1004821-88.2026.8.26.0100",
    });
    expect(tjsp.courtAcronym).toBe("TJSP");
    expect(tjsp.system).toBe("ESAJ");
    expect(tjsp.tokenA3LoginUrl).toContain("esaj.tjsp.jus.br");

    const trt3 = resolveCourtPortalAccess({
      cnjNumber: "0010738-26.2025.5.03.0046",
    });
    expect(trt3.courtAcronym).toBe("TRT3");
    expect(trt3.tokenA3LoginUrl).toContain("pje.trt3.jus.br");

    const seeu = resolveCourtPortalAccess({
      cnjNumber: "0001234-56.2025.8.13.0024",
      system: "SEEU",
    });
    expect(seeu.tokenA3LoginUrl).toContain("seeu.pje.jus.br");
  });

  it("gera links diretos oficiais do Jusbrasil para CNJ, OAB e nome", () => {
    const links = buildJusbrasilDirectLinks({
      cnjNumber: "0010738-26.2025.5.03.0046",
      oabNumber: "148.359",
      uf: "MG",
      queryText: "Manfrine Chaves de Almeida",
    });
    expect(links.processUrl).toContain("jusbrasil.com.br/consulta-processual");
    expect(links.oabUrl).toContain("OAB%2FMG%20148359");
    expect(links.lawyerUrl).toContain("jusbrasil.com.br/advogados");
    expect(links.jurisprudenceUrl).toContain("jusbrasil.com.br/jurisprudencia");
  });

  it("valida schemas de Busca Automática Multi-Sistemas e Webhook Jusbrasil/Digesto", () => {
    expect(
      autoProcessSearchInputSchema.safeParse({
        mode: "BATCH_OAB",
        oabNumber: "148359",
        uf: "MG",
        courtScope: "UF_PRIORITY",
        researchType: "ALL_SYSTEMS",
      }).success
    ).toBe(true);

    expect(
      jusbrasilWebhookPayloadSchema.safeParse({
        numero: "0010738-26.2025.5.03.0046",
        tribunal: "TRT3",
        movimentacao: "Sentença publicada",
      }).success
    ).toBe(true);
  });

  it("retorna status NO_TOKEN de forma segura quando não há chave Digesto/Jusbrasil configurada", async () => {
    const res = await testJusbrasilConnection("");
    expect(res.ok).toBe(false);
    expect(res.status).toBe("NO_TOKEN");
  });
});
