"use client";

import { useMemo, useState } from "react";
import type { LegalEventType } from "@jusmonitor/shared";
import {
  jusApi,
  type ApiClientRecord,
  type ApiDeadlineRecord,
  type ApiEventRecord,
  type ApiProcessRecord,
  type CloudSyncConfig,
  type WorkspaceProfile,
} from "@/lib/api-client";
import {
  buildGoogleCalendarUrl,
  buildWhatsappShareUrl,
  downloadAllEventsIcs,
  downloadEventIcs,
  downloadGoogleDriveBackupBundle,
} from "@/lib/sync-integrations";
import { formatDateBr, formatDateTimeBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  HardDrive,
  MessageCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function eventColorClasses(type: LegalEventType, completed: boolean): string {
  if (completed) return "bg-slate-100 text-slate-500 line-through border-slate-200";
  if (type === "AUDIENCIA_INSTRUCAO" || type === "AUDIENCIA_CONCILIACAO" || type === "SUSTENTACAO_ORAL") {
    return "bg-[#0088e8]/12 text-[#0066b3] border-[#0088e8]/30";
  }
  if (type === "PERICIA" || type === "DESPACHO_JUIZ") {
    return "bg-violet-50 text-violet-800 border-violet-200";
  }
  return "bg-emerald-50 text-emerald-800 border-emerald-200";
}

export function GoogleStyleCalendar({
  profile,
  events,
  deadlines,
  processes,
  clients,
  onEventCreated,
  onEventToggled,
  onEventDeleted,
  onUpdateSyncConfig,
  onLogWhatsappShare,
}: {
  profile: WorkspaceProfile;
  events: ApiEventRecord[];
  deadlines: ApiDeadlineRecord[];
  processes: ApiProcessRecord[];
  clients: ApiClientRecord[];
  onEventCreated: (ev: ApiEventRecord) => void;
  onEventToggled: (ev: ApiEventRecord) => void;
  onEventDeleted: (id: string) => void;
  onUpdateSyncConfig: (patch: Partial<CloudSyncConfig>) => Promise<void>;
  onLogWhatsappShare: (entry: {
    targetType: "CLIENT" | "AGENDA" | "ALERT";
    recipientLabel: string;
    phoneDigits: string;
    preview: string;
  }) => void;
}) {
  const todayYmd = toYmd(new Date());
  const [viewMode, setViewMode] = useState<"month" | "week" | "list">("month");
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string>(todayYmd);
  const [showSyncSettings, setShowSyncSettings] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Form Novo Compromisso
  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState<LegalEventType>("AUDIENCIA_INSTRUCAO");
  const [evDate, setEvDate] = useState(todayYmd);
  const [evTime, setEvTime] = useState("14:00");
  const [evLocation, setEvLocation] = useState("");
  const [evCnj, setEvCnj] = useState("");
  const [saving, setSaving] = useState(false);

  const sync = profile.syncConfig;
  const recipientEmail = profile.notificationEmail || profile.email;

  // Grade do mês (42 células — 6 semanas)
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const cells: Array<{ ymd: string; day: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(year, month, 1 - startOffset + i);
      cells.push({
        ymd: toYmd(d),
        day: d.getDate(),
        inMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [cursorDate]);

  // Semana atual em torno de cursorDate
  const weekCells = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { ymd: toYmd(d), day: d.getDate(), weekday: WEEKDAYS[i] };
    });
  }, [cursorDate]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, ApiEventRecord[]>();
    for (const ev of events) {
      const day = ev.startsAt.slice(0, 10);
      const arr = map.get(day) ?? [];
      arr.push(ev);
      map.set(day, arr);
    }
    return map;
  }, [events]);

  const deadlinesByDay = useMemo(() => {
    const map = new Map<string, ApiDeadlineRecord[]>();
    for (const dl of deadlines) {
      const day = dl.dueDate.slice(0, 10);
      const arr = map.get(day) ?? [];
      arr.push(dl);
      map.set(day, arr);
    }
    return map;
  }, [deadlines]);

  const selectedDayEvents = eventsByDay.get(selectedDay) ?? [];
  const selectedDayDeadlines = deadlinesByDay.get(selectedDay) ?? [];

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === "week") next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursorDate(next);
  };

  const handleOpenNewForDay = (dayYmd: string) => {
    setEvDate(dayYmd);
    setShowNewModal(true);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await jusApi.createEvent({
        title: evTitle.trim(),
        type: evType,
        startsAt: `${evDate}T${evTime}:00-03:00`,
        locationOrLink: evLocation.trim() || "Videoconferência / Fórum",
        cnjNumber: evCnj || undefined,
        responsibleLawyer: profile.lawyerName || "Advogado(a)",
      });
      onEventCreated(created);
      setSelectedDay(evDate);
      if (sync.autoGenerateCalendarOnCreate && sync.googleCalendarEnabled) {
        downloadEventIcs(created, recipientEmail);
        setSyncNotice(
          `Compromisso "${created.title}" agendado! Arquivo .ics gerado automaticamente para o Google Agenda.`
        );
      } else {
        setSyncNotice(`Compromisso "${created.title}" adicionado à agenda.`);
      }
      setEvTitle("");
      setEvLocation("");
      setEvCnj("");
      setShowNewModal(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="agenda-cloud-sync-card">
      {/* Barra superior estilo Google Agenda */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            data-testid="calendar-new-event-btn"
            onClick={() => handleOpenNewForDay(selectedDay)}
            className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
          >
            <Plus className="h-4 w-4" />
            Criar Evento
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const now = new Date();
              setCursorDate(now);
              setSelectedDay(toYmd(now));
            }}
          >
            Hoje
          </Button>
          <div className="inline-flex items-center">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              aria-label="Período anterior"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              aria-label="Próximo período"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">
            {MONTHS_PT[cursorDate.getMonth()]} {cursorDate.getFullYear()}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            {(
              [
                { id: "month", label: "Mês" },
                { id: "week", label: "Semana" },
                { id: "list", label: "Lista" },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id)}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  viewMode === v.id ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowSyncSettings((v) => !v)}
          >
            <Cloud className="h-3.5 w-3.5 text-[#0088e8]" />
            Google Agenda
          </Button>
        </div>
      </div>

      {/* Painel recolhível de Sincronização (Google Agenda & Google Drive) */}
      {showSyncSettings && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-sky-950">
              Integração Google Agenda &amp; Google Drive
            </span>
            <a
              href="https://calendar.google.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0077cc] hover:underline"
            >
              Abrir Google Agenda
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sync.googleCalendarEnabled}
                onChange={(e) => void onUpdateSyncConfig({ googleCalendarEnabled: e.target.checked })}
                className="accent-[#0088e8]"
              />
              Google Agenda
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sync.autoGenerateCalendarOnCreate}
                onChange={(e) =>
                  void onUpdateSyncConfig({ autoGenerateCalendarOnCreate: e.target.checked })
                }
                className="accent-[#0088e8]"
              />
              Exportar .ics para Google Agenda ao criar
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadAllEventsIcs(events, recipientEmail);
                setSyncNotice("Agenda completa (.ics) baixada para importar no Google Agenda.");
              }}
            >
              <Download className="h-3.5 w-3.5 text-[#0088e8]" />
              Exportar .ics (Google Agenda)
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadGoogleDriveBackupBundle({ profile, events, clients });
                setSyncNotice("Backup JSON para Google Drive baixado.");
              }}
            >
              <HardDrive className="h-3.5 w-3.5 text-emerald-700" />
              Backup Google Drive
            </Button>
          </div>
        </div>
      )}

      {syncNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
          {syncNotice}
        </div>
      )}

      {/* Corpo principal: Calendário Visual + Painel do Dia Selecionado */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {viewMode === "month" && (
            <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold text-slate-500">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-2">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                {monthCells.map((cell) => {
                  const dayEvents = eventsByDay.get(cell.ymd) ?? [];
                  const dayDeadlines = deadlinesByDay.get(cell.ymd) ?? [];
                  const isToday = cell.ymd === todayYmd;
                  const isSelected = cell.ymd === selectedDay;
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedDay(cell.ymd)}
                      className={`min-h-[72px] sm:min-h-[88px] p-1.5 text-left align-top transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-sky-50/70 ring-1 ring-inset ring-[#0088e8]"
                          : cell.inMonth
                            ? "bg-white hover:bg-slate-50/70"
                            : "bg-slate-50/50 text-slate-400"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isToday ? "bg-[#0088e8] text-white" : "text-slate-700"
                          }`}
                        >
                          {cell.day}
                        </span>
                        {dayEvents.length + dayDeadlines.length > 0 && (
                          <span className="text-[9px] font-bold text-slate-400">
                            {dayEvents.length + dayDeadlines.length}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {dayDeadlines.slice(0, 1).map((dl) => (
                          <div
                            key={dl.id}
                            className="truncate rounded border border-red-200 bg-red-50 px-1 py-0.5 text-[9px] font-semibold text-red-700"
                          >
                            Prazo: {dl.title}
                          </div>
                        ))}
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`truncate rounded border px-1 py-0.5 text-[9px] font-medium ${eventColorClasses(
                              ev.type,
                              ev.completed
                            )}`}
                          >
                            {ev.startsAt.slice(11, 16)} {ev.title}
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === "week" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              {weekCells.map((cell) => {
                const dayEvents = eventsByDay.get(cell.ymd) ?? [];
                const dayDeadlines = deadlinesByDay.get(cell.ymd) ?? [];
                const isToday = cell.ymd === todayYmd;
                return (
                  <div
                    key={cell.ymd}
                    onClick={() => setSelectedDay(cell.ymd)}
                    className={`rounded-xl border p-2.5 text-xs cursor-pointer ${
                      cell.ymd === selectedDay
                        ? "border-[#0088e8] bg-sky-50/40"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        {cell.weekday}
                      </span>
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          isToday ? "bg-[#0088e8] text-white" : "text-slate-800"
                        }`}
                      >
                        {cell.day}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {dayDeadlines.map((dl) => (
                        <div
                          key={dl.id}
                          className="rounded border border-red-200 bg-red-50 p-1.5 text-[10px] font-semibold text-red-800"
                        >
                          Prazo: {dl.title}
                        </div>
                      ))}
                      {dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`rounded border p-1.5 text-[10px] ${eventColorClasses(
                            ev.type,
                            ev.completed
                          )}`}
                        >
                          <div className="font-bold">{ev.startsAt.slice(11, 16)}</div>
                          <div className="truncate">{ev.title}</div>
                        </div>
                      ))}
                      {dayEvents.length === 0 && dayDeadlines.length === 0 && (
                        <div className="py-3 text-center text-[10px] text-slate-300">Livre</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === "list" && (
            <Card className="border-slate-200/80">
              <CardContent className="p-4 space-y-2 text-xs">
                {events.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">
                    Nenhum evento agendado ainda. Clique em <strong>Criar Evento</strong> acima.
                  </div>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => setSelectedDay(ev.startsAt.slice(0, 10))}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateTimeBr(ev.startsAt)} · {ev.locationOrLink}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={ev.completed ? "success" : "info"}>
                          {ev.completed ? "Realizado" : ev.type.replaceAll("_", " ")}
                        </Badge>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await jusApi.deleteEvent(ev.id);
                            onEventDeleted(ev.id);
                            setSyncNotice(`Compromisso "${ev.title}" apagado da agenda.`);
                          }}
                          title="Apagar agendamento"
                          className="rounded-md border border-red-200 p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Coluna Direita: Detalhes do Dia Selecionado */}
        <Card className="lg:col-span-4 border-slate-200/80">
          <CardContent className="p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Dia Selecionado
                </div>
                <div className="text-sm font-bold text-slate-900">{formatDateBr(selectedDay)}</div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleOpenNewForDay(selectedDay)}
              >
                <Plus className="h-3.5 w-3.5" />
                Agendar
              </Button>
            </div>

            {selectedDayDeadlines.map((dl) => (
              <div
                key={dl.id}
                className="rounded-lg border border-red-200 bg-red-50/60 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <Badge variant="destructive">Prazo Fatal</Badge>
                  <span className="font-mono text-[10px] text-red-700">{dl.court}</span>
                </div>
                <div className="font-semibold text-slate-900">{dl.title}</div>
                <div className="font-mono text-[10px] text-slate-600">{dl.cnjNumber}</div>
              </div>
            ))}

            {selectedDayEvents.length === 0 && selectedDayDeadlines.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-slate-400">
                Sem compromissos neste dia.
              </div>
            ) : (
              selectedDayEvents.map((ev) => {
                const wa = buildWhatsappShareUrl(profile.whatsappConfig, {
                  targetType: "AGENDA",
                  recipientName: profile.whatsappConfig.contactName || profile.lawyerName,
                  title: ev.title,
                  dateTimeBr: formatDateTimeBr(ev.startsAt),
                  location: ev.locationOrLink,
                  cnjNumber: ev.cnjNumber,
                });
                return (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {ev.startsAt.slice(11, 16)} · {ev.locationOrLink}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await jusApi.toggleEvent(ev.id);
                            onEventToggled(updated);
                          }}
                          title="Marcar realizado"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid="calendar-delete-event-btn"
                          onClick={async () => {
                            await jusApi.deleteEvent(ev.id);
                            onEventDeleted(ev.id);
                            setSyncNotice(`Compromisso "${ev.title}" apagado da agenda.`);
                          }}
                          title="Apagar agendamento"
                          className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                      <a
                        href={buildGoogleCalendarUrl(ev, recipientEmail)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 text-[10px] font-semibold text-[#0077cc]"
                      >
                        <CalendarDays className="h-3 w-3" />
                        Google
                      </a>
                      {profile.whatsappConfig.enabled && (
                        <a
                          href={wa.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() =>
                            onLogWhatsappShare({
                              targetType: "AGENDA",
                              recipientLabel: ev.title,
                              phoneDigits: wa.digits,
                              preview: wa.message.slice(0, 80),
                            })
                          }
                          className="inline-flex h-7 items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 text-[10px] font-semibold text-emerald-800"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await jusApi.deleteEvent(ev.id);
                          onEventDeleted(ev.id);
                          setSyncNotice(`Compromisso "${ev.title}" apagado da agenda.`);
                        }}
                        className="ml-auto inline-flex h-7 items-center gap-1 rounded border border-red-200 bg-red-50/70 px-2 text-[10px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Apagar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Rápido: Criar Evento */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Novo Compromisso</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-3 text-xs">
              <input
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Título (ex.: Audiência de Instrução)"
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={evType}
                  onChange={(e) => setEvType(e.target.value as LegalEventType)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="AUDIENCIA_INSTRUCAO">Audiência de Instrução</option>
                  <option value="AUDIENCIA_CONCILIACAO">Audiência de Conciliação</option>
                  <option value="SUSTENTACAO_ORAL">Sustentação Oral</option>
                  <option value="PERICIA">Perícia</option>
                  <option value="DESPACHO_JUIZ">Despacho / Balcão Virtual</option>
                  <option value="REUNIAO_CLIENTE">Reunião com Cliente</option>
                </select>
                <select
                  value={evCnj}
                  onChange={(e) => setEvCnj(e.target.value)}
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
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
                <input
                  type="time"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
              </div>
              <input
                type="text"
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="Local ou link da videoconferência"
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
                required
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowNewModal(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={saving}
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  {saving ? "Salvando..." : "Salvar Evento"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
