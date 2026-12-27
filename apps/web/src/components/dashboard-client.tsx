"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  type DeadlineStatus,
  type JudicialSystem,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiAttendanceRecord,
  type ApiClientRecord,
  type ApiDeadlineRecord,
  type ApiDocumentRecord,
  type ApiEventRecord,
  type ApiFinancialRecord,
  type ApiIntimationRecord,
  type ApiMovementRecord,
  type ApiProcessActivity,
  type ApiProcessRecord,
  type ApiScanLogRecord,
  type WorkspaceProfile,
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
} from "@/components/astrea-modules-panel";
import { OnboardingWizard } from "@/components/workspace/onboarding-wizard";
import { ProcessesTableView } from "@/components/workspace/processes-table-view";
import { ProcessDetailView } from "@/components/workspace/process-detail-view";
import {
  AlertasPanel,
  AtendimentosPanel,
  DocumentosPanel,
  IndicadoresPanel,
} from "@/components/workspace/extra-modules";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftToLine,
  ArrowRightFromLine,
  BarChart3,
  Bell,
  BellOff,
  Building2,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FolderOpen,
  Handshake,
  LayoutDashboard,
  Lock,
  Menu,
  Newspaper,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
} from "lucide-react";

type NavSection =
  | "inicio"
  | "agenda"
  | "contatos"
  | "atendimentos"
  | "processos"
  | "publicacoes"
  | "financeiro"
  | "documentos"
  | "indicadores"
  | "alertas"
  | "tribunais";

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
  const [ready, setReady] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const [profile, setProfile] = useState<WorkspaceProfile>({
    lawyerName: "Dr(a). Responsável",
    email: "advocacia@escritorio.com.br",
    oabNumber: "148359",
    oabUf: "MG",
    oabType: "ADVOGADO",
    goals: ["Organizar processos e prazos"],
    teamEmails: [],
    onboardingCompleted: true,
  });

  const [processes, setProcesses] = useState<ApiProcessRecord[]>([]);
  const [activities, setActivities] = useState<ApiProcessActivity[]>([]);
  const [attendances, setAttendances] = useState<ApiAttendanceRecord[]>([]);
  const [documents, setDocuments] = useState<ApiDocumentRecord[]>([]);
  const [deadlines, setDeadlines] = useState<ApiDeadlineRecord[]>([]);
  const [intimations, setIntimations] = useState<ApiIntimationRecord[]>([]);
  const [movements, setMovements] = useState<ApiMovementRecord[]>([]);
  const [scanLogs, setScanLogs] = useState<ApiScanLogRecord[]>([]);
  const [clients, setClients] = useState<ApiClientRecord[]>([]);
  const [events, setEvents] = useState<ApiEventRecord[]>([]);
  const [finance, setFinance] = useState<ApiFinancialRecord[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>("inicio");
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [agendaSubTab, setAgendaSubTab] = useState<"compromissos" | "calculadora">("compromissos");
  const [pubSubTab, setPubSubTab] = useState<"oab" | "intimacoes">("oab");

  const [globalSearch, setGlobalSearch] = useState("");
  const [selectedSystem, setSelectedSystem] = useState<JudicialSystem | "ALL">("ALL");
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [translatorSeedText, setTranslatorSeedText] = useState<string | undefined>(undefined);

  const applySnapshot = (data: {
    profile: WorkspaceProfile;
    processes: ApiProcessRecord[];
    activities: ApiProcessActivity[];
    attendances: ApiAttendanceRecord[];
    documents: ApiDocumentRecord[];
    deadlines: ApiDeadlineRecord[];
    intimations: ApiIntimationRecord[];
    movements: ApiMovementRecord[];
    scanLogs: ApiScanLogRecord[];
    clients: ApiClientRecord[];
    events: ApiEventRecord[];
    finance: ApiFinancialRecord[];
  }) => {
    setProfile(data.profile);
    setProcesses(data.processes);
    setActivities(data.activities);
    setAttendances(data.attendances);
    setDocuments(data.documents);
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
      const { data } = await jusApi.getDashboard();
      applySnapshot(data);
      setReady(true);
    })();
  }, []);

  const selectedProcess = useMemo(
    () => processes.find((p) => p.id === selectedProcessId) ?? null,
    [processes, selectedProcessId]
  );

  // Busca global instantânea no topo (Processos, Contatos e Prazos)
  const globalMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return null;
    return {
      processes: processes
        .filter(
          (p) =>
            p.partiesSummary.toLowerCase().includes(q) ||
            p.cnjNumber.toLowerCase().includes(q) ||
            p.court.toLowerCase().includes(q)
        )
        .slice(0, 4),
      clients: clients
        .filter((c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
        .slice(0, 3),
      deadlines: deadlines
        .filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.cnjNumber.toLowerCase().includes(q) ||
            d.suggestedAct.toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [globalSearch, processes, clients, deadlines]);

  const filteredDeadlines = useMemo(() => {
    return deadlines.filter((item) => {
      if (selectedSystem !== "ALL" && item.system !== selectedSystem) return false;
      if (onlyUnreviewed && item.conferido_por_humano) return false;
      return true;
    });
  }, [deadlines, selectedSystem, onlyUnreviewed]);

  const metrics = useMemo(() => {
    const red = deadlines.filter(
      (d) => d.trafficLight === "RED" || d.trafficLight === "OVERDUE"
    ).length;
    const yellow = deadlines.filter((d) => d.trafficLight === "YELLOW").length;
    const green = deadlines.filter((d) => d.trafficLight === "GREEN").length;
    const unreviewed = deadlines.filter((d) => !d.conferido_por_humano).length;
    return { red, yellow, green, unreviewed };
  }, [deadlines]);

  const navigateTo = (section: NavSection) => {
    setActiveNav(section);
    if (section !== "processos") {
      setSelectedProcessId(null);
    }
    setMobileMenuOpen(false);
  };

  const toggleHumanReview = async (item: ApiDeadlineRecord) => {
    const nextVal = !item.conferido_por_humano;
    const updated = await jusApi.patchDeadlineReview(item.id, {
      conferido_por_humano: nextVal,
      reviewedBy: `${profile.lawyerName} (OAB/${profile.oabUf} ${profile.oabNumber})`,
    });
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const changeDeadlineStatus = async (item: ApiDeadlineRecord, status: DeadlineStatus) => {
    const updated = await jusApi.patchDeadlineStatus(item.id, status);
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleResetDemo = async () => {
    const fresh = await jusApi.resetDemoData();
    applySnapshot(fresh);
    setSelectedProcessId(null);
  };

  const NAV_ITEMS: ReadonlyArray<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "inicio", label: "Página inicial", icon: LayoutDashboard },
    { id: "agenda", label: "Agenda & Prazos", icon: CalendarDays, badge: events.filter((e) => !e.completed).length },
    { id: "contatos", label: "Contatos", icon: Users },
    { id: "atendimentos", label: "Atendimentos", icon: Handshake },
    { id: "processos", label: "Processos e casos", icon: FolderOpen, badge: processes.length },
    { id: "publicacoes", label: "Publicações & OAB", icon: Newspaper, badge: intimations.length },
    { id: "financeiro", label: "Financeiro", icon: DollarSign },
    { id: "documentos", label: "Documentos", icon: Paperclip },
    { id: "indicadores", label: "Indicadores", icon: BarChart3 },
    { id: "alertas", label: "Alertas", icon: Bell, badge: metrics.unreviewed },
    { id: "tribunais", label: "93 Tribunais & SHA-256", icon: Building2 },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#f5f7fa] text-slate-900">
      {/* TOP BAR (Estilo Astrea — limpa, branca, com busca global e ações rápidas) */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-5">
        {/* Esquerda: Menu Mobile + Logo */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Abrir menu lateral"
            data-testid="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => navigateTo("inicio")}
            className="flex items-center gap-2 cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0088e8] text-white font-bold text-xs shadow-2xs">
              JM
            </div>
            <span className="text-lg font-light tracking-tight text-slate-700">
              jus<strong className="font-semibold text-slate-900">monitor</strong>
            </span>
          </button>
        </div>

        {/* Centro: Busca Global (Fiel às Imagens 3-6) */}
        <div className="relative hidden max-w-md flex-1 sm:block">
          <input
            type="text"
            data-testid="global-omnisearch"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Pesquisar contato, processo ou tarefa"
            className="h-9 w-full rounded-md border border-slate-200 bg-[#f8fafc] pr-9 pl-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0088e8] focus:bg-white focus:outline-none"
          />
          <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />

          {globalMatches && (
            <div className="absolute top-11 left-0 z-40 w-full rounded-xl border border-slate-200 bg-white p-2 shadow-lg text-xs">
              {globalMatches.processes.length === 0 &&
              globalMatches.clients.length === 0 &&
              globalMatches.deadlines.length === 0 ? (
                <div className="p-3 text-center text-slate-500">Nenhum resultado encontrado.</div>
              ) : (
                <div className="space-y-2">
                  {globalMatches.processes.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">
                        Processos
                      </div>
                      {globalMatches.processes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedProcessId(p.id);
                            setActiveNav("processos");
                            setGlobalSearch("");
                          }}
                          className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-sky-50 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900">{p.partiesSummary}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {p.court} · {p.cnjNumber}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {globalMatches.clients.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">
                        Contatos
                      </div>
                      {globalMatches.clients.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            navigateTo("contatos");
                            setGlobalSearch("");
                          }}
                          className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-sky-50 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900">{c.name}</div>
                          <div className="text-[10px] text-slate-500">{c.phone}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Direita: Ações Rápidas (IA, +, Anti-Ciência, Relatório A4, Onboarding/Perfil) */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => navigateTo("contatos")}
            title="IA — Tradutor de Juridiquês"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedProcessId(null);
              navigateTo("processos");
            }}
            title="Novo processo"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>

          <span
            title="Trava Anti-Ciência ATIVA (READ_ONLY_SAFE_MODE = true)"
            className="hidden items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 lg:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Anti-Ciência ON
          </span>

          <button
            type="button"
            data-testid="topbar-report-btn"
            onClick={() => setReportOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Relatório A4</span>
          </button>

          <button
            type="button"
            data-testid="topbar-onboarding-btn"
            onClick={() => setOnboardingOpen(true)}
            title="Configurar conta e OAB (Assistente 5 passos)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden md:inline">
              OAB/{profile.oabUf} {profile.oabNumber}
            </span>
          </button>
        </div>
      </header>

      {/* CORPO COM SIDEBAR ESQUERDA COLAPSÁVEL (Fiel às Imagens 3-6) */}
      <div className="no-print flex min-h-[calc(100vh-3.5rem)]">
        {/* Overlay Mobile */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/40 md:hidden"
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed top-14 bottom-0 left-0 z-40 flex flex-col justify-between border-r border-slate-200 bg-white transition-all duration-200 md:sticky md:h-[calc(100vh-3.5rem)] ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          } ${sidebarCollapsed ? "w-16" : "w-56"}`}
        >
          <nav aria-label="Menu Lateral" className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  onClick={() => navigateTo(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#e8f4fe] text-[#0077cc] font-semibold"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-[#0088e8]" : "text-slate-500"
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        item.id === "alertas"
                          ? "bg-red-100 text-red-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Rodapé da Sidebar (Minimizar menu + Restaurar demo) */}
          <div className="border-t border-slate-200 p-2 space-y-1">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => void handleResetDemo()}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar dados demo
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="hidden w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 md:flex cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ArrowRightFromLine className="h-4 w-4 mx-auto" />
              ) : (
                <>
                  <ArrowLeftToLine className="h-4 w-4" />
                  <span>Minimizar menu</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* ÁREA PRINCIPAL */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {!ready ? (
              <Card>
                <CardContent className="py-14 text-center text-xs text-slate-500">
                  Carregando workspace jurídico e os {BRAZILIAN_COURTS_CATALOG.length} tribunais CNJ...
                </CardContent>
              </Card>
            ) : (
              <>
                {/* 1. PÁGINA INICIAL (Farol de Prazos + KPIs + Atalhos) */}
                {activeNav === "inicio" && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h1 className="text-2xl font-normal tracking-tight text-slate-900">
                          Página inicial
                        </h1>
                        <p className="text-xs text-slate-500">
                          {profile.lawyerName} · OAB/{profile.oabUf} {profile.oabNumber} ·{" "}
                          {BRAZILIAN_COURTS_CATALOG.length} tribunais CNJ em modo somente leitura
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPubSubTab("oab");
                            navigateTo("publicacoes");
                          }}
                        >
                          <Search className="h-3.5 w-3.5" />
                          Pesquisar por OAB
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setReportOpen(true)}
                          className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Gerar Relatório de Prazos e Atos
                        </Button>
                      </div>
                    </div>

                    {/* KPIs Farol */}
                    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      <Card className="border-l-4 border-l-red-600">
                        <CardHeader className="p-4 pb-1">
                          <CardDescription className="flex items-center justify-between text-red-700 font-medium text-xs">
                            Farol Vermelho
                            <AlertCircle className="h-4 w-4 text-red-600" />
                          </CardDescription>
                          <CardTitle className="text-2xl font-bold">{metrics.red}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
                          Vencimento ≤ 3 dias
                        </CardContent>
                      </Card>

                      <Card className="border-l-4 border-l-amber-500">
                        <CardHeader className="p-4 pb-1">
                          <CardDescription className="flex items-center justify-between text-amber-800 font-medium text-xs">
                            Farol Amarelo
                            <Clock className="h-4 w-4 text-amber-600" />
                          </CardDescription>
                          <CardTitle className="text-2xl font-bold">{metrics.yellow}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
                          Janela de 4 a 10 dias
                        </CardContent>
                      </Card>

                      <Card className="border-l-4 border-l-emerald-600">
                        <CardHeader className="p-4 pb-1">
                          <CardDescription className="flex items-center justify-between text-emerald-800 font-medium text-xs">
                            Processos Ativos
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          </CardDescription>
                          <CardTitle className="text-2xl font-bold">{processes.length}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
                          {metrics.green} prazo(s) regular(es)
                        </CardContent>
                      </Card>

                      <Card className="border-l-4 border-l-[#0088e8]">
                        <CardHeader className="p-4 pb-1">
                          <CardDescription className="flex items-center justify-between text-slate-700 font-medium text-xs">
                            Sem Conferência
                            <ShieldAlert className="h-4 w-4 text-[#0088e8]" />
                          </CardDescription>
                          <CardTitle className="text-2xl font-bold">
                            {metrics.unreviewed}
                            <span className="ml-1 text-xs font-normal text-slate-400">
                              / {deadlines.length}
                            </span>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
                          <code>conferido_por_humano: false</code>
                        </CardContent>
                      </Card>
                    </section>

                    {/* Filtros do Farol */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-xs font-medium text-slate-500">Sistema:</span>
                        <button
                          type="button"
                          onClick={() => setSelectedSystem("ALL")}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            selectedSystem === "ALL"
                              ? "border-[#0088e8] bg-[#0088e8] text-white"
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
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                              selectedSystem === sys
                                ? "border-[#0088e8] bg-[#0088e8] text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {sys}
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={onlyUnreviewed}
                          onChange={(e) => setOnlyUnreviewed(e.target.checked)}
                          className="accent-[#0088e8]"
                        />
                        Somente pendentes de conferência humana
                      </label>
                    </div>

                    {/* Lista de Prazos do Farol */}
                    <div className="space-y-3">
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
                                <button
                                  type="button"
                                  onClick={() => {
                                    const match = processes.find(
                                      (p) => p.cnjNumber === item.cnjNumber
                                    );
                                    if (match) {
                                      setSelectedProcessId(match.id);
                                      setActiveNav("processos");
                                    }
                                  }}
                                  className="font-mono text-xs font-semibold text-[#0077cc] hover:underline break-all cursor-pointer sm:text-sm"
                                >
                                  {item.cnjNumber}
                                </button>
                              </div>

                              <div>
                                <h3 className="text-sm font-semibold text-slate-900">
                                  {item.title}
                                </h3>
                                <p className="text-xs text-slate-600">
                                  {item.partiesSummary} · {item.courtUnit}
                                </p>
                              </div>

                              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                                    Ato Processual Sugerido (IA — apenas triagem):
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTranslatorSeedText(item.literalExcerpt);
                                      navigateTo("contatos");
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0088e8] hover:underline cursor-pointer"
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
                                  <strong className="text-slate-700">Base legal:</strong>{" "}
                                  {item.legalBasis}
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
                                    void changeDeadlineStatus(
                                      item,
                                      e.target.value as DeadlineStatus
                                    )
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
                                  <Badge
                                    variant={item.conferido_por_humano ? "success" : "destructive"}
                                  >
                                    {item.conferido_por_humano ? "true" : "false"}
                                  </Badge>
                                </div>
                                <Button
                                  variant={item.conferido_por_humano ? "outline" : "default"}
                                  size="sm"
                                  className={`w-full ${
                                    !item.conferido_por_humano
                                      ? "bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                                      : ""
                                  }`}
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
                    </div>
                  </div>
                )}

                {/* 2. AGENDA & CALCULADORA DETERMINÍSTICA */}
                {activeNav === "agenda" && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                        Agenda &amp; Prazos
                      </h2>
                      <div className="inline-flex rounded-lg bg-slate-200/70 p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setAgendaSubTab("compromissos")}
                          className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                            agendaSubTab === "compromissos"
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-600"
                          }`}
                        >
                          Audiências &amp; Compromissos
                        </button>
                        <button
                          type="button"
                          data-testid="subtab-calculadora"
                          onClick={() => setAgendaSubTab("calculadora")}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                            agendaSubTab === "calculadora"
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-600"
                          }`}
                        >
                          <Calculator className="h-3.5 w-3.5" />
                          Calculadora Determinística
                        </button>
                      </div>
                    </div>

                    {agendaSubTab === "compromissos" ? (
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
                    ) : (
                      <DeadlineCalculatorPanel
                        processes={processes}
                        onDeadlineCreated={(created) =>
                          setDeadlines((prev) =>
                            [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                          )
                        }
                      />
                    )}
                  </div>
                )}

                {/* 3. CONTATOS & TRADUTOR DE JURIDIQUÊS */}
                {activeNav === "contatos" && (
                  <div className="space-y-4">
                    <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                      Contatos &amp; Comunicação com Cliente
                    </h2>
                    <ClientsAndTranslatorPanel
                      clients={clients}
                      initialTechnicalText={translatorSeedText}
                      onClientCreated={(cl) => setClients((prev) => [cl, ...prev])}
                    />
                  </div>
                )}

                {/* 4. ATENDIMENTOS */}
                {activeNav === "atendimentos" && (
                  <AtendimentosPanel
                    attendances={attendances}
                    processes={processes}
                    onCreated={(att) => setAttendances((prev) => [att, ...prev])}
                    onToggled={(att) =>
                      setAttendances((prev) => prev.map((a) => (a.id === att.id ? att : a)))
                    }
                  />
                )}

                {/* 5. PROCESSOS E CASOS (TABELA + TELA DE DETALHE COMPLETA!) */}
                {activeNav === "processos" &&
                  (selectedProcess ? (
                    <ProcessDetailView
                      process={selectedProcess}
                      activities={activities}
                      documents={documents}
                      attendances={attendances}
                      movements={movements}
                      deadlines={deadlines}
                      finance={finance}
                      onBack={() => setSelectedProcessId(null)}
                      onProcessUpdated={(updated) =>
                        setProcesses((prev) =>
                          prev.map((p) => (p.id === updated.id ? updated : p))
                        )
                      }
                      onActivityCreated={(act) => setActivities((prev) => [act, ...prev])}
                      onActivityToggled={(act) =>
                        setActivities((prev) => prev.map((a) => (a.id === act.id ? act : a)))
                      }
                      onDocumentCreated={(doc) => setDocuments((prev) => [doc, ...prev])}
                      onAttendanceCreated={(att) => setAttendances((prev) => [att, ...prev])}
                      onFinanceCreated={(fin) => setFinance((prev) => [fin, ...prev])}
                      onTranslateExcerpt={(excerpt) => {
                        setTranslatorSeedText(excerpt);
                        navigateTo("contatos");
                      }}
                    />
                  ) : (
                    <ProcessesTableView
                      processes={processes}
                      clients={clients}
                      onSelectProcess={(proc) => setSelectedProcessId(proc.id)}
                      onProcessCreated={(proc) => setProcesses((prev) => [proc, ...prev])}
                      onProcessUpdated={(updated) =>
                        setProcesses((prev) =>
                          prev.map((p) => (p.id === updated.id ? updated : p))
                        )
                      }
                      onOpenOabSearch={() => {
                        setPubSubTab("oab");
                        navigateTo("publicacoes");
                      }}
                      onOpenReport={() => setReportOpen(true)}
                    />
                  ))}

                {/* 6. PUBLICAÇÕES & PESQUISA OAB (100% LIBERADO — SEM PAYWALL!) */}
                {activeNav === "publicacoes" && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                          Publicações &amp; Pesquisa OAB
                        </h2>
                        <p className="text-xs text-slate-500">
                          Busca nacional por OAB + 27 Estados (DJEN/CNJ) e Fila de Intimações em
                          modo Anti-Ciência — 100% liberado.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg bg-slate-200/70 p-1 text-xs">
                        <button
                          type="button"
                          data-testid="pub-subtab-oab"
                          onClick={() => setPubSubTab("oab")}
                          className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                            pubSubTab === "oab"
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-600"
                          }`}
                        >
                          Pesquisa por OAB (27 UFs)
                        </button>
                        <button
                          type="button"
                          data-testid="pub-subtab-intimacoes"
                          onClick={() => setPubSubTab("intimacoes")}
                          className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                            pubSubTab === "intimacoes"
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-600"
                          }`}
                        >
                          Fila de Intimações ({intimations.length})
                        </button>
                      </div>
                    </div>

                    {pubSubTab === "oab" ? (
                      <OabSearchPanel
                        existingProcesses={processes}
                        onProcessImported={(proc) => setProcesses((prev) => [proc, ...prev])}
                      />
                    ) : (
                      <section className="space-y-4">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                          <div className="flex items-start gap-2.5">
                            <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                            <div>
                              <div className="font-semibold">
                                Proteção Anti-Ciência Universal (`READ_ONLY_SAFE_MODE = true`)
                              </div>
                              <p className="mt-0.5 leading-relaxed text-emerald-900">
                                Nenhuma das intimações abaixo foi aberta automaticamente. O prazo só
                                corre após ciência consciente do advogado ou ciência tácita (+10d).
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {intimations.map((intim) => (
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
                                    <span className="text-[10px] uppercase text-slate-500">
                                      Expedição
                                    </span>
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
                  </div>
                )}

                {/* 7. FINANCEIRO */}
                {activeNav === "financeiro" && (
                  <div className="space-y-4">
                    <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                      Financeiro
                    </h2>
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
                  </div>
                )}

                {/* 8. DOCUMENTOS */}
                {activeNav === "documentos" && (
                  <DocumentosPanel
                    documents={documents}
                    processes={processes}
                    onCreated={(doc) => setDocuments((prev) => [doc, ...prev])}
                  />
                )}

                {/* 9. INDICADORES */}
                {activeNav === "indicadores" && (
                  <IndicadoresPanel
                    processes={processes}
                    deadlines={deadlines}
                    finance={finance}
                    scanLogs={scanLogs}
                  />
                )}

                {/* 10. ALERTAS */}
                {activeNav === "alertas" && (
                  <AlertasPanel
                    deadlines={deadlines}
                    intimations={intimations}
                    onGoToDeadlines={() => navigateTo("inicio")}
                    onGoToPublications={() => {
                      setPubSubTab("intimacoes");
                      navigateTo("publicacoes");
                    }}
                  />
                )}

                {/* 11. 93 TRIBUNAIS & AUDITORIA SHA-256 */}
                {activeNav === "tribunais" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                      93 Tribunais CNJ &amp; Auditoria SHA-256
                    </h2>
                    <CourtsExplorerPanel />

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <FileSpreadsheet className="h-4 w-4 text-[#0088e8]" />
                          Log de Varreduras (`ScanAuditLog` — SHA-256)
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="overflow-x-auto">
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
                      </CardContent>
                    </Card>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Assistente de Onboarding em 5 Passos (Imagens 1 & 2) */}
      <OnboardingWizard
        open={onboardingOpen}
        initialProfile={profile}
        onClose={() => setOnboardingOpen(false)}
        onCompleted={(saved) => setProfile(saved)}
      />

      {/* Modal de Relatório A4 */}
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        deadlines={deadlines}
        intimations={intimations}
      />
    </div>
  );
}
