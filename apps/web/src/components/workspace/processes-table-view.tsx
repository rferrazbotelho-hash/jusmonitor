"use client";

import { useMemo, useState } from "react";
import {
  buildJusbrasilProcessUrl,
  buildValidCnjNumber,
  parseCnjNumber,
  type BrazilianUf,
  type CountingRegime,
  type JudicialSystem,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiClientRecord,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { OabDiscoveredProcessesPanel } from "@/components/workspace/oab-discovered-processes-panel";
import { triggerFileDownload } from "@/lib/report-export";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  ListFilter,
  Plus,
  Printer,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";

interface ProcessesTableViewProps {
  processes: ApiProcessRecord[];
  clients: ApiClientRecord[];
  oabNumber: string;
  oabUf: BrazilianUf;
  lawyerName: string;
  antiCienciaOn: boolean;
  deepSearchTrigger: number;
  onSelectProcess: (process: ApiProcessRecord) => void;
  onProcessCreated: (process: ApiProcessRecord) => void;
  onProcessUpdated: (process: ApiProcessRecord) => void;
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
  onOpenAutoSearch: () => void;
  onOpenTokenA3: (process: ApiProcessRecord) => void;
  onOpenOabSearch: () => void;
  onOpenReport: () => void;
}

export function ProcessesTableView({
  processes,
  clients,
  oabNumber,
  oabUf,
  lawyerName,
  antiCienciaOn,
  deepSearchTrigger,
  onSelectProcess,
  onProcessCreated,
  onProcessUpdated,
  onImportProcesses,
  onOpenAutoSearch,
  onOpenTokenA3,
  onOpenOabSearch,
  onOpenReport,
}: ProcessesTableViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ARCHIVED" | "ALL">("ACTIVE");
  const [tagFilter, setTagFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showNewModal, setShowNewModal] = useState(false);

  // Novo Processo form state
  const [cnjNumber, setCnjNumber] = useState("");
  const [courtUnit, setCourtUnit] = useState("");
  const [proceduralClass, setProceduralClass] = useState("Ação Trabalhista - Rito Ordinário");
  const [subject, setSubject] = useState("");
  const [partiesSummary, setPartiesSummary] = useState("");
  const [responsibleLawyer, setResponsibleLawyer] = useState("Dra. Camila Duarte");
  const [caseValueBrl, setCaseValueBrl] = useState("");
  const [clientId, setClientId] = useState("");
  const [systemOverride, setSystemOverride] = useState<JudicialSystem | "">("");
  const [regimeOverride, setRegimeOverride] = useState<CountingRegime | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const parsed = useMemo(() => parseCnjNumber(cnjNumber), [cnjNumber]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of processes) {
      for (const t of p.tags ?? []) set.add(t);
    }
    return Array.from(set);
  }, [processes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processes.filter((p) => {
      const st = p.processStatus ?? "ACTIVE";
      if (statusFilter !== "ALL" && st !== statusFilter) return false;
      if (tagFilter !== "ALL" && !(p.tags ?? []).includes(tagFilter)) return false;
      if (!q) return true;
      return (
        p.partiesSummary.toLowerCase().includes(q) ||
        p.cnjNumber.toLowerCase().includes(q) ||
        p.court.toLowerCase().includes(q) ||
        p.courtUnit.toLowerCase().includes(q) ||
        p.proceduralClass.toLowerCase().includes(q)
      );
    });
  }, [processes, search, statusFilter, tagFilter]);

  const fillSampleCnj = (segmentCode: string, tribunalCode: string) => {
    const seq = String(Math.floor(1000000 + Math.random() * 8000000));
    setCnjNumber(
      buildValidCnjNumber({
        sequenceNumber: seq,
        year: 2026,
        segmentCode,
        tribunalCode,
        originUnitCode: "0100",
      })
    );
    setSystemOverride("");
    setRegimeOverride("");
  };

  const handleCreateProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!parsed) {
      setFormError("Informe um número CNJ com 20 dígitos (ex.: 1004821-88.2026.8.26.0100).");
      return;
    }
    setSubmitting(true);
    try {
      const created = await jusApi.createProcess({
        cnjNumber: parsed.formatted,
        system: (systemOverride || parsed.court?.primarySystem || "PJE") as JudicialSystem,
        court: parsed.court?.acronym,
        courtUnit: courtUnit.trim() || "1ª Vara Cível",
        proceduralClass: proceduralClass.trim() || "Procedimento Comum",
        subject: subject.trim() || "Acompanhamento Processual",
        partiesSummary: partiesSummary.trim(),
        countingRegime: (regimeOverride ||
          parsed.court?.defaultCountingRegime ||
          "CPC_BUSINESS_DAYS") as CountingRegime,
        clientId: clientId || undefined,
        responsibleLawyer: responsibleLawyer.trim() || "Dr(a). Responsável",
        caseValueBrl: caseValueBrl ? Number(caseValueBrl) : undefined,
      });
      onProcessCreated(created);
      setCnjNumber("");
      setCourtUnit("");
      setSubject("");
      setPartiesSummary("");
      setCaseValueBrl("");
      setShowNewModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao cadastrar processo.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = ["CNJ", "Tribunal", "Sistema", "Partes", "Acao", "Juizo", "Ultima Mov."].join(",");
    const esc = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const rows = filtered.map((p) =>
      [
        esc(p.cnjNumber),
        esc(p.court),
        esc(p.system),
        esc(p.partiesSummary),
        esc(p.proceduralClass),
        esc(p.courtUnit),
        esc(formatDateBr(p.lastScannedAt)),
      ].join(",")
    );
    triggerFileDownload(
      `\ufeff${[header, ...rows].join("\n")}`,
      "jusmonitor-processos-e-casos.csv",
      "text/csv;charset=utf-8"
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p.id)));
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho estilo Astrea (Imagem 4) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-normal tracking-tight text-slate-900">
          Processos e casos
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-auto-search"
            onClick={onOpenAutoSearch}
            title="Busca automática de processos em todos os sistemas (CNJ, DataJud, Jusbrasil, PJe/eproc/e-SAJ)"
            className="flex h-9 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-emerald-700" />
            <span>Busca automática</span>
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            title="Imprimir / Gerar Relatório A4"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            title="Exportar planilha CSV / Excel"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenOabSearch}
            title="Buscar processos protocolados por OAB / Jusbrasil"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="btn-novo-processo"
            onClick={() => setShowNewModal(true)}
            title="Adicionar novo processo"
            className="flex h-9 items-center gap-1.5 rounded-md bg-[#0088e8] px-3 text-xs font-semibold text-white hover:bg-[#0077cc] shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Novo processo</span>
          </button>
        </div>
      </div>

      {/* Painel obrigatório integrado: TODOS os processos existentes nos 93 tribunais para seleção e importação */}
      <OabDiscoveredProcessesPanel
        oabNumber={oabNumber}
        oabUf={oabUf}
        lawyerName={lawyerName}
        antiCienciaOn={antiCienciaOn}
        deepSearchTrigger={deepSearchTrigger}
        existingCnjNumbers={processes.map((p) => p.cnjNumber)}
        onImportProcesses={onImportProcesses}
        onOpenTokenA3={onOpenTokenA3}
        onOpenAutoSearchModal={onOpenAutoSearch}
      />

      {/* Separador visual claro: Minha Carteira Importada */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-800">
            Minha Carteira Importada ({processes.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Gerencie prazos, documentos, tarefas e históricos dos seus processos ativos
          </span>
        </div>
      </div>

      {/* Barra de Busca + Etiquetas + ATIVOS (Fiel à Imagem 4) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Digite algo para pesquisar (parte, CNJ, tribunal, ação ou vara)"
            className="h-10 w-full rounded-md border border-slate-200 bg-white pr-9 pl-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0088e8] focus:outline-none"
          />
          <Search className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-slate-400" />
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Tag className="pointer-events-none absolute top-3 left-2.5 h-3.5 w-3.5 text-slate-500" />
            <select
              aria-label="Filtrar por etiqueta"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="h-10 rounded-md border border-slate-200 bg-slate-100 pr-3 pl-8 text-xs font-medium text-slate-700"
            >
              <option value="ALL">Etiquetas</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Status dos processos"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ACTIVE" | "ARCHIVED" | "ALL")}
            className="h-10 rounded-md border border-slate-200 bg-slate-100 px-3 text-xs font-semibold tracking-wide text-slate-700 uppercase"
          >
            <option value="ACTIVE">ATIVOS</option>
            <option value="ARCHIVED">ARQUIVADOS</option>
            <option value="ALL">TODOS</option>
          </select>
        </div>
      </div>

      {/* Contador de registros */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <ListFilter className="h-4 w-4 text-slate-400" />
        <span>
          {filtered.length} de {processes.length} processos e casos
        </span>
        {selectedIds.size > 0 && (
          <Badge variant="info">{selectedIds.size} selecionado(s)</Badge>
        )}
      </div>

      {/* Lista Nativa Mobile em Cards (< 768px — enquadramento perfeito no celular, zero rolagem lateral) */}
      <div className="space-y-3 md:hidden" data-testid="mobile-processes-cards">
        {filtered.map((proc) => {
          const linkedClient = clients.find((c) => c.id === proc.clientId);
          return (
            <div
              key={`mob-${proc.id}`}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectProcess(proc)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="text-sm font-bold text-slate-950 leading-snug break-words">
                    {proc.partiesSummary}
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-semibold text-[#0077cc] break-all">
                    {proc.cnjNumber}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Favoritar processo"
                  onClick={async () => {
                    const updated = await jusApi.toggleProcessFavorite(proc.id);
                    onProcessUpdated(updated);
                  }}
                  className="shrink-0 p-1 cursor-pointer"
                >
                  <Star
                    className={`h-4 w-4 ${
                      proc.favorite
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-300"
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <Badge variant="secondary">{proc.court}</Badge>
                <Badge variant="info">{proc.system}</Badge>
                <span className="text-slate-500">
                  Últ. mov: <strong>{formatDateBr(proc.lastScannedAt)}</strong>
                </span>
              </div>

              <div className="text-[11px] text-slate-600">
                <div className="font-medium text-slate-800">{proc.proceduralClass}</div>
                <div className="truncate text-slate-500">
                  {linkedClient?.name || proc.courtUnit}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => onSelectProcess(proc)}
                  className="flex h-9 items-center justify-center rounded-lg bg-[#0088e8] px-2 text-[11px] font-semibold text-white hover:bg-[#0077cc] cursor-pointer"
                >
                  Abrir
                </button>
                <button
                  type="button"
                  data-testid="row-token-a3-btn"
                  onClick={() => onOpenTokenA3(proc)}
                  className="flex h-9 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 text-[11px] font-semibold text-amber-900 cursor-pointer"
                >
                  <KeyRound className="h-3 w-3 shrink-0" />
                  Token A3
                </button>
                <a
                  href={buildJusbrasilProcessUrl(proc.cnjNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-900"
                >
                  Jusbrasil
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white py-10 px-4 text-center text-xs text-slate-500">
            Nenhum processo encontrado para os filtros aplicados.
          </div>
        )}
      </div>

      {/* Tabela Principal (Desktop e Tablet >= 768px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs md:block">
        <table className="w-full min-w-[740px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="w-24 py-3 pl-4 pr-2">
                <input
                  type="checkbox"
                  aria-label="Selecionar todos"
                  checked={filtered.length > 0 && selectedIds.size === filtered.length}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-slate-300 accent-[#0088e8]"
                />
              </th>
              <th className="py-3 pr-4">TÍTULO</th>
              <th className="py-3 pr-4">CLIENTE / PASTA</th>
              <th className="py-3 pr-4">AÇÃO / FORO</th>
              <th className="py-3 pr-4">ÚLT. MOV</th>
              <th className="py-3 pr-4 text-right">PORTAL A3 / JUSBRASIL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((proc) => {
              const linkedClient = clients.find((c) => c.id === proc.clientId);
              return (
                <tr
                  key={proc.id}
                  data-testid={`process-row-${proc.id}`}
                  className="group hover:bg-sky-50/40 transition-colors"
                >
                  <td className="py-4 pl-4 pr-2 align-top">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(proc.id)}
                        onChange={() => toggleRowSelect(proc.id)}
                        className="h-4 w-4 rounded border-slate-300 accent-[#0088e8]"
                      />
                      <button
                        type="button"
                        aria-label="Favoritar processo"
                        onClick={async () => {
                          const updated = await jusApi.toggleProcessFavorite(proc.id);
                          onProcessUpdated(updated);
                        }}
                        className="cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            proc.favorite
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300 hover:text-amber-400"
                          }`}
                        />
                      </button>
                      <span
                        title="Monitoramento ativo em modo somente leitura (Anti-Ciência)"
                        className="text-emerald-600"
                      >
                        <Rss className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </td>

                  <td className="py-4 pr-4 align-top">
                    <button
                      type="button"
                      onClick={() => onSelectProcess(proc)}
                      className="text-left cursor-pointer group/title"
                    >
                      <div className="font-semibold text-slate-900 group-hover/title:text-[#0088e8]">
                        {proc.partiesSummary}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span>
                          {proc.processStatus === "ARCHIVED"
                            ? "Processo arquivado"
                            : "Processo ativo"}
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="font-mono text-slate-600 underline decoration-slate-300 underline-offset-2 group-hover/title:text-[#0088e8]">
                          {proc.cnjNumber}
                        </span>
                        <Badge variant="secondary">{proc.court}</Badge>
                        <Badge variant="info">{proc.system}</Badge>
                      </div>
                    </button>
                  </td>

                  <td className="py-4 pr-4 align-top text-slate-700">
                    <div className="font-medium">
                      {linkedClient?.name || proc.authorName || proc.partiesSummary.split("×")[0]}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {proc.responsibleLawyer}
                    </div>
                  </td>

                  <td className="py-4 pr-4 align-top">
                    <div className="font-medium text-slate-800">{proc.proceduralClass}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{proc.courtUnit}</div>
                  </td>

                  <td className="py-4 pr-4 align-top whitespace-nowrap font-medium text-slate-700">
                    {formatDateBr(proc.lastScannedAt)}
                  </td>

                  <td className="py-4 pr-4 align-top text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        data-testid="row-token-a3-btn"
                        onClick={() => onOpenTokenA3(proc)}
                        title="Acessar processo via site oficial com Token A3 e baixar documentos"
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        <KeyRound className="h-3 w-3" />
                        Token A3
                      </button>
                      <a
                        href={buildJusbrasilProcessUrl(proc.cnjNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir processo diretamente no Jusbrasil"
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Jusbrasil
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  Nenhum processo encontrado para os filtros aplicados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Cadastro de Novo Processo (Auto-detecção CNJ dos 93 tribunais) */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Novo processo"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Adicionar Novo Processo (93 Tribunais CNJ)
                </h3>
                <p className="text-xs text-slate-500">
                  Validação automática Módulo 97 + detecção de Tribunal e Sistema
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProcess} className="space-y-3 text-xs">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold text-slate-700">Número CNJ (20 dígitos) *</label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => fillSampleCnj("8", "26")}
                      className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium hover:bg-slate-200 cursor-pointer"
                    >
                      Ex. TJSP
                    </button>
                    <button
                      type="button"
                      onClick={() => fillSampleCnj("5", "03")}
                      className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium hover:bg-slate-200 cursor-pointer"
                    >
                      Ex. TRT3
                    </button>
                    <button
                      type="button"
                      onClick={() => fillSampleCnj("4", "06")}
                      className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium hover:bg-slate-200 cursor-pointer"
                    >
                      Ex. TRF6
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={cnjNumber}
                  onChange={(e) => setCnjNumber(e.target.value)}
                  placeholder="NNNNNNN-DD.AAAA.J.TR.OOOO"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                  required
                />
                {parsed && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1.5 text-[11px]">
                    <Badge variant="default">{parsed.court?.acronym ?? "CNJ"}</Badge>
                    <span className="text-slate-700">{parsed.court?.name}</span>
                    <Badge variant={parsed.checkDigitValid ? "success" : "destructive"}>
                      {parsed.checkDigitValid ? "DV OK" : `DV esperado: ${parsed.expectedCheckDigit}`}
                    </Badge>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Sistema</label>
                  <select
                    value={systemOverride || parsed?.court?.primarySystem || "PJE"}
                    onChange={(e) => setSystemOverride(e.target.value as JudicialSystem)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    {(parsed?.court?.systems ?? ["PJE", "EPROC", "JPE", "SEEU", "ESAJ", "PROJUDI"]).map(
                      (s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      )
                    )}
                    <option value="SEEU">SEEU</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Regime de Prazos</label>
                  <select
                    value={regimeOverride || parsed?.court?.defaultCountingRegime || "CPC_BUSINESS_DAYS"}
                    onChange={(e) => setRegimeOverride(e.target.value as CountingRegime)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="CPC_BUSINESS_DAYS">CPC (Dias Úteis)</option>
                    <option value="CLT_BUSINESS_DAYS">CLT (Dias Úteis)</option>
                    <option value="CPP_CALENDAR_DAYS">CPP / SEEU (Corridos)</option>
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={partiesSummary}
                onChange={(e) => setPartiesSummary(e.target.value)}
                placeholder="Partes (ex.: Empresa Alpha Ltda. × Banco Beta S.A.) *"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                required
              />
              <input
                type="text"
                value={courtUnit}
                onChange={(e) => setCourtUnit(e.target.value)}
                placeholder="Juízo / Vara / Câmara (ex.: 8ª Vara Cível Central SP) *"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                required
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={proceduralClass}
                  onChange={(e) => setProceduralClass(e.target.value)}
                  placeholder="Ação / Classe Processual"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={caseValueBrl}
                  onChange={(e) => setCaseValueBrl(e.target.value)}
                  placeholder="Valor da causa (R$)"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="">Vincular Cliente (opcional)</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={responsibleLawyer}
                  onChange={(e) => setResponsibleLawyer(e.target.value)}
                  placeholder="Responsável"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowNewModal(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  {submitting ? "Salvando..." : "Salvar Processo Monitorado"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
