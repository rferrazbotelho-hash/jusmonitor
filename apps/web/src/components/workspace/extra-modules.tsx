"use client";

import { useMemo, useState } from "react";
import {
  jusApi,
  type ApiAttendanceRecord,
  type ApiClientRecord,
  type ApiDeadlineRecord,
  type ApiEventRecord,
  type ApiFinancialRecord,
  type ApiIntimationRecord,
  type ApiMovementRecord,
  type ApiProcessRecord,
  type ApiScanLogRecord,
  type WorkspaceProfile,
} from "@/lib/api-client";
import { buildGenericEmailUrl, buildWhatsappShareUrl } from "@/lib/sync-integrations";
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
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  FolderOpen,
  Handshake,
  Mail,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

/* =========================================================================
 * ATENDIMENTOS
 * ========================================================================= */
export function AtendimentosPanel({
  attendances,
  processes,
  onCreated,
  onToggled,
}: {
  attendances: ApiAttendanceRecord[];
  processes: ApiProcessRecord[];
  onCreated: (att: ApiAttendanceRecord) => void;
  onToggled: (att: ApiAttendanceRecord) => void;
}) {
  const [clientName, setClientName] = useState("");
  const [subject, setSubject] = useState("");
  const [channel, setChannel] = useState<ApiAttendanceRecord["channel"]>("WHATSAPP");
  const [cnjNumber, setCnjNumber] = useState("");
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !subject.trim()) return;
    const created = await jusApi.createAttendance({
      clientName: clientName.trim(),
      subject: subject.trim(),
      channel,
      cnjNumber: cnjNumber || null,
      notes: notes.trim(),
    });
    onCreated(created);
    setClientName("");
    setSubject("");
    setNotes("");
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-normal tracking-tight text-slate-900">Atendimentos</h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Handshake className="h-4 w-4 text-[#0088e8]" />
              Registrar Novo Atendimento
            </CardTitle>
            <CardDescription>
              Centralize reuniões, mensagens de WhatsApp e pareceres vinculados ao caso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome do cliente *"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                required
              />
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Assunto do atendimento *"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ApiAttendanceRecord["channel"])}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="VIDEO">Videoconferência</option>
                  <option value="PRESENCIAL">Presencial</option>
                  <option value="TELEFONE">Telefone</option>
                  <option value="EMAIL">E-mail</option>
                </select>
                <select
                  value={cnjNumber}
                  onChange={(e) => setCnjNumber(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="">Sem processo</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.cnjNumber}>
                      {p.court} · {p.cnjNumber}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Resumo da conversa / deliberações"
                className="w-full rounded-lg border border-slate-300 p-2.5"
              />
              <Button type="submit" size="sm" className="w-full bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]">
                Salvar Atendimento
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm">Histórico de Atendimentos ({attendances.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {attendances.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="info">{att.channel}</Badge>
                    <span className="font-semibold text-slate-900">{att.clientName}</span>
                    {att.cnjNumber && (
                      <span className="font-mono text-[10px] text-slate-500">{att.cnjNumber}</span>
                    )}
                  </div>
                  <div className="font-medium text-slate-800">{att.subject}</div>
                  {att.notes && <p className="text-slate-600">{att.notes}</p>}
                  <div className="text-[10px] text-slate-400">{formatDateTimeBr(att.createdAt)}</div>
                </div>
                <Button
                  size="sm"
                  variant={att.status === "DONE" ? "outline" : "secondary"}
                  onClick={async () => {
                    const updated = await jusApi.toggleAttendance(att.id);
                    onToggled(updated);
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {att.status === "DONE" ? "Concluído" : "Concluir"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


/* =========================================================================
 * INDICADORES
 * ========================================================================= */
export function IndicadoresPanel({
  processes,
  deadlines,
  finance,
  scanLogs,
}: {
  processes: ApiProcessRecord[];
  deadlines: ApiDeadlineRecord[];
  finance: ApiFinancialRecord[];
  scanLogs: ApiScanLogRecord[];
}) {
  const bySystem = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of processes) {
      map.set(p.system, (map.get(p.system) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [processes]);

  const reviewedPct = deadlines.length
    ? Math.round((deadlines.filter((d) => d.conferido_por_humano).length / deadlines.length) * 100)
    : 100;

  const totalValue = processes.reduce((acc, p) => acc + (p.caseValueBrl ?? 0), 0);
  const totalReceived = finance
    .filter((f) => f.direction === "INCOME" && f.status === "PAID")
    .reduce((acc, f) => acc + f.amountBrl, 0);
  const totalAntiCienciaBlocks = scanLogs.reduce((acc, s) => acc + s.antiCienciaBlocksCount, 0);

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-normal tracking-tight text-slate-900">Indicadores</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Valor Total em Causas Ativas</CardDescription>
            <CardTitle className="text-xl font-bold text-slate-950">
              {totalValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {processes.length} processo(s) monitorado(s)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Honorários Faturados</CardDescription>
            <CardTitle className="text-xl font-bold text-emerald-700">
              {totalReceived.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Receitas confirmadas</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Taxa de Conferência Humana</CardDescription>
            <CardTitle className="text-xl font-bold text-[#0088e8]">{reviewedPct}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Prazos conferidos por advogado
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Bloqueios Anti-Ciência</CardDescription>
            <CardTitle className="text-xl font-bold text-emerald-700">
              {totalAntiCienciaBlocks} bloqueado(s)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            100% em READ_ONLY_SAFE_MODE
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <BarChart3 className="h-4 w-4 text-[#0088e8]" />
            Distribuição de Processos por Sistema Judicial
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {bySystem.map(([sys, count]) => {
            const pct = Math.round((count / Math.max(processes.length, 1)) * 100);
            return (
              <div key={sys} className="space-y-1">
                <div className="flex justify-between font-medium">
                  <span>{sys}</span>
                  <span>
                    {count} processo(s) ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#0088e8]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

/* =========================================================================
 * ALERTAS UNIFICADOS (MOVIMENTAÇÃO DE PROCESSOS + AGENDA + CONTATOS)
 * ========================================================================= */
type AlertCategory = "ALL" | "PROCESSO" | "AGENDA" | "CONTATO";

interface UnifiedAlertItem {
  id: string;
  category: Exclude<AlertCategory, "ALL">;
  severity: "HIGH" | "MEDIUM" | "INFO";
  title: string;
  subtitle: string;
  detail: string;
  dateIso: string;
  cnjNumber?: string | null;
  phone?: string;
  actionLabel: string;
  onAction: () => void;
}

export function AlertasPanel({
  profile,
  deadlines,
  intimations,
  movements,
  events,
  clients,
  attendances,
  onGoToDeadlines,
  onGoToPublications,
  onGoToAgenda,
  onGoToContacts,
  onGoToProcesses,
  onDismissAlert,
  onLogWhatsappShare,
}: {
  profile: WorkspaceProfile;
  deadlines: ApiDeadlineRecord[];
  intimations: ApiIntimationRecord[];
  movements: ApiMovementRecord[];
  events: ApiEventRecord[];
  clients: ApiClientRecord[];
  attendances: ApiAttendanceRecord[];
  onGoToDeadlines: () => void;
  onGoToPublications: () => void;
  onGoToAgenda: () => void;
  onGoToContacts: () => void;
  onGoToProcesses: () => void;
  onDismissAlert: (alertId: string) => void;
  onLogWhatsappShare: (entry: {
    targetType: "CLIENT" | "AGENDA" | "ALERT";
    recipientLabel: string;
    phoneDigits: string;
    preview: string;
  }) => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState<AlertCategory>("ALL");
  const [showRead, setShowRead] = useState(false);

  const dismissedSet = useMemo(
    () => new Set(profile.dismissedAlertIds ?? []),
    [profile.dismissedAlertIds]
  );

  const allAlerts = useMemo<UnifiedAlertItem[]>(() => {
    const list: UnifiedAlertItem[] = [];

    // 1. Movimentações de Processos (Prazos críticos + Intimações + Movimentações recentes)
    for (const dl of deadlines) {
      if (dl.trafficLight === "RED" || dl.trafficLight === "OVERDUE" || !dl.conferido_por_humano) {
        list.push({
          id: `alert-dl-${dl.id}`,
          category: "PROCESSO",
          severity: dl.trafficLight === "OVERDUE" || dl.trafficLight === "RED" ? "HIGH" : "MEDIUM",
          title: `Prazo Fatal: ${dl.title}`,
          subtitle: `${dl.court} · ${dl.cnjNumber}`,
          detail: `Data fatal ${formatDateBr(dl.dueDate)} · conferido_por_humano: ${String(
            dl.conferido_por_humano
          )}`,
          dateIso: dl.dueDate,
          cnjNumber: dl.cnjNumber,
          actionLabel: "Revisar Prazo",
          onAction: onGoToDeadlines,
        });
      }
    }

    for (const intim of intimations) {
      list.push({
        id: `alert-intim-${intim.id}`,
        category: "PROCESSO",
        severity: "HIGH",
        title: `Intimação Não Aberta (Anti-Ciência) — ${intim.court}`,
        subtitle: `${intim.system} · ${intim.cnjNumber}`,
        detail: `Ciência tácita prevista em ${formatDateBr(
          intim.tacitScienceDeadlineDate
        )} · ${intim.summary.slice(0, 110)}`,
        dateIso: intim.expeditionDate,
        cnjNumber: intim.cnjNumber,
        actionLabel: "Abrir Fila",
        onAction: onGoToPublications,
      });
    }

    for (const mov of movements.slice(0, 12)) {
      list.push({
        id: `alert-mov-${mov.id}`,
        category: "PROCESSO",
        severity: mov.aiUrgency === "CRITICAL" || mov.aiUrgency === "HIGH" ? "HIGH" : "INFO",
        title: `Movimentação: ${mov.title}`,
        subtitle: `${mov.court} · ${mov.cnjNumber}`,
        detail: `${formatDateTimeBr(mov.occurredAt)} · ${mov.rawContent.slice(0, 120)}`,
        dateIso: mov.occurredAt,
        cnjNumber: mov.cnjNumber,
        actionLabel: "Ver Processo",
        onAction: onGoToProcesses,
      });
    }

    // 2. Notificações de Agenda (Audiências, Perícias e Compromissos pendentes)
    const nowMs = Date.now();
    for (const ev of events) {
      if (ev.completed) continue;
      const evMs = Date.parse(ev.startsAt);
      const diffHours = Number.isNaN(evMs) ? 999 : (evMs - nowMs) / 3_600_000;
      const severity: UnifiedAlertItem["severity"] =
        diffHours <= 24 ? "HIGH" : diffHours <= 168 ? "MEDIUM" : "INFO";
      list.push({
        id: `alert-ev-${ev.id}`,
        category: "AGENDA",
        severity,
        title: `Agenda: ${ev.title}`,
        subtitle: `${ev.type.replaceAll("_", " ")}${ev.cnjNumber ? ` · ${ev.cnjNumber}` : ""}`,
        detail: `${formatDateTimeBr(ev.startsAt)} · ${ev.locationOrLink}`,
        dateIso: ev.startsAt,
        cnjNumber: ev.cnjNumber,
        actionLabel: "Abrir Agenda",
        onAction: onGoToAgenda,
      });
    }

    // 3. Notificações de Contatos (Clientes & Atendimentos em aberto)
    for (const att of attendances) {
      if (att.status === "DONE") continue;
      list.push({
        id: `alert-att-${att.id}`,
        category: "CONTATO",
        severity: "MEDIUM",
        title: `Atendimento Pendente: ${att.clientName}`,
        subtitle: `Canal ${att.channel}${att.cnjNumber ? ` · ${att.cnjNumber}` : ""}`,
        detail: `${att.subject}${att.notes ? ` — ${att.notes.slice(0, 90)}` : ""}`,
        dateIso: att.createdAt,
        cnjNumber: att.cnjNumber,
        actionLabel: "Ver Contatos",
        onAction: onGoToContacts,
      });
    }

    for (const cl of clients.slice(0, 10)) {
      const missingEmail = !cl.email?.trim();
      list.push({
        id: `alert-cli-${cl.id}`,
        category: "CONTATO",
        severity: missingEmail ? "MEDIUM" : "INFO",
        title: missingEmail
          ? `Contato sem E-mail: ${cl.name}`
          : `Contato Sincronizável: ${cl.name}`,
        subtitle: `${cl.type} · ${cl.phone}${cl.email ? ` · ${cl.email}` : ""}`,
        detail: missingEmail
          ? "Complete o e-mail para habilitar notificações automáticas e sincronização Google/iCloud."
          : "Pronto para sincronização com Google Contatos, iPhone iCloud e compartilhamento WhatsApp.",
        dateIso: cl.createdAt,
        phone: cl.phone,
        actionLabel: "Abrir Contatos",
        onAction: onGoToContacts,
      });
    }

    return list;
  }, [
    deadlines,
    intimations,
    movements,
    events,
    clients,
    attendances,
    onGoToDeadlines,
    onGoToPublications,
    onGoToAgenda,
    onGoToContacts,
    onGoToProcesses,
  ]);

  const counts = useMemo(() => {
    const unread = allAlerts.filter((a) => !dismissedSet.has(a.id));
    return {
      total: unread.length,
      PROCESSO: unread.filter((a) => a.category === "PROCESSO").length,
      AGENDA: unread.filter((a) => a.category === "AGENDA").length,
      CONTATO: unread.filter((a) => a.category === "CONTATO").length,
    };
  }, [allAlerts, dismissedSet]);

  const visibleAlerts = useMemo(() => {
    return allAlerts.filter((a) => {
      if (!showRead && dismissedSet.has(a.id)) return false;
      if (categoryFilter !== "ALL" && a.category !== categoryFilter) return false;
      return true;
    });
  }, [allAlerts, categoryFilter, dismissedSet, showRead]);

  const recipientEmail = profile.notificationEmail || profile.email;

  return (
    <div className="space-y-5" data-testid="alerts-unified-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">Alertas</h2>
          <p className="text-xs text-slate-500">
            Central completa de alertas de movimentação de processos, notificações de agenda e
            notificações de contatos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">
            <ShieldCheck className="h-3.5 w-3.5" />
            Anti-Ciência Ativa
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowRead((v) => !v)}
          >
            {showRead ? "Ocultar Lidos" : "Mostrar Lidos"}
          </Button>
        </div>
      </div>

      {/* Cards resumo por categoria */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            { id: "ALL", label: "Todos os Alertas", count: counts.total, icon: Bell },
            { id: "PROCESSO", label: "Processos", count: counts.PROCESSO, icon: FolderOpen },
            { id: "AGENDA", label: "Agenda", count: counts.AGENDA, icon: CalendarDays },
            { id: "CONTATO", label: "Contatos", count: counts.CONTATO, icon: Users },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = categoryFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`alerts-filter-${tab.id.toLowerCase()}`}
              onClick={() => setCategoryFilter(tab.id)}
              className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                active
                  ? "border-[#0088e8] bg-sky-50/70 text-[#0077cc]"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div>
                <div className="text-[11px] font-medium">{tab.label}</div>
                <div className="text-xl font-bold">{tab.count}</div>
              </div>
              <Icon className="h-5 w-5 opacity-80" />
            </button>
          );
        })}
      </div>

      {/* Lista unificada de alertas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldAlert className="h-4 w-4 text-[#0088e8]" />
            Notificações Ativas ({visibleAlerts.length})
          </CardTitle>
          <CardDescription>
            Compartilhe qualquer alerta pelo WhatsApp configurado ou dispare por e-mail para{" "}
            <strong>{recipientEmail}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {visibleAlerts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-slate-400">
              Nenhum alerta pendente nesta categoria.
            </div>
          ) : (
            visibleAlerts.map((item) => {
              const isRead = dismissedSet.has(item.id);
              const waShare = buildWhatsappShareUrl(profile.whatsappConfig, {
                targetType: "ALERT",
                recipientPhone: item.phone,
                customBody: `[JusMonitor Alerta · ${item.category}]\n${item.title}\n${item.subtitle}\n${item.detail}`,
              });
              const mailHref = buildGenericEmailUrl({
                recipientEmail,
                subject: `[JusMonitor Alerta · ${item.category}] ${item.title}`,
                body: `${item.title}\n${item.subtitle}\n\n${item.detail}\n\nEnviado via Central de Alertas JusMonitor.`,
              });

              const borderClass =
                item.severity === "HIGH"
                  ? "border-red-200/80 bg-red-50/30"
                  : item.severity === "MEDIUM"
                    ? "border-amber-200/80 bg-amber-50/30"
                    : "border-slate-200 bg-white";

              return (
                <div
                  key={item.id}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-start sm:justify-between ${borderClass} ${
                    isRead ? "opacity-60" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          item.category === "PROCESSO"
                            ? "destructive"
                            : item.category === "AGENDA"
                              ? "info"
                              : "secondary"
                        }
                      >
                        {item.category}
                      </Badge>
                      {item.severity === "HIGH" && (
                        <Badge variant="warning">
                          <AlertTriangle className="h-3 w-3" />
                          Urgente
                        </Badge>
                      )}
                      <span className="font-semibold text-slate-900">{item.title}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-600">{item.subtitle}</div>
                    <p className="text-slate-600">{item.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {profile.whatsappConfig.enabled && (
                      <a
                        href={waShare.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() =>
                          onLogWhatsappShare({
                            targetType: "ALERT",
                            recipientLabel: item.title.slice(0, 48),
                            phoneDigits: waShare.digits,
                            preview: item.detail.slice(0, 80),
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <a
                      href={mailHref}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Mail className="h-3.5 w-3.5 text-[#0088e8]" />
                      E-mail
                    </a>
                    <Button size="sm" variant="outline" onClick={item.onAction}>
                      {item.actionLabel}
                    </Button>
                    {!isRead && (
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Marcar como lido"
                        onClick={() => onDismissAlert(item.id)}
                      >
                        <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
