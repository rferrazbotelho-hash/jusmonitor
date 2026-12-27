"use client";

import { useState } from "react";
import {
  BRAZILIAN_STATES,
  normalizeOabNumber,
  type BrazilianUf,
  type OabSearchResponse,
} from "@jusmonitor/shared";
import { jusApi, type WorkspaceProfile } from "@/lib/api-client";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileSearch,
  Loader2,
  Scale,
  UserPlus,
  X,
} from "lucide-react";

interface OnboardingWizardProps {
  open: boolean;
  initialProfile: WorkspaceProfile;
  onClose: () => void;
  onCompleted: (profile: WorkspaceProfile, searchResult?: OabSearchResponse | null) => void;
}

const GOAL_CARDS = [
  {
    id: "Controlar financeiro",
    title: "Controlar financeiro",
    description: "Gerenciar honorários, despesas e faturamento",
    icon: DollarSign,
  },
  {
    id: "Organizar processos e prazos",
    title: "Organizar processos e prazos",
    description: "Centralizar e acompanhar processos do escritório",
    icon: Scale,
  },
  {
    id: "Gerenciar tarefas do escritório",
    title: "Gerenciar tarefas do escritório",
    description: "Organizar atividades, prazos e responsáveis",
    icon: ClipboardCheck,
  },
  {
    id: "Acompanhar publicações",
    title: "Acompanhar publicações",
    description: "Monitorar o Diário Oficial e nunca perder uma publicação",
    icon: FileSearch,
  },
] as const;

const STEP_LABELS = [
  "Criar conta",
  "Definir objetivo",
  "Buscar processos",
  "Confirmar informações",
  "Convidar usuário",
] as const;

export function OnboardingWizard({
  open,
  initialProfile,
  onClose,
  onCompleted,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<number>(1); // 0..4 (inicia em Definir objetivo = 1 ou Criar conta = 0)
  const [lawyerName, setLawyerName] = useState(initialProfile.lawyerName);
  const [email, setEmail] = useState(initialProfile.email);
  const [goals, setGoals] = useState<string[]>(initialProfile.goals);
  const [oabNumber, setOabNumber] = useState(initialProfile.oabNumber);
  const [oabUf, setOabUf] = useState<BrazilianUf>(initialProfile.oabUf);
  const [oabType, setOabType] = useState<WorkspaceProfile["oabType"]>(initialProfile.oabType);
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<OabSearchResponse | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [teamEmails, setTeamEmails] = useState<string[]>(initialProfile.teamEmails);

  if (!open) return null;

  const toggleGoal = (goalId: string) => {
    setGoals((prev) =>
      prev.includes(goalId) ? prev.filter((g) => g !== goalId) : [...prev, goalId]
    );
  };

  const handleRunOabDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeOabNumber(oabNumber);
    if (clean.length < 2) return;
    setOabNumber(clean);
    setSearching(true);
    try {
      const res = await jusApi.searchByOab({
        oabNumber: clean,
        uf: oabUf,
        scope: "ALL_BRAZIL",
        branch: "ALL",
        system: "ALL",
      });
      setSearchResult(res);
      setStep(3);
    } finally {
      setSearching(false);
    }
  };

  const handleAddInvite = () => {
    const trimmed = inviteEmail.trim();
    if (!trimmed || !trimmed.includes("@")) return;
    if (!teamEmails.includes(trimmed)) {
      setTeamEmails((prev) => [...prev, trimmed]);
    }
    setInviteEmail("");
  };

  const handleFinish = async () => {
    const saved = await jusApi.saveProfile({
      lawyerName: lawyerName.trim() || "Dr(a). Responsável",
      email: email.trim(),
      oabNumber: normalizeOabNumber(oabNumber) || initialProfile.oabNumber,
      oabUf,
      oabType,
      goals,
      teamEmails,
      onboardingCompleted: true,
    });
    onCompleted(saved, searchResult);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#f5f7fa]"
      role="dialog"
      aria-modal="true"
      aria-label="Configuração guiada do JusMonitor"
    >
      {/* Topo com botão fechar */}
      <div className="flex items-center justify-between px-4 py-3 sm:px-8">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0088e8] text-white font-bold text-xs">
            JM
          </div>
          <span className="text-base font-light tracking-tight text-slate-700">
            jus<strong className="font-semibold text-slate-900">monitor</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
        >
          <X className="h-4 w-4" />
          Voltar ao sistema
        </button>
      </div>

      {/* Stepper horizontal de 5 passos (fiel à imagem 2) */}
      <div className="mx-auto w-full max-w-4xl px-4 pt-2 pb-6">
        <div className="flex items-center justify-between">
          {STEP_LABELS.map((label, idx) => {
            const isCompleted = idx < step;
            const isCurrent = idx === step;
            return (
              <div key={label} className="flex flex-1 items-center last:flex-none">
                <button
                  type="button"
                  onClick={() => setStep(idx)}
                  className="flex flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold transition-colors ${
                      isCompleted
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : isCurrent
                          ? "border-emerald-600 bg-white text-emerald-700"
                          : "border-slate-300 bg-white text-slate-400"
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : idx + 1}
                  </div>
                  <span
                    className={`hidden text-[11px] sm:block ${
                      isCurrent
                        ? "font-semibold text-slate-900"
                        : isCompleted
                          ? "font-medium text-slate-700"
                          : "text-slate-500"
                    }`}
                  >
                    {label}
                  </span>
                </button>
                {idx < STEP_LABELS.length - 1 && (
                  <div
                    className={`mx-2 h-0.5 flex-1 ${
                      idx < step ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Card Central */}
      <div className="mx-auto mb-10 w-full max-w-xl px-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-9">
          {/* PASSO 0: Criar Conta */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Dados da sua conta jurídica
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Personalize o perfil do advogado responsável pelo escritório
                </p>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome completo do(a) Advogado(a)
                  </label>
                  <input
                    type="text"
                    value={lawyerName}
                    onChange={(e) => setLawyerName(e.target.value)}
                    placeholder="Ex.: Dra. Camila Duarte"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0088e8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    E-mail profissional
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="advocacia@escritorio.com.br"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0088e8] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer"
              >
                CONTINUAR
              </button>
            </div>
          )}

          {/* PASSO 1: Definir Objetivo (Fiel à Imagem 1) */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-slate-900">
                  O que você quer alcançar com o JusMonitor?
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Isso nos ajuda a personalizar sua experiência
                </p>
              </div>

              <div className="space-y-3">
                {GOAL_CARDS.map((card) => {
                  const Icon = card.icon;
                  const selected = goals.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      data-testid={`goal-card-${card.id}`}
                      onClick={() => toggleGoal(card.id)}
                      className={`flex w-full items-center gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                        selected
                          ? "border-[#0088e8] bg-[#edf7ff] ring-1 ring-[#0088e8]"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                      }`}
                    >
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                          selected
                            ? "bg-[#0088e8] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">{card.title}</div>
                        <div className="text-xs text-slate-600">{card.description}</div>
                      </div>
                      {selected && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0088e8]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="onboarding-continue-goals"
                disabled={goals.length === 0}
                onClick={() => setStep(2)}
                className={`h-11 w-full rounded-lg text-xs font-bold tracking-wider uppercase transition-colors ${
                  goals.length > 0
                    ? "bg-[#0088e8] text-white hover:bg-[#0077cc] cursor-pointer"
                    : "bg-slate-100 text-slate-400 cursor-not-allowed"
                }`}
              >
                CONTINUAR
              </button>
            </div>
          )}

          {/* PASSO 2: Buscar Processos por OAB + Estado */}
          {step === 2 && (
            <form onSubmit={handleRunOabDiscovery} className="space-y-5">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Buscar seus processos pela OAB
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Consultamos em modo somente leitura (sem disparar ciência) nos 93 tribunais do Brasil
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Número da Inscrição OAB *
                  </label>
                  <input
                    type="text"
                    data-testid="onboarding-oab-input"
                    value={oabNumber}
                    onChange={(e) => setOabNumber(e.target.value)}
                    placeholder="Ex.: 148359"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#0088e8] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Estado / Seccional (UF) *
                  </label>
                  <select
                    data-testid="onboarding-uf-select"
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
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tipo de Inscrição
                  </label>
                  <select
                    value={oabType}
                    onChange={(e) => setOabType(e.target.value as WorkspaceProfile["oabType"])}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="ADVOGADO">ADVOGADO</option>
                    <option value="ESTAGIARIO">ESTAGIÁRIO</option>
                    <option value="SOCIEDADE">SOCIEDADE DE ADVOGADOS</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                data-testid="onboarding-search-oab"
                disabled={searching}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer disabled:opacity-60"
              >
                {searching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    BUSCANDO PROCESSOS NOS 93 TRIBUNAIS...
                  </>
                ) : (
                  "BUSCAR PROCESSOS"
                )}
              </button>
            </form>
          )}

          {/* PASSO 3: Confirmar Informações (Fiel à Imagem 2!) */}
          {step === 3 && (
            <div className="space-y-6 text-center">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 leading-snug">
                  Encontramos a cobertura dos tribunais!
                  <br />
                  Este é o seu cadastro?
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Confira as informações abaixo. Se estiver tudo certo, é só confirmar para
                  configurar seu sistema.
                </p>
              </div>

              <div className="flex items-center gap-4 rounded-xl bg-[#d6f2ff] px-5 py-4 text-left">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0088e8] text-white">
                  <Check className="h-5 w-5 stroke-[3]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold text-slate-900 truncate">
                    {lawyerName || "Advogado(a) Responsável"}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-700">
                    <span>
                      Inscrição: <strong>{normalizeOabNumber(oabNumber)}</strong>
                    </span>
                    <span>
                      UF: <strong>{oabUf}</strong>
                    </span>
                    <span>
                      Tipo: <strong>{oabType}</strong>
                    </span>
                  </div>
                  {searchResult && (
                    <div className="mt-1 text-[11px] text-sky-900">
                      {searchResult.coveredCourtsCount} tribunais configurados ·{" "}
                      {searchResult.hits.length} processo(s) público(s) localizado(s) no DJEN/CNJ
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                data-testid="onboarding-confirm-oab"
                onClick={() => setStep(4)}
                className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer"
              >
                CONFIRMAR
              </button>
            </div>
          )}

          {/* PASSO 4: Convidar Usuário */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Convidar equipe do escritório
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Adicione sócios, associados ou estagiários (opcional)
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colega@escritorio.com.br"
                  className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0088e8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddInvite}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  Adicionar
                </button>
              </div>

              {teamEmails.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {teamEmails.map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-xs text-sky-900"
                    >
                      {em}
                      <button
                        type="button"
                        onClick={() => setTeamEmails((prev) => prev.filter((x) => x !== em))}
                        className="text-sky-600 hover:text-sky-950 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                data-testid="onboarding-finish"
                onClick={() => void handleFinish()}
                className="h-11 w-full rounded-lg bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer"
              >
                CONCLUIR E ABRIR MEU PAINEL
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
