import { parseCnjNumber } from "./cnj.js";
import {
  findCourtByAcronym,
  type BrazilianCourt,
} from "./courts-catalog.js";
import type { JudicialSystem } from "./enums.js";

export interface CourtPortalAccessInfo {
  cnjNumber: string;
  courtAcronym: string;
  courtName: string;
  system: JudicialSystem;
  officialDomain: string;
  /** URL oficial do portal para autenticação via Certificado Digital Token A3 */
  tokenA3LoginUrl: string;
  /** URL oficial de consulta processual pública */
  publicConsultationUrl: string;
  /** Indica se o tribunal utiliza PJeOffice / Shodo como ponte padrão A3 */
  supportsPjeOffice: boolean;
  /** Instruções objetivas para baixar documentos do processo sem disparar ciência */
  safeDownloadSteps: string[];
  /** Links diretos oficiais no Jusbrasil para este processo */
  jusbrasilProcessUrl: string;
  jusbrasilJurisprudenceUrl: string;
}

const KNOWN_A3_PORTALS: Record<string, { login: string; consult: string }> = {
  TJMG: {
    login: "https://pje.tjmg.jus.br/pje/login.seam",
    consult: "https://pje-consulta-publica.tjmg.jus.br/",
  },
  TJSP: {
    login: "https://esaj.tjsp.jus.br/sajcas/login",
    consult: "https://esaj.tjsp.jus.br/cpopg/open.do",
  },
  TJRJ: {
    login: "https://tjrj.pje.jus.br/1g/login.seam",
    consult: "https://tjrj.pje.jus.br/1g/ConsultaPublica/listView.seam",
  },
  TJRS: {
    login: "https://eproc1g.tjrs.jus.br/eproc/",
    consult: "https://consulta.tjrs.jus.br/consultaprocessual/",
  },
  TJPR: {
    login: "https://projudi.tjpr.jus.br/projudi/",
    consult: "https://consulta.tjpr.jus.br/",
  },
  TJSC: {
    login: "https://eproc1g.tjsc.jus.br/eproc/",
    consult: "https://eproc1g.tjsc.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica",
  },
  TJBA: {
    login: "https://pje.tjba.jus.br/pje/login.seam",
    consult: "https://consultapublicapje.tjba.jus.br/pje/ConsultaPublica/listView.seam",
  },
  TJDFT: {
    login: "https://pje.tjdft.jus.br/pje/login.seam",
    consult: "https://pje-consultapublica.tjdft.jus.br/",
  },
  TRF1: {
    login: "https://pje1g.trf1.jus.br/pje/login.seam",
    consult: "https://pje1g.trf1.jus.br/consultapublica/ConsultaPublica/listView.seam",
  },
  TRF2: {
    login: "https://eproc.trf2.jus.br/eproc/",
    consult: "https://eproc.trf2.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica",
  },
  TRF3: {
    login: "https://pje1g.trf3.jus.br/pje/login.seam",
    consult: "https://pje1g.trf3.jus.br/pje/ConsultaPublica/listView.seam",
  },
  TRF4: {
    login: "https://eproc.trf4.jus.br/eproc2trf4/",
    consult: "https://consulta.trf4.jus.br/trf4/controlador.php?acao=consulta_processual_pesquisa",
  },
  TRF5: {
    login: "https://pje.trf5.jus.br/pje/login.seam",
    consult: "https://pje.trf5.jus.br/pje/ConsultaPublica/listView.seam",
  },
  TRF6: {
    login: "https://eproc1g.trf6.jus.br/eproc/",
    consult: "https://eproc1g.trf6.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica",
  },
  TRT2: {
    login: "https://pje.trt2.jus.br/primeirograu/login.seam",
    consult: "https://pje.trt2.jus.br/consultaprocessual/",
  },
  TRT3: {
    login: "https://pje.trt3.jus.br/primeirograu/login.seam",
    consult: "https://pje.trt3.jus.br/consultaprocessual/",
  },
  STF: {
    login: "https://sistemas.stf.jus.br/peticionamento/",
    consult: "https://portal.stf.jus.br/processos/",
  },
  STJ: {
    login: "https://cpe.web.stj.jus.br/",
    consult: "https://processo.stj.jus.br/processo/pesquisa/",
  },
  TST: {
    login: "https://pje.tst.jus.br/tst/login.seam",
    consult: "https://consultaprocessual.tst.jus.br/consultaProcessual/",
  },
};

export function buildJusbrasilProcessUrl(cnjNumber: string): string {
  const clean = cnjNumber.trim();
  return `https://www.jusbrasil.com.br/consulta-processual/busca?q=${encodeURIComponent(clean)}`;
}

export function buildJusbrasilOabUrl(oabNumber: string, uf: string): string {
  return `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(`OAB/${uf} ${oabNumber}`)}`;
}

export function buildJusbrasilLawyerUrl(lawyerName: string): string {
  return `https://www.jusbrasil.com.br/advogados/busca?q=${encodeURIComponent(lawyerName.trim())}`;
}

export function buildJusbrasilJurisprudenceUrl(query: string): string {
  return `https://www.jusbrasil.com.br/jurisprudencia/busca?q=${encodeURIComponent(query.trim())}`;
}

function buildDefaultSystemUrls(
  court: BrazilianCourt | null,
  system: JudicialSystem
): { login: string; consult: string } {
  if (system === "SEEU") {
    return {
      login: "https://seeu.pje.jus.br/seeu/",
      consult: "https://seeu.pje.jus.br/seeu/",
    };
  }
  const domain = court?.officialDomain || "pje.jus.br";
  if (court && KNOWN_A3_PORTALS[court.acronym]) {
    return KNOWN_A3_PORTALS[court.acronym];
  }
  if (system === "PJE") {
    if (court?.branch === "TRABALHO") {
      return {
        login: `https://pje.${domain}/primeirograu/login.seam`,
        consult: `https://pje.${domain}/consultaprocessual/`,
      };
    }
    return {
      login: `https://pje.${domain}/pje/login.seam`,
      consult: `https://${domain}/`,
    };
  }
  if (system === "EPROC") {
    return {
      login: `https://eproc1g.${domain}/eproc/`,
      consult: `https://${domain}/`,
    };
  }
  if (system === "ESAJ") {
    return {
      login: `https://esaj.${domain}/sajcas/login`,
      consult: `https://esaj.${domain}/cpopg/open.do`,
    };
  }
  if (system === "PROJUDI") {
    return {
      login: `https://projudi.${domain}/projudi/`,
      consult: `https://${domain}/`,
    };
  }
  return {
    login: `https://${domain}/`,
    consult: `https://${domain}/`,
  };
}

/**
 * Resolve as URLs oficiais .jus.br para acesso com Certificado Digital Token A3
 * (Windows CAPI / PJeOffice / PKCS#11) e links oficiais no Jusbrasil.
 */
export function resolveCourtPortalAccess(params: {
  cnjNumber: string;
  courtAcronym?: string;
  system?: JudicialSystem;
  proceduralClass?: string;
}): CourtPortalAccessInfo {
  const parsed = parseCnjNumber(params.cnjNumber);
  const court =
    parsed?.court ||
    (params.courtAcronym ? findCourtByAcronym(params.courtAcronym) : undefined) ||
    null;

  const system: JudicialSystem =
    params.system || court?.primarySystem || "PJE";
  const urls = buildDefaultSystemUrls(court, system);
  const cnjFormatted = parsed?.formatted || params.cnjNumber.trim();
  const courtAcronym = court?.acronym || params.courtAcronym || "CNJ";

  const supportsPjeOffice =
    system === "PJE" || system === "SEEU" || system === "JPE";

  return {
    cnjNumber: cnjFormatted,
    courtAcronym,
    courtName: court?.name || `Tribunal ${courtAcronym}`,
    system,
    officialDomain: court?.officialDomain || "pje.jus.br",
    tokenA3LoginUrl: urls.login,
    publicConsultationUrl: urls.consult,
    supportsPjeOffice,
    safeDownloadSteps: [
      `Conecte seu Token A3 USB (ou inicie o PJeOffice${supportsPjeOffice ? " local em 127.0.0.1:8800" : ""}) no computador.`,
      `Clique em "Abrir Portal ${courtAcronym} com Token A3" — o navegador solicitará a seleção do seu Certificado Digital A3 e o PIN (nunca salvo pelo JusMonitor).`,
      `Cole o número CNJ ${cnjFormatted} (já copiado automaticamente) na aba "Pesquisar Processos / Autos Digitais".`,
      `ATENÇÃO ANTI-CIÊNCIA: baixe os autos/peças diretamente pela aba "Autos Digitais / Download PDF" — NÃO clique em "Expedientes / Tomar Ciência" se não desejar abrir prazo.`,
      `Após baixar o PDF oficial do tribunal, anexe-o abaixo para arquivar automaticamente na pasta da sua OAB.`,
    ],
    jusbrasilProcessUrl: buildJusbrasilProcessUrl(cnjFormatted),
    jusbrasilJurisprudenceUrl: buildJusbrasilJurisprudenceUrl(
      params.proceduralClass || cnjFormatted
    ),
  };
}
