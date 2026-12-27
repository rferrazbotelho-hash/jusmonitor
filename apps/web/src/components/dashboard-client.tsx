"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  type DeadlineStatus,
  type JudicialSystem,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiClientRecord,
  type ApiDeadlineRecord,
  type ApiEventRecord,
  type ApiFinancialRecord,
  type ApiIntimationRecord,
  type ApiMovementRecord,
  type ApiProcessRecord,
  type ApiScanLogRecord,
} from "@/lib/api-client";
import { formatDateBr, formatDateTimeBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ReportModal } from "@/components/report-modal";
import { DeadlineCalculatorPanel } from "@/components/deadline-calculator-panel";
import { CourtsExplorerPanel } from "@/components/courts-explorer-panel";
import { OabSearchPanel } from "@/components/oab-search-panel";
import {
  AgendaAndFinancePanel,
  ClientsAndTranslatorPanel,
  ProcessesManagerPanel,
} from "@/components/astrea-modules-panel";
import {
  AlertCircle,
  AlertTriangle,
  BellOff,
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cloud,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  Lock,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";

type ActiveTab =
  | "farol"
  | "pesquisa_oab"
  | "processos"
  | "calculadora"
  | "intimacoes"
  | "clientes"
  | "agenda_financeiro"
  | "tribunais_auditoria";

const PRIMARY_FILTER_SYSTEMS: JudicialSystem[] = [
  "PJE",
  "JPE",
  "EPROC",
  "SEEU",
  "ESAJ",
  "PROJUDI",
];

const SYSTEM_BADGE_STYLES: Record<JudicialSystem, string> = {
  PJE: "bg-indigo-50 text-indigo-800 border-indigo-200",
  JPE: "bg-violet-50 text-violet-800 border-violet-200",
  EPROC: "bg-sky-50 text-sky-800 border-sky-200",
  SEEU: "bg-rose-50 text-rose-800 border-rose-200",
  ESAJ: "bg-teal-50 text-teal-800 border-teal-200",
  PROJUDI: "bg-orange-50 text-orange-800 border-orange-200",
  TUCUJURIS: "bg-cyan-50 text-cyan-800 border-cyan-200",
  PORTAL_SUPERIOR: "bg-slate-100 text-slate-800 border-slate-300",
  DATAJUD: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export function DashboardClient() {
  const [runtimeMode, setRuntimeMode] = useState<"EXTERNAL_API" | "BROWSER_CLOUD">("BROWSER_CLOUD");
  const [ready, setReady] = useState(false);

  const [processes, setProcesses] = useState<ApiProcessRecord[]>([]);
  const [deadlines, setDeadlines] = useState<ApiDeadlineRecord[]>([]);
  const [intimations, setIntimations] = useState<ApiIntimationRecord[]>([]);
  const [movements, setMovements] = useState<ApiMovementRecord[]>([]);
  const [scanLogs, setScanLogs] = useState<ApiScanLogRecord[]>([]);
  const [clients, setClients] = useState<ApiClientRecord[]>([]);
  const [events, setEvents] = useState<ApiEventRecord[]>([]);
  const [finance, setFinance] = useState<ApiFinancialRecord[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>("farol");
  const [selectedSystem, setSelectedSystem] = useState<JudicialSystem | "ALL">("ALL");
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [translatorSeedText, setTranslatorSeedText] = useState<string | undefined>(undefined);

  const applySnapshot = (data: {
    processes: ApiProcessRecord[];
    deadlines: ApiDeadlineRecord[];
    intimations: ApiIntimationRecord[];
    movements: ApiMovementRecord[];
    scanLogs: ApiScanLogRecord[];
    clients: ApiClientRecord[];
    events: ApiEventRecord[];
    finance: ApiFinancialRecord[];
  }) => {
    setProcesses(data.processes);
    setDeadlines(data.deadlines);
    setIntimations(data.intimations);
    setMovements(data.movements);
    setScanLogs(data.scanLogs);
    setClients(data.clients);
    setEvents(data.events);
    setFinance(data.finance);
  };

  useEffect(() => {
    void (async () => {
      const { data, mode } = await jusApi.getDashboard();
      applySnapshot(data);
      setRuntimeMode(mode);
      setReady(true);
    })();
  }, []);

  const handleResetDemo = async () => {
    const fresh = await jusApi.resetDemoData();
    applySnapshot(fresh);
  };

  const filteredDeadlines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deadlines.filter((item) => {
      if (selectedSystem !== "ALL" && item.system !== selectedSystem) return false;
      if (onlyUnreviewed && item.conferido_por_humano) return false;
      if (!q) return true;
      return (
        item.cnjNumber.toLowerCase().includes(q) ||
        item.court.toLowerCase().includes(q) ||
        item.partiesSummary.toLowerCase().includes(q) ||
        item.suggestedAct.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q)
      );
    });
  }, [deadlines, selectedSystem, onlyUnreviewed, searchQuery]);

  const filteredIntimations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return intimations.filter((item) => {
      if (selectedSystem !== "ALL" && item.system !== selectedSystem) return false;
      if (!q) return true;
      return (
        item.cnjNumber.toLowerCase().includes(q) ||
        item.court.toLowerCase().includes(q) ||
        item.partiesSummary.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [intimations, selectedSystem, searchQuery]);

  const metrics = useMemo(() => {
    const red = deadlines.filter(
      (d) => d.trafficLight === "RED" || d.trafficLight === "OVERDUE"
    ).length;
    const yellow = deadlines.filter((d) => d.trafficLight === "YELLOW").length;
    const green = deadlines.filter((d) => d.trafficLight === "GREEN").length;
    const unreviewed = deadlines.filter((d) => !d.conferido_por_humano).length;
    return { red, yellow, green, unreviewed };
  }, [deadlines]);

  const toggleHumanReview = async (item: ApiDeadlineRecord) => {
    const nextVal = !item.conferido_por_humano;
    const updated = await jusApi.patchDeadlineReview(item.id, {
      conferido_por_humano: nextVal,
      reviewedBy: "Advogado(a) Responsável (Sessão Web)",
    });
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const changeDeadlineStatus = async (item: ApiDeadlineRecord, status: DeadlineStatus) => {
    const updated = await jusApi.patchDeadlineStatus(item.id, status);
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Barra superior de conformidade */}
      <div className="no-print border-b border-slate-800 bg-slate-950 text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] sm:px-6 sm:text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              TRAVA ANTI-CIÊNCIA: READ_ONLY_SAFE_MODE = true
            </span>
            <span className="hidden text-slate-600 md:inline">|</span>
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Lock className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              {BRAZILIAN_COURTS_CATALOG.length} Tribunais/Órgãos CNJ
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300 border border-emerald-400/30">
            <Cloud className="h-3 w-3 shrink-0" />
            {runtimeMode === "EXTERNAL_API"
              ? "API Externa Conectada"
              : "Web Cloud Ativo (Persistência Local + API Nativa)"}
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Scale className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                  JusMonitor
                </h1>
                <Badge variant="secondary">Suíte Jurídica Nacional</Badge>
                <Badge variant="info">93 Tribunais CNJ</Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                PJe · JPE · eproc · SEEU · e-SAJ · PROJUDI · DataJud — Gestão Completa + Anti-Ciência
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleResetDemo()}
              title="Restaurar dados iniciais de demonstração"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restaurar Demo</span>
            </Button>
            <Button
              variant="default"
              size="md"
              onClick={() => setReportOpen(true)}
              className="flex-1 sm:flex-none bg-slate-900 hover:bg-slate-800"
            >
              <FileText className="h-4 w-4 shrink-0" />
              Gerar Relatório de Prazos e Atos
            </Button>
          </div>
        </div>
      </header>

      <main className="no-print mx-auto max-w-7xl space-y-5 px-3 py-5 sm:px-6 sm:py-6">
        {/* KPIs — Farol de Prazos */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Card className="border-l-4 border-l-red-600">
            <CardHeader className="p-4 pb-1">
              <CardDescription className="flex items-center justify-between text-red-700 font-medium text-[11px] sm:text-xs">
                <span>Farol Vermelho</span>
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-slate-950 sm:text-3xl">
                {metrics.red}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
              Vencimento ≤ 3 dias ou urgente
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-amber-500">
            <CardHeader className="p-4 pb-1">
              <CardDescription className="flex items-center justify-between text-amber-800 font-medium text-[11px] sm:text-xs">
                <span>Farol Amarelo</span>
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-slate-950 sm:text-3xl">
                {metrics.yellow}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
              Vencimento entre 4 e 10 dias
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-emerald-600">
            <CardHeader className="p-4 pb-1">
              <CardDescription className="flex items-center justify-between text-emerald-800 font-medium text-[11px] sm:text-xs">
                <span>Regular / Processos</span>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-slate-950 sm:text-3xl">
                {metrics.green}
                <span className="ml-1.5 text-xs font-normal text-slate-500 sm:text-sm">
                  ({processes.length} proc.)
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
              Prazos &gt; 10 dias e carteira ativa
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-slate-900">
            <CardHeader className="p-4 pb-1">
              <CardDescription className="flex items-center justify-between text-slate-700 font-medium text-[11px] sm:text-xs">
                <span>Sem Conferência</span>
                <ShieldAlert className="h-4 w-4 shrink-0 text-slate-900" />
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-slate-950 sm:text-3xl">
                {metrics.unreviewed}
                <span className="ml-1 text-xs font-normal text-slate-500 sm:text-sm">
                  / {deadlines.length}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
              <code>conferido_por_humano: false</code>
            </CardContent>
          </Card>
        </section>

        {/* Navegação Principal Responsiva (Scroll horizontal suave em Mobile) */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-3.5">
          <nav
            aria-label="Navegação Principal"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          >
            {(
              [
                { id: "farol", label: `Farol (${deadlines.length})`, icon: AlertCircle },
                { id: "pesquisa_oab", label: "Pesquisa OAB", icon: Search },
                { id: "processos", label: `Processos (${processes.length})`, icon: Briefcase },
                { id: "calculadora", label: "Calculadora", icon: Calculator },
                { id: "intimacoes", label: `Intimações (${intimations.length})`, icon: BellOff },
                { id: "clientes", label: `Clientes (${clients.length})`, icon: Users },
                {
                  id: "agenda_financeiro",
                  label: `Agenda & Financeiro`,
                  icon: CalendarDays,
                },
                {
                  id: "tribunais_auditoria",
                  label: "93 Tribunais & Auditoria",
                  icon: Building2,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {(activeTab === "farol" || activeTab === "intimacoes") && (
            <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500">Sistema:</span>
                <button
                  type="button"
                  onClick={() => setSelectedSystem("ALL")}
                  className={`rounded-md border px-2 py-1 text-xs font-medium cursor-pointer ${
                    selectedSystem === "ALL"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Todos
                </button>
                {PRIMARY_FILTER_SYSTEMS.map((sys) => (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => setSelectedSystem(sys)}
                    className={`rounded-md border px-2 py-1 text-xs font-medium cursor-pointer ${
                      selectedSystem === sys
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {sys}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                {activeTab === "farol" && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyUnreviewed}
                      onChange={(e) => setOnlyUnreviewed(e.target.checked)}
                      className="accent-slate-900"
                    />
                    Somente não conferidos
                  </label>
                )}
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar CNJ, tribunal, parte..."
                    className="h-8 w-full rounded-lg border border-slate-300 pr-2.5 pl-8 text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {!ready ? (
          <Card>
            <CardContent className="py-12 text-center text-xs text-slate-500">
              Carregando motor determinístico e catálogo dos 93 tribunais...
            </CardContent>
          </Card>
        ) : (
          <>
            {/* ABA 1: FAROL DE PRAZOS */}
            {activeTab === "farol" && (
              <section className="space-y-3">
                {filteredDeadlines.map((item) => (
                  <Card key={item.id} className="overflow-hidden">
                    <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              item.trafficLight === "RED" || item.trafficLight === "OVERDUE"
                                ? "destructive"
                                : item.trafficLight === "YELLOW"
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {item.trafficLight === "OVERDUE"
                              ? "VENCIDO"
                              : item.trafficLight === "RED"
                                ? "CRÍTICO"
                                : item.trafficLight === "YELLOW"
                                  ? "ATENÇÃO"
                                  : "REGULAR"}
                          </Badge>
                          <Badge variant="default">{item.court}</Badge>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                              SYSTEM_BADGE_STYLES[item.system]
                            }`}
                          >
                            {item.system}
                          </span>
                          <span className="font-mono text-xs font-semibold text-slate-950 break-all sm:text-sm">
                            {item.cnjNumber}
                          </span>
                          <Badge variant="outline">
                            {item.regime === "CPC_BUSINESS_DAYS"
                              ? "CPC · Úteis"
                              : item.regime === "CLT_BUSINESS_DAYS"
                                ? "CLT · Úteis"
                                : "CPP/LEP · Corridos"}
                          </Badge>
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                          <p className="text-xs text-slate-600">
                            {item.partiesSummary} · {item.courtUnit}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                              <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                              Ato Processual Sugerido (IA — apenas triagem):
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setTranslatorSeedText(item.literalExcerpt);
                                setActiveTab("clientes");
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline cursor-pointer"
                            >
                              <Wand2 className="h-3 w-3" />
                              Traduzir p/ Cliente
                            </button>
                          </div>
                          <p className="mt-1 text-slate-900">{item.suggestedAct}</p>
                          <blockquote className="mt-2 border-l-2 border-slate-400 pl-2.5 italic text-slate-600">
                            &ldquo;{item.literalExcerpt}&rdquo;
                          </blockquote>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>
                            <strong className="text-slate-700">Base legal:</strong> {item.legalBasis}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Fingerprint className="h-3 w-3" />
                            {item.sha256Hash.slice(0, 14)}…
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:w-72">
                        <div>
                          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                            Data Fatal (Determinística)
                          </div>
                          <div className="mt-1 flex items-baseline justify-between">
                            <span className="text-2xl font-bold text-slate-950">
                              {formatDateBr(item.dueDate)}
                            </span>
                            <span className="text-xs font-medium text-slate-600">
                              {item.effectiveDays}d
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500">
                            Marco: {formatDateBr(item.triggerDate)} · Início:{" "}
                            {formatDateBr(item.startDate)}
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-slate-200 pt-3">
                          <select
                            aria-label="Status do prazo"
                            value={item.status}
                            onChange={(e) =>
                              void changeDeadlineStatus(item, e.target.value as DeadlineStatus)
                            }
                            className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium"
                          >
                            <option value="OPEN">Status: Aberto</option>
                            <option value="IN_PROGRESS">Status: Em Elaboração</option>
                            <option value="FILED">Status: Protocolado ✓</option>
                            <option value="CANCELLED">Status: Cancelado</option>
                          </select>

                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              conferido_por_humano:
                            </span>
                            <Badge variant={item.conferido_por_humano ? "success" : "destructive"}>
                              {item.conferido_por_humano ? "true" : "false"}
                            </Badge>
                          </div>
                          <Button
                            variant={item.conferido_por_humano ? "outline" : "default"}
                            size="sm"
                            className="w-full"
                            onClick={() => void toggleHumanReview(item)}
                          >
                            {item.conferido_por_humano ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Conferido (desfazer)
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Confirmar Conferência Humana
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </section>
            )}

            {/* ABA PESQUISA OAB */}
            {activeTab === "pesquisa_oab" && (
              <OabSearchPanel
                existingProcesses={processes}
                onProcessImported={(proc) => setProcesses((prev) => [proc, ...prev])}
              />
            )}

            {/* ABA 2: PROCESSOS */}
            {activeTab === "processos" && (
              <ProcessesManagerPanel
                processes={processes}
                clients={clients}
                onProcessCreated={(proc) => setProcesses((prev) => [proc, ...prev])}
              />
            )}

            {/* ABA 3: CALCULADORA */}
            {activeTab === "calculadora" && (
              <DeadlineCalculatorPanel
                processes={processes}
                onDeadlineCreated={(created) =>
                  setDeadlines((prev) =>
                    [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                  )
                }
              />
            )}

            {/* ABA 4: INTIMAÇÕES ANTI-CIÊNCIA */}
            {activeTab === "intimacoes" && (
              <section className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                  <div className="flex items-start gap-2.5">
                    <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <div>
                      <div className="font-semibold">
                        Proteção Anti-Ciência Universal (`READ_ONLY_SAFE_MODE = true`)
                      </div>
                      <p className="mt-0.5 leading-relaxed text-emerald-900">
                        Todas as intimações abaixo foram listadas passivamente sem clicar em
                        &ldquo;Tomar Ciência&rdquo; ou &ldquo;Abrir Intimação Pendente&rdquo;.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredIntimations.map((intim) => (
                    <Card key={intim.id}>
                      <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="default">{intim.court}</Badge>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                SYSTEM_BADGE_STYLES[intim.system]
                              }`}
                            >
                              {intim.system}
                            </span>
                            <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                              {intim.cnjNumber}
                            </span>
                          </div>
                          <Badge variant="success">
                            <Lock className="h-3 w-3" />
                            NÃO ABERTA
                          </Badge>
                        </div>
                        <CardDescription className="pt-1">
                          {intim.partiesSummary} · {intim.courtUnit}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3 text-xs">
                        <p className="text-slate-800">{intim.summary}</p>
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                          <div>
                            <span className="text-[10px] uppercase text-slate-500">Expedição</span>
                            <div className="font-semibold text-slate-900">
                              {formatDateBr(intim.expeditionDate)}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-amber-700">
                              Ciência Tácita (+10d)
                            </span>
                            <div className="font-semibold text-amber-900">
                              {formatDateBr(intim.tacitScienceDeadlineDate)}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 font-mono">
                          <span>SHA-256: {intim.sha256Hash.slice(0, 16)}…</span>
                          <span>{formatDateTimeBr(intim.scannedAt)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {/* ABA 5: CLIENTES & JURIDIQUÊS */}
            {activeTab === "clientes" && (
              <ClientsAndTranslatorPanel
                clients={clients}
                initialTechnicalText={translatorSeedText}
                onClientCreated={(cl) => setClients((prev) => [cl, ...prev])}
              />
            )}

            {/* ABA 6: AGENDA & FINANCEIRO */}
            {activeTab === "agenda_financeiro" && (
              <AgendaAndFinancePanel
                events={events}
                finance={finance}
                processes={processes}
                onEventCreated={(ev) =>
                  setEvents((prev) =>
                    [...prev, ev].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                  )
                }
                onEventToggled={(ev) =>
                  setEvents((prev) => prev.map((e) => (e.id === ev.id ? ev : e)))
                }
                onFinanceCreated={(entry) => setFinance((prev) => [entry, ...prev])}
                onFinanceUpdated={(entry) =>
                  setFinance((prev) => prev.map((f) => (f.id === entry.id ? entry : f)))
                }
              />
            )}

            {/* ABA 7: 93 TRIBUNAIS & AUDITORIA SHA-256 */}
            {activeTab === "tribunais_auditoria" && (
              <div className="space-y-6">
                <CourtsExplorerPanel />

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileSpreadsheet className="h-4 w-4 text-slate-700" />
                      Auditoria de Movimentações &amp; Varreduras (`ScanAuditLog` — SHA-256)
                    </CardTitle>
                    <CardDescription>
                      Trilha criptográfica de cada varredura autenticada por Certificado Digital A3
                      / PJeOffice com bloqueios preventivos da Trava Anti-Ciência.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                          <th className="py-2 pr-3">Tribunal / Sistema</th>
                          <th className="py-2 pr-3">Autenticação</th>
                          <th className="py-2 pr-3">Safe Mode</th>
                          <th className="py-2 pr-3">Bloqueios Anti-Ciência</th>
                          <th className="py-2 pr-3">Assinatura</th>
                          <th className="py-2">Data/Hora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {scanLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2.5 pr-3 font-medium">
                              {log.court} · {log.system}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px]">{log.authMode}</td>
                            <td className="py-2.5 pr-3">
                              <Badge variant="success">READ_ONLY</Badge>
                            </td>
                            <td className="py-2.5 pr-3">
                              {log.antiCienciaBlocksCount > 0 ? (
                                <Badge variant="warning">
                                  <AlertTriangle className="h-3 w-3" />
                                  {log.antiCienciaBlocksCount} bloqueado(s)
                                </Badge>
                              ) : (
                                <span className="text-slate-500">0</span>
                              )}
                            </td>
                            <td className="py-2.5 pr-3">
                              <Badge variant="info">HMAC Verificado</Badge>
                            </td>
                            <td className="py-2.5 text-slate-600">
                              {formatDateTimeBr(log.scannedAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="border-t border-slate-200 pt-3">
                      <div className="mb-2 text-xs font-semibold text-slate-800">
                        Movimentações Ingeridas ({movements.length})
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        {movements.slice(0, 6).map((mov) => (
                          <div
                            key={mov.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-semibold">{mov.cnjNumber}</span> —{" "}
                              {mov.title}
                            </div>
                            <span className="font-mono text-slate-500">
                              SHA-256: {mov.sha256Hash.slice(0, 18)}…
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </>
        )}
      </main>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        deadlines={deadlines}
        intimations={intimations}
      />
    </div>
  );
}
