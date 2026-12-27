import {
  BRAZILIAN_COURTS_CATALOG,
  type BrazilianCourt,
} from "./courts-catalog.js";

/**
 * Todos os 27 Estados do Brasil / Seccionais da OAB (AC a TO).
 */
export const BRAZILIAN_UFS = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const;

export type BrazilianUf = (typeof BRAZILIAN_UFS)[number];

export interface BrazilianStateInfo {
  uf: BrazilianUf;
  name: string;
  oabSection: string;
  trfAcronym: "TRF1" | "TRF2" | "TRF3" | "TRF4" | "TRF5" | "TRF6";
  trtAcronyms: readonly string[];
  tjmAcronym?: "TJMMG" | "TJMRS" | "TJMSP";
}

export const BRAZILIAN_STATES: ReadonlyArray<BrazilianStateInfo> = [
  { uf: "AC", name: "Acre", oabSection: "OAB/AC", trfAcronym: "TRF1", trtAcronyms: ["TRT14"] },
  { uf: "AL", name: "Alagoas", oabSection: "OAB/AL", trfAcronym: "TRF5", trtAcronyms: ["TRT19"] },
  { uf: "AM", name: "Amazonas", oabSection: "OAB/AM", trfAcronym: "TRF1", trtAcronyms: ["TRT11"] },
  { uf: "AP", name: "Amapá", oabSection: "OAB/AP", trfAcronym: "TRF1", trtAcronyms: ["TRT8"] },
  { uf: "BA", name: "Bahia", oabSection: "OAB/BA", trfAcronym: "TRF1", trtAcronyms: ["TRT5"] },
  { uf: "CE", name: "Ceará", oabSection: "OAB/CE", trfAcronym: "TRF5", trtAcronyms: ["TRT7"] },
  { uf: "DF", name: "Distrito Federal", oabSection: "OAB/DF", trfAcronym: "TRF1", trtAcronyms: ["TRT10"] },
  { uf: "ES", name: "Espírito Santo", oabSection: "OAB/ES", trfAcronym: "TRF2", trtAcronyms: ["TRT17"] },
  { uf: "GO", name: "Goiás", oabSection: "OAB/GO", trfAcronym: "TRF1", trtAcronyms: ["TRT18"] },
  { uf: "MA", name: "Maranhão", oabSection: "OAB/MA", trfAcronym: "TRF1", trtAcronyms: ["TRT16"] },
  { uf: "MG", name: "Minas Gerais", oabSection: "OAB/MG", trfAcronym: "TRF6", trtAcronyms: ["TRT3"], tjmAcronym: "TJMMG" },
  { uf: "MS", name: "Mato Grosso do Sul", oabSection: "OAB/MS", trfAcronym: "TRF3", trtAcronyms: ["TRT24"] },
  { uf: "MT", name: "Mato Grosso", oabSection: "OAB/MT", trfAcronym: "TRF1", trtAcronyms: ["TRT23"] },
  { uf: "PA", name: "Pará", oabSection: "OAB/PA", trfAcronym: "TRF1", trtAcronyms: ["TRT8"] },
  { uf: "PB", name: "Paraíba", oabSection: "OAB/PB", trfAcronym: "TRF5", trtAcronyms: ["TRT13"] },
  { uf: "PE", name: "Pernambuco", oabSection: "OAB/PE", trfAcronym: "TRF5", trtAcronyms: ["TRT6"] },
  { uf: "PI", name: "Piauí", oabSection: "OAB/PI", trfAcronym: "TRF1", trtAcronyms: ["TRT22"] },
  { uf: "PR", name: "Paraná", oabSection: "OAB/PR", trfAcronym: "TRF4", trtAcronyms: ["TRT9"] },
  { uf: "RJ", name: "Rio de Janeiro", oabSection: "OAB/RJ", trfAcronym: "TRF2", trtAcronyms: ["TRT1"] },
  { uf: "RN", name: "Rio Grande do Norte", oabSection: "OAB/RN", trfAcronym: "TRF5", trtAcronyms: ["TRT21"] },
  { uf: "RO", name: "Rondônia", oabSection: "OAB/RO", trfAcronym: "TRF1", trtAcronyms: ["TRT14"] },
  { uf: "RR", name: "Roraima", oabSection: "OAB/RR", trfAcronym: "TRF1", trtAcronyms: ["TRT11"] },
  { uf: "RS", name: "Rio Grande do Sul", oabSection: "OAB/RS", trfAcronym: "TRF4", trtAcronyms: ["TRT4"], tjmAcronym: "TJMRS" },
  { uf: "SC", name: "Santa Catarina", oabSection: "OAB/SC", trfAcronym: "TRF4", trtAcronyms: ["TRT12"] },
  { uf: "SE", name: "Sergipe", oabSection: "OAB/SE", trfAcronym: "TRF5", trtAcronyms: ["TRT20"] },
  { uf: "SP", name: "São Paulo", oabSection: "OAB/SP", trfAcronym: "TRF3", trtAcronyms: ["TRT2", "TRT15"], tjmAcronym: "TJMSP" },
  { uf: "TO", name: "Tocantins", oabSection: "OAB/TO", trfAcronym: "TRF1", trtAcronyms: ["TRT10"] },
];

const STATE_MAP = new Map<BrazilianUf, BrazilianStateInfo>(
  BRAZILIAN_STATES.map((s) => [s.uf, s])
);

export function getBrazilianStateInfo(uf: BrazilianUf): BrazilianStateInfo {
  const found = STATE_MAP.get(uf);
  if (!found) {
    throw new Error(`UF inválida: ${uf}`);
  }
  return found;
}

/**
 * Normaliza número de OAB (remove pontos/espaços, mantém dígitos + sufixo suplementar opcional A/B/E/N/P).
 */
export function normalizeOabNumber(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
}

/**
 * Retorna os tribunais prioritários para uma determinada seccional da OAB (UF):
 * TJ da UF + TRF da região + TRT(s) da UF + TRE da UF + TJM (se houver) + Tribunais Superiores (STF, STJ, TST, TSE, STM).
 */
export function getPriorityCourtsForUf(uf: BrazilianUf): BrazilianCourt[] {
  const state = getBrazilianStateInfo(uf);
  const tjAcronym = uf === "DF" ? "TJDFT" : `TJ${uf}`;
  const treAcronym = `TRE-${uf}`;
  const targetAcronyms = new Set<string>([
    tjAcronym,
    state.trfAcronym,
    ...state.trtAcronyms,
    treAcronym,
    ...(state.tjmAcronym ? [state.tjmAcronym] : []),
    "STF",
    "STJ",
    "TST",
    "TSE",
    "STM",
  ]);

  return BRAZILIAN_COURTS_CATALOG.filter((court) =>
    targetAcronyms.has(court.acronym)
  );
}
