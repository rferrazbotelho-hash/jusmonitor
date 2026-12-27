import { describe, expect, it } from "vitest";
import {
  extractVerifiedLawyerFromComunicaItems,
  formatBrazilianProperName,
  oabVerifyInputSchema,
} from "@jusmonitor/shared";

describe("Integração OAB — Verificação e Confirmação de Nome", () => {
  it("formata corretamente nomes próprios brasileiros preservando preposições", () => {
    expect(formatBrazilianProperName("MANFRINE CHAVES DE ALMEIDA")).toBe(
      "Manfrine Chaves de Almeida"
    );
    expect(formatBrazilianProperName("  MARIA   DAS   DORES  DO  NASCIMENTO  ")).toBe(
      "Maria das Dores do Nascimento"
    );
    expect(formatBrazilianProperName("JOAO DA SILVA E SOUZA")).toBe(
      "Joao da Silva e Souza"
    );
  });

  it("extrai exatamente o advogado da OAB consultada ignorando advogados da parte contrária", () => {
    const items = [
      {
        id: 1,
        numeroprocessocommascara: "5003105-63.2026.8.13.0352",
        siglaTribunal: "TJMG",
        nomeOrgao: "1ª Vara Cível",
        nomeClasse: "Procedimento Comum Cível",
        data_disponibilizacao: "2026-12-20",
        destinatarios: [
          { nome: "EMPRESA ALFA LTDA", polo: "A" },
          { nome: "BANCO BETA S/A", polo: "P" },
        ],
        destinatarioadvogados: [
          {
            advogado: {
              nome: "HIANNE ALVES MIRANDA TAVARES",
              numero_oab: "159098",
              uf_oab: "MG",
            },
          },
          {
            advogado: {
              nome: "MANFRINE CHAVES DE ALMEIDA",
              numero_oab: "148359",
              uf_oab: "MG",
            },
          },
        ],
      },
      {
        id: 2,
        numeroprocessocommascara: "0010738-26.2025.5.03.0046",
        siglaTribunal: "TRT3",
        nomeOrgao: "Vara do Trabalho",
        nomeClasse: "Ação Trabalhista",
        data_disponibilizacao: "2026-12-21",
        destinatarioadvogados: [
          {
            advogado: {
              nome: "MANFRINE CHAVES DE ALMEIDA",
              numero_oab: "0148359",
              uf_oab: "MG",
            },
          },
          {
            advogado: {
              nome: "ROGER AMARAL DE ARAUJO",
              numero_oab: "150939",
              uf_oab: "MG",
            },
          },
        ],
      },
    ];

    const res = extractVerifiedLawyerFromComunicaItems(items, "148359", "MG");
    expect(res.lawyerName).toBe("Manfrine Chaves de Almeida");
    expect(res.courtsDetected).toEqual(["TJMG", "TRT3"]);
    expect(res.sampleProcesses).toHaveLength(2);
    expect(res.sampleProcesses[0].cnjNumber).toBe("5003105-63.2026.8.13.0352");
  });

  it("retorna null quando nenhum advogado da lista corresponde à OAB/UF informada", () => {
    const items = [
      {
        id: 9,
        numeroprocessocommascara: "5003105-63.2026.8.13.0352",
        siglaTribunal: "TJSP",
        destinatarioadvogados: [
          {
            advogado: {
              nome: "ADVOGADO DE OUTRA UF",
              numero_oab: "148359",
              uf_oab: "SP",
            },
          },
        ],
      },
    ];

    const res = extractVerifiedLawyerFromComunicaItems(items, "148359", "MG");
    expect(res.lawyerName).toBeNull();
  });

  it("valida entrada OAB + UF com Zod", () => {
    expect(oabVerifyInputSchema.safeParse({ oabNumber: "148359", uf: "MG" }).success).toBe(true);
    expect(oabVerifyInputSchema.safeParse({ oabNumber: "", uf: "MG" }).success).toBe(false);
    expect(oabVerifyInputSchema.safeParse({ oabNumber: "148359", uf: "XX" }).success).toBe(false);
  });
});
