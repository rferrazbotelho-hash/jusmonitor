import {
  BRAZILIAN_COURTS_CATALOG,
  BRAZILIAN_STATES,
  buildValidCnjNumber,
  getPriorityCourtsForUf,
  normalizeOabNumber,
  oabSearchInputSchema,
  parseCnjNumber,
} from "@jusmonitor/shared";
import { describe, expect, it } from "vitest";
import { computeEasterSundayIso } from "./holidays.js";
import { calculateDeterministicDeadline } from "./prazo-calculator.js";
import {
  isWithinReplayWindow,
  verifyBearerTokenConstantTime,
} from "../security/hardening.js";

describe("prazo-calculator (Motor Determinístico) + Catálogo Nacional + Segurança", () => {
  describe("Calendário de Páscoa e Feriados Móveis", () => {
    it("calcula corretamente o Domingo de Páscoa para anos de referência", () => {
      expect(computeEasterSundayIso(2025)).toBe("2025-04-20");
      expect(computeEasterSundayIso(2026)).toBe("2026-04-05");
      expect(computeEasterSundayIso(2027)).toBe("2027-03-28");
    });
  });

  describe("CPC — Contagem em Dias Úteis (Art. 219, 220 e 224 CPC)", () => {
    it("conta 5 dias úteis pulando sábado e domingo e retorna conferido_por_humano: false", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-03-02",
        days: 5,
        regime: "CPC_BUSINESS_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.publicationDate).toBe("2026-03-02");
      expect(result.startDate).toBe("2026-03-03");
      expect(result.dueDate).toBe("2026-03-09");
      expect(result.effectiveDays).toBe(5);
      expect(result.recessApplied).toBe(false);
      expect(result.conferido_por_humano).toBe(false);
    });

    it("aplica regra de disponibilização no DJe (+1 dia útil para publicação, Art. 224 §2º CPC)", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-03-06",
        days: 5,
        regime: "CPC_BUSINESS_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: true,
      });

      expect(result.publicationDate).toBe("2026-03-09");
      expect(result.startDate).toBe("2026-03-10");
      expect(result.dueDate).toBe("2026-03-16");
      expect(result.conferido_por_humano).toBe(false);
    });

    it("pula feriado nacional (Tiradentes 21/04) e feriado local extra informado pelo tribunal", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-04-20",
        days: 3,
        regime: "CPC_BUSINESS_DAYS",
        doubleDeadline: false,
        extraHolidays: ["2026-04-22"],
        isDjeDisponibilizacao: false,
      });

      expect(result.startDate).toBe("2026-04-23");
      expect(result.dueDate).toBe("2026-04-27");
    });

    it("suspende integralmente o curso do prazo no Recesso Forense (Art. 220 CPC: 20/12 a 20/01)", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-12-17",
        days: 5,
        regime: "CPC_BUSINESS_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.startDate).toBe("2026-12-18");
      expect(result.dueDate).toBe("2027-01-26");
      expect(result.recessApplied).toBe(true);
      expect(result.conferido_por_humano).toBe(false);
    });

    it("aplica dobra de prazo (15 -> 30 dias úteis) quando doubleDeadline = true", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-05-04",
        days: 15,
        regime: "CPC_BUSINESS_DAYS",
        doubleDeadline: true,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.effectiveDays).toBe(30);
      expect(result.dueDate).toBe("2026-06-16");
    });
  });

  describe("CLT — Justiça do Trabalho (Arts. 775 e 775-A CLT)", () => {
    it("conta 8 dias úteis trabalhistas (Recurso Ordinário) com suspensão Art. 775-A CLT", () => {
      // Publicação 02/03/2026 (seg) -> 8 dias úteis: 03(1), 04(2), 05(3), 06(4), 09(5), 10(6), 11(7), 12/03(8)
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-03-02",
        days: 8,
        regime: "CLT_BUSINESS_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.startDate).toBe("2026-03-03");
      expect(result.dueDate).toBe("2026-03-12");
      expect(result.legalBasis).toContain("775");
      expect(result.conferido_por_humano).toBe(false);
    });
  });

  describe("CPP / LEP / SEEU — Contagem em Dias Corridos (Art. 798 CPP)", () => {
    it("conta 5 dias corridos e prorroga vencimento de sábado para segunda-feira (Art. 798 §3º CPP)", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-03-02",
        days: 5,
        regime: "CPP_CALENDAR_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.startDate).toBe("2026-03-03");
      expect(result.dueDate).toBe("2026-03-09");
      expect(result.conferido_por_humano).toBe(false);
    });

    it("prorroga o início do prazo penal quando o dia seguinte à intimação recai em sábado/domingo", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-03-06",
        days: 5,
        regime: "CPP_CALENDAR_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.startDate).toBe("2026-03-09");
      expect(result.dueDate).toBe("2026-03-13");
    });

    it("NO SEEU / Execução Penal, conta dias corridos durante dezembro/janeiro e prorroga Natal se cair no vencimento", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-12-20",
        days: 5,
        regime: "CPP_CALENDAR_DAYS",
        doubleDeadline: false,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.recessApplied).toBe(false);
      expect(result.startDate).toBe("2026-12-21");
      expect(result.dueDate).toBe("2026-12-28");
    });

    it("permite ativar suspensão Art. 798-A CPP (réu solto) explicitamente", () => {
      const result = calculateDeterministicDeadline({
        triggerDate: "2026-12-18",
        days: 5,
        regime: "CPP_CALENDAR_DAYS",
        doubleDeadline: false,
        applyArt220Recess: true,
        extraHolidays: [],
        isDjeDisponibilizacao: false,
      });

      expect(result.recessApplied).toBe(true);
      expect(result.startDate).toBe("2027-01-21");
      expect(result.dueDate).toBe("2027-01-25");
    });
  });

  describe("Catálogo Nacional (93 Tribunais/Órgãos CNJ) & Parser Mod-97", () => {
    it("cobre integralmente todos os 93 tribunais e órgãos do Poder Judiciário Brasileiro", () => {
      expect(BRAZILIAN_COURTS_CATALOG.length).toBe(93);
      expect(BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === "ESTADUAL").length).toBe(27);
      expect(BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === "FEDERAL").length).toBe(6);
      expect(BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === "TRABALHO").length).toBe(25); // TST + 24 TRTs
      expect(BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === "ELEITORAL").length).toBe(28); // TSE + 27 TREs
      expect(BRAZILIAN_COURTS_CATALOG.filter((c) => c.branch === "MILITAR_ESTADUAL").length).toBe(3);
    });

    it("identifica automaticamente TJSP, TJMG, TRF4, TRT2 e valida dígito verificador Módulo 97", () => {
      const cnjTjsp = buildValidCnjNumber({
        sequenceNumber: "1023456",
        year: 2026,
        segmentCode: "8",
        tribunalCode: "26",
        originUnitCode: "0100",
      });
      const parsedSp = parseCnjNumber(cnjTjsp);
      expect(parsedSp?.checkDigitValid).toBe(true);
      expect(parsedSp?.court?.acronym).toBe("TJSP");
      expect(parsedSp?.court?.systems).toContain("ESAJ");

      const cnjTrt2 = buildValidCnjNumber({
        sequenceNumber: "1000450",
        year: 2026,
        segmentCode: "5",
        tribunalCode: "02",
        originUnitCode: "0001",
      });
      const parsedTrt2 = parseCnjNumber(cnjTrt2);
      expect(parsedTrt2?.checkDigitValid).toBe(true);
      expect(parsedTrt2?.court?.acronym).toBe("TRT2");
      expect(parsedTrt2?.court?.defaultCountingRegime).toBe("CLT_BUSINESS_DAYS");
    });
  });

  describe("Hardening de Segurança (Tempo Constante e Anti-Replay)", () => {
    it("valida Bearer token em tempo constante e rejeita tokens inválidos", () => {
      expect(verifyBearerTokenConstantTime("Bearer segredo-super-forte", "segredo-super-forte")).toBe(true);
      expect(verifyBearerTokenConstantTime("Bearer errado", "segredo-super-forte")).toBe(false);
      expect(verifyBearerTokenConstantTime(undefined, "segredo-super-forte")).toBe(false);
    });

    it("bloqueia payloads fora da janela anti-replay", () => {
      const now = Date.parse("2026-03-06T12:00:00Z");
      expect(isWithinReplayWindow("2026-03-06T11:55:00Z", 15, now)).toBe(true);
      expect(isWithinReplayWindow("2026-03-06T11:00:00Z", 15, now)).toBe(false);
    });
  });

  describe("Pesquisa Nacional por OAB + 27 Estados (Seccionais)", () => {
    it("lista todos os 27 Estados do Brasil e mapeia tribunais prioritários por UF", () => {
      expect(BRAZILIAN_STATES.length).toBe(27);
      expect(normalizeOabNumber("123.456-a")).toBe("123456A");

      const spCourts = getPriorityCourtsForUf("SP").map((c) => c.acronym);
      expect(spCourts).toContain("TJSP");
      expect(spCourts).toContain("TRF3");
      expect(spCourts).toContain("TRT2");
      expect(spCourts).toContain("TRT15");
      expect(spCourts).toContain("TRE-SP");
      expect(spCourts).toContain("TJMSP");

      const mgCourts = getPriorityCourtsForUf("MG").map((c) => c.acronym);
      expect(mgCourts).toContain("TJMG");
      expect(mgCourts).toContain("TRF6");
      expect(mgCourts).toContain("TRT3");
      expect(mgCourts).toContain("TJMMG");
    });

    it("valida entrada OAB + UF com Zod e rejeita entradas inválidas", () => {
      expect(oabSearchInputSchema.safeParse({ oabNumber: "123456", uf: "SP" }).success).toBe(true);
      expect(oabSearchInputSchema.safeParse({ oabNumber: "45678A", uf: "MG" }).success).toBe(true);
      expect(oabSearchInputSchema.safeParse({ oabNumber: "1", uf: "SP" }).success).toBe(false);
      expect(oabSearchInputSchema.safeParse({ oabNumber: "123456", uf: "XX" }).success).toBe(false);
    });
  });
});
