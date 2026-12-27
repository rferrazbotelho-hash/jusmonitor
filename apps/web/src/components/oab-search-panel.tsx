"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BRAZILIAN_STATES,
  JUSTICE_BRANCH_LABELS,
  getPriorityCourtsForUf,
  normalizeOabNumber,
  type BrazilianUf,
  type JudicialSystem,
  type JusticeBranch,
  type OabProcessHit,
  type OabSearchResponse,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { triggerFileDownload } from "@/lib/report-export";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  Import,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
} from "lucide-react";

const OAB_HISTORY_KEY = "jusmonitor_oab_search_history_v1";

interface RecentOabQuery {
  oabNumber: string;
  uf: BrazilianUf;
  searchedAt: string;
  hitsCount: number;
}

interface OabSearchPanelProps {
  existingProcesses: ApiProcessRecord[];
  initialOabNumber?: string;
  initialUf?: BrazilianUf;
  onProcessImported: (proc: ApiProcessRecord) => void;
}

export function OabSearchPanel({
  existingProcesses,
  initialOabNumber = "",
  initialUf = "SP",
  onProcessImported,
}: OabSearchPanelProps) {
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [uf, setUf] = useState<BrazilianUf>(initialUf);
  const [scope, setScope] = useState<"ALL_BRAZIL" | "UF_PRIORITY">("ALL_BRAZIL");
  const [branch, setBranch] = useState<JusticeBranch | "ALL">("ALL");
  const [system, setSystem] = useState<JudicialSystem | "ALL">("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [lawyerNameFilter, setLawyerNameFilter] = useState("");

  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<OabSearchResponse | null>(null);
  const [importedCnjs, setImportedCnjs] = useState<Set<string>>(
    () => new Set(existingProcesses.map((p) => p.cnjNumber))
  );
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<RecentOabQuery[]>([]);

  useEffect(() => {
    setImportedCnjs(new Set(existingProcesses.map((p) => p.cnjNumber)));
  }, [existingProcesses]);

  useEffect(() => {
    if (initialOabNumber) setOabNumber(initialOabNumber);
    if (initialUf) setUf(initialUf);
  }, [initialOabNumber, initialUf]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(OAB_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RecentOabQuery[];
        if (Array.isArray(parsed)) setRecentHistory(parsed.slice(0, 6));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const priorityCourtsPreview = useMemo(() => getPriorityCourtsForUf(uf), [uf]);

  const matchingLocalProcesses = useMemo(() => {
    if (!response) return [];
    const targetUf = response.query.uf;
    const coveredSet = new Set(response.coveredCourts.map((c) => c.acronym.toUpperCase()));
    return existingProcesses.filter((p) => {
      if (response.query.branch !== "ALL" && !coveredSet.has(p.court.toUpperCase())) {
        return false;
      }
      if (response.query.system !== "ALL" && p.system !== response.query.system) {
        return false;
      }
      return p.uf === targetUf || coveredSet.has(p.court.toUpperCase());
    });
  }, [existingProcesses, response]);

  const saveRecentQuery = (entry: RecentOabQuery) => {
    setRecentHistory((prev) => {
      const deduped = [
        entry,
        ...prev.filter((item) => !(item.oabNumber === entry.oabNumber && item.uf === entry.uf)),
      ].slice(0, 6);
      try {
        window.localStorage.setItem(OAB_HISTORY_KEY, JSON.stringify(deduped));
      } catch {
        // ignore
      }
      return deduped;
    });
  };

  const executeSearch = async (override?: { oabNumber: string; uf: BrazilianUf }) => {
    const targetOab = normalizeOabNumber(override?.oabNumber ?? oabNumber);
    const targetUf = override?.uf ?? uf;

    if (targetOab.length < 2) {
      setError("Informe o número da OAB (mínimo 2 dígitos) para realizar a pesquisa.");
      return;
    }

    setError(null);
    setImportFeedback(null);
    setSearching(true);
    try {
      const res = await jusApi.searchByOab({
        oabNumber: targetOab,
        uf: targetUf,
        scope,
        branch,
        system,
        lawyerNameFilter: lawyerNameFilter.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setResponse(res);
      saveRecentQuery({
        oabNumber: res.query.oabNumber,
        uf: targetUf,
        searchedAt: res.searchedAt,
        hitsCount: res.hits.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao pesquisar processos pela OAB.");
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch();
  };

  const handleImportHit = async (hit: OabProcessHit) => {
    if (importedCnjs.has(hit.cnjNumber)) return;
    setImportFeedback(null);
    try {
      const created = await jusApi.createProcess({
        cnjNumber: hit.cnjNumber,
        system: hit.system,
        court: hit.courtAcronym,
        courtUnit: hit.courtUnit,
        proceduralClass: hit.proceduralClass,
        subject: hit.communicationType || "Processo Protocolado (Pesquisa OAB)",
        partiesSummary: hit.partiesSummary,
        countingRegime: hit.countingRegime,
        responsibleLawyer: hit.lawyers[0] || response?.query.oabFormatted || "Advogado(a) OAB",
        notes: `Importado via Pesquisa OAB (${response?.query.oabFormatted ?? ""}) em modo somente leitura.`,
      });
      onProcessImported(created);
      setImportFeedback(`Processo ${created.cnjNumber} (${created.court}) importado para sua carteira!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível importar o processo.");
    }
  };

  const handleImportAllHits = async () => {
    if (!response) return;
    let count = 0;
    for (const hit of response.hits) {
      if (importedCnjs.has(hit.cnjNumber)) continue;
      try {
        const created = await jusApi.createProcess({
          cnjNumber: hit.cnjNumber,
          system: hit.system,
          court: hit.courtAcronym,
          courtUnit: hit.courtUnit,
          proceduralClass: hit.proceduralClass,
          subject: hit.communicationType || "Processo Protocolado (Pesquisa OAB)",
          partiesSummary: hit.partiesSummary,
          countingRegime: hit.countingRegime,
          responsibleLawyer: hit.lawyers[0] || response.query.oabFormatted,
          notes: `Importado em lote via Pesquisa OAB (${response.query.oabFormatted}).`,
        });
        onProcessImported(created);
        count += 1;
      } catch {
        // pula se já existir
      }
    }
    setImportFeedback(
      count > 0
        ? `${count} processo(s) importado(s) com sucesso para a carteira monitorada!`
        : "Todos os processos encontrados já constam na sua carteira."
    );
  };

  const handleExportCsv = () => {
    if (!response) return;
    const header = [
      "OAB",
      "CNJ",
      "Tribunal",
      "Sistema",
      "Orgao Julgador",
      "Classe",
      "Data",
      "Partes",
      "Fonte",
      "URL",
    ].join(",");
    const esc = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const rows = response.hits.map((h) =>
      [
        esc(response.query.oabFormatted),
        esc(h.cnjNumber),
        esc(h.courtAcronym),
        esc(h.system),
        esc(h.courtUnit),
        esc(h.proceduralClass),
        esc(formatDateBr(h.filedOrPublishedAt)),
        esc(h.partiesSummary),
        esc(h.source),
        esc(h.sourceUrl),
      ].join(",")
    );
    triggerFileDownload(
      `\ufeff${[header, ...rows].join("\n")}`,
      `jusmonitor-processos-${response.query.uf}-${response.query.oabNumber}.csv`,
      "text/csv;charset=utf-8"
    );
  };

  return (
    <div className="space-y-6">
      {/* Formulário de Pesquisa Nacional por OAB + Estado */}
      <Card className="border-slate-300">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="h-4 w-4 text-slate-900" />
                Pesquisa de Todos os Processos Protocolados por OAB
              </CardTitle>
              <CardDescription className="mt-1">
                Informe o <strong>Número da OAB</strong> e selecione o <strong>Estado (Seccional)</strong>{" "}
                para localizar processos protocolados/publicados no DJEN/CNJ e cruzar com todos os
                93 tribunais do Brasil em modo somente leitura (sem disparar ciência).
              </CardDescription>
            </div>
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" />
              READ_ONLY_SAFE_MODE = true
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Linha Principal: Número da OAB + Estado (Lista de Seleção) + Botão */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-4">
                <label
                  htmlFor="oab-number-input"
                  className="mb-1 block font-semibold text-slate-800"
                >
                  Número da OAB *
                </label>
                <input
                  id="oab-number-input"
                  data-testid="oab-number-input"
                  type="text"
                  value={oabNumber}
                  onChange={(e) => setOabNumber(e.target.value)}
                  placeholder="Ex.: 123456 ou 123456A"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  required
                />
              </div>

              <div className="md:col-span-5">
                <label
                  htmlFor="oab-uf-select"
                  className="mb-1 block font-semibold text-slate-800"
                >
                  Estado / Seccional OAB (27 UFs) *
                </label>
                <select
                  id="oab-uf-select"
                  data-testid="oab-uf-select"
                  value={uf}
                  onChange={(e) => setUf(e.target.value as BrazilianUf)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {BRAZILIAN_STATES.map((st) => (
                    <option key={st.uf} value={st.uf}>
                      {st.uf} — {st.name} ({st.oabSection})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end md:col-span-3">
                <Button
                  type="submit"
                  size="lg"
                  data-testid="oab-search-submit"
                  disabled={searching}
                  className="h-10 w-full"
                >
                  {searching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Pesquisando...
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Pesquisar Processos
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Filtros Avançados */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Abrangência dos Tribunais
                </label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "ALL_BRAZIL" | "UF_PRIORITY")}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="ALL_BRAZIL">Todos os 93 Tribunais do Brasil</option>
                  <option value="UF_PRIORITY">
                    Tribunais de {uf} + Superiores ({priorityCourtsPreview.length})
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Ramo da Justiça
                </label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value as JusticeBranch | "ALL")}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="ALL">Todos os Ramos</option>
                  {Object.entries(JUSTICE_BRANCH_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Sistema Judicial
                </label>
                <select
                  value={system}
                  onChange={(e) => setSystem(e.target.value as JudicialSystem | "ALL")}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="ALL">Todos (PJe, eproc, e-SAJ...)</option>
                  <option value="PJE">PJe</option>
                  <option value="EPROC">eproc</option>
                  <option value="JPE">JPE</option>
                  <option value="SEEU">SEEU</option>
                  <option value="ESAJ">e-SAJ</option>
                  <option value="PROJUDI">PROJUDI</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Data Inicial (opcional)
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Data Final (opcional)
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-5">
                <input
                  type="text"
                  value={lawyerNameFilter}
                  onChange={(e) => setLawyerNameFilter(e.target.value)}
                  placeholder="Filtro opcional: Nome do(a) advogado(a) para refinar busca no DJEN/CNJ"
                  className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                />
              </div>
            </div>
          </form>

          {/* Pesquisas Recentes */}
          {recentHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <History className="h-3.5 w-3.5" />
                Recentes:
              </span>
              {recentHistory.map((item) => (
                <button
                  key={`${item.uf}-${item.oabNumber}`}
                  type="button"
                  onClick={() => {
                    setOabNumber(item.oabNumber);
                    setUf(item.uf);
                    void executeSearch({ oabNumber: item.oabNumber, uf: item.uf });
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  OAB/{item.uf} {item.oabNumber} ({item.hitsCount})
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
              {error}
            </div>
          )}

          {importFeedback && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{importFeedback}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resultados da Pesquisa */}
      {response && (
        <div className="space-y-6">
          {/* Resumo da Consulta */}
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    Resultados para {response.query.oabFormatted} — {response.query.stateName}
                    <Badge
                      variant={
                        response.djenStatus === "LIVE_OK"
                          ? "success"
                          : response.djenStatus === "LIVE_EMPTY"
                            ? "info"
                            : "warning"
                      }
                    >
                      {response.djenStatus === "LIVE_OK"
                        ? `DJEN/CNJ Ao Vivo (${response.hits.length} processos)`
                        : response.djenStatus === "LIVE_EMPTY"
                          ? "DJEN/CNJ Consultado (0 públicos)"
                          : "DJEN/CNJ Indisponível no momento"}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="mt-1">{response.notice}</CardDescription>
                </div>

                {response.hits.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="default" onClick={() => void handleImportAllHits()}>
                      <Import className="h-3.5 w-3.5" />
                      Importar Todos ({response.hits.length})
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleExportCsv}>
                      <Download className="h-3.5 w-3.5" />
                      Exportar CSV
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3 text-xs">
              {response.hits.length > 0 ? (
                response.hits.map((hit) => {
                  const alreadyImported = importedCnjs.has(hit.cnjNumber);
                  return (
                    <div
                      key={hit.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="default">{hit.courtAcronym}</Badge>
                          <Badge variant="info">{hit.system}</Badge>
                          <span className="font-mono text-xs font-bold text-slate-950 break-all sm:text-sm">
                            {hit.cnjNumber}
                          </span>
                          {hit.checkDigitValid && (
                            <Badge variant="success">CNJ Mod-97 OK</Badge>
                          )}
                          <Badge variant="outline">
                            {formatDateBr(hit.filedOrPublishedAt)}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={hit.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Portal
                          </a>
                          <Button
                            size="sm"
                            variant={alreadyImported ? "outline" : "default"}
                            disabled={alreadyImported}
                            onClick={() => void handleImportHit(hit)}
                          >
                            {alreadyImported ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Na Carteira
                              </>
                            ) : (
                              <>
                                <Import className="h-3.5 w-3.5" />
                                Importar Processo
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      <div className="font-semibold text-slate-900">{hit.partiesSummary}</div>
                      <div className="text-slate-600">
                        {hit.courtUnit} · {hit.proceduralClass}
                        {hit.communicationType ? ` · ${hit.communicationType}` : ""}
                      </div>

                      <blockquote className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
                        {hit.excerpt}
                      </blockquote>

                      {hit.lawyers.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          <strong>Advogados vinculados:</strong> {hit.lawyers.slice(0, 4).join(" · ")}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-slate-600">
                  Nenhum processo público retornado pelo DJEN/CNJ para{" "}
                  <strong>{response.query.oabFormatted}</strong> com os filtros aplicados.
                  <br />
                  Processos sob segredo de justiça ou tribunais que ainda não publicam integralmente
                  no DJEN podem ser sincronizados pelo <strong>Agente Local com Token A3</strong> ou
                  consultados nos portais oficiais listados abaixo.
                </div>
              )}

              {/* Processos já existentes na Carteira Local para a UF/Escopo */}
              {matchingLocalProcesses.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-800">
                    Processos já monitorados na sua Carteira ({matchingLocalProcesses.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {matchingLocalProcesses.map((proc) => (
                      <div
                        key={proc.id}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="default">{proc.court}</Badge>
                          <Badge variant="secondary">{proc.system}</Badge>
                          <span className="font-mono font-semibold text-slate-900">
                            {proc.cnjNumber}
                          </span>
                        </div>
                        <div className="font-medium text-slate-800">{proc.partiesSummary}</div>
                        <div className="text-[11px] text-slate-500">{proc.courtUnit}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Matriz de Tribunais Cobertos pela Pesquisa OAB */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-slate-900" />
                Tribunais Cobertos para {response.query.oabFormatted} ({response.coveredCourtsCount})
              </CardTitle>
              <CardDescription>
                Acesso direto em modo somente leitura aos portais oficiais (<code>.jus.br</code>)
                correspondentes à seccional selecionada.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <div className="max-h-80 overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2">Tribunal</th>
                      <th className="px-2.5 py-2">UF</th>
                      <th className="px-2.5 py-2">Sistemas</th>
                      <th className="px-2.5 py-2">Regime de Prazo</th>
                      <th className="px-2.5 py-2">Portal Oficial (Somente Leitura)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {response.coveredCourts.map((court) => (
                      <tr
                        key={`${court.segmentCode}.${court.tribunalCode}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-2.5 py-2">
                          <div className="font-bold text-slate-900">{court.acronym}</div>
                          <div className="text-[11px] text-slate-500">{court.name}</div>
                        </td>
                        <td className="px-2.5 py-2 font-medium">{court.uf}</td>
                        <td className="px-2.5 py-2">
                          <div className="flex flex-wrap gap-1">
                            {court.systems.map((s) => (
                              <Badge key={s} variant="secondary">
                                {s}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-[11px]">
                          {court.defaultCountingRegime === "CPC_BUSINESS_DAYS"
                            ? "CPC (Úteis)"
                            : court.defaultCountingRegime === "CLT_BUSINESS_DAYS"
                              ? "CLT (Úteis)"
                              : "CPP/LEP (Corridos)"}
                        </td>
                        <td className="px-2.5 py-2">
                          <a
                            href={`https://${court.officialDomain}/`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-700 hover:underline"
                          >
                            {court.officialDomain}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
