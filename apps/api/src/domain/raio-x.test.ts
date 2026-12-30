import { describe, expect, it } from "vitest";
import {
  formatRaioXReportText,
  isValidCnpj,
  isValidCpf,
  parseExtensoPtBr,
  RAIO_X_CITATIONS_NOTICE,
  RAIO_X_CLOSING_NOTICE,
  runRaioXPreProtocolo,
} from "@jusmonitor/shared";

const REF_DATE = new Date("2026-12-30T12:00:00-03:00");

const CLEAN_PETITION = `EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO DA 1ª VARA CÍVEL DA COMARCA DE BELO HORIZONTE/MG

MARIA CLARA DE SOUZA, brasileira, solteira, administradora, inscrita no CPF sob o nº 529.982.247-25, residente e domiciliada em Belo Horizonte/MG, vem respeitosamente propor AÇÃO DE INDENIZAÇÃO em face de BANCO MODELO S.A., pessoa jurídica inscrita no CNPJ sob o nº 11.222.333/0001-81.

1. DOS FATOS
Em 10/11/2026, a autora firmou contrato de prestação de serviços (doc. 1), pagando a quantia de R$ 1.500,00 (um mil e quinhentos reais), conforme comprovante bancário (doc. 2). O prazo contratual de 15 (quinze) dias encerrou-se sem cumprimento pela ré.

2. DO DIREITO
A jurisprudência consolidada na Súmula 479 do STJ e no REsp 1.199.782/PR reconhece a responsabilidade objetiva da instituição financeira pelos danos causados à autora.

3. DOS PEDIDOS
Diante do exposto, requer a autora:
a) a citação da ré para contestar;
b) a condenação da ré ao pagamento de R$ 1.500,00 (um mil e quinhentos reais);
c) a condenação em custas e honorários advocatícios.

Dá-se à causa o valor de R$ 1.500,00 (um mil e quinhentos reais).

Termos em que pede deferimento.
Belo Horizonte/MG, 30 de dezembro de 2026.

________________________________________
Dra. Camila Duarte
OAB/MG 148.359`;

describe("Raio X Pré-Protocolo — Motor Determinístico", () => {
  it("valida CPF e CNPJ por dígito verificador real", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-26")).toBe(false);
    expect(isValidCpf("000.000.000-00")).toBe(false);

    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
  });

  it("interpreta valores monetários e quantidades por extenso em pt-BR", () => {
    expect(parseExtensoPtBr("um mil e quinhentos reais")).toEqual({ value: 1500, kind: "MONEY" });
    expect(parseExtensoPtBr("dez mil duzentos e trinta reais e cinquenta centavos")).toEqual({
      value: 10230.5,
      kind: "MONEY",
    });
    expect(parseExtensoPtBr("quinze")).toEqual({ value: 15, kind: "NUMBER" });
  });

  it("recusa auditoria parcial quando o documento está incompleto (< 40 palavras)", () => {
    const report = runRaioXPreProtocolo({
      text: "Petição muito curta apenas para testar.",
      referenceDate: REF_DATE,
    });
    expect(report.incompleteReason).toBeTruthy();
    expect(report.graves).toHaveLength(0);
    expect(report.closingNotice).toBe(RAIO_X_CLOSING_NOTICE);
  });

  it("não inventa achados graves em peça limpa e lista citações com aviso obrigatório", () => {
    const report = runRaioXPreProtocolo({
      text: CLEAN_PETITION,
      attachmentsList: "1 - Contrato assinado\n2 - Comprovante bancário",
      documentLabel: "Petição Inicial - Maria Clara",
      referenceDate: REF_DATE,
    });

    expect(report.incompleteReason).toBeNull();
    expect(report.graves).toHaveLength(0);
    expect(report.citations.length).toBeGreaterThanOrEqual(1);
    expect(report.citationsNotice).toBe(RAIO_X_CITATIONS_NOTICE);
    expect(report.closingNotice).toBe(RAIO_X_CLOSING_NOTICE);

    const txt = formatRaioXReportText(report);
    expect(txt).toContain("RAIO X PRÉ-PROTOCOLO");
    expect(txt).toContain("nada encontrado neste bloco");
    expect(txt).toContain(RAIO_X_CLOSING_NOTICE);
  });

  it("detecta todos os achados graves: placeholders, CPF/CNPJ inválidos, anexo órfão, data impossível, valor divergente, numeração quebrada, fechamento e texto de IA", () => {
    const brokenPetition = `EXCELENTÍSSIMO SENHOR JUIZ DA VARA CÍVEL DE [CIDADE]

JOÃO DA SILVA, brasileiro, CPF 123.456.789-00, propõe ação contra EMPRESA X, CNPJ 11.222.333/0001-99.

1. DOS FATOS
No dia 31/02/2026 o autor pagou R$ 5.000,00 (quatro mil reais), conforme doc. 3 e anexo II.
O prazo era de 10 (quinze) dias. O autor e a autora concordaram com o Sr. Roberto Carlos Pereira.
Claro! Aqui está a minuta da petição conforme solicitado. Espero que isso ajude!
XXXX

3. DOS PEDIDOS
Requer:
a) citação da ré;
c) condenação ao pagamento total.
Parcela 1: R$ 100,00
Parcela 2: R$ 200,00
Total: R$ 450,00

Belo Horizonte/MG, 15 de maio de 2025.
OAB/XX 000000`;

    const report = runRaioXPreProtocolo({
      text: brokenPetition,
      attachmentsList: "1 - Procuração",
      documentLabel: "Minuta com erros",
      referenceDate: REF_DATE,
    });

    const graveBlocks = new Set(report.graves.map((g) => g.block));
    expect(graveBlocks.has("PLACEHOLDERS")).toBe(true);
    expect(graveBlocks.has("CPF_CNPJ")).toBe(true);
    expect(graveBlocks.has("ANEXOS")).toBe(true);
    expect(graveBlocks.has("DATAS")).toBe(true);
    expect(graveBlocks.has("VALORES")).toBe(true);
    expect(graveBlocks.has("NUMERACAO")).toBe(true);
    expect(graveBlocks.has("FECHAMENTO")).toBe(true);
    expect(graveBlocks.has("TEXTO_IA")).toBe(true);

    const conferirBlocks = new Set(report.conferir.map((c) => c.block));
    expect(conferirBlocks.has("SOBRAS_OUTRO_CASO")).toBe(true);
    expect(conferirBlocks.has("VALORES")).toBe(true);
  });

  it("marca referências a anexos como CONFERIR quando a lista de anexos não é informada", () => {
    const report = runRaioXPreProtocolo({
      text: CLEAN_PETITION,
      attachmentsList: "",
      referenceDate: REF_DATE,
    });
    const anexoConferir = report.conferir.filter((c) => c.block === "ANEXOS");
    expect(anexoConferir.length).toBeGreaterThanOrEqual(2);
    expect(report.graves.filter((g) => g.block === "ANEXOS")).toHaveLength(0);
  });
});
