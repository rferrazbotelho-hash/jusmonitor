"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  type DeadlineStatus,
  type JudicialSystem,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import { useDeviceViewport } from "@/hooks/use-device-viewport";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { authService, type AuthSession } from "@/lib/auth-client";
import { formatOabKey } from "@/lib/browser-workspace";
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
  type CloudSyncConfig,
  type WhatsappConfig,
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
import { LoginScreen } from "@/components/workspace/login-screen";
import {
  OabSetupScreen,
  type OabConfirmPayload,
} from "@/components/workspace/oab-setup-screen";
import { DocumentsHub } from "@/components/workspace/documents-hub";
import { AutoProcessSearchModal } from "@/components/workspace/auto-process-search-modal";
import { TokenA3Modal } from "@/components/workspace/token-a3-modal";
import { JusbrasilPanel } from "@/components/workspace/jusbrasil-panel";
import { DataJudPanel } from "@/components/workspace/datajud-panel";
import { McpJuridicoPanel } from "@/components/workspace/mcp-juridico-panel";
import { PjeApiStandardPanel } from "@/components/workspace/pje-api-standard-panel";
import { MasterUsersPanel } from "@/components/workspace/master-users-panel";
import { ProcessesTableView } from "@/components/workspace/processes-table-view";
import { ProcessDetailView } from "@/components/workspace/process-detail-view";
import {
  AlertasPanel,
  AtendimentosPanel,
  IndicadoresPanel,
} from "@/components/workspace/extra-modules";
import { UserProfilePanel } from "@/components/workspace/user-profile-panel";
import { WhatsappConfigPanel } from "@/components/workspace/whatsapp-config-panel";
import { GoogleStyleCalendar } from "@/components/workspace/google-style-calendar";
import { OabDiscoveredProcessesPanel } from "@/components/workspace/oab-discovered-processes-panel";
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
  LogOut,
  Menu,
  MessageCircle,
  Newspaper,
  Paperclip,
  Plus,
  Scale,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCircle2,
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
  | "whatsapp"
  | "usuario"
  | "tribunais"
  | "usuarios";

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
  const viewport = useDeviceViewport();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [oabModalOpen, setOabModalOpen] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<WorkspaceProfile>({
    lawyerName: "Advogado(a) Responsável",
    email: "master@jusmonitor.local",
    contactPhone: "",
    notificationEmail: "master@jusmonitor.local",
    officeName: "Escritório de Advocacia",
    oabNumber: "",
    oabUf: "MG",
    oabType: "ADVOGADO",
    goals: [],
    teamEmails: [],
    oabConfigured: false,
    onboardingCompleted: false,
    whatsappConfig: {
      enabled: true,
      contactName: "Atendimento Jurídico",
      contactNumber: "",
      signature: "Equipe Jurídica JusMonitor",
      autoAttachSignature: true,
      clientTemplate:
        "Olá {nome}, segue atualização do seu atendimento/processo ({cnj}):\n\n{titulo}\nData: {data}",
      agendaTemplate:
        "Olá {nome}, lembrete da Agenda Jurídica:\n\nCompromisso: {titulo}\nData/Hora: {data}\nLocal/Link: {local}\nProcesso: {cnj}",
      shareLog: [],
    },
    syncConfig: {
      googleCalendarEnabled: true,
      googleContactsEnabled: true,
      googleDriveEnabled: false,
      icloudEnabled: true,
      googleAccountEmail: "master@jusmonitor.local",
      icloudEmail: "",
      googleDriveFolderUrl: "",
      autoGenerateCalendarOnCreate: true,
      autoGenerateEmailOnCreate: true,
      lastSyncedAt: null,
    },
    dismissedAlertIds: [],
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
  const [pubSubTab, setPubSubTab] = useState<
    "oab" | "datajud" | "mcp-juridico" | "jusbrasil" | "pje-api" | "intimacoes"
  >("oab");

  const [autoSearchOpen, setAutoSearchOpen] = useState(false);
  const [tokenA3Process, setTokenA3Process] = useState<ApiProcessRecord | null>(null);
  const [antiCienciaOn, setAntiCienciaOn] = useState(true);
  const [deepSearchTrigger, setDeepSearchTrigger] = useState(0);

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

  const loadWorkspaceForSession = async (targetSession: AuthSession) => {
    const account = authService.getCurrentUserAccount();
    jusApi.setActiveUser(targetSession.userId, {
      email: targetSession.email,
      displayName: targetSession.displayName,
      oabNumber: account?.oabNumber || "",
      oabUf: account?.oabUf || "MG",
    });
    const { data } = await jusApi.getDashboard();
    applySnapshot(data);
  };

  useEffect(() => {
    const existingSession = authService.getSession();
    setSession(existingSession);
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "processos" || tabParam === "documentos" || tabParam === "publicacoes") {
        setActiveNav(tabParam);
      }
    }
    void (async () => {
      if (existingSession) {
        await loadWorkspaceForSession(existingSession);
      }
      setHydrated(true);
    })();
  }, []);

  // =========================================================================
  // FILTRAGEM ESTRITA CONFORME A OAB INFORMADA
  // =========================================================================
  const activeOabLabel = useMemo(
    () => formatOabKey(profile.oabUf, profile.oabNumber),
    [profile.oabUf, profile.oabNumber]
  );

  const scopedProcesses = useMemo(() => {
    if (!activeOabLabel) return processes;
    return processes.filter((p) => !p.ownerOab || p.ownerOab === activeOabLabel);
  }, [processes, activeOabLabel]);

  const scopedCnjSet = useMemo(
    () => new Set(scopedProcesses.map((p) => p.cnjNumber)),
    [scopedProcesses]
  );

  const scopedDocuments = useMemo(() => {
    if (!activeOabLabel) return documents;
    return documents.filter((d) => d.ownerOab === activeOabLabel);
  }, [documents, activeOabLabel]);

  const scopedDeadlines = useMemo(() => {
    if (!activeOabLabel) return deadlines;
    return deadlines.filter((d) => scopedCnjSet.has(d.cnjNumber));
  }, [deadlines, activeOabLabel, scopedCnjSet]);

  const scopedIntimations = useMemo(() => {
    if (!activeOabLabel) return intimations;
    return intimations.filter((i) => scopedCnjSet.has(i.cnjNumber));
  }, [intimations, activeOabLabel, scopedCnjSet]);

  const scopedMovements = useMemo(() => {
    if (!activeOabLabel) return movements;
    return movements.filter((m) => scopedCnjSet.has(m.cnjNumber));
  }, [movements, activeOabLabel, scopedCnjSet]);

  const selectedProcess = useMemo(
    () => scopedProcesses.find((p) => p.id === selectedProcessId) ?? null,
    [scopedProcesses, selectedProcessId]
  );

  const globalMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return null;
    return {
      processes: scopedProcesses
        .filter(
          (p) =>
            p.partiesSummary.toLowerCase().includes(q) ||
            p.cnjNumber.toLowerCase().includes(q) ||
            p.court.toLowerCase().includes(q)
        )
        .slice(0, 4),
      documents: scopedDocuments
        .filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.aboutDescription.toLowerCase().includes(q)
        )
        .slice(0, 3),
      clients: clients
        .filter((c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
        .slice(0, 3),
    };
  }, [globalSearch, scopedProcesses, scopedDocuments, clients]);

  const filteredDeadlines = useMemo(() => {
    return scopedDeadlines.filter((item) => {
      if (selectedSystem !== "ALL" && item.system !== selectedSystem) return false;
      if (onlyUnreviewed && item.conferido_por_humano) return false;
      return true;
    });
  }, [scopedDeadlines, selectedSystem, onlyUnreviewed]);

  const metrics = useMemo(() => {
    const red = scopedDeadlines.filter(
      (d) => d.trafficLight === "RED" || d.trafficLight === "OVERDUE"
    ).length;
    const yellow = scopedDeadlines.filter((d) => d.trafficLight === "YELLOW").length;
    const green = scopedDeadlines.filter((d) => d.trafficLight === "GREEN").length;
    const unreviewed = scopedDeadlines.filter((d) => !d.conferido_por_humano).length;
    return { red, yellow, green, unreviewed };
  }, [scopedDeadlines]);

  const unifiedAlertsCount = useMemo(() => {
    const dismissed = new Set(profile.dismissedAlertIds ?? []);
    const ids: string[] = [];
    for (const dl of scopedDeadlines) {
      if (dl.trafficLight === "RED" || dl.trafficLight === "OVERDUE" || !dl.conferido_por_humano) {
        ids.push(`alert-dl-${dl.id}`);
      }
    }
    for (const intim of scopedIntimations) ids.push(`alert-intim-${intim.id}`);
    for (const mov of scopedMovements.slice(0, 12)) ids.push(`alert-mov-${mov.id}`);
    for (const ev of events) if (!ev.completed) ids.push(`alert-ev-${ev.id}`);
    for (const att of attendances) if (att.status !== "DONE") ids.push(`alert-att-${att.id}`);
    for (const cl of clients.slice(0, 10)) ids.push(`alert-cli-${cl.id}`);
    return ids.filter((id) => !dismissed.has(id)).length;
  }, [
    profile.dismissedAlertIds,
    scopedDeadlines,
    scopedIntimations,
    scopedMovements,
    events,
    attendances,
    clients,
  ]);

  const handleSaveProfile = async (patch: Partial<WorkspaceProfile>) => {
    const updated = await jusApi.saveProfile(patch);
    setProfile(updated);
  };

  const handleUpdateSyncConfig = async (patch: Partial<CloudSyncConfig>) => {
    const updated = await jusApi.saveProfile({
      syncConfig: { ...profile.syncConfig, ...patch },
    });
    setProfile(updated);
  };

  const handleSaveWhatsappConfig = async (config: WhatsappConfig) => {
    const updated = await jusApi.saveProfile({ whatsappConfig: config });
    setProfile(updated);
  };

  const handleLogWhatsappShare = (entry: {
    targetType: "CLIENT" | "AGENDA" | "ALERT";
    recipientLabel: string;
    phoneDigits: string;
    preview: string;
  }) => {
    const newItem = {
      id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
      sharedAt: new Date().toISOString(),
    };
    const nextLog = [newItem, ...(profile.whatsappConfig.shareLog ?? [])].slice(0, 30);
    void jusApi
      .saveProfile({
        whatsappConfig: { ...profile.whatsappConfig, shareLog: nextLog },
      })
      .then((updated) => setProfile(updated));
  };

  const handleDismissAlert = (alertId: string) => {
    const next = Array.from(new Set([...(profile.dismissedAlertIds ?? []), alertId]));
    void jusApi.saveProfile({ dismissedAlertIds: next }).then((updated) => setProfile(updated));
  };

  const navigateTo = (section: NavSection) => {
    setActiveNav(section);
    if (section !== "processos") {
      setSelectedProcessId(null);
    }
    setMobileMenuOpen(false);
  };

  const handleConfigureOab = async (params: OabConfirmPayload) => {
    const updatedSnapshot = await jusApi.configureOab({
      oabNumber: params.oabNumber,
      oabUf: params.oabUf,
      lawyerName: params.lawyerName,
      oabType: params.oabType,
      oabVerified: params.oabVerified,
      oabVerificationSource: params.oabVerificationSource,
      publicRecordsCount: params.publicRecordsCount,
      importedProcesses: params.importedProcesses,
    });
    if (session) {
      authService.updateUserOabMetadata(session.userId, {
        oabNumber: params.oabNumber,
        oabUf: params.oabUf,
        oabVerifiedName: params.lawyerName,
        oabVerified: params.oabVerified,
        oabConfigured: true,
      });
    }
    applySnapshot(updatedSnapshot);
    setSelectedProcessId(null);
    if (params.initialSection) {
      setActiveNav(params.initialSection);
    }
    setOabModalOpen(false);
  };

  const handleSkipOab = async () => {
    const updated = await jusApi.saveProfile({
      oabNumber: "",
      oabConfigured: true,
      onboardingCompleted: true,
    });
    if (session) {
      authService.updateUserOabMetadata(session.userId, {
        oabNumber: "",
        oabUf: "",
        oabConfigured: true,
      });
    }
    setProfile(updated);
    setOabModalOpen(false);
  };

  const handleLogout = () => {
    authService.logout();
    jusApi.setActiveUser(null);
    setSession(null);
    setSelectedProcessId(null);
    setActiveNav("inicio");
  };

  const activeLawyerDisplayName =
    profile.lawyerName && !profile.lawyerName.startsWith("Advogado(a) Responsável")
      ? profile.lawyerName
      : session?.displayName || profile.lawyerName || "Advogado(a)";

  const toggleHumanReview = async (item: ApiDeadlineRecord) => {
    const nextVal = !item.conferido_por_humano;
    const updated = await jusApi.patchDeadlineReview(item.id, {
      conferido_por_humano: nextVal,
      reviewedBy: activeOabLabel
        ? `${activeLawyerDisplayName} (${activeOabLabel})`
        : activeLawyerDisplayName,
    });
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const changeDeadlineStatus = async (item: ApiDeadlineRecord, status: DeadlineStatus) => {
    const updated = await jusApi.patchDeadlineStatus(item.id, status);
    setDeadlines((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleImportAutoSearchHits = async (
    hits: UnifiedProcessSearchHit[]
  ): Promise<number> => {
    let importedCount = 0;
    const newlyCreated: ApiProcessRecord[] = [];
    for (const hit of hits) {
      try {
        const created = await jusApi.createProcess({
          cnjNumber: hit.cnjNumber,
          system: hit.system,
          court: hit.courtAcronym,
          courtUnit: hit.courtUnit,
          proceduralClass: hit.proceduralClass,
          subject: hit.subject,
          partiesSummary: hit.partiesSummary,
          countingRegime: hit.countingRegime,
          responsibleLawyer: activeOabLabel
            ? `${activeLawyerDisplayName} (${activeOabLabel})`
            : activeLawyerDisplayName,
        });
        newlyCreated.push(created);
        importedCount += 1;
      } catch {
        // já existente na carteira
      }
    }
    if (newlyCreated.length > 0) {
      setProcesses((prev) => [...newlyCreated, ...prev]);
    }
    return importedCount;
  };

  // Tela de carregamento inicial
  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7fa] text-xs text-slate-500">
        Carregando JusMonitor...
      </div>
    );
  }

  // PASSO 1 OBRIGATÓRIO: Login (e-mail/usuário + senha | master / master)
  if (!session) {
    return (
      <LoginScreen
        onAuthenticated={(newSession) => {
          setSelectedProcessId(null);
          setActiveNav("inicio");
          void (async () => {
            await loadWorkspaceForSession(newSession);
            setSession(newSession);
          })();
        }}
      />
    );
  }

  // PASSO 2 INICIAL: Integração OAB + Verificação e Confirmação do Nome + Próximas Etapas
  if (!profile.oabConfigured) {
    return (
      <OabSetupScreen
        initialOabNumber={profile.oabNumber}
        initialOabUf={profile.oabUf}
        initialLawyerName={profile.lawyerName}
        onConfirm={handleConfigureOab}
        onSkip={() => void handleSkipOab()}
      />
    );
  }

  const NAV_GROUPS: ReadonlyArray<{
    groupLabel: string;
    items: ReadonlyArray<{
      id: NavSection;
      label: string;
      icon: typeof LayoutDashboard;
      badge?: number;
    }>;
  }> = [
    {
      groupLabel: "Principal",
      items: [
        { id: "inicio", label: "Página inicial", icon: LayoutDashboard },
        { id: "processos", label: "Processos e casos", icon: FolderOpen, badge: scopedProcesses.length },
        {
          id: "agenda",
          label: "Agenda & Prazos",
          icon: CalendarDays,
          badge: events.filter((e) => !e.completed).length,
        },
        { id: "alertas", label: "Alertas", icon: Bell, badge: unifiedAlertsCount },
      ],
    },
    {
      groupLabel: "Relacionamento",
      items: [
        { id: "contatos", label: "Contatos", icon: Users },
        { id: "atendimentos", label: "Atendimentos", icon: Handshake },
        { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
      ],
    },
    {
      groupLabel: "Pesquisa & Gestão",
      items: [
        { id: "publicacoes", label: "Publicações & OAB", icon: Newspaper, badge: scopedIntimations.length },
        { id: "documentos", label: "Documentos", icon: Paperclip, badge: scopedDocuments.length },
        { id: "financeiro", label: "Financeiro", icon: DollarSign },
        { id: "indicadores", label: "Indicadores", icon: BarChart3 },
      ],
    },
    {
      groupLabel: "Conta & Sistema",
      items: [
        { id: "usuario", label: "Usuário", icon: UserCircle2 },
        { id: "tribunais", label: "93 Tribunais & SHA-256", icon: Building2 },
        ...(session.role === "MASTER"
          ? [{ id: "usuarios" as const, label: "Usuários (Master)", icon: Shield }]
          : []),
      ],
    },
  ];

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#f5f7fa] text-slate-900">
      {/* TOP BAR (com safe-area no topo para iPhone/Android) */}
      <header className="no-print safe-pt sticky top-0 z-30 flex h-14 items-center justify-between gap-1.5 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-2.5 sm:gap-2 sm:px-5">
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
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0088e8] text-white font-bold text-xs">
              JM
            </div>
            <span className="text-lg font-light tracking-tight text-slate-700">
              jus<strong className="font-semibold text-slate-900">monitor</strong>
            </span>
          </button>
        </div>

        {/* Busca Global */}
        <div className="relative hidden max-w-md flex-1 sm:block">
          <input
            type="search"
            name="jusmonitor_global_search"
            autoComplete="off"
            data-lpignore="true"
            data-testid="global-omnisearch"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Pesquisar processo, documento ou contato"
            className="h-9 w-full rounded-md border border-slate-200 bg-[#f8fafc] pr-9 pl-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0088e8] focus:bg-white focus:outline-none"
          />
          <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />

          {globalMatches && (
            <div className="absolute top-11 left-0 z-40 w-full rounded-xl border border-slate-200 bg-white p-2 shadow-lg text-xs">
              {globalMatches.processes.length === 0 &&
              globalMatches.documents.length === 0 &&
              globalMatches.clients.length === 0 ? (
                <div className="p-3 text-center text-slate-500">Nenhum resultado encontrado.</div>
              ) : (
                <div className="space-y-2">
                  {globalMatches.processes.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">
                        Processos ({activeOabLabel || "Todos"})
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
                  {globalMatches.documents.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">
                        Documentos
                      </div>
                      {globalMatches.documents.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            navigateTo("documentos");
                            setGlobalSearch("");
                          }}
                          className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-sky-50 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900">{d.title}</div>
                          <div className="truncate text-[10px] text-slate-500">
                            {d.aboutDescription}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Ações Rápidas Limpas: Anti-Ciência + OAB + Relatório A4 + Sair */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="anti-ciencia-toggle"
            data-state={antiCienciaOn ? "on" : "off"}
            onClick={() => {
              const next = !antiCienciaOn;
              setAntiCienciaOn(next);
              if (!next) {
                setDeepSearchTrigger((c) => c + 1);
              }
            }}
            title={
              antiCienciaOn
                ? "Anti-Ciência ATIVA (Verde ON — somente leitura). Clique para alternar para OFF (Vermelho) e ativar Pesquisa Profunda."
                : "Anti-Ciência DESATIVADA (Vermelho OFF — Pesquisa Profunda ativa). Clique para reativar a trava Verde ON."
            }
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-bold transition-colors cursor-pointer sm:px-2.5 ${
              antiCienciaOn
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-red-600 bg-red-600 text-white hover:bg-red-700 shadow-xs"
            }`}
          >
            {antiCienciaOn ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {antiCienciaOn ? "Anti-Ciência ON" : "Anti-Ciência OFF"}
            </span>
            <span className="sm:hidden">{antiCienciaOn ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            data-testid="topbar-oab-btn"
            onClick={() => setOabModalOpen(true)}
            title="Trocar ou verificar Número da OAB e Estado"
            className="inline-flex h-8 max-w-[140px] items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 text-[11px] font-semibold text-[#0077cc] hover:bg-sky-100 sm:max-w-[260px] sm:gap-1.5 sm:px-2.5 sm:text-xs cursor-pointer"
          >
            {profile.oabVerified ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Scale className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {activeOabLabel
                ? viewport.isMobile
                  ? activeOabLabel
                  : profile.oabVerified && profile.lawyerName
                    ? `${profile.lawyerName.split(" ").slice(0, 2).join(" ")} · ${activeOabLabel}`
                    : activeOabLabel
                : "OAB"}
            </span>
          </button>

          <button
            type="button"
            data-testid="topbar-report-btn"
            onClick={() => setReportOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Relatório A4</span>
          </button>

          <button
            type="button"
            data-testid="topbar-logout-btn"
            onClick={handleLogout}
            title={`Sair (${session.username})`}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Sair</span>
          </button>
        </div>
      </header>

      {/* CORPO COM SIDEBAR ESQUERDA COLAPSÁVEL */}
      <div className="no-print flex min-h-[calc(100vh-3.5rem)]">
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/40 md:hidden"
          />
        )}

        <aside
          className={`fixed top-14 bottom-0 left-0 z-40 flex flex-col justify-between border-r border-slate-200 bg-white transition-all duration-200 md:sticky md:h-[calc(100vh-3.5rem)] ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          } ${sidebarCollapsed ? "w-16" : "w-56"}`}
        >
          <nav aria-label="Menu Lateral" className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.groupLabel} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.groupLabel}
                  </div>
                )}
                {group.items.map((item) => {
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
              </div>
            ))}
          </nav>

          <div className="border-t border-slate-200 p-2 space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 py-1 space-y-0.5 text-[10px] text-slate-400">
                <div className="truncate">
                  Sessão: <strong className="text-slate-600">{session.username}</strong>
                </div>
                <div
                  data-testid="detected-device-badge"
                  className="flex items-center gap-1 text-[10px] text-slate-500 truncate"
                >
                  <Smartphone className="h-3 w-3 shrink-0 text-[#0088e8]" />
                  <span className="truncate">{viewport.deviceLabel}</span>
                </div>
              </div>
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

        {/* CONTEÚDO PRINCIPAL (com folga inferior no celular para a Bottom Navigation Bar) */}
        <main className="min-w-0 flex-1 overflow-x-hidden px-3 pt-4 pb-24 sm:p-6 md:pb-10 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-5">
            {!antiCienciaOn && (
              <div
                data-testid="anti-ciencia-off-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-900 shadow-2xs"
              >
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                  <span>
                    <strong>Modo Anti-Ciência OFF (Pesquisa Profunda Ativa):</strong> varredura
                    ampliada (20 páginas DJEN + nome do advogado + enriquecimento DataJud 93
                    tribunais). Atenção: abrir intimações diretamente no tribunal pode registrar
                    ciência de prazo.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeNav !== "publicacoes" && (
                    <button
                      type="button"
                      onClick={() => {
                        setPubSubTab("oab");
                        navigateTo("publicacoes");
                      }}
                      className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Ver Pesquisa Profunda
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAntiCienciaOn(true)}
                    className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    Reativar Verde ON
                  </button>
                </div>
              </div>
            )}
            <PwaInstallBanner viewport={viewport} />
            {/* 1. PÁGINA INICIAL */}
            {activeNav === "inicio" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-normal tracking-tight text-slate-900">
                      Página inicial
                    </h1>
                    <p className="text-xs text-slate-500">
                      Carteira filtrada por:{" "}
                      <strong className="text-slate-800">
                        {activeOabLabel || "Todas as OABs"}
                      </strong>{" "}
                      · {BRAZILIAN_COURTS_CATALOG.length} tribunais CNJ em modo Anti-Ciência
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigateTo("documentos")}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Documentos &amp; Modelos ({scopedDocuments.length})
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

                {/* Ações Rápidas em 1 Clique */}
                <section
                  data-testid="home-quick-actions"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo("processos")}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-semibold text-slate-800 hover:border-[#0088e8] hover:bg-sky-50/40 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="h-4 w-4 shrink-0 text-[#0088e8]" />
                    <span className="truncate">Processos (93 Trib.)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo("agenda")}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-semibold text-slate-800 hover:border-[#0088e8] hover:bg-sky-50/40 transition-colors cursor-pointer"
                  >
                    <CalendarDays className="h-4 w-4 shrink-0 text-indigo-600" />
                    <span className="truncate">Agenda &amp; Prazos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo("contatos")}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-semibold text-slate-800 hover:border-[#0088e8] hover:bg-sky-50/40 transition-colors cursor-pointer"
                  >
                    <Users className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate">Contatos &amp; CRM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo("alertas")}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-semibold text-slate-800 hover:border-red-300 hover:bg-red-50/30 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Bell className="h-4 w-4 shrink-0 text-red-600" />
                      <span className="truncate">Alertas</span>
                    </span>
                    {unifiedAlertsCount > 0 && (
                      <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                        {unifiedAlertsCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo("whatsapp")}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-semibold text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate">Config. WhatsApp</span>
                  </button>
                </section>

                {/* KPIs Farol (clicáveis para navegação direta) */}
                <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card
                    onClick={() => navigateTo("alertas")}
                    className="border-l-4 border-l-red-600 cursor-pointer hover:shadow-sm transition-shadow"
                  >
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

                  <Card
                    onClick={() => navigateTo("agenda")}
                    className="border-l-4 border-l-amber-500 cursor-pointer hover:shadow-sm transition-shadow"
                  >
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

                  <Card
                    onClick={() => navigateTo("processos")}
                    className="border-l-4 border-l-emerald-600 cursor-pointer hover:shadow-sm transition-shadow"
                  >
                    <CardHeader className="p-4 pb-1">
                      <CardDescription className="flex items-center justify-between text-emerald-800 font-medium text-xs">
                        Processos da OAB
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      </CardDescription>
                      <CardTitle className="text-2xl font-bold">{scopedProcesses.length}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-1 text-[11px] text-slate-500">
                      {scopedDocuments.length} documento(s) vinculado(s)
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() => setOnlyUnreviewed((v) => !v)}
                    className="border-l-4 border-l-[#0088e8] cursor-pointer hover:shadow-sm transition-shadow"
                  >
                    <CardHeader className="p-4 pb-1">
                      <CardDescription className="flex items-center justify-between text-slate-700 font-medium text-xs">
                        Sem Conferência
                        <ShieldAlert className="h-4 w-4 text-[#0088e8]" />
                      </CardDescription>
                      <CardTitle className="text-2xl font-bold">
                        {metrics.unreviewed}
                        <span className="ml-1 text-xs font-normal text-slate-400">
                          / {scopedDeadlines.length}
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

                {/* Lista de Prazos */}
                <div className="space-y-3">
                  {filteredDeadlines.length === 0 && (
                    <Card className="border-dashed border-slate-300 bg-white">
                      <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center text-xs">
                        <Scale className="h-8 w-8 text-[#0088e8]/70" />
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-slate-800">
                            Nenhum prazo pendente no Farol
                          </div>
                          <p className="max-w-md text-slate-500">
                            Importe seus processos reais nos 93 tribunais ou calcule seu primeiro
                            prazo determinístico (CPC / CLT / CPP) na Calculadora.
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                          <Button
                            size="sm"
                            onClick={() => {
                              setPubSubTab("oab");
                              navigateTo("publicacoes");
                            }}
                            className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            Importar Processos (93 Tribunais)
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAgendaSubTab("calculadora");
                              navigateTo("agenda");
                            }}
                          >
                            <Calculator className="h-3.5 w-3.5" />
                            Abrir Calculadora de Prazos
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}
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
                                const match = scopedProcesses.find(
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
                            <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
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

            {/* 2. AGENDA & CALCULADORA */}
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
                  <GoogleStyleCalendar
                    profile={profile}
                    events={events}
                    deadlines={scopedDeadlines}
                    processes={scopedProcesses}
                    clients={clients}
                    onEventCreated={(ev) =>
                      setEvents((prev) =>
                        [...prev, ev].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                      )
                    }
                    onEventToggled={(ev) =>
                      setEvents((prev) => prev.map((e) => (e.id === ev.id ? ev : e)))
                    }
                    onEventDeleted={(id) =>
                      setEvents((prev) => prev.filter((e) => e.id !== id))
                    }
                    onUpdateSyncConfig={handleUpdateSyncConfig}
                    onLogWhatsappShare={handleLogWhatsappShare}
                  />
                ) : (
                  <DeadlineCalculatorPanel
                    processes={scopedProcesses}
                    onDeadlineCreated={(created) =>
                      setDeadlines((prev) =>
                        [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                      )
                    }
                  />
                )}
              </div>
            )}

            {/* 3. CONTATOS */}
            {activeNav === "contatos" && (
              <div className="space-y-4">
                <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                  Contatos &amp; Comunicação com Cliente
                </h2>
                <ClientsAndTranslatorPanel
                  profile={profile}
                  clients={clients}
                  events={events}
                  initialTechnicalText={translatorSeedText}
                  onClientCreated={(cl) => setClients((prev) => [cl, ...prev])}
                  onUpdateSyncConfig={handleUpdateSyncConfig}
                  onLogWhatsappShare={handleLogWhatsappShare}
                  onGoToWhatsappConfig={() => navigateTo("whatsapp")}
                />
              </div>
            )}

            {/* 4. ATENDIMENTOS */}
            {activeNav === "atendimentos" && (
              <AtendimentosPanel
                attendances={attendances}
                processes={scopedProcesses}
                onCreated={(att) => setAttendances((prev) => [att, ...prev])}
                onToggled={(att) =>
                  setAttendances((prev) => prev.map((a) => (a.id === att.id ? att : a)))
                }
              />
            )}

            {/* 5. PROCESSOS E CASOS (FILTRADOS PELA OAB ATIVA) */}
            {activeNav === "processos" &&
              (selectedProcess ? (
                <ProcessDetailView
                  process={selectedProcess}
                  activities={activities}
                  documents={scopedDocuments}
                  attendances={attendances}
                  movements={scopedMovements}
                  deadlines={scopedDeadlines}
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
                  onOpenTokenA3={(proc) => setTokenA3Process(proc)}
                  onProcessEnriched={({ process: updatedProc, movements: updatedMovs }) => {
                    if (updatedProc) {
                      setProcesses((prev) =>
                        prev.map((p) => (p.id === updatedProc.id ? updatedProc : p))
                      );
                    }
                    if (updatedMovs.length > 0) {
                      setMovements((prev) => [
                        ...updatedMovs,
                        ...prev.filter((m) => m.cnjNumber !== selectedProcess.cnjNumber),
                      ]);
                    }
                  }}
                />
              ) : (
                <ProcessesTableView
                  processes={scopedProcesses}
                  clients={clients}
                  onSelectProcess={(proc) => setSelectedProcessId(proc.id)}
                  onProcessCreated={(proc) => setProcesses((prev) => [proc, ...prev])}
                  onProcessUpdated={(updated) =>
                    setProcesses((prev) =>
                      prev.map((p) => (p.id === updated.id ? updated : p))
                    )
                  }
                  onOpenAutoSearch={() => setAutoSearchOpen(true)}
                  onOpenTokenA3={(proc) => setTokenA3Process(proc)}
                  onOpenOabSearch={() => {
                    setPubSubTab("oab");
                    navigateTo("publicacoes");
                  }}
                  onOpenReport={() => setReportOpen(true)}
                />
              ))}

            {/* 6. PUBLICAÇÕES & PESQUISA OAB */}
            {activeNav === "publicacoes" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-2xl font-normal tracking-tight text-slate-900">
                      Publicações &amp; Pesquisa OAB
                    </h2>
                    <p className="text-xs text-slate-500">
                      Busca nacional por OAB + 27 Estados (DJEN/CNJ) e Fila de Intimações em modo
                      Anti-Ciência.
                    </p>
                  </div>
                  <div className="inline-flex flex-wrap rounded-lg bg-slate-200/70 p-1 text-xs">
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
                      data-testid="pub-subtab-datajud"
                      onClick={() => setPubSubTab("datajud")}
                      className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                        pubSubTab === "datajud"
                          ? "bg-white text-emerald-800 shadow-2xs"
                          : "text-slate-600"
                      }`}
                    >
                      DataJud CNJ (API Pública)
                    </button>
                    <button
                      type="button"
                      data-testid="pub-subtab-mcp-juridico"
                      onClick={() => setPubSubTab("mcp-juridico")}
                      className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                        pubSubTab === "mcp-juridico"
                          ? "bg-white text-violet-800 shadow-2xs"
                          : "text-slate-600"
                      }`}
                    >
                      MCP Jurídico Brasil
                    </button>
                    <button
                      type="button"
                      data-testid="pub-subtab-jusbrasil"
                      onClick={() => setPubSubTab("jusbrasil")}
                      className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                        pubSubTab === "jusbrasil"
                          ? "bg-white text-emerald-800 shadow-2xs"
                          : "text-slate-600"
                      }`}
                    >
                      Integração Jusbrasil
                    </button>
                    <button
                      type="button"
                      data-testid="pub-subtab-pje-api"
                      onClick={() => setPubSubTab("pje-api")}
                      className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                        pubSubTab === "pje-api"
                          ? "bg-white text-indigo-800 shadow-2xs"
                          : "text-slate-600"
                      }`}
                    >
                      Padrão API PJe / SSO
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
                      Fila de Intimações ({scopedIntimations.length})
                    </button>
                  </div>
                </div>

                {pubSubTab === "oab" ? (
                  <div className="space-y-5">
                    <OabDiscoveredProcessesPanel
                      oabNumber={profile.oabNumber}
                      oabUf={profile.oabUf}
                      lawyerName={activeLawyerDisplayName}
                      antiCienciaOn={antiCienciaOn}
                      deepSearchTrigger={deepSearchTrigger}
                      existingCnjNumbers={scopedProcesses.map((p) => p.cnjNumber)}
                      onImportProcesses={handleImportAutoSearchHits}
                      onOpenTokenA3={(proc) => setTokenA3Process(proc)}
                      onOpenAutoSearchModal={() => setAutoSearchOpen(true)}
                    />
                    <OabSearchPanel
                      existingProcesses={scopedProcesses}
                      initialOabNumber={profile.oabNumber}
                      initialUf={profile.oabUf}
                      onProcessImported={(proc) => setProcesses((prev) => [proc, ...prev])}
                    />
                  </div>
                ) : pubSubTab === "datajud" ? (
                  <DataJudPanel
                    existingCnjNumbers={scopedProcesses.map((p) => p.cnjNumber)}
                    onImportProcesses={handleImportAutoSearchHits}
                  />
                ) : pubSubTab === "mcp-juridico" ? (
                  <McpJuridicoPanel
                    defaultUf={profile.oabUf}
                    onImportProcesses={handleImportAutoSearchHits}
                  />
                ) : pubSubTab === "jusbrasil" ? (
                  <JusbrasilPanel
                    initialOabNumber={profile.oabNumber}
                    initialUf={profile.oabUf}
                    lawyerName={activeLawyerDisplayName}
                    existingProcesses={scopedProcesses}
                    onProcessImported={(proc) => setProcesses((prev) => [proc, ...prev])}
                    onOpenTokenA3={(proc) => setTokenA3Process(proc)}
                  />
                ) : pubSubTab === "pje-api" ? (
                  <PjeApiStandardPanel
                    initialOabNumber={profile.oabNumber}
                    initialUf={profile.oabUf}
                  />
                ) : (
                  <section className="space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                      <div className="flex items-start gap-2.5">
                        <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        <div>
                          <div className="font-semibold">
                            Proteção Anti-Ciência Universal
                          </div>
                          <p className="mt-0.5 leading-relaxed text-emerald-900">
                            Nenhuma intimação foi aberta automaticamente.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {scopedIntimations.map((intim) => (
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
                <h2 className="text-2xl font-normal tracking-tight text-slate-900">Financeiro</h2>
                <AgendaAndFinancePanel
                  section="FINANCE_ONLY"
                  profile={profile}
                  events={events}
                  finance={finance}
                  processes={scopedProcesses}
                  clients={clients}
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
                  onUpdateSyncConfig={handleUpdateSyncConfig}
                  onLogWhatsappShare={handleLogWhatsappShare}
                  onGoToWhatsappConfig={() => navigateTo("whatsapp")}
                />
              </div>
            )}

            {/* 8. DOCUMENTOS (MODELOS DE CONTRATOS + MODELOS P/ CLIENTES + UPLOAD + FILTRO POR OAB) */}
            {activeNav === "documentos" && (
              <DocumentsHub
                activeOabLabel={activeOabLabel}
                oabUf={profile.oabUf}
                lawyerName={activeLawyerDisplayName}
                documents={scopedDocuments}
                processes={scopedProcesses}
                clients={clients}
                onCreated={(doc) => setDocuments((prev) => [doc, ...prev])}
                onDeleted={(id) => setDocuments((prev) => prev.filter((d) => d.id !== id))}
              />
            )}

            {/* 9. INDICADORES */}
            {activeNav === "indicadores" && (
              <IndicadoresPanel
                processes={scopedProcesses}
                deadlines={scopedDeadlines}
                finance={finance}
                scanLogs={scanLogs}
              />
            )}

            {/* 10. ALERTAS UNIFICADOS (PROCESSOS + AGENDA + CONTATOS) */}
            {activeNav === "alertas" && (
              <AlertasPanel
                profile={profile}
                deadlines={scopedDeadlines}
                intimations={scopedIntimations}
                movements={scopedMovements}
                events={events}
                clients={clients}
                attendances={attendances}
                onGoToDeadlines={() => navigateTo("inicio")}
                onGoToPublications={() => {
                  setPubSubTab("intimacoes");
                  navigateTo("publicacoes");
                }}
                onGoToAgenda={() => navigateTo("agenda")}
                onGoToContacts={() => navigateTo("contatos")}
                onGoToProcesses={() => navigateTo("processos")}
                onDismissAlert={handleDismissAlert}
                onLogWhatsappShare={handleLogWhatsappShare}
              />
            )}

            {/* 10B. WHATSAPP (CENTRAL SIMPLIFICADA + ESPELHO WEB + API INTERNA) */}
            {activeNav === "whatsapp" && (
              <WhatsappConfigPanel
                profile={profile}
                clients={clients}
                processes={scopedProcesses}
                onSaveWhatsappConfig={handleSaveWhatsappConfig}
                onLogWhatsappShare={handleLogWhatsappShare}
              />
            )}

            {/* 10C. USUÁRIO (DADOS DO USUÁRIO, TELEFONE DE CONTATO E E-MAIL) */}
            {activeNav === "usuario" && (
              <UserProfilePanel
                session={session}
                profile={profile}
                activeOabLabel={activeOabLabel}
                onSaveProfile={handleSaveProfile}
                onOpenOabModal={() => setOabModalOpen(true)}
                onGoToWhatsapp={() => navigateTo("whatsapp")}
              />
            )}

            {/* 12. USUÁRIOS & CONTROLE DE ACESSOS (EXCLUSIVO MASTER) */}
            {activeNav === "usuarios" && session.role === "MASTER" && (
              <MasterUsersPanel />
            )}

            {/* 11. 93 TRIBUNAIS & AUDITORIA */}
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
          </div>
        </main>
      </div>

      {/* Modal para trocar/verificar OAB ativa a qualquer momento */}
      {oabModalOpen && (
        <OabSetupScreen
          initialOabNumber={profile.oabNumber}
          initialOabUf={profile.oabUf}
          initialLawyerName={profile.lawyerName}
          isModal
          onCancel={() => setOabModalOpen(false)}
          onConfirm={handleConfigureOab}
        />
      )}

      {/* BARRA DE NAVEGAÇÃO INFERIOR NATIVA DO APP (Celular < 768px) */}
      <nav
        aria-label="Navegação inferior do aplicativo"
        data-testid="mobile-bottom-nav"
        className="no-print safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {(
            [
              { id: "inicio", label: "Início", icon: LayoutDashboard },
              {
                id: "processos",
                label: "Processos",
                icon: FolderOpen,
                badge: scopedProcesses.length,
              },
              {
                id: "agenda",
                label: "Agenda",
                icon: CalendarDays,
                badge: events.filter((e) => !e.completed).length,
              },
              {
                id: "alertas",
                label: "Alertas",
                icon: Bell,
                badge: unifiedAlertsCount,
                isAlert: true,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`bottom-nav-${item.id}`}
                onClick={() => navigateTo(item.id)}
                className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active ? "text-[#0088e8]" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {"badge" in item && item.badge > 0 && (
                  <span
                    className={`absolute top-1.5 right-3 rounded-full px-1.5 text-[9px] font-bold text-white ${
                      "isAlert" in item && item.isAlert ? "bg-red-600" : "bg-[#0088e8]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            data-testid="bottom-nav-menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              mobileMenuOpen ? "text-[#0088e8]" : "text-slate-500"
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* Modal Busca de Processo Automática (Seleção Tribunal / CNJ / Lote OAB) */}
      <AutoProcessSearchModal
        open={autoSearchOpen}
        initialOabNumber={profile.oabNumber}
        initialUf={profile.oabUf}
        initialLawyerName={activeLawyerDisplayName}
        defaultDeepSearch={!antiCienciaOn}
        existingCnjNumbers={scopedProcesses.map((p) => p.cnjNumber)}
        onClose={() => setAutoSearchOpen(false)}
        onImportProcesses={handleImportAutoSearchHits}
        onOpenTokenA3={(proc) => {
          setAutoSearchOpen(false);
          setTokenA3Process(proc);
        }}
      />

      {/* Modal Acesso ao Processo via Site com Token A3 + Download de Documentos */}
      <TokenA3Modal
        process={tokenA3Process}
        activeOabLabel={activeOabLabel}
        lawyerName={activeLawyerDisplayName}
        onClose={() => setTokenA3Process(null)}
        onDocumentSaved={(doc) => setDocuments((prev) => [doc, ...prev])}
      />

      {/* Modal Relatório A4 (filtrado pela OAB ativa!) */}
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        deadlines={scopedDeadlines}
        intimations={scopedIntimations}
      />
    </div>
  );
}
