"use client";

import { useState } from "react";
import {
  BRAZILIAN_STATES,
  normalizeOabNumber,
  type BrazilianUf,
} from "@jusmonitor/shared";
import { Scale, ShieldCheck, X } from "lucide-react";

interface OabSetupScreenProps {
  initialOabNumber: string;
  initialOabUf: BrazilianUf;
  isModal?: boolean;
  onCancel?: () => void;
  onConfirm: (params: { oabNumber: string; oabUf: BrazilianUf }) => Promise<void> | void;
  onSkip?: () => void;
}

/**
 * Tela limpa de configuração da conta OAB.
 * Nenhum outro dado é obrigatório — apenas Número da OAB e Seleção do Estado (27 UFs).
 * Toda a filtragem de processos, prazos e amostra de documentos acompanha a OAB informada.
 */
export function OabSetupScreen({
  initialOabNumber,
  initialOabUf,
  isModal = false,
  onCancel,
  onConfirm,
  onSkip,
}: OabSetupScreenProps) {
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [oabUf, setOabUf] = useState<BrazilianUf>(initialOabUf || "MG");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const clean = normalizeOabNumber(oabNumber);
      await onConfirm({ oabNumber: clean, oabUf });
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0088e8] text-white">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-950">Configurar Conta OAB</h2>
            <p className="text-xs text-slate-500">
              Nenhum outro dado é obrigatório
            </p>
          </div>
        </div>
        {isModal && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <p className="mt-4 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 leading-relaxed">
        Informe apenas o <strong>Número da OAB</strong> e selecione o <strong>Estado (UF)</strong>.
        Toda a filtragem de processos, prazos, intimações e amostra de documentos será apresentada
        conforme a OAB informada.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-xs">
        <div>
          <label
            htmlFor="setup-oab-input"
            className="mb-1 block font-semibold text-slate-800"
          >
            Número da OAB
          </label>
          <input
            id="setup-oab-input"
            data-testid="setup-oab-input"
            type="text"
            value={oabNumber}
            onChange={(e) => setOabNumber(e.target.value)}
            placeholder="Ex.: 148359 (opcional)"
            className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#0088e8] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="setup-uf-select"
            className="mb-1 block font-semibold text-slate-800"
          >
            Estado (Seccional OAB — 27 UFs)
          </label>
          <select
            id="setup-uf-select"
            data-testid="setup-uf-select"
            value={oabUf}
            onChange={(e) => setOabUf(e.target.value as BrazilianUf)}
            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#0088e8] focus:outline-none"
          >
            {BRAZILIAN_STATES.map((st) => (
              <option key={st.uf} value={st.uf}>
                {st.uf} — {st.name} ({st.oabSection})
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          data-testid="setup-oab-submit"
          disabled={saving}
          className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer disabled:opacity-60"
        >
          {saving ? "APLICANDO FILTRO OAB..." : "CONTINUAR PARA O PAINEL"}
        </button>

        {!isModal && onSkip && (
          <button
            type="button"
            data-testid="setup-oab-skip"
            onClick={onSkip}
            className="w-full py-1.5 text-center text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Entrar sem informar OAB por agora
          </button>
        )}
      </form>

      <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        Modo Somente Leitura Ativo — Nenhuma ciência automática será disparada
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Configurar Conta OAB"
      >
        {content}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fa] px-4 py-10">
      {content}
    </div>
  );
}
