import type {
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { BaseJudicialConnector } from "./base.connector.js";

/**
 * Esqueleto modular do conector SEEU (Sistema Eletrônico de Execução Unificado — CNJ).
 * Regime padrão: `CPP_CALENDAR_DAYS` (Art. 798 CPP / LEP — dias corridos).
 * Opera estritamente sob `AntiCienciaGuard` (`READ_ONLY_SAFE_MODE = true`).
 */
export class SeeuConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "SEEU";
  public readonly defaultCountingRegime: CountingRegime = "CPP_CALENDAR_DAYS";

  public async authenticate(): Promise<void> {
    await this.safeGoto(this.config.baseUrl);
    // Fase 2: autenticação no SEEU/CNJ via Certificado Digital A3 / Gov.br ou PJeOffice
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    // Fase 2: leitura passiva da Mesa do Advogado SEEU sem registrar ciência em expedientes pendentes
    return [];
  }
}
