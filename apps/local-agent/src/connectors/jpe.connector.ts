import type {
  CollectedProcess,
  CountingRegime,
  JudicialSystem,
} from "@jusmonitor/shared";
import { BaseJudicialConnector } from "./base.connector.js";

/**
 * Esqueleto modular do conector JPE (Processo Eletrônico da 2ª Instância — ex.: TJMG JPE).
 * Opera estritamente sob `AntiCienciaGuard` (`READ_ONLY_SAFE_MODE = true`).
 */
export class JpeConnector extends BaseJudicialConnector {
  public readonly system: JudicialSystem = "JPE";
  public readonly defaultCountingRegime: CountingRegime = "CPC_BUSINESS_DAYS";

  public async authenticate(): Promise<void> {
    await this.safeGoto(this.config.baseUrl);
    // Fase 2: integração com fluxo de assinatura/autenticação do portal JPE via Token A3
  }

  public async collectReadOnly(): Promise<CollectedProcess[]> {
    // Fase 2: leitura passiva da caixa de intimações/pautas de 2º grau sem abrir intimações pendentes
    return [];
  }
}
