"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildJusbrasilJurisprudenceUrl,
  buildJusbrasilProcessUrl,
  type ProcessEnrichmentResult,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiAttendanceRecord,
  type ApiDeadlineRecord,
  type ApiDocumentRecord,
  type ApiFinancialRecord,
  type ApiMovementRecord,
  type ApiProcessActivity,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Archive,
  ArrowLeft,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  CloudDownload,
  DollarSign,
  ExternalLink,
  FileText,
  History,
  KeyRound,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Rss,
  Star,
  Tag,
  Wand2,
} from "lucide-react";

interface ProcessDetailViewProps {
  process: ApiProcessRecord;
  activities: ApiProcessActivity[];
  documents: ApiDocumentRecord[];
  attendances: ApiAttendanceRecord[];
  movements: ApiMovementRecord[];
  deadlines: ApiDeadlineRecord[];
  finance: ApiFinancialRecord[];
  onBack: () => void;
  onProcessUpdated: (updated: ApiProcessRecord) => void;
  onActivityCreated: (act: ApiProcessActivity) => void;
  onActivityToggled: (act: ApiProcessActivity) => void;
  onDocumentCreated: (doc: ApiDocumentRecord) => void;
  onAttendanceCreated: (att: ApiAttendanceRecord) => void;
  onFinanceCreated: (fin: ApiFinancialRecord) => void;
  onTranslateExcerpt: (excerpt: string) => void;
  onOpenTokenA3: (process: ApiProcessRecord) => void;
  onProcessEnriched?: (result: {
    process: ApiProcessRecord | null;
    movements: ApiMovementRecord[];
  }) => void;
}

export function ProcessDetailView({
  process,
  activities,
  documents,
  attendances,
  movements,
  deadlines,
  finance,
  onBack,
  onProcessUpdated,
  onActivityCreated,
  onActivityToggled,
  onDocumentCreated,
  onAttendanceCreated,
  onFinanceCreated,
  onTranslateExcerpt,
  onOpenTokenA3,
  onProcessEnriched,
}: ProcessDetailViewProps) {
  const [subTab, setSubTab] = useState<"resumo" | "atividades" | "historico">("resumo");
  const [enriching, setEnriching] = useState(false);
  const [enrichmentMeta, setEnrichmentMeta] = useState<ProcessEnrichmentResult | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const autoEnrichedCnjRef = useRef<string | null>(null);

  const handleSyncPortals = async () => {
    setEnriching(true);
    setEnrichError(null);
    try {
      const res = await jusApi.enrichProcess(process.cnjNumber);
      setEnrichmentMeta(res.enrichment);
      onProcessEnriched?.({ process: res.process, movements: res.movements });
    } catch (err) {
      setEnrichError(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar dados dos portais neste momento."
      );
    } finally {
      setEnriching(false);
    }
  };

  // Sincronização automática em tempo real ao abrir o processo (DataJud CNJ + DJEN + Jusbrasil)
  useEffect(() => {
    if (autoEnrichedCnjRef.current === process.cnjNumber) return;
    autoEnrichedCnjRef.current = process.cnjNumber;
    void handleSyncPortals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [process.cnjNumber]);

  // Card 1: Próximas atividades (inline form igual à Imagem 5!)
  const [actType, setActType] = useState<"TAREFA" | "PRAZO" | "AUDIENCIA">("TAREFA");
  const [actDesc, setActDesc] = useState("");

  // Card 2: Documentos inline
  const [showDocForm, setShowDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState<ApiDocumentRecord["category"]>("CONTRATO");
  const [docFileName, setDocFileName] = useState("");

  // Card 3: Atendimentos inline
  const [showAttForm, setShowAttForm] = useState(false);
  const [attSubject, setAttSubject] = useState("");
  const [attChannel, setAttChannel] = useState<ApiAttendanceRecord["channel"]>("WHATSAPP");

  // Card 4: Honorários inline
  const [showFeeForm, setShowFeeForm] = useState(false);
  const [feeDesc, setFeeDesc] = useState("");
  const [feeAmount, setFeeAmount] = useState("3500");

  const procActivities = useMemo(
    () => activities.filter((a) => a.cnjNumber === process.cnjNumber),
    [activities, process.cnjNumber]
  );
  const procDocs = useMemo(
    () => documents.filter((d) => d.cnjNumber === process.cnjNumber),
    [documents, process.cnjNumber]
  );
  const procAttendances = useMemo(
    () => attendances.filter((a) => a.cnjNumber === process.cnjNumber),
    [attendances, process.cnjNumber]
  );
  const procMovements = useMemo(
    () => movements.filter((m) => m.cnjNumber === process.cnjNumber),
    [movements, process.cnjNumber]
  );
  const procDeadlines = useMemo(
    () => deadlines.filter((d) => d.cnjNumber === process.cnjNumber),
    [deadlines, process.cnjNumber]
  );
  const procFinance = useMemo(
    () => finance.filter((f) => f.cnjNumber === process.cnjNumber && f.direction === "INCOME"),
    [finance, process.cnjNumber]
  );

  const feeSummary = useMemo(() => {
    const faturado = procFinance
      .filter((f) => f.status === "PAID")
      .reduce((acc, f) => acc + f.amountBrl, 0);
    const aFaturar = procFinance
      .filter((f) => f.status === "PENDING")
      .reduce((acc, f) => acc + f.amountBrl, 0);
    return { faturado, aFaturar, total: faturado + aFaturar };
  }, [procFinance]);

  const formatBrl = (v: number | null | undefined) =>
    (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actDesc.trim()) return;
    const created = await jusApi.createActivity({
      cnjNumber: process.cnjNumber,
      type: actType,
      description: actDesc.trim(),
    });
    onActivityCreated(created);
    setActDesc("");
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    const created = await jusApi.createDocument({
      cnjNumber: process.cnjNumber,
      title: docTitle.trim(),
      category: docCategory,
      fileName: docFileName.trim() || `${docTitle.trim().toLowerCase().replace(/\s+/g, "-")}.pdf`,
      sizeKb: 240,
      notes: `Anexado no processo ${process.cnjNumber}`,
    });
    onDocumentCreated(created);
    setDocTitle("");
    setDocFileName("");
    setShowDocForm(false);
  };

  const handleAddAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attSubject.trim()) return;
    const created = await jusApi.createAttendance({
      cnjNumber: process.cnjNumber,
      clientName: process.authorName || process.partiesSummary.split("×")[0].trim(),
      subject: attSubject.trim(),
      channel: attChannel,
      notes: `Registrado no processo ${process.cnjNumber}`,
    });
    onAttendanceCreated(created);
    setAttSubject("");
    setShowAttForm(false);
  };

  const handleAddFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeDesc.trim() || !Number(feeAmount)) return;
    const created = await jusApi.createFinancialEntry({
      cnjNumber: process.cnjNumber,
      clientName: process.authorName || process.partiesSummary.split("×")[0].trim(),
      description: feeDesc.trim(),
      type: "HONORARIO",
      direction: "INCOME",
      amountBrl: Number(feeAmount),
      dueDate: new Date().toISOString().slice(0, 10),
      status: "PENDING",
    });
    onFinanceCreated(created);
    setFeeDesc("");
    setShowFeeForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Processo (Fiel à Imagem 5) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">
            {process.partiesSummary}
          </h2>
          <div className="mt-2 space-y-0.5 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500">Processo</span>
              <span className="text-slate-300">|</span>
              <span className="font-mono font-medium text-slate-900 underline decoration-slate-300 underline-offset-2">
                {process.cnjNumber}
              </span>
              <Badge variant="default">{process.court}</Badge>
              <Badge variant="info">{process.system}</Badge>
            </div>
            <div>
              <span className="text-slate-500">Cliente:</span>{" "}
              <strong className="font-medium text-slate-800">
                {process.mainClientRole === "REU"
                  ? process.defendantName
                  : process.authorName || process.partiesSummary.split("×")[0]}
              </strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Status:</span>
              <span className="font-medium text-slate-800">
                {process.processStatus === "ARCHIVED" ? "Arquivado" : "Ativo 1º/2º Grau"}
              </span>
              <Rss className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div>
              <span className="text-slate-500">Responsável:</span>{" "}
              <span className="text-slate-800">{process.responsibleLawyer}</span>
            </div>
          </div>
        </div>

        {/* Botões de Ação no Topo Direito (Fiel à Imagem 5 + Token A3 & Jusbrasil) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="detail-token-a3-btn"
            onClick={() => onOpenTokenA3(process)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Acessar c/ Token A3 &amp; Baixar Docs
          </button>
          <a
            href={buildJusbrasilProcessUrl(process.cnjNumber)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            Jusbrasil
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={buildJusbrasilJurisprudenceUrl(process.proceduralClass || process.subject)}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
          >
            Jurisprudência
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            data-testid="process-detail-back"
            onClick={onBack}
            title="Voltar à lista de processos"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={async () => {
              const updated = await jusApi.toggleProcessFavorite(process.id);
              onProcessUpdated(updated);
            }}
            title="Favoritar"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <Star
              className={`h-4 w-4 ${
                process.favorite ? "fill-amber-400 text-amber-400" : "text-slate-500"
              }`}
            />
          </button>
          <button
            type="button"
            onClick={async () => {
              const updated = await jusApi.toggleProcessArchive(process.id);
              onProcessUpdated(updated);
            }}
            title={process.processStatus === "ARCHIVED" ? "Reativar processo" : "Arquivar processo"}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <Archive className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSubTab("atividades")}
            title="Nova atividade"
            className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0088e8] text-white hover:bg-[#0077cc] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Sub-abas: Resumo | Atividades | Histórico (Fiel à Imagem 5) */}
      <div className="border-b border-slate-200">
        <div className="flex items-center gap-6 text-sm">
          {(
            [
              { id: "resumo", label: "Resumo" },
              { id: "atividades", label: `Atividades (${procActivities.length + procDeadlines.length})` },
              { id: "historico", label: `Histórico (${procMovements.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`border-b-2 pb-2.5 font-medium transition-colors cursor-pointer ${
                subTab === tab.id
                  ? "border-[#0088e8] text-slate-950"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* CONTEÚDO PRINCIPAL EM 2 COLUNAS (Fiel às Imagens 5 & 6) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* COLUNA ESQUERDA (7 cols) */}
        <div className="space-y-5 lg:col-span-7">
          {(subTab === "resumo" || subTab === "atividades") && subTab === "resumo" && (
            <>
              {/* Card: Dados do Processo */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Briefcase className="h-4 w-4 text-[#0088e8]" />
                    Dados do Processo
                  </div>
                  <button
                    type="button"
                    data-testid="detail-sync-portals-btn"
                    disabled={enriching}
                    onClick={() => void handleSyncPortals()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#0077cc] hover:bg-sky-100 disabled:opacity-60 cursor-pointer"
                  >
                    {enriching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {enriching ? "Sincronizando Portais..." : "Atualizar Dados & Históricos"}
                  </button>
                </div>

                {enrichmentMeta && (
                  <div
                    data-testid="detail-enrichment-status"
                    className="mb-4 space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] text-emerald-950"
                  >
                    <div className="font-semibold">{enrichmentMeta.notice}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {enrichmentMeta.portalStatuses.map((ps) => (
                        <Badge
                          key={ps.portal}
                          variant={ps.status === "LIVE_OK" ? "success" : "secondary"}
                        >
                          {ps.label}:{" "}
                          {ps.status === "LIVE_OK"
                            ? `${ps.recordsCount} reg.`
                            : ps.status === "NEEDS_TOKEN"
                              ? "Link ativo"
                              : "Sem público"}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {enrichError && (
                  <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    {enrichError}
                  </div>
                )}

                <dl className="grid grid-cols-1 gap-y-2.5 text-xs sm:grid-cols-3">
                  <dt className="text-slate-500">Ação</dt>
                  <dd className="sm:col-span-2 font-medium text-slate-900">
                    {process.proceduralClass}
                  </dd>

                  <dt className="text-slate-500">Assunto</dt>
                  <dd className="sm:col-span-2 text-slate-800">
                    {process.subject || "—"}
                  </dd>

                  <dt className="text-slate-500">Número</dt>
                  <dd className="sm:col-span-2 font-mono font-medium text-slate-900">
                    {process.cnjNumber}
                  </dd>

                  <dt className="text-slate-500">Juízo</dt>
                  <dd className="sm:col-span-2 text-slate-800">{process.courtUnit}</dd>

                  <dt className="text-slate-500">Valor da causa</dt>
                  <dd className="sm:col-span-2 text-slate-800">
                    {process.caseValueBrl ? formatBrl(process.caseValueBrl) : "Não informado nos portais públicos"}
                  </dd>

                  <dt className="text-slate-500">Val. condenação</dt>
                  <dd className="sm:col-span-2 text-slate-800">
                    {process.condemnationValueBrl ? formatBrl(process.condemnationValueBrl) : "—"}
                  </dd>

                  <dt className="text-slate-500">Distribuído em</dt>
                  <dd className="sm:col-span-2 text-slate-800">
                    {process.distributedAt ? formatDateBr(process.distributedAt) : "—"}
                  </dd>

                  <dt className="text-slate-500">Última atualização</dt>
                  <dd className="sm:col-span-2 text-slate-800">
                    {formatDateBr(process.lastScannedAt)}
                  </dd>
                </dl>

                {/* Partes & Advogados (Fiel à Imagem 6!) */}
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <dl className="grid grid-cols-1 gap-y-2.5 text-xs sm:grid-cols-3">
                    <dt className="text-slate-500">Réu</dt>
                    <dd className="sm:col-span-2 flex flex-wrap items-center gap-2 text-slate-900">
                      <span className="font-medium">{process.defendantName || "Parte Ré"}</span>
                      {process.mainClientRole === "REU" && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                          CLIENTE PRINCIPAL
                        </span>
                      )}
                    </dd>

                    <dt className="text-slate-500">Advogado Réu</dt>
                    <dd className="sm:col-span-2 text-slate-800">
                      {process.defendantLawyer || "A informar"}
                    </dd>

                    <dt className="text-slate-500">Autor</dt>
                    <dd className="sm:col-span-2 flex flex-wrap items-center gap-2 text-slate-900">
                      <span className="font-medium">{process.authorName || "Parte Autora"}</span>
                      {process.mainClientRole !== "REU" && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                          CLIENTE PRINCIPAL
                        </span>
                      )}
                    </dd>

                    <dt className="text-slate-500">Advogado Autor</dt>
                    <dd className="sm:col-span-2 text-slate-800">
                      {process.authorLawyer || process.responsibleLawyer}
                    </dd>
                  </dl>
                </div>

                {(process.tags?.length ?? 0) > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    {process.tags?.map((t) => (
                      <Badge key={t} variant="secondary">
                        {t}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Card: Últimos históricos (Atualizados em tempo real dos portais oficiais!) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <History className="h-4 w-4 text-[#0088e8]" />
                    Últimos históricos ({procMovements.length})
                  </div>
                  {enriching && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0077cc]">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Coletando DataJud / DJEN...
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  {procMovements.length > 0 ? (
                    procMovements.slice(0, 15).map((mov) => (
                      <div key={mov.id} className="flex items-start gap-3 text-xs">
                        <span className="w-20 shrink-0 font-medium text-slate-500">
                          {formatDateBr(mov.occurredAt)}
                        </span>
                        <CloudDownload className="mt-0.5 h-4 w-4 shrink-0 text-[#0088e8]" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-medium text-slate-900">{mov.title}</div>
                          <p className="text-slate-600 leading-relaxed">{mov.rawContent}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
                            <span className="font-mono">SHA-256: {mov.sha256Hash.slice(0, 14)}…</span>
                            <button
                              type="button"
                              onClick={() => onTranslateExcerpt(mov.rawContent)}
                              className="inline-flex items-center gap-1 font-semibold text-[#0088e8] hover:underline cursor-pointer"
                            >
                              <Wand2 className="h-3 w-3" />
                              Traduzir p/ Cliente
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">
                      Nenhuma movimentação ingerida ainda para este processo.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {subTab === "atividades" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
              <div className="text-sm font-semibold text-slate-900">
                Todas as Atividades &amp; Prazos Fatais deste Processo
              </div>
              {procDeadlines.map((dl) => (
                <div key={dl.id} className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="warning">PRAZO FATAL · {formatDateBr(dl.dueDate)}</Badge>
                    <Badge variant={dl.conferido_por_humano ? "success" : "destructive"}>
                      conferido_por_humano: {String(dl.conferido_por_humano)}
                    </Badge>
                  </div>
                  <div className="font-semibold text-slate-900">{dl.title}</div>
                  <div className="text-slate-700">{dl.suggestedAct}</div>
                </div>
              ))}
              {procActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={act.done}
                      onChange={async () => {
                        const updated = await jusApi.toggleActivity(act.id);
                        onActivityToggled(updated);
                      }}
                      className="accent-[#0088e8]"
                    />
                    <span className={act.done ? "line-through text-slate-400" : "text-slate-900"}>
                      <strong>[{act.type}]</strong> {act.description}
                    </span>
                  </label>
                </div>
              ))}
            </div>
          )}

          {subTab === "historico" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
              <div className="text-sm font-semibold text-slate-900">
                Linha do Tempo Completa &amp; Auditoria SHA-256
              </div>
              {procMovements.map((mov) => (
                <div key={mov.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>{formatDateBr(mov.occurredAt)}</span>
                    <span className="font-mono text-[10px]">{mov.sha256Hash.slice(0, 22)}…</span>
                  </div>
                  <div className="font-semibold text-slate-900">{mov.title}</div>
                  <p className="text-slate-700">{mov.rawContent}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* COLUNA DIREITA — 4 Cards Interativos (Fiel às Imagens 5 & 6!) */}
        <div className="space-y-4 lg:col-span-5">
          {/* Card 1: Próximas atividades */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CalendarCheck2 className="h-4 w-4 text-[#0088e8]" />
                Próximas atividades
              </div>
              <span className="text-[11px] font-semibold uppercase text-slate-500">
                {procActivities.length} item(ns)
              </span>
            </div>

            <form onSubmit={handleAddActivity} className="space-y-2.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Tipo de atividade<span className="text-red-500">*</span>
                </label>
                <select
                  value={actType}
                  onChange={(e) => setActType(e.target.value as "TAREFA" | "PRAZO" | "AUDIENCIA")}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                >
                  <option value="TAREFA">Tarefa</option>
                  <option value="PRAZO">Prazo</option>
                  <option value="AUDIENCIA">Audiência</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Descrição da tarefa<span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  data-testid="detail-activity-input"
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  placeholder="Descrição da tarefa"
                  className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-[#0088e8] focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                data-testid="detail-activity-submit"
                className="h-9 w-full rounded-md bg-[#0088e8] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077cc] cursor-pointer"
              >
                ADICIONAR TAREFA
              </button>
            </form>

            {procActivities.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                {procActivities.slice(0, 4).map((act) => (
                  <label
                    key={act.id}
                    className="flex items-start gap-2 rounded-md p-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={act.done}
                      onChange={async () => {
                        const updated = await jusApi.toggleActivity(act.id);
                        onActivityToggled(updated);
                      }}
                      className="mt-0.5 accent-[#0088e8]"
                    />
                    <span className={act.done ? "line-through text-slate-400" : "text-slate-700"}>
                      <strong>{act.type}:</strong> {act.description}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Card 2: Documentos (Fiel à Imagem 6) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Paperclip className="h-4 w-4 text-[#0088e8]" />
              Documentos
            </div>

            {procDocs.length === 0 ? (
              <p className="text-slate-500">
                Ainda sem documentos neste processo. Aqui você cadastra contratos, recibos e
                comprovantes.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {procDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-1.5 truncate font-medium text-slate-800">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#0088e8]" />
                      {doc.title}
                    </span>
                    <Badge variant="secondary">{doc.category}</Badge>
                  </li>
                ))}
              </ul>
            )}

            {showDocForm ? (
              <form onSubmit={handleAddDocument} className="space-y-2 border-t border-slate-100 pt-2">
                <input
                  type="text"
                  data-testid="detail-doc-input"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Título do documento (ex.: Procuração assinada)"
                  className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-xs"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as ApiDocumentRecord["category"])}
                    className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="CONTRATO">Contrato</option>
                    <option value="PROCURACAO">Procuração</option>
                    <option value="PETICAO">Petição</option>
                    <option value="COMPROVANTE">Comprovante</option>
                    <option value="LAUDO">Laudo</option>
                  </select>
                  <button
                    type="submit"
                    data-testid="detail-doc-submit"
                    className="h-8 rounded-md bg-[#0088e8] text-[11px] font-bold text-white uppercase cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                data-testid="detail-add-doc-btn"
                onClick={() => setShowDocForm(true)}
                className="text-xs font-bold tracking-wide text-[#0088e8] uppercase hover:underline cursor-pointer"
              >
                ADICIONAR DOCUMENTOS ▾
              </button>
            )}
          </div>

          {/* Card 3: Atendimentos (Fiel à Imagem 6) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquare className="h-4 w-4 text-[#0088e8]" />
              Atendimentos
            </div>

            {procAttendances.length === 0 ? (
              <p className="text-slate-500">
                Ainda sem atendimentos neste processo. Aqui você registra conversas e reuniões com o
                cliente.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {procAttendances.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                  >
                    <span className="truncate font-medium text-slate-800">{att.subject}</span>
                    <Badge variant={att.status === "DONE" ? "success" : "secondary"}>
                      {att.channel}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}

            {showAttForm ? (
              <form onSubmit={handleAddAttendance} className="space-y-2 border-t border-slate-100 pt-2">
                <input
                  type="text"
                  data-testid="detail-att-input"
                  value={attSubject}
                  onChange={(e) => setAttSubject(e.target.value)}
                  placeholder="Assunto do atendimento / conversa"
                  className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-xs"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={attChannel}
                    onChange={(e) => setAttChannel(e.target.value as ApiAttendanceRecord["channel"])}
                    className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="VIDEO">Videoconferência</option>
                    <option value="PRESENCIAL">Presencial</option>
                    <option value="TELEFONE">Telefone</option>
                  </select>
                  <button
                    type="submit"
                    data-testid="detail-att-submit"
                    className="h-8 rounded-md bg-[#0088e8] text-[11px] font-bold text-white uppercase cursor-pointer"
                  >
                    Registrar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                data-testid="detail-add-att-btn"
                onClick={() => setShowAttForm(true)}
                className="text-xs font-bold tracking-wide text-[#0088e8] uppercase hover:underline cursor-pointer"
              >
                ADICIONAR ATENDIMENTOS
              </button>
            )}
          </div>

          {/* Card 4: Honorários (Fiel à Imagem 6!) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <DollarSign className="h-4 w-4 text-[#0088e8]" />
                Honorários
              </div>
              <button
                type="button"
                onClick={() => setShowFeeForm((v) => !v)}
                className="text-[11px] font-bold text-[#0088e8] uppercase hover:underline cursor-pointer"
              >
                + Lançar
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Faturado</span>
                <span className="font-semibold text-emerald-700">{formatBrl(feeSummary.faturado)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">A faturar</span>
                <span className="font-semibold text-slate-800">{formatBrl(feeSummary.aFaturar)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                <span className="font-semibold text-slate-800">Total lançado</span>
                <span className="font-bold text-slate-950">{formatBrl(feeSummary.total)}</span>
              </div>
            </div>

            {showFeeForm && (
              <form onSubmit={handleAddFee} className="space-y-2 border-t border-slate-100 pt-2">
                <input
                  type="text"
                  value={feeDesc}
                  onChange={(e) => setFeeDesc(e.target.value)}
                  placeholder="Descrição dos honorários"
                  className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-xs"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={feeAmount}
                    onChange={(e) => setFeeAmount(e.target.value)}
                    placeholder="Valor (R$)"
                    className="h-8 rounded-md border border-slate-300 px-2.5 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-md bg-[#0088e8] text-[11px] font-bold text-white uppercase cursor-pointer"
                  >
                    Lançar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
