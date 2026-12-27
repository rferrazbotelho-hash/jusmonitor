import type { CountingRegime, JudicialSystem, JusticeBranch } from "./enums.js";

/**
 * Catálogo Oficial Completo do Poder Judiciário Brasileiro
 * Baseado na Resolução CNJ nº 65/2008 (Numeração Única NNNNNNN-DD.AAAA.J.TR.OOOO)
 * e na estrutura de endpoints públicos da API DataJud/CNJ.
 *
 * Total: 93 órgãos/tribunais (100% da cobertura judiciária do Brasil):
 * - 1 STF, 1 CNJ, 1 STJ, 1 STM, 1 TST, 1 TSE
 * - 6 TRFs (Justiça Federal)
 * - 24 TRTs (Justiça do Trabalho)
 * - 27 TREs (Justiça Eleitoral)
 * - 27 TJs (Justiça Estadual e do Distrito Federal)
 * - 3 TJMs (Justiça Militar Estadual: MG, RS, SP)
 */
export interface BrazilianCourt {
  /** Sigla oficial (ex.: TJSP, TJMG, TRF4, TRT2, STJ, STF) */
  acronym: string;
  /** Nome completo do tribunal */
  name: string;
  /** Segmento J da Resolução CNJ 65/2008 ("1" a "9") */
  segmentCode: string;
  /** Código TR do tribunal ("00" a "27") */
  tribunalCode: string;
  /** Ramo da Justiça */
  branch: JusticeBranch;
  /** UF ou "BR" para tribunais nacionais/regionais */
  uf: string;
  /** Sistemas eletrônicos utilizados neste tribunal */
  systems: readonly JudicialSystem[];
  /** Sistema primário recomendado para coleta */
  primarySystem: JudicialSystem;
  /** Regime padrão de contagem de prazos neste ramo */
  defaultCountingRegime: CountingRegime;
  /** Identificador de índice na API Pública DataJud CNJ (ex.: api_publica_tjsp) */
  datajudAlias: string;
  /** Domínio oficial validado (.jus.br) para proteção anti-SSRF */
  officialDomain: string;
}

const STATE_CODES: ReadonlyArray<{
  tr: string;
  uf: string;
  name: string;
  systems: readonly JudicialSystem[];
  primary: JudicialSystem;
}> = [
  { tr: "01", uf: "AC", name: "Acre", systems: ["ESAJ", "EPROC", "SEEU"], primary: "ESAJ" },
  { tr: "02", uf: "AL", name: "Alagoas", systems: ["ESAJ", "SEEU"], primary: "ESAJ" },
  { tr: "03", uf: "AP", name: "Amapá", systems: ["TUCUJURIS", "PJE", "SEEU"], primary: "TUCUJURIS" },
  { tr: "04", uf: "AM", name: "Amazonas", systems: ["ESAJ", "PROJUDI", "SEEU"], primary: "ESAJ" },
  { tr: "05", uf: "BA", name: "Bahia", systems: ["PJE", "PROJUDI", "SEEU"], primary: "PJE" },
  { tr: "06", uf: "CE", name: "Ceará", systems: ["PJE", "ESAJ", "SEEU"], primary: "PJE" },
  { tr: "07", uf: "DF", name: "Distrito Federal e Territórios", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "08", uf: "ES", name: "Espírito Santo", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "09", uf: "GO", name: "Goiás", systems: ["PROJUDI", "SEEU"], primary: "PROJUDI" },
  { tr: "10", uf: "MA", name: "Maranhão", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "11", uf: "MT", name: "Mato Grosso", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "12", uf: "MS", name: "Mato Grosso do Sul", systems: ["ESAJ", "SEEU"], primary: "ESAJ" },
  { tr: "13", uf: "MG", name: "Minas Gerais", systems: ["PJE", "JPE", "EPROC", "SEEU"], primary: "PJE" },
  { tr: "14", uf: "PA", name: "Pará", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "15", uf: "PB", name: "Paraíba", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "16", uf: "PR", name: "Paraná", systems: ["PROJUDI", "EPROC", "SEEU"], primary: "PROJUDI" },
  { tr: "17", uf: "PE", name: "Pernambuco", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "18", uf: "PI", name: "Piauí", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "19", uf: "RJ", name: "Rio de Janeiro", systems: ["PJE", "EPROC", "SEEU"], primary: "PJE" },
  { tr: "20", uf: "RN", name: "Rio Grande do Norte", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "21", uf: "RS", name: "Rio Grande do Sul", systems: ["EPROC", "SEEU"], primary: "EPROC" },
  { tr: "22", uf: "RO", name: "Rondônia", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "23", uf: "RR", name: "Roraima", systems: ["PROJUDI", "PJE", "SEEU"], primary: "PROJUDI" },
  { tr: "24", uf: "SC", name: "Santa Catarina", systems: ["EPROC", "SEEU"], primary: "EPROC" },
  { tr: "25", uf: "SE", name: "Sergipe", systems: ["PJE", "SEEU"], primary: "PJE" },
  { tr: "26", uf: "SP", name: "São Paulo", systems: ["ESAJ", "EPROC", "SEEU"], primary: "ESAJ" },
  { tr: "27", uf: "TO", name: "Tocantins", systems: ["EPROC", "SEEU"], primary: "EPROC" },
];

const SUPERIOR_AND_NATIONAL_COURTS: BrazilianCourt[] = [
  {
    acronym: "STF",
    name: "Supremo Tribunal Federal",
    segmentCode: "1",
    tribunalCode: "00",
    branch: "STF",
    uf: "BR",
    systems: ["PORTAL_SUPERIOR", "DATAJUD"],
    primarySystem: "PORTAL_SUPERIOR",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_stf",
    officialDomain: "stf.jus.br",
  },
  {
    acronym: "CNJ",
    name: "Conselho Nacional de Justiça",
    segmentCode: "2",
    tribunalCode: "00",
    branch: "CNJ",
    uf: "BR",
    systems: ["PJE", "DATAJUD"],
    primarySystem: "PJE",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_cnj",
    officialDomain: "cnj.jus.br",
  },
  {
    acronym: "STJ",
    name: "Superior Tribunal de Justiça",
    segmentCode: "3",
    tribunalCode: "00",
    branch: "STJ",
    uf: "BR",
    systems: ["PORTAL_SUPERIOR", "DATAJUD"],
    primarySystem: "PORTAL_SUPERIOR",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_stj",
    officialDomain: "stj.jus.br",
  },
  {
    acronym: "TST",
    name: "Tribunal Superior do Trabalho",
    segmentCode: "5",
    tribunalCode: "00",
    branch: "TRABALHO",
    uf: "BR",
    systems: ["PJE", "DATAJUD"],
    primarySystem: "PJE",
    defaultCountingRegime: "CLT_BUSINESS_DAYS",
    datajudAlias: "api_publica_tst",
    officialDomain: "tst.jus.br",
  },
  {
    acronym: "TSE",
    name: "Tribunal Superior Eleitoral",
    segmentCode: "6",
    tribunalCode: "00",
    branch: "ELEITORAL",
    uf: "BR",
    systems: ["PJE", "DATAJUD"],
    primarySystem: "PJE",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_tse",
    officialDomain: "tse.jus.br",
  },
  {
    acronym: "STM",
    name: "Superior Tribunal Militar",
    segmentCode: "7",
    tribunalCode: "00",
    branch: "MILITAR_UNIAO",
    uf: "BR",
    systems: ["EPROC", "PORTAL_SUPERIOR", "DATAJUD"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPP_CALENDAR_DAYS",
    datajudAlias: "api_publica_stm",
    officialDomain: "stm.jus.br",
  },
];

const FEDERAL_COURTS: BrazilianCourt[] = [
  {
    acronym: "TRF1",
    name: "Tribunal Regional Federal da 1ª Região",
    segmentCode: "4",
    tribunalCode: "01",
    branch: "FEDERAL",
    uf: "BR",
    systems: ["PJE", "EPROC", "SEEU"],
    primarySystem: "PJE",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf1",
    officialDomain: "trf1.jus.br",
  },
  {
    acronym: "TRF2",
    name: "Tribunal Regional Federal da 2ª Região",
    segmentCode: "4",
    tribunalCode: "02",
    branch: "FEDERAL",
    uf: "BR",
    systems: ["EPROC", "SEEU"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf2",
    officialDomain: "trf2.jus.br",
  },
  {
    acronym: "TRF3",
    name: "Tribunal Regional Federal da 3ª Região",
    segmentCode: "4",
    tribunalCode: "03",
    branch: "FEDERAL",
    uf: "BR",
    systems: ["PJE", "SEEU"],
    primarySystem: "PJE",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf3",
    officialDomain: "trf3.jus.br",
  },
  {
    acronym: "TRF4",
    name: "Tribunal Regional Federal da 4ª Região",
    segmentCode: "4",
    tribunalCode: "04",
    branch: "FEDERAL",
    uf: "BR",
    systems: ["EPROC", "SEEU"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf4",
    officialDomain: "trf4.jus.br",
  },
  {
    acronym: "TRF5",
    name: "Tribunal Regional Federal da 5ª Região",
    segmentCode: "4",
    tribunalCode: "05",
    branch: "FEDERAL",
    uf: "BR",
    systems: ["PJE", "SEEU"],
    primarySystem: "PJE",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf5",
    officialDomain: "trf5.jus.br",
  },
  {
    acronym: "TRF6",
    name: "Tribunal Regional Federal da 6ª Região (Minas Gerais)",
    segmentCode: "4",
    tribunalCode: "06",
    branch: "FEDERAL",
    uf: "MG",
    systems: ["EPROC", "PJE", "SEEU"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: "api_publica_trf6",
    officialDomain: "trf6.jus.br",
  },
];

const TRT_REGIONS: ReadonlyArray<{ tr: string; region: number; uf: string; desc: string }> = [
  { tr: "01", region: 1, uf: "RJ", desc: "1ª Região (RJ)" },
  { tr: "02", region: 2, uf: "SP", desc: "2ª Região (SP — Grande SP e Litoral)" },
  { tr: "03", region: 3, uf: "MG", desc: "3ª Região (MG)" },
  { tr: "04", region: 4, uf: "RS", desc: "4ª Região (RS)" },
  { tr: "05", region: 5, uf: "BA", desc: "5ª Região (BA)" },
  { tr: "06", region: 6, uf: "PE", desc: "6ª Região (PE)" },
  { tr: "07", region: 7, uf: "CE", desc: "7ª Região (CE)" },
  { tr: "08", region: 8, uf: "PA", desc: "8ª Região (PA / AP)" },
  { tr: "09", region: 9, uf: "PR", desc: "9ª Região (PR)" },
  { tr: "10", region: 10, uf: "DF", desc: "10ª Região (DF / TO)" },
  { tr: "11", region: 11, uf: "AM", desc: "11ª Região (AM / RR)" },
  { tr: "12", region: 12, uf: "SC", desc: "12ª Região (SC)" },
  { tr: "13", region: 13, uf: "PB", desc: "13ª Região (PB)" },
  { tr: "14", region: 14, uf: "RO", desc: "14ª Região (RO / AC)" },
  { tr: "15", region: 15, uf: "SP", desc: "15ª Região (SP — Campinas/Interior)" },
  { tr: "16", region: 16, uf: "MA", desc: "16ª Região (MA)" },
  { tr: "17", region: 17, uf: "ES", desc: "17ª Região (ES)" },
  { tr: "18", region: 18, uf: "GO", desc: "18ª Região (GO)" },
  { tr: "19", region: 19, uf: "AL", desc: "19ª Região (AL)" },
  { tr: "20", region: 20, uf: "SE", desc: "20ª Região (SE)" },
  { tr: "21", region: 21, uf: "RN", desc: "21ª Região (RN)" },
  { tr: "22", region: 22, uf: "PI", desc: "22ª Região (PI)" },
  { tr: "23", region: 23, uf: "MT", desc: "23ª Região (MT)" },
  { tr: "24", region: 24, uf: "MS", desc: "24ª Região (MS)" },
];

const LABOR_COURTS: BrazilianCourt[] = TRT_REGIONS.map((item) => ({
  acronym: `TRT${item.region}`,
  name: `Tribunal Regional do Trabalho da ${item.desc}`,
  segmentCode: "5",
  tribunalCode: item.tr,
  branch: "TRABALHO",
  uf: item.uf,
  systems: ["PJE", "DATAJUD"],
  primarySystem: "PJE",
  defaultCountingRegime: "CLT_BUSINESS_DAYS",
  datajudAlias: `api_publica_trt${item.region}`,
  officialDomain: `trt${item.region}.jus.br`,
}));

const ELECTORAL_COURTS: BrazilianCourt[] = STATE_CODES.map((st) => ({
  acronym: `TRE-${st.uf}`,
  name: `Tribunal Regional Eleitoral — ${st.name}`,
  segmentCode: "6",
  tribunalCode: st.tr,
  branch: "ELEITORAL",
  uf: st.uf,
  systems: ["PJE", "DATAJUD"],
  primarySystem: "PJE",
  defaultCountingRegime: "CPC_BUSINESS_DAYS",
  datajudAlias: `api_publica_tre-${st.uf.toLowerCase()}`,
  officialDomain: `tre-${st.uf.toLowerCase()}.jus.br`,
}));

const STATE_COURTS: BrazilianCourt[] = STATE_CODES.map((st) => {
  const acronym = st.uf === "DF" ? "TJDFT" : `TJ${st.uf}`;
  const lower = acronym.toLowerCase();
  return {
    acronym,
    name:
      st.uf === "DF"
        ? "Tribunal de Justiça do Distrito Federal e dos Territórios"
        : `Tribunal de Justiça do Estado — ${st.name}`,
    segmentCode: "8",
    tribunalCode: st.tr,
    branch: "ESTADUAL",
    uf: st.uf,
    systems: st.systems,
    primarySystem: st.primary,
    defaultCountingRegime: "CPC_BUSINESS_DAYS",
    datajudAlias: `api_publica_${lower}`,
    officialDomain: `${lower}.jus.br`,
  };
});

const STATE_MILITARY_COURTS: BrazilianCourt[] = [
  {
    acronym: "TJMMG",
    name: "Tribunal de Justiça Militar de Minas Gerais",
    segmentCode: "9",
    tribunalCode: "13",
    branch: "MILITAR_ESTADUAL",
    uf: "MG",
    systems: ["EPROC", "PJE", "DATAJUD"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPP_CALENDAR_DAYS",
    datajudAlias: "api_publica_tjmmg",
    officialDomain: "tjmmg.jus.br",
  },
  {
    acronym: "TJMRS",
    name: "Tribunal de Justiça Militar do Rio Grande do Sul",
    segmentCode: "9",
    tribunalCode: "21",
    branch: "MILITAR_ESTADUAL",
    uf: "RS",
    systems: ["EPROC", "DATAJUD"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPP_CALENDAR_DAYS",
    datajudAlias: "api_publica_tjmrs",
    officialDomain: "tjmrs.jus.br",
  },
  {
    acronym: "TJMSP",
    name: "Tribunal de Justiça Militar de São Paulo",
    segmentCode: "9",
    tribunalCode: "26",
    branch: "MILITAR_ESTADUAL",
    uf: "SP",
    systems: ["EPROC", "PJE", "DATAJUD"],
    primarySystem: "EPROC",
    defaultCountingRegime: "CPP_CALENDAR_DAYS",
    datajudAlias: "api_publica_tjmsp",
    officialDomain: "tjmsp.jus.br",
  },
];

/**
 * Catálogo completo com todos os 93 órgãos/tribunais oficiais do Brasil.
 */
export const BRAZILIAN_COURTS_CATALOG: ReadonlyArray<BrazilianCourt> = [
  ...SUPERIOR_AND_NATIONAL_COURTS,
  ...FEDERAL_COURTS,
  ...STATE_COURTS,
  ...LABOR_COURTS,
  ...ELECTORAL_COURTS,
  ...STATE_MILITARY_COURTS,
];

const COURT_BY_CODE_MAP = new Map<string, BrazilianCourt>(
  BRAZILIAN_COURTS_CATALOG.map((c) => [`${c.segmentCode}.${c.tribunalCode}`, c])
);

const COURT_BY_ACRONYM_MAP = new Map<string, BrazilianCourt>(
  BRAZILIAN_COURTS_CATALOG.map((c) => [c.acronym.toUpperCase(), c])
);

export function findCourtBySegmentAndCode(
  segmentCode: string,
  tribunalCode: string
): BrazilianCourt | undefined {
  return COURT_BY_CODE_MAP.get(
    `${segmentCode}.${tribunalCode.padStart(2, "0")}`
  );
}

export function findCourtByAcronym(acronym: string): BrazilianCourt | undefined {
  return COURT_BY_ACRONYM_MAP.get(acronym.trim().toUpperCase());
}

export function searchBrazilianCourts(query: string): BrazilianCourt[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...BRAZILIAN_COURTS_CATALOG];
  return BRAZILIAN_COURTS_CATALOG.filter(
    (c) =>
      c.acronym.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.uf.toLowerCase().includes(q) ||
      c.branch.toLowerCase().includes(q) ||
      c.systems.some((s) => s.toLowerCase().includes(q))
  );
}
