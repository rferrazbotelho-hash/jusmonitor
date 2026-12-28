"use client";

import { useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  BRAZILIAN_STATES,
  JUDICIAL_SYSTEMS,
  normalizeOabNumber,
  parseCnjNumber,
  type AutoProcessSearchResponse,
  type BrazilianUf,
  type JudicialSystem,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import { jusApi, type ApiProcessRecord } from "@/lib/api-client";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Filter,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";

interface AutoProcessSearchModalProps {
  open: boolean;
  initialOabNumber: string;
  initialUf: BrazilianUf;
  initialLawyerName?: string;
  defaultDeepSearch?: boolean;
  existingCnjNumbers: string[];
  onClose: () => void;
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
  onOpenTokenA3: (processPreview: ApiProcessRecord) => void;
}

const RESEARCH_TYPES = [
  {
    id: "ALL_SYSTEMS" as const,
    title: "Todos os Sistemas Integrados (Recomendado)",
    desc: "Agrega CNJ DJEN, DataJud Pública (93 tribunais), Jusbrasil/Digesto API e links diretos PJe/eproc/e-SAJ/SEEU/PROJUDI.",
  },
  {
    id: "DJEN_DATAJUD" as const,
    title: "CNJ Oficial (DJEN / Comunica PJe + DataJud)",
    desc: "Consulta exclusivamente bases públicas oficiais do CNJ em modo somente leitura.",
  },
  {
    id: "JUSBRASIL_ONLY" as const,
    title: "Jusbrasil / Digesto API Oficial",
    desc: "Busca enriquecida na base Jusbrasil/Digesto (com token corporativo) + links oficiais.",
  },
  {
    id: "COURT_PORTAL_A3" as const,
    title: "Mapeamento Direto para Portais com Token A3",
    desc: "Prepara acesso autenticado direto nos portais .jus.br (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI).",
  },
];

/**
 * Modal "Busca de processo automática" no padrão visual solicitado:
 *  - Seleção de tribunal / órgão
 *  - Pelo número CNJ
 *  - Em lote pela OAB (stepper vertical 1. Inscrição OAB -> 2. Seleção do tribunal -> 3. Tipo de pesquisa)
 */
export function AutoProcessSearchModal({
  open,
  initialOabNumber,
  initialUf,
  initialLawyerName,
  defaultDeepSearch = false,
  existingCnjNumbers,
  onClose,
  onImportProcesses,
  onOpenTokenA3,
}: AutoProcessSearchModalProps) {
  const [mode, setMode] = useState<"BY_COURT" | "BY_CNJ" | "BATCH_OAB">("BATCH_OAB");
  const [batchStep, setBatchStep] = useState<1 | 2 | 3>(1);

  // Passo 1: Inscrição OAB
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [uf, setUf] = useState<BrazilianUf>(initialUf || "MG");

  // Passo 2: Seleção do tribunal (padrão ALL_BRAZIL para mostrar 100% dos processos)
  const [courtScope, setCourtScope] = useState<"UF_PRIORITY" | "ALL_BRAZIL" | "SINGLE_COURT">(
    "ALL_BRAZIL"
  );
  const [courtAcronym, setCourtAcronym] = useState<string>("TJMG");
  const [systemFilter, setSystemFilter] = useState<JudicialSystem | "ALL">("ALL");

  // Passo 3: Tipo de pesquisa + Sigilosos (Token A3 / SSO PJe)
  const [researchType, setResearchType] = useState<
    "ALL_SYSTEMS" | "DJEN_DATAJUD" | "JUSBRASIL_ONLY" | "COURT_PORTAL_A3"
  >("ALL_SYSTEMS");
  const [includeConfidential, setIncludeConfidential] = useState(true);
  const [deepSearch, setDeepSearch] = useState(defaultDeepSearch);
  const [showConfidentialAuth, setShowConfidentialAuth] = useState(false);
  const [pjeApiBaseUrl, setPjeApiBaseUrl] = useState("");
  const [pjeBearerToken, setPjeBearerToken] = useState("");
  const [a3CheckLoading, setA3CheckLoading] = useState(false);
  const [a3CheckResult, setA3CheckResult] = useState<{
    authenticatedReady: boolean;
    pjeOfficeRunning: boolean;
    validCertificatesCount: number;
    notice: string;
  } | null>(null);

  // Modo CNJ
  const [cnjInput, setCnjInput] = useState("");

  // Estado de execução e resultados (filtros internos para 100% visibilidade)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AutoProcessSearchResponse | null>(null);
  const [selectedCnjs, setSelectedCnjs] = useState<Set<string>>(new Set());
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [resultFilterQuery, setResultFilterQuery] = useState("");
  const [resultFilterTab, setResultFilterTab] = useState<
    "ALL" | "NEW" | "EXISTING" | "PUBLIC" | "CONFIDENTIAL"
  >("ALL");

  const existingSet = useMemo(() => new Set(existingCnjNumbers), [existingCnjNumbers]);
  const parsedCnj = useMemo(() => parseCnjNumber(cnjInput), [cnjInput]);

  const resultStats = useMemo(() => {
    const hits = result?.hits ?? [];
    const newCount = hits.filter((h) => !existingSet.has(h.cnjNumber)).length;
    const existingCount = hits.length - newCount;
    const confidentialCount = hits.filter((h) => h.visibility !== "PUBLIC").length;
    const publicCount = hits.length - confidentialCount;
    return { total: hits.length, newCount, existingCount, publicCount, confidentialCount };
  }, [result, existingSet]);

  const visibleHits = useMemo(() => {
    const hits = result?.hits ?? [];
    const q = resultFilterQuery.trim().toLowerCase();
    return hits.filter((h) => {
      if (resultFilterTab === "NEW" && existingSet.has(h.cnjNumber)) return false;
      if (resultFilterTab === "EXISTING" && !existingSet.has(h.cnjNumber)) return false;
      if (resultFilterTab === "PUBLIC" && h.visibility !== "PUBLIC") return false;
      if (resultFilterTab === "CONFIDENTIAL" && h.visibility === "PUBLIC") return false;
      if (q) {
        const hay = `${h.cnjNumber} ${h.partiesSummary} ${h.courtAcronym} ${h.courtName} ${h.proceduralClass} ${h.courtUnit} ${h.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, resultFilterQuery, resultFilterTab, existingSet]);

  if (!open) return null;

  const courtsForUf = BRAZILIAN_COURTS_CATALOG.filter(
    (c) => c.uf === uf || c.uf === "BR"
  );

  const handleCheckA3Confidential = async () => {
    setA3CheckLoading(true);
    try {
      const check = await jusApi.checkConfidentialA3Access();
      setA3CheckResult(check);
    } finally {
      setA3CheckLoading(false);
    }
  };

  const handleRunSearch = async (maxPagesOverride?: number) => {
    setError(null);
    setImportFeedback(null);

    if (mode === "BY_CNJ" && !cnjInput.trim()) {
      setError("Informe um número CNJ (20 dígitos) para pesquisar em todos os sistemas.");
      return;
    }
    if (mode === "BATCH_OAB" && !normalizeOabNumber(oabNumber)) {
      setError("Informe o número da Inscrição OAB (apenas números).");
      setBatchStep(1);
      return;
    }

    setLoading(true);
    try {
      const response = await jusApi.autoSearchProcesses({
        mode,
        oabNumber: normalizeOabNumber(oabNumber) || undefined,
        uf,
        cnjNumber: mode === "BY_CNJ" ? cnjInput.trim() : undefined,
        courtAcronym:
          mode === "BY_COURT" || courtScope === "SINGLE_COURT"
            ? courtAcronym
            : undefined,
        courtScope: mode === "BY_COURT" ? "SINGLE_COURT" : courtScope,
        systemFilter,
        researchType,
        includeConfidential,
        maxPages: maxPagesOverride ?? (deepSearch ? 20 : 10),
        deepSearch,
        lawyerName: initialLawyerName || undefined,
        pjeApiBaseUrl: pjeApiBaseUrl.trim() || undefined,
        pjeBearerToken: pjeBearerToken.trim() || undefined,
      });
      setResult(response);
      setResultFilterQuery("");
      setResultFilterTab("ALL");
      // Pré-seleciona automaticamente todos os processos novos (ainda não presentes na carteira)
      const freshCnjs = new Set(
        response.hits
          .filter((h) => !existingSet.has(h.cnjNumber))
          .map((h) => h.cnjNumber)
      );
      setSelectedCnjs(freshCnjs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao executar busca automática de processos."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (cnj: string) => {
    setSelectedCnjs((prev) => {
      const next = new Set(prev);
      if (next.has(cnj)) next.delete(cnj);
      else next.add(cnj);
      return next;
    });
  };

  const handleImportSelected = async () => {
    if (!result) return;
    const toImport = result.hits.filter((h) => selectedCnjs.has(h.cnjNumber));
    if (toImport.length === 0) return;
    const count = await onImportProcesses(toImport);
    setImportFeedback(
      `${count} processo(s) importado(s) com sucesso para a listagem de Processos e Casos!`
    );
    setSelectedCnjs(new Set());
  };

  const toPreviewProcess = (hit: UnifiedProcessSearchHit): ApiProcessRecord => ({
    id: hit.id,
    cnjNumber: hit.cnjNumber,
    system: hit.system,
    court: hit.courtAcronym,
    courtName: hit.courtName,
    uf: hit.uf,
    courtUnit: hit.courtUnit,
    proceduralClass: hit.proceduralClass,
    subject: hit.subject,
    partiesSummary: hit.partiesSummary,
    countingRegime: hit.countingRegime,
    sourceUrl: hit.sourceUrl,
    responsibleLawyer: oabNumber ? `OAB/${uf} ${normalizeOabNumber(oabNumber)}` : "Advogado(a)",
    caseValueBrl: null,
    clientId: null,
    notes: hit.excerpt,
    lastScannedAt: new Date().toISOString(),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Busca de processo automática"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-950">
              Busca de processo automática
            </h2>
            <p className="text-xs text-slate-500">
              Integração unificada: CNJ DJEN, DataJud (93 tribunais), Jusbrasil/Digesto e Portais Token A3
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca automática"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 3 Opções Radio no topo (igual à imagem!) */}
          <div className="flex flex-wrap items-center gap-5 border-b border-slate-200 pb-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="radio"
                name="auto-search-mode"
                data-testid="auto-mode-court"
                checked={mode === "BY_COURT"}
                onChange={() => {
                  setMode("BY_COURT");
                  setError(null);
                }}
                className="h-4 w-4 accent-[#0088e8]"
              />
              Seleção de tribunal / órgão
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="radio"
                name="auto-search-mode"
                data-testid="auto-mode-cnj"
                checked={mode === "BY_CNJ"}
                onChange={() => {
                  setMode("BY_CNJ");
                  setError(null);
                }}
                className="h-4 w-4 accent-[#0088e8]"
              />
              Pelo número CNJ
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="radio"
                name="auto-search-mode"
                data-testid="auto-mode-oab"
                checked={mode === "BATCH_OAB"}
                onChange={() => {
                  setMode("BATCH_OAB");
                  setError(null);
                }}
                className="h-4 w-4 accent-[#0088e8]"
              />
              Em lote pela OAB
            </label>
          </div>

          {/* =============================================================== */}
          {/* MODO A: EM LOTE PELA OAB (Stepper vertical 1 -> 2 -> 3)         */}
          {/* =============================================================== */}
          {mode === "BATCH_OAB" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Busca em lote de processos em um ou mais tribunais a partir do número OAB do advogado.
              </p>

              {/* PASSO 1: Inscrição OAB */}
              <div className="flex gap-3">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => setBatchStep(1)}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold cursor-pointer ${
                      batchStep >= 1
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {batchStep > 1 ? <Check className="h-4 w-4" /> : "1"}
                  </button>
                  <div className="my-1 w-0.5 flex-1 border-l-2 border-dotted border-slate-300" />
                </div>
                <div className="flex-1 pb-2">
                  <button
                    type="button"
                    onClick={() => setBatchStep(1)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>
                      Inscrição OAB{" "}
                      {oabNumber ? (
                        <span className="ml-2 font-mono text-[#0077cc]">
                          OAB/{uf} {normalizeOabNumber(oabNumber)}
                        </span>
                      ) : null}
                    </span>
                    {batchStep === 1 ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {batchStep === 1 && (
                    <div className="mt-3 grid grid-cols-1 gap-3 pl-2 sm:grid-cols-2 text-xs">
                      <div>
                        <label className="mb-1 block font-semibold text-slate-700">
                          Inscrição OAB<span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          data-testid="auto-oab-input"
                          value={oabNumber}
                          onChange={(e) => setOabNumber(e.target.value)}
                          placeholder="Digite apenas números"
                          className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#0088e8] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-slate-700">
                          Seccional (UF)<span className="text-rose-500">*</span>
                        </label>
                        <select
                          data-testid="auto-uf-select"
                          value={uf}
                          onChange={(e) => {
                            const nextUf = e.target.value as BrazilianUf;
                            setUf(nextUf);
                            const defaultCourt = BRAZILIAN_COURTS_CATALOG.find(
                              (c) => c.uf === nextUf && c.branch === "ESTADUAL"
                            );
                            if (defaultCourt) setCourtAcronym(defaultCourt.acronym);
                          }}
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#0088e8] focus:outline-none"
                        >
                          {BRAZILIAN_STATES.map((st) => (
                            <option key={st.uf} value={st.uf}>
                              {st.uf} — {st.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          data-testid="auto-step1-next"
                          onClick={() => setBatchStep(2)}
                          className="rounded-lg bg-[#0088e8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0077cc] cursor-pointer"
                        >
                          Avançar para Seleção do Tribunal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* PASSO 2: Seleção do tribunal */}
              <div className="flex gap-3">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => setBatchStep(2)}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold cursor-pointer ${
                      batchStep >= 2
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {batchStep > 2 ? <Check className="h-4 w-4" /> : "2"}
                  </button>
                  <div className="my-1 w-0.5 flex-1 border-l-2 border-dotted border-slate-300" />
                </div>
                <div className="flex-1 pb-2">
                  <button
                    type="button"
                    data-testid="auto-step2-header"
                    onClick={() => setBatchStep(2)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>
                      Seleção do tribunal{" "}
                      <span className="ml-2 font-normal text-slate-500">
                        {courtScope === "ALL_BRAZIL"
                          ? "Todos os 93 tribunais do Brasil"
                          : courtScope === "SINGLE_COURT"
                            ? courtAcronym
                            : `Todos os tribunais da UF ${uf} + Superiores`}
                      </span>
                    </span>
                    {batchStep === 2 ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {batchStep === 2 && (
                    <div className="mt-3 space-y-3 pl-2 text-xs">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => setCourtScope("UF_PRIORITY")}
                          className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                            courtScope === "UF_PRIORITY"
                              ? "border-[#0088e8] bg-sky-50 font-semibold text-sky-950"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          Tribunais de {uf} + Superiores
                        </button>
                        <button
                          type="button"
                          onClick={() => setCourtScope("ALL_BRAZIL")}
                          className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                            courtScope === "ALL_BRAZIL"
                              ? "border-[#0088e8] bg-sky-50 font-semibold text-sky-950"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          Todo o Brasil (93 tribunais)
                        </button>
                        <button
                          type="button"
                          onClick={() => setCourtScope("SINGLE_COURT")}
                          className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                            courtScope === "SINGLE_COURT"
                              ? "border-[#0088e8] bg-sky-50 font-semibold text-sky-950"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          Tribunal específico
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {courtScope === "SINGLE_COURT" && (
                          <div>
                            <label className="mb-1 block font-semibold text-slate-700">
                              Escolher Tribunal / Órgão (93 disponíveis)
                            </label>
                            <select
                              value={courtAcronym}
                              onChange={(e) => setCourtAcronym(e.target.value)}
                              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                            >
                              {BRAZILIAN_COURTS_CATALOG.map((c) => (
                                <option key={c.acronym} value={c.acronym}>
                                  {c.acronym} ({c.uf}) — {c.name} [{c.primarySystem}]
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block font-semibold text-slate-700">
                            Sistema Judicial
                          </label>
                          <select
                            value={systemFilter}
                            onChange={(e) =>
                              setSystemFilter(e.target.value as JudicialSystem | "ALL")
                            }
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                          >
                            <option value="ALL">
                              Todos os sistemas (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI...)
                            </option>
                            {JUDICIAL_SYSTEMS.map((sys) => (
                              <option key={sys} value={sys}>
                                {sys}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          data-testid="auto-step2-next"
                          onClick={() => setBatchStep(3)}
                          className="rounded-lg bg-[#0088e8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0077cc] cursor-pointer"
                        >
                          Avançar para Tipo de Pesquisa
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* PASSO 3: Tipo de pesquisa */}
              <div className="flex gap-3">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => setBatchStep(3)}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold cursor-pointer ${
                      batchStep === 3
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    3
                  </button>
                </div>
                <div className="flex-1">
                  <button
                    type="button"
                    data-testid="auto-step3-header"
                    onClick={() => setBatchStep(3)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>Tipo de pesquisa</span>
                    {batchStep === 3 ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {batchStep === 3 && (
                    <div className="mt-3 space-y-2 pl-2 text-xs">
                      {RESEARCH_TYPES.map((rt) => (
                        <label
                          key={rt.id}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 ${
                            researchType === rt.id
                              ? "border-[#0088e8] bg-sky-50/70"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name="research-type"
                            checked={researchType === rt.id}
                            onChange={() => setResearchType(rt.id)}
                            className="mt-0.5 h-4 w-4 accent-[#0088e8]"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">{rt.title}</div>
                            <div className="text-[11px] text-slate-500">{rt.desc}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODO B: PELO NÚMERO CNJ                                         */}
          {/* =============================================================== */}
          {mode === "BY_CNJ" && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                Consulta simultânea pelo número CNJ unificado na <strong>Base DataJud CNJ (93 tribunais)</strong>,{" "}
                <strong>DJEN / Comunica PJe</strong>, <strong>Jusbrasil / Digesto</strong> e resolução direta do portal <strong>Token A3</strong>.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Número do Processo (CNJ — 20 dígitos)
                  </label>
                  <input
                    type="text"
                    data-testid="auto-cnj-input"
                    value={cnjInput}
                    onChange={(e) => setCnjInput(e.target.value)}
                    placeholder="Ex.: 0010738-26.2025.5.03.0046"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#0088e8] focus:outline-none"
                  />
                  {parsedCnj && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <Badge variant={parsedCnj.checkDigitValid ? "success" : "warning"}>
                        {parsedCnj.checkDigitValid ? "CNJ Módulo 97 Válido" : "DV Divergente"}
                      </Badge>
                      {parsedCnj.court && (
                        <Badge variant="info">
                          {parsedCnj.court.acronym} ({parsedCnj.court.primarySystem})
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Fontes de Pesquisa
                  </label>
                  <select
                    value={researchType}
                    onChange={(e) =>
                      setResearchType(e.target.value as typeof researchType)
                    }
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                  >
                    {RESEARCH_TYPES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODO C: SELEÇÃO DE TRIBUNAL / ÓRGÃO                             */}
          {/* =============================================================== */}
          {mode === "BY_COURT" && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                Selecione diretamente um dos <strong>93 tribunais/órgãos oficiais do Brasil</strong> e informe a OAB para consultar todos os sistemas integrados naquele tribunal.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tribunal / Órgão ({BRAZILIAN_COURTS_CATALOG.length} órgãos CNJ)
                  </label>
                  <select
                    data-testid="auto-court-select"
                    value={courtAcronym}
                    onChange={(e) => setCourtAcronym(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                  >
                    <optgroup label={`Prioritários (${uf})`}>
                      {courtsForUf.map((c) => (
                        <option key={`p-${c.acronym}`} value={c.acronym}>
                          {c.acronym} ({c.uf}) — {c.name} [{c.primarySystem}]
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Todos os 93 Tribunais do Brasil">
                      {BRAZILIAN_COURTS_CATALOG.map((c) => (
                        <option key={c.acronym} value={c.acronym}>
                          {c.acronym} ({c.uf}) — {c.name} [{c.primarySystem}]
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    OAB para filtrar neste tribunal
                  </label>
                  <input
                    type="text"
                    value={oabNumber}
                    onChange={(e) => setOabNumber(e.target.value)}
                    placeholder="Ex.: 148359"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Integração 100% Processos Sigilosos + Públicos (Token A3 / PJeOffice Pro / SSO PJe) */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="auto-include-confidential"
                  checked={includeConfidential}
                  onChange={(e) => setIncludeConfidential(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
                <Lock className="h-3.5 w-3.5 text-amber-700" />
                Incluir 100% dos processos (Públicos + Sigilosos / Segredo de Justiça)
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-red-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deepSearch}
                  onChange={(e) => setDeepSearch(e.target.checked)}
                  className="h-4 w-4 accent-red-600"
                />
                Pesquisa Profunda (20 págs + Nome + DataJud 93)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="auto-validate-a3-btn"
                  disabled={a3CheckLoading}
                  onClick={() => void handleCheckA3Confidential()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <KeyRound className="h-3 w-3" />
                  {a3CheckLoading ? "Validando A3..." : "Validar Token A3 / PJeOffice"}
                </button>
                <button
                  type="button"
                  data-testid="auto-toggle-pje-sso"
                  onClick={() => setShowConfidentialAuth((v) => !v)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {showConfidentialAuth ? "Ocultar SSO PJe" : "Sessão API PJe (SSO)"}
                </button>
              </div>
            </div>

            {a3CheckResult && (
              <div
                data-testid="auto-a3-status-banner"
                className={`rounded-lg border p-2 text-[11px] ${
                  a3CheckResult.authenticatedReady
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-white text-amber-900"
                }`}
              >
                <strong>
                  {a3CheckResult.authenticatedReady
                    ? "Token A3 + PJeOffice Pro ATIVOS:"
                    : "Status Token A3 / PJeOffice:"}
                </strong>{" "}
                {a3CheckResult.notice}
              </div>
            )}

            {showConfidentialAuth && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-amber-200 bg-white p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    URL Oficial do Tribunal PJe (*.jus.br)
                  </label>
                  <input
                    type="url"
                    value={pjeApiBaseUrl}
                    onChange={(e) => setPjeApiBaseUrl(e.target.value)}
                    placeholder="https://pje.tjmg.jus.br"
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Bearer Token SSO PJe (apenas em memória — nunca salvo)
                  </label>
                  <input
                    type="password"
                    value={pjeBearerToken}
                    onChange={(e) => setPjeBearerToken(e.target.value)}
                    placeholder="Cole o token SSO da sua sessão PJe"
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Botão Executar Busca Multi-Sistemas */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2 text-[11px] text-slate-600">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Modo Somente Leitura (Anti-Ciência ON):</strong> varredura multi-página sem disparar ciência de prazos.
              </span>
            </div>
            <button
              type="button"
              data-testid="auto-search-execute-btn"
              disabled={loading}
              onClick={() => void handleRunSearch()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0088e8] px-5 text-xs font-bold tracking-wide text-white uppercase hover:bg-[#0077cc] cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Pesquisando sistemas...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Buscar Todos os Processos
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {importFeedback && (
            <div
              data-testid="auto-import-feedback"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {importFeedback}
            </div>
          )}

          {/* =============================================================== */}
          {/* RESULTADOS CONSOLIDADOS MULTI-SISTEMAS (100% VISÍVEIS)          */}
          {/* =============================================================== */}
          {result && (
            <div className="space-y-4">
              {/* Status por sistema consultado */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {result.systemStatuses.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-slate-900 truncate">
                        {st.label}
                      </span>
                      <Badge
                        variant={
                          st.status === "LIVE_OK"
                            ? "success"
                            : st.status === "NEEDS_TOKEN" || st.status === "NEEDS_LOCAL_AGENT"
                              ? "info"
                              : "secondary"
                        }
                      >
                        {st.status === "LIVE_OK"
                          ? `${st.hitsCount} encontrados`
                          : st.status === "NEEDS_TOKEN"
                            ? "Links ativos"
                            : st.status === "NEEDS_LOCAL_AGENT"
                              ? "Token A3"
                              : "0 itens"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500 line-clamp-2">
                      {st.message}
                    </p>
                  </div>
                ))}
              </div>

              {/* Relatório Transparente de Restrições da Pesquisa (Sigilosos / Paginação / Fora do DJEN) */}
              {result.restrictions && result.restrictions.length > 0 && (
                <div
                  data-testid="auto-search-restrictions"
                  className="space-y-2 rounded-xl border border-amber-200/90 bg-amber-50/40 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-950">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      Transparência de Cobertura &amp; Restrições da Pesquisa
                    </div>
                    {result.pagination?.hasMorePages && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleRunSearch(20)}
                        className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        Carregar 100% das páginas (até 2.000 registros)
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {result.restrictions.map((r) => (
                      <div
                        key={r.code}
                        className="rounded-lg border border-amber-200/70 bg-white p-2.5 text-[11px]"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          {r.severity === "WARNING" ? (
                            <Lock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Info className="h-3.5 w-3.5 text-[#0088e8] shrink-0" />
                          )}
                          {r.title}
                        </div>
                        <p className="mt-0.5 text-slate-600">{r.description}</p>
                        <p className="mt-0.5 font-medium text-[#0077cc]">{r.resolutionAction}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Barra de filtro e importação em lote (100% dos processos visíveis e selecionáveis) */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">
                    {result.totalUniqueProcesses} processo(s) encontrado(s) · Cobertura:{" "}
                    <span className="text-[#0077cc]">{result.coveredCourtsCount} tribunal(is)</span>
                    {result.pagination?.totalPagesAvailable > 0 && (
                      <span className="ml-1.5 font-normal text-slate-500">
                        ({result.pagination.pagesFetched}/{result.pagination.totalPagesAvailable} pág. DJEN)
                      </span>
                    )}
                  </div>
                  {result.hits.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCnjs(
                            new Set(
                              result.hits
                                .filter((h) => !existingSet.has(h.cnjNumber))
                                .map((h) => h.cnjNumber)
                            )
                          )
                        }
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Selecionar novos ({resultStats.newCount})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCnjs(new Set(visibleHits.map((h) => h.cnjNumber)))
                        }
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Selecionar todos ({visibleHits.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCnjs(new Set())}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50 cursor-pointer"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        data-testid="auto-import-selected-btn"
                        disabled={selectedCnjs.size === 0}
                        onClick={() => void handleImportSelected()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Importar ({selectedCnjs.size}) para Listagem
                      </button>
                    </div>
                  )}
                </div>

                {result.hits.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      {(
                        [
                          { id: "ALL", label: `Todos (${resultStats.total})` },
                          { id: "NEW", label: `Novos (${resultStats.newCount})` },
                          { id: "EXISTING", label: `Já importados (${resultStats.existingCount})` },
                          { id: "PUBLIC", label: `Públicos (${resultStats.publicCount})` },
                          { id: "CONFIDENTIAL", label: `Sigilosos (${resultStats.confidentialCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setResultFilterTab(tab.id)}
                          className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                            resultFilterTab === tab.id
                              ? "bg-[#0088e8] text-white"
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="relative min-w-[200px] flex-1 max-w-xs">
                      <Filter className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        data-testid="auto-results-filter-input"
                        value={resultFilterQuery}
                        onChange={(e) => setResultFilterQuery(e.target.value)}
                        placeholder="Filtrar nos resultados..."
                        className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-2.5 text-xs focus:border-[#0088e8] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Lista de TODOS os processos encontrados (visíveis para seleção) */}
              {visibleHits.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  <Building2 className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                  {result.hits.length > 0
                    ? "Nenhum processo corresponde ao filtro aplicado acima."
                    : result.notice}
                </div>
              ) : (
                <div data-testid="auto-search-results-list" className="space-y-2">
                  {visibleHits.map((hit) => {
                    const alreadyInList = existingSet.has(hit.cnjNumber);
                    const isChecked = selectedCnjs.has(hit.cnjNumber);
                    const isConfidential = hit.visibility !== "PUBLIC";
                    return (
                      <div
                        key={hit.id}
                        className={`rounded-xl border p-3.5 text-xs hover:border-sky-300 ${
                          isConfidential
                            ? "border-amber-200 bg-amber-50/25"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <label className="flex cursor-pointer items-start gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelect(hit.cnjNumber)}
                              className="mt-1 h-4 w-4 shrink-0 accent-[#0088e8]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold text-slate-950">
                                  {hit.cnjNumber}
                                </span>
                                <Badge variant="default">{hit.courtAcronym}</Badge>
                                <Badge variant="info">{hit.system}</Badge>
                                {isConfidential ? (
                                  <Badge variant="warning">
                                    <Lock className="h-3 w-3" />
                                    Sigiloso / Segredo
                                  </Badge>
                                ) : (
                                  <Badge variant="outline">
                                    <Unlock className="h-3 w-3 text-emerald-600" />
                                    Público
                                  </Badge>
                                )}
                                {hit.sources.map((src) => (
                                  <span
                                    key={src}
                                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                                  >
                                    {src}
                                  </span>
                                ))}
                                {alreadyInList && (
                                  <Badge variant="success">Já na listagem</Badge>
                                )}
                              </div>
                              <div className="mt-1 font-semibold text-slate-800">
                                {hit.partiesSummary}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {hit.proceduralClass} · {hit.courtUnit} ·{" "}
                                {formatDateBr(hit.filedOrPublishedAt)}
                              </div>
                              <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                                {hit.excerpt}
                              </p>
                            </div>
                          </label>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenTokenA3(toPreviewProcess(hit))}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            >
                              <KeyRound className="h-3 w-3" />
                              Token A3 / Docs
                            </button>
                            <a
                              href={hit.jusbrasilProcessUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              Jusbrasil
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
