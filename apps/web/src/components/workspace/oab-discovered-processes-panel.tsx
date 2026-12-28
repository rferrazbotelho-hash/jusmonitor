"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  normalizeOabNumber,
  type AutoProcessSearchResponse,
  type BrazilianUf,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import { jusApi, type ApiProcessRecord } from "@/lib/api-client";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Filter,
  Globe2,
  KeyRound,
  Loader2,
  Lock,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";

interface OabDiscoveredProcessesPanelProps {
  oabNumber: string;
  oabUf: BrazilianUf;
  lawyerName: string;
  antiCienciaOn: boolean;
  deepSearchTrigger: number;
  existingCnjNumbers: string[];
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
  onOpenTokenA3: (processPreview: ApiProcessRecord) => void;
  onOpenAutoSearchModal: () => void;
}

export function OabDiscoveredProcessesPanel({
  oabNumber,
  oabUf,
  lawyerName,
  antiCienciaOn,
  deepSearchTrigger,
  existingCnjNumbers,
  onImportProcesses,
  onOpenTokenA3,
  onOpenAutoSearchModal,
}: OabDiscoveredProcessesPanelProps) {
  const cleanOab = normalizeOabNumber(oabNumber);
  const existingSet = useMemo(() => new Set(existingCnjNumbers), [existingCnjNumbers]);

  const [expanded, setExpanded] = useState(true);
  const [showBranches, setShowBranches] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AutoProcessSearchResponse | null>(null);
  const [selectedCnjs, setSelectedCnjs] = useState<Set<string>>(new Set());
  const [filterText, setFilterText] = useState("");
  const [filterCourt, setFilterCourt] = useState("ALL");
  const [filterTab, setFilterTab] = useState<"ALL" | "NEW" | "EXISTING" | "PUBLIC" | "CONFIDENTIAL">(
    "ALL"
  );
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [a3Notice, setA3Notice] = useState<string | null>(null);
  const [checkingA3, setCheckingA3] = useState(false);

  const lastScannedKeyRef = useRef<string>("");
  const lastDeepTriggerRef = useRef<number>(deepSearchTrigger);

  const runNationalScan = useCallback(
    async (options?: { maxPages?: number; deepSearch?: boolean }) => {
      if (!cleanOab) return;
      const isDeep = Boolean(options?.deepSearch);
      setLoading(true);
      setError(null);
      setImportFeedback(null);
      try {
        const res = await jusApi.autoSearchProcesses({
          mode: "BATCH_OAB",
          oabNumber: cleanOab,
          uf: oabUf,
          courtScope: "ALL_BRAZIL",
          systemFilter: "ALL",
          researchType: "ALL_SYSTEMS",
          includeConfidential: true,
          maxPages: isDeep ? 20 : options?.maxPages ?? 10,
          deepSearch: isDeep,
          lawyerName: lawyerName || undefined,
        });
        setResult(res);
        // Pré-seleciona todos os processos novos prontos para importação
        setSelectedCnjs(
          new Set(res.hits.filter((h) => !existingSet.has(h.cnjNumber)).map((h) => h.cnjNumber))
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível concluir a varredura nacional nos 93 tribunais."
        );
      } finally {
        setLoading(false);
      }
    },
    [cleanOab, oabUf, lawyerName, existingSet]
  );

  // Dispara varredura automática nos 93 tribunais assim que o advogado abre Processos e Casos
  useEffect(() => {
    if (!cleanOab) {
      setResult(null);
      return;
    }
    const key = `${oabUf}:${cleanOab}`;
    if (lastScannedKeyRef.current === key) return;
    lastScannedKeyRef.current = key;
    void runNationalScan({ maxPages: antiCienciaOn ? 10 : 20, deepSearch: !antiCienciaOn });
  }, [cleanOab, oabUf, antiCienciaOn, runNationalScan]);

  // Quando o usuário desliga o Anti-Ciência (Verde ON -> Vermelho OFF), dispara Pesquisa Profunda automaticamente
  useEffect(() => {
    if (!cleanOab) return;
    if (deepSearchTrigger > lastDeepTriggerRef.current) {
      lastDeepTriggerRef.current = deepSearchTrigger;
      void runNationalScan({ maxPages: 20, deepSearch: true });
    }
  }, [cleanOab, deepSearchTrigger, runNationalScan]);

  const stats = useMemo(() => {
    const hits = result?.hits ?? [];
    const newCount = hits.filter((h) => !existingSet.has(h.cnjNumber)).length;
    const existingCount = hits.length - newCount;
    const confidentialCount = hits.filter((h) => h.visibility !== "PUBLIC").length;
    const publicCount = hits.length - confidentialCount;
    const courtsFound = Array.from(new Set(hits.map((h) => h.courtAcronym))).sort();
    return {
      total: hits.length,
      newCount,
      existingCount,
      publicCount,
      confidentialCount,
      courtsFound,
    };
  }, [result, existingSet]);

  const visibleHits = useMemo(() => {
    const hits = result?.hits ?? [];
    const q = filterText.trim().toLowerCase();
    return hits.filter((h) => {
      if (filterCourt !== "ALL" && h.courtAcronym !== filterCourt) return false;
      if (filterTab === "NEW" && existingSet.has(h.cnjNumber)) return false;
      if (filterTab === "EXISTING" && !existingSet.has(h.cnjNumber)) return false;
      if (filterTab === "PUBLIC" && h.visibility !== "PUBLIC") return false;
      if (filterTab === "CONFIDENTIAL" && h.visibility === "PUBLIC") return false;
      if (q) {
        const hay = `${h.cnjNumber} ${h.partiesSummary} ${h.courtAcronym} ${h.courtName} ${h.courtUnit} ${h.proceduralClass} ${h.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, filterCourt, filterTab, filterText, existingSet]);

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
      `${count} processo(s) importado(s) para sua carteira em Processos e Casos!`
    );
    setSelectedCnjs(new Set());
  };

  const handleCheckA3 = async () => {
    setCheckingA3(true);
    try {
      const status = await jusApi.checkConfidentialA3Access();
      setA3Notice(status.notice);
    } finally {
      setCheckingA3(false);
    }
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
    responsibleLawyer: cleanOab ? `${lawyerName} (OAB/${oabUf} ${cleanOab})` : lawyerName,
    caseValueBrl: null,
    clientId: null,
    notes: hit.excerpt,
    lastScannedAt: new Date().toISOString(),
  });

  if (!cleanOab) {
    return (
      <div
        data-testid="oab-93-courts-discovery"
        className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sky-950">
            <Globe2 className="h-4 w-4 text-[#0088e8]" />
            Cobertura Nacional: {BRAZILIAN_COURTS_CATALOG.length}/93 Tribunais Integrados
          </div>
          <Button size="sm" variant="outline" onClick={onOpenAutoSearchModal}>
            Abrir Busca Automática (93 Tribunais)
          </Button>
        </div>
        <p className="mt-1 text-slate-600">
          Informe sua OAB/UF na barra superior para listar automaticamente todos os processos
          existentes nos 93 tribunais brasileiros diretamente aqui para seleção e importação.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="oab-93-courts-discovery"
      className="rounded-xl border border-sky-200 bg-gradient-to-br from-white to-sky-50/40 shadow-2xs overflow-hidden"
    >
      {/* Cabeçalho de Cobertura 93/93 Tribunais */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-white/80 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="h-4 w-4 shrink-0 text-[#0088e8]" />
            <h3 className="text-sm font-bold text-slate-900">
              Processos Localizados para OAB/{oabUf} {cleanOab} — Seleção e Importação
            </h3>
            <Badge variant="info" data-testid="coverage-93-badge">
              Cobertura: {result?.coveredCourtsCount ?? BRAZILIAN_COURTS_CATALOG.length}/
              {BRAZILIAN_COURTS_CATALOG.length} tribunais
            </Badge>
            <Badge variant={antiCienciaOn ? "success" : "destructive"}>
              {antiCienciaOn ? (
                <ShieldCheck className="h-3 w-3" />
              ) : (
                <ShieldAlert className="h-3 w-3" />
              )}
              {antiCienciaOn ? "Anti-Ciência ON" : "Anti-Ciência OFF · Profunda"}
            </Badge>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Integração completa: DJEN/CNJ (multi-página), DataJud Pública (93 aliases),
            Jusbrasil/Digesto e Token A3 / PJeOffice Pro (sigilosos).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowBranches((v) => !v)}
            data-testid="toggle-93-branches-btn"
          >
            <Building2 className="h-3.5 w-3.5 text-[#0088e8]" />
            Mapa 93 Tribunais
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={checkingA3}
            onClick={() => void handleCheckA3()}
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-700" />
            {checkingA3 ? "Validando A3..." : "Sigilosos (A3)"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void runNationalScan({ maxPages: 20, deepSearch: true })}
            data-testid="btn-deep-search-93"
            className="border-red-200 bg-red-50/70 text-red-800 hover:bg-red-100"
          >
            <Radar className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Pesquisa Profunda
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void runNationalScan({ maxPages: 10, deepSearch: !antiCienciaOn })}
            data-testid="rescan-93-courts-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Varrendo..." : "Atualizar"}
          </Button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Recolher painel de importação" : "Expandir painel de importação"}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mapa de Cobertura dos 93 Tribunais por Ramo */}
      {showBranches && (
        <div
          data-testid="branches-93-grid"
          className="grid grid-cols-2 gap-2 border-b border-sky-100 bg-sky-50/50 px-4 py-3 text-[11px] sm:grid-cols-3 lg:grid-cols-6"
        >
          {(
            result?.coverageByBranch ?? [
              { id: "SUPERIORES", label: "Superiores & CNJ", courtsCount: 6, hitsCount: 0, systems: [] },
              { id: "FEDERAL", label: "Federal (TRFs)", courtsCount: 6, hitsCount: 0, systems: [] },
              { id: "TRABALHO", label: "Trabalho (TRTs)", courtsCount: 24, hitsCount: 0, systems: [] },
              { id: "ELEITORAL", label: "Eleitoral (TREs)", courtsCount: 27, hitsCount: 0, systems: [] },
              { id: "ESTADUAL", label: "Estadual (TJs)", courtsCount: 27, hitsCount: 0, systems: [] },
              { id: "MILITAR_ESTADUAL", label: "Militar (TJMs)", courtsCount: 3, hitsCount: 0, systems: [] },
            ]
          ).map((b) => (
            <div
              key={b.id}
              className="rounded-lg border border-sky-200/80 bg-white p-2 space-y-0.5"
            >
              <div className="font-semibold text-slate-800 truncate">{b.label}</div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-slate-500">{b.courtsCount} órgãos</span>
                <span className="font-bold text-[#0077cc]">{b.hitsCount} proc.</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {expanded && (
        <div className="p-4 space-y-3 text-xs">
          {a3Notice && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950">
              <strong>Token A3 / PJeOffice Pro (Processos Sigilosos):</strong> {a3Notice}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
              {error}
            </div>
          )}

          {importFeedback && (
            <div
              data-testid="discovery-import-feedback"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 font-semibold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {importFeedback}
            </div>
          )}

          {loading && !result ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-[#0088e8]" />
              Consultando todos os 93 tribunais brasileiros para OAB/{oabUf} {cleanOab}...
            </div>
          ) : result ? (
            <>
              {/* Barra de Seleção & Importação em Lote */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">
                    {stats.total} processo(s) localizado(s)
                  </span>
                  {result.pagination.totalPagesAvailable > 0 && (
                    <span className="text-[11px] text-slate-500">
                      ({result.pagination.pagesFetched}/{result.pagination.totalPagesAvailable} pág.
                      DJEN · {result.pagination.totalRawRecords} registros)
                    </span>
                  )}
                  {result.pagination.hasMorePages && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void runNationalScan({ maxPages: 20, deepSearch: true })}
                      className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Carregar + páginas (até 2.000)
                    </button>
                  )}
                  {result.deepSearchActive && result.deepStats && (
                    <Badge variant="warning">
                      Profunda: OAB ({result.deepStats.djenByOabCount}) · Nome (
                      {result.deepStats.djenByNameCount}) · DataJud (
                      {result.deepStats.datajudEnrichedCount})
                    </Badge>
                  )}
                </div>

                {stats.total > 0 && (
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
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Selecionar novos ({stats.newCount})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCnjs(new Set(visibleHits.map((h) => h.cnjNumber)))
                      }
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Todos ({visibleHits.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCnjs(new Set())}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50 cursor-pointer"
                    >
                      Limpar
                    </button>
                    <Button
                      size="sm"
                      data-testid="discovery-import-btn"
                      disabled={selectedCnjs.size === 0}
                      onClick={() => void handleImportSelected()}
                      className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Importar ({selectedCnjs.size})
                    </Button>
                  </div>
                )}
              </div>

              {/* Filtros rápidos + busca */}
              {stats.total > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {(
                      [
                        { id: "ALL", label: `Todos (${stats.total})` },
                        { id: "NEW", label: `Novos (${stats.newCount})` },
                        { id: "EXISTING", label: `Na carteira (${stats.existingCount})` },
                        { id: "PUBLIC", label: `Públicos (${stats.publicCount})` },
                        { id: "CONFIDENTIAL", label: `Sigilosos (${stats.confidentialCount})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFilterTab(t.id)}
                        className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                          filterTab === t.id
                            ? "bg-[#0088e8] text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {stats.courtsFound.length > 1 && (
                      <select
                        value={filterCourt}
                        onChange={(e) => setFilterCourt(e.target.value)}
                        className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="ALL">Todos tribunais ({stats.courtsFound.length})</option>
                        {stats.courtsFound.map((c) => (
                          <option key={c} value={c}>
                            {c} ({result.courtHitsCount?.[c] ?? 0})
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="relative min-w-[180px]">
                      <Filter className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={filterText}
                        onChange={(e) => setFilterText(e.target.value)}
                        placeholder="Filtrar CNJ, parte, vara..."
                        className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-2 text-xs focus:border-[#0088e8] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Lista rolável de TODOS os processos encontrados para seleção */}
              {visibleHits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-slate-500 space-y-2">
                  <p>{result.notice}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" variant="outline" onClick={onOpenAutoSearchModal}>
                      Busca Avançada (CNJ / SSO PJe / Tribunal)
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  data-testid="discovery-process-list"
                  className="max-h-[420px] overflow-y-auto space-y-2 pr-1"
                >
                  {visibleHits.map((hit) => {
                    const checked = selectedCnjs.has(hit.cnjNumber);
                    const already = existingSet.has(hit.cnjNumber);
                    const isConfidential = hit.visibility !== "PUBLIC";
                    return (
                      <div
                        key={hit.id}
                        className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3 transition-colors ${
                          isConfidential
                            ? "border-amber-200 bg-amber-50/30"
                            : "border-slate-200 bg-white hover:border-sky-300"
                        }`}
                      >
                        <label className="flex flex-1 min-w-0 cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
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
                                  Sigiloso
                                </Badge>
                              ) : (
                                <Badge variant="outline">
                                  <Unlock className="h-3 w-3 text-emerald-600" />
                                  Público
                                </Badge>
                              )}
                              {already && <Badge variant="success">Já na carteira</Badge>}
                            </div>
                            <div className="mt-0.5 font-semibold text-slate-800 truncate">
                              {hit.partiesSummary}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {hit.proceduralClass} · {hit.courtUnit} ·{" "}
                              {formatDateBr(hit.filedOrPublishedAt)}
                            </div>
                          </div>
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenTokenA3(toPreviewProcess(hit))}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            Token A3
                          </button>
                          <a
                            href={hit.jusbrasilProcessUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                          >
                            Jusbrasil
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Aviso conciso de processos sigilosos (Art. 189 CPC) */}
              {!result.confidentialCoverage.authenticatedSourceActive && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-[11px] text-amber-950">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    Processos em segredo de justiça (Art. 189 CPC) exigem autenticação Token A3 /
                    PJeOffice Pro ou Sessão SSO PJe.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAutoSearchModal}
                    className="font-semibold text-[#0077cc] hover:underline cursor-pointer"
                  >
                    Configurar SSO / Busca Avançada →
                  </button>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
