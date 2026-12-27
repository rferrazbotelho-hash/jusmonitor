import type {
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { BaseJudicialConnector } from "./base.connector.js";

/**
 * Conector PROJUDI (TJPR, TJGO, TJRR, TJBA, TJAM) sob AntiCienciaGuard.
 */
export class ProjudiConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "PROJUDI";
  public readonly defaultCountingRegime: CountingRegime = "CPC_BUSINESS_DAYS";

  public async authenticate(): Promise<void> {
    await this.safeGoto(this.config.baseUrl);
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    // Leitura passiva de mesa PROJUDI bloqueando efetuar leitura / confirmar ciência
    return [];
  }
}
