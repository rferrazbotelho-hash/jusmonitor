import {
  findCourtBySegmentAndCode,
  type BrazilianCourt,
} from "./courts-catalog.js";

export interface ParsedCnjResult {
  raw: string;
  formatted: string;
  digitsOnly: string;
  sequenceNumber: string; // NNNNNNN
  checkDigit: string;     // DD
  expectedCheckDigit: string;
  checkDigitValid: boolean;
  year: number;           // AAAA
  segmentCode: string;    // J
  tribunalCode: string;   // TR
  originUnitCode: string; // OOOO
  court: BrazilianCourt | null;
}

/**
 * Calcula o dígito verificador oficial do CNJ conforme Resolução CNJ nº 65/2008 (Módulo 97 Base 10).
 * Fórmula: DD = 98 - ((NNNNNNN + AAAA + J + TR + OOOO + "00") mod 97)
 */
export function computeCnjCheckDigit(params: {
  sequenceNumber: string;
  year: string | number;
  segmentCode: string;
  tribunalCode: string;
  originUnitCode: string;
}): string {
  const n = params.sequenceNumber.padStart(7, "0");
  const a = String(params.year).padStart(4, "0");
  const j = params.segmentCode.slice(0, 1);
  const tr = params.tribunalCode.padStart(2, "0");
  const o = params.originUnitCode.padStart(4, "0");

  const numericStr = `${n}${a}${j}${tr}${o}00`;
  const remainder = Number(BigInt(numericStr) % 97n);
  const dv = 98 - remainder;
  return String(dv).padStart(2, "0");
}

/**
 * Formata 20 dígitos em NNNNNNN-DD.AAAA.J.TR.OOOO.
 */
export function formatCnjDigits(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  if (clean.length !== 20) return digits;
  return `${clean.slice(0, 7)}-${clean.slice(7, 9)}.${clean.slice(9, 13)}.${clean.slice(13, 14)}.${clean.slice(14, 16)}.${clean.slice(16, 20)}`;
}

/**
 * Faz o parse completo de qualquer número CNJ brasileiro (formatado ou apenas 20 dígitos),
 * valida o dígito verificador Módulo 97 e identifica automaticamente o tribunal no catálogo nacional.
 */
export function parseCnjNumber(input: string): ParsedCnjResult | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length !== 20) {
    return null;
  }

  const sequenceNumber = digits.slice(0, 7);
  const checkDigit = digits.slice(7, 9);
  const yearStr = digits.slice(9, 13);
  const segmentCode = digits.slice(13, 14);
  const tribunalCode = digits.slice(14, 16);
  const originUnitCode = digits.slice(16, 20);

  const expectedCheckDigit = computeCnjCheckDigit({
    sequenceNumber,
    year: yearStr,
    segmentCode,
    tribunalCode,
    originUnitCode,
  });

  const court = findCourtBySegmentAndCode(segmentCode, tribunalCode) ?? null;

  return {
    raw: input,
    formatted: formatCnjDigits(digits),
    digitsOnly: digits,
    sequenceNumber,
    checkDigit,
    expectedCheckDigit,
    checkDigitValid: checkDigit === expectedCheckDigit,
    year: Number(yearStr),
    segmentCode,
    tribunalCode,
    originUnitCode,
    court,
  };
}

/**
 * Gera um número CNJ sintaticamente válido (com dígito verificador Módulo 97 correto)
 * útil para testes automatizados e simulações.
 */
export function buildValidCnjNumber(params: {
  sequenceNumber: string;
  year: number;
  segmentCode: string;
  tribunalCode: string;
  originUnitCode: string;
}): string {
  const n = params.sequenceNumber.padStart(7, "0");
  const a = String(params.year).padStart(4, "0");
  const j = params.segmentCode;
  const tr = params.tribunalCode.padStart(2, "0");
  const o = params.originUnitCode.padStart(4, "0");
  const dd = computeCnjCheckDigit({
    sequenceNumber: n,
    year: a,
    segmentCode: j,
    tribunalCode: tr,
    originUnitCode: o,
  });
  return `${n}-${dd}.${a}.${j}.${tr}.${o}`;
}
