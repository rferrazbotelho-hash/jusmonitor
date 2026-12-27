import type {
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { BaseJudicialConnector } from "./base.connector.js";

/**
 * Esqueleto modular do conector eproc (TRF2/TRF4/TRF6/TJRS/TJSC/TJTO/TJMG).
 * Opera estritamente sob `AntiCienciaGuard` (`READ_ONLY_SAFE_MODE = true`).
 */
export class EprocConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "EPROC";
  public readonly defaultCountingRegime: CountingRegime = "CPC_BUSINESS_DAYS";

  public async authenticate(): Promise<void> {
    await this.safeGoto(this.config.baseUrl);
    // Fase 2: autenticação eproc via certificado digital A3/A1 ou login institucional
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    // Fase 2: leitura passiva do Painel do Advogado eproc sem acionar `acao=abrir_intimacao`
    return [];
  }
}
