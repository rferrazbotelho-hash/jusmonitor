import type {
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { BaseJudicialConnector } from "./base.connector.js";

/**
 * Conector e-SAJ (TJSP, TJMS, TJAC, TJAL, TJAM, TJCE) sob AntiCienciaGuard.
 */
export class EsajConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "ESAJ";
  public readonly defaultCountingRegime: CountingRegime = "CPC_BUSINESS_DAYS";

  public async authenticate(): Promise<void> {
    await this.safeGoto(this.config.baseUrl);
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    // Leitura passiva da pasta de intimações/processos e-SAJ bloqueando abrirIntimacao/registrarCienciaIntimacao
    return [];
  }
}
