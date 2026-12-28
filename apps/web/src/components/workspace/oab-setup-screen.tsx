"use client";

import { useState } from "react";
import {
  BRAZILIAN_STATES,
  normalizeOabNumber,
  type BrazilianUf,
  type OabVerificationResult,
  type OabVerifiedProcessSample,
} from "@jusmonitor/shared";
import { jusApi, type WorkspaceProfile } from "@/lib/api-client";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  Newspaper,
  Paperclip,
  Scale,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

export type OabNextSection = "inicio" | "processos" | "documentos" | "publicacoes";

export interface OabConfirmPayload {
  oabNumber: string;
  oabUf: BrazilianUf;
  lawyerName: string;
  oabType: WorkspaceProfile["oabType"];
  oabVerified: boolean;
  oabVerificationSource: string;
  publicRecordsCount: number;
  importedProcesses: OabVerifiedProcessSample[];
  initialSection?: OabNextSection;
}

interface OabSetupScreenProps {
  initialOabNumber: string;
  initialOabUf: BrazilianUf;
  initialLawyerName?: string;
  isModal?: boolean;
  onCancel?: () => void;
  onConfirm: (params: OabConfirmPayload) => Promise<void> | void;
  onSkip?: () => void;
}

const NEXT_STAGE_OPTIONS: ReadonlyArray<{
  id: OabNextSection;
  title: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: "inicio",
    title: "Painel Inicial e Farol de Prazos",
    description: "Visão geral dos prazos fatais, intimações e resumo da OAB",
    icon: LayoutDashboard,
  },
  {
    id: "processos",
    title: "Processos e Casos da OAB",
    description: "Abrir a carteira filtrada e os processos localizados para sua OAB",
    icon: FolderOpen,
  },
  {
    id: "documentos",
    title: "Documentos, Contratos e Modelos",
    description: "Gerar contratos/modelos com seu nome e OAB ou enviar arquivos",
    icon: Paperclip,
  },
  {
    id: "publicacoes",
    title: "Publicações e Pesquisa OAB",
    description: "Consultar publicações públicas DJEN/CNJ em modo somente leitura",
    icon: Newspaper,
  },
];

/**
 * Fluxo de Integração OAB em 3 etapas limpas:
 *  1. Informar OAB + Estado (nenhum outro campo obrigatório)
 *  2. Verificar e Confirmar o NOME localizado na integração oficial OAB/CNJ
 *  3. Próximas etapas (escolher módulo inicial já com nome e OAB confirmados)
 */
export function OabSetupScreen({
  initialOabNumber,
  initialOabUf,
  initialLawyerName = "",
  isModal = false,
  onCancel,
  onConfirm,
  onSkip,
}: OabSetupScreenProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [oabUf, setOabUf] = useState<BrazilianUf>(initialOabUf || "MG");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verification, setVerification] = useState<OabVerificationResult | null>(null);
  const [manualName, setManualName] = useState(
    initialLawyerName && !initialLawyerName.startsWith("Advogado(a)")
      ? initialLawyerName
      : ""
  );
  const [importRealProcesses, setImportRealProcesses] = useState(true);
  const [selectedNextSection, setSelectedNextSection] = useState<OabNextSection>("inicio");
  const [saving, setSaving] = useState(false);

  const cleanOab = normalizeOabNumber(oabNumber);
  const confirmedName =
    verification?.lawyerName?.trim() ||
    manualName.trim() ||
    (cleanOab ? `Advogado(a) OAB/${oabUf} ${cleanOab}` : "Advogado(a) Responsável");

  const handleVerifyStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);

    // Se o usuário não preencheu número, segue diretamente sem exigir campos obrigatórios
    if (!cleanOab) {
      if (onSkip && !isModal) {
        onSkip();
        return;
      }
      setSaving(true);
      try {
        await onConfirm({
          oabNumber: "",
          oabUf,
          lawyerName: manualName.trim() || "Advogado(a) Responsável",
          oabType: "ADVOGADO",
          oabVerified: false,
          oabVerificationSource: "",
          publicRecordsCount: 0,
          importedProcesses: [],
          initialSection: "inicio",
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    setVerifying(true);
    try {
      const result = await jusApi.verifyOab({ oabNumber: cleanOab, uf: oabUf });
      setVerification(result);
      if (result.lawyerName) {
        setManualName(result.lawyerName);
      }
      setImportRealProcesses(result.sampleProcesses.length > 0);
      setStep(2);
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : "Não foi possível consultar a OAB neste momento."
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmNameStep2 = () => {
    setStep(3);
  };

  const handleFinishStep3 = async () => {
    setSaving(true);
    try {
      await onConfirm({
        oabNumber: cleanOab,
        oabUf,
        lawyerName: confirmedName,
        oabType: verification?.oabType ?? "ADVOGADO",
        oabVerified: Boolean(verification?.verified),
        oabVerificationSource: verification?.source ?? "",
        publicRecordsCount: verification?.publicRecordsCount ?? 0,
        importedProcesses: importRealProcesses
          ? verification?.sampleProcesses ?? []
          : [],
        initialSection: selectedNextSection,
      });
    } finally {
      setSaving(false);
    }
  };

  const stepLabels = [
    { num: 1 as const, label: "Informar OAB" },
    { num: 2 as const, label: "Confirmar Nome" },
    { num: 3 as const, label: "Próximas Etapas" },
  ];

  const card = (
    <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0088e8] text-white">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Integração e Configuração OAB
            </h2>
            <p className="text-xs text-slate-500">
              Verificação automática do nome · Nenhum outro dado obrigatório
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

      {/* Stepper de 3 etapas */}
      <div className="mt-5 flex items-center justify-between gap-2">
        {stepLabels.map((st, idx) => {
          const isDone = step > st.num;
          const isCurrent = step === st.num;
          return (
            <div key={st.num} className="flex flex-1 items-center gap-1.5">
              <div className="flex flex-col items-center gap-1 text-center">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                    isDone
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                        ? "border-2 border-emerald-600 bg-white text-emerald-700"
                        : "border border-slate-300 bg-slate-50 text-slate-400"
                  }`}
                >
                  {isDone ? <Check className="h-4 w-4" /> : st.num}
                </div>
                <span
                  className={`text-[11px] leading-tight ${
                    isCurrent || isDone
                      ? "font-semibold text-slate-800"
                      : "text-slate-400"
                  }`}
                >
                  {st.label}
                </span>
              </div>
              {idx < stepLabels.length - 1 && (
                <div
                  className={`mb-4 h-0.5 flex-1 ${
                    step > st.num ? "bg-emerald-600" : "bg-slate-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* ETAPA 1: INFORMAR OAB + ESTADO                                    */}
      {/* ================================================================= */}
      {step === 1 && (
        <form onSubmit={handleVerifyStep1} className="mt-6 space-y-4 text-xs">
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 leading-relaxed">
            Informe o <strong>Número da OAB</strong> e selecione o <strong>Estado (UF)</strong>.
            Vamos consultar a integração oficial OAB/CNJ para exibir e confirmar o seu{" "}
            <strong>nome cadastrado</strong> antes de seguir.
          </div>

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
              placeholder="Ex.: 148359"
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

          {verifyError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{verifyError}</span>
            </div>
          )}

          <button
            type="submit"
            data-testid="setup-oab-submit"
            disabled={verifying || saving}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer disabled:opacity-60"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                VERIFICANDO CADASTRO OAB...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                VERIFICAR NOME E CADASTRO OAB
              </>
            )}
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
      )}

      {/* ================================================================= */}
      {/* ETAPA 2: CONFIRMAR NOME LOCALIZADO ("ESTE É O SEU CADASTRO?")     */}
      {/* ================================================================= */}
      {step === 2 && verification && (
        <div className="mt-6 space-y-4">
          <div className="text-center">
            <h3 className="text-xl font-bold text-slate-950">
              {verification.verified
                ? "Encontramos o cadastro! Este é o seu nome?"
                : "Confirme os dados da sua OAB"}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {verification.verified
                ? "Confira o nome retornado pela integração OAB/CNJ abaixo. Se estiver correto, confirme para seguir às próximas etapas."
                : verification.notice}
            </p>
          </div>

          {/* Card azul de amostragem do NOME (estilo confirmação Astrea) */}
          <div
            data-testid="oab-confirmation-card"
            className={`rounded-xl border p-4 ${
              verification.verified
                ? "border-sky-200 bg-[#dff4ff]"
                : "border-amber-200 bg-amber-50/70"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                  verification.verified ? "bg-[#0088e8]" : "bg-amber-500"
                }`}
              >
                {verification.verified ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  data-testid="oab-verified-name"
                  className="text-base font-bold text-slate-950 break-words"
                >
                  {verification.verified
                    ? verification.lawyerName
                    : manualName.trim() || `Cadastro ${verification.oabFormatted}`}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    Inscrição:{" "}
                    <strong className="font-mono text-slate-950">
                      {verification.oabNumber}
                    </strong>
                  </span>
                  <span>
                    UF: <strong className="text-slate-950">{verification.uf}</strong>
                  </span>
                  <span>
                    Tipo:{" "}
                    <strong className="text-slate-950">{verification.oabType}</strong>
                  </span>
                </div>

                {verification.verified && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                      <ShieldCheck className="h-3 w-3" />
                      Verificado via OAB / CNJ
                    </span>
                    {verification.publicRecordsCount > 0 && (
                      <span className="rounded-full bg-white/90 px-2 py-0.5 font-medium text-sky-900 border border-sky-200">
                        {verification.publicRecordsCount.toLocaleString("pt-BR")} publicações públicas
                      </span>
                    )}
                    {verification.courtsDetected.length > 0 && (
                      <span className="rounded-full bg-white/90 px-2 py-0.5 font-mono text-slate-700 border border-slate-200">
                        {verification.courtsDetected.slice(0, 4).join(", ")}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-200/70 pt-2 text-[11px]">
                  <span className="text-slate-600">
                    Conferência direta no Cadastro Nacional dos Advogados (reCAPTCHA humano):
                  </span>
                  <a
                    href={verification.cnaOfficialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="cna-oab-official-link"
                    className="inline-flex items-center gap-1 font-semibold text-[#0077cc] hover:underline"
                  >
                    Abrir cna.oab.org.br
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Caso não tenha havido publicação pública no DJEN, permite informar o nome opcionalmente */}
          {!verification.verified && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <label
                htmlFor="oab-manual-name-input"
                className="block font-semibold text-slate-800"
              >
                Nome do(a) Advogado(a) para exibir nos contratos e documentos (opcional)
              </label>
              <input
                id="oab-manual-name-input"
                data-testid="oab-manual-name-input"
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Ex.: Dra. Mariana Souza Silva (opcional)"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#0088e8] focus:outline-none"
              />
              <a
                href={verification.cnaOfficialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0077cc] hover:underline"
              >
                Consultar cadastro manualmente no CNA OAB Oficial
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* Opção de importar amostra real de processos encontrados */}
          {verification.sampleProcesses.length > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={importRealProcesses}
                onChange={(e) => setImportRealProcesses(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0088e8]"
              />
              <span>
                Importar automaticamente{" "}
                <strong>{verification.sampleProcesses.length} processo(s) público(s)</strong>{" "}
                recente(s) localizado(s) para <strong>{verification.oabFormatted}</strong> em
                modo somente leitura.
              </span>
            </label>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              data-testid="setup-oab-confirm-name"
              onClick={handleConfirmNameStep2}
              className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer"
            >
              CONFIRMAR CADASTRO E PROSSEGUIR
            </button>
            <button
              type="button"
              data-testid="setup-oab-back"
              onClick={() => setStep(1)}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Não é meu cadastro / Alterar número da OAB
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ETAPA 3: PRÓXIMAS ETAPAS COM NOME CONFIRMADO                      */}
      {/* ================================================================= */}
      {step === 3 && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <div className="min-w-0 text-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Cadastro OAB Confirmado
              </div>
              <div
                data-testid="oab-confirmed-summary-name"
                className="truncate text-sm font-bold text-slate-950"
              >
                {confirmedName}
              </div>
              <div className="text-[11px] text-slate-600 font-mono">
                OAB/{oabUf} {cleanOab}
                {importRealProcesses && (verification?.sampleProcesses.length ?? 0) > 0
                  ? ` · +${verification?.sampleProcesses.length} processos prontos`
                  : ""}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-950">
              Próxima etapa — Por onde deseja começar?
            </h3>
            <p className="text-xs text-slate-500">
              Toda a filtragem de processos, prazos, modelos de contratos e documentos já
              usará seu nome e OAB confirmados.
            </p>
          </div>

          <div className="space-y-2">
            {NEXT_STAGE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedNextSection === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`next-stage-${opt.id}`}
                  onClick={() => setSelectedNextSection(opt.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#0088e8] bg-sky-50/70 ring-1 ring-[#0088e8]"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? "bg-[#0088e8] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                    <div className="text-[11px] text-slate-500">{opt.description}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              data-testid="setup-oab-finish"
              disabled={saving}
              onClick={() => void handleFinishStep3()}
              className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer disabled:opacity-60"
            >
              {saving ? "CONFIGURANDO PAINEL..." : "ACESSAR O SISTEMA"}
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex h-8 w-full items-center justify-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para confirmação do nome
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        Modo Somente Leitura Ativo — Nenhuma ciência automática será disparada
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Integração e Configuração OAB"
      >
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fa] px-4 py-8">
      {card}
    </div>
  );
}
