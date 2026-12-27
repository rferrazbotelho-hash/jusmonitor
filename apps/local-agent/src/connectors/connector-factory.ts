import {
  findCourtByAcronym,
  type CertificateAuthMode,
  type JudicialSystem,
} from "@jusmonitor/shared";
import type { EphemeralCertificateSession } from "../security/cert-session.js";
import type { BaseJudicialConnector } from "./base.connector.js";
import { EprocConnector } from "./eproc.connector.js";
import { EsajConnector } from "./esaj.connector.js";
import { JpeConnector } from "./jpe.connector.js";
import { PjeConnector } from "./pje.connector.js";
import { ProjudiConnector } from "./projudi.connector.js";
import { SeeuConnector } from "./seeu.connector.js";

/**
 * Factory multi-tribunal que instancia automaticamente o conector correto
 * para qualquer um dos 93 órgãos/tribunais oficiais do Brasil, sempre sob READ_ONLY_SAFE_MODE = true.
 */
export function createConnectorForBrazilianCourt(params: {
  courtAcronym: string;
  systemOverride?: JudicialSystem;
  agentId: string;
  agentVersion: string;
  authMode: CertificateAuthMode;
  certSession: EphemeralCertificateSession;
  headless?: boolean;
}): BaseJudicialConnector {
  const court = findCourtByAcronym(params.courtAcronym);
  if (!court) {
    throw new Error(
      `Tribunal "${params.courtAcronym}" não encontrado no catálogo oficial CNJ (93 tribunais).`
    );
  }

  const chosenSystem = params.systemOverride ?? court.primarySystem;
  const baseUrl = `https://${court.officialDomain}/`;
  const baseConfig = {
    agentId: params.agentId,
    agentVersion: params.agentVersion,
    court: court.acronym,
    baseUrl,
    authMode: params.authMode,
    readOnlySafeMode: true as const,
    headless: params.headless ?? false,
  };

  switch (chosenSystem) {
    case "PJE":
      return new PjeConnector(baseConfig, params.certSession);
    case "JPE":
      return new JpeConnector(baseConfig, params.certSession);
    case "EPROC":
      return new EprocConnector(baseConfig, params.certSession);
    case "SEEU":
      return new SeeuConnector(baseConfig, params.certSession);
    case "ESAJ":
      return new EsajConnector(baseConfig, params.certSession);
    case "PROJUDI":
      return new ProjudiConnector(baseConfig, params.certSession);
    default:
      // Portais baseados em PJe / consulta pública utilizam PjeConnector em modo leitura
      return new PjeConnector(baseConfig, params.certSession);
  }
}
