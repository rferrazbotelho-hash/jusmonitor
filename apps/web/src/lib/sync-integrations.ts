"use client";

import { normalizeWhatsappDigits } from "@jusmonitor/shared";
import type {
  ApiClientRecord,
  ApiEventRecord,
  WhatsappConfig,
  WorkspaceProfile,
} from "@/lib/api-client";

export interface WhatsappShareContext {
  targetType: "CLIENT" | "AGENDA" | "ALERT";
  recipientPhone?: string;
  recipientName?: string;
  title?: string;
  dateTimeBr?: string;
  location?: string;
  cnjNumber?: string | null;
  customBody?: string;
}

function escapeIcsText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll("\n", "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
}

function toIcsUtcStamp(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) {
    return new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  }
  return dt.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}

function addMinutesIso(isoDate: string, minutes: number): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return new Date(Date.now() + minutes * 60_000).toISOString();
  return new Date(dt.getTime() + minutes * 60_000).toISOString();
}

export function triggerBrowserDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* =========================================================================
 * GOOGLE AGENDA + IPHONE ICLOUD (.ICS RFC 5545)
 * ========================================================================= */

export function buildGoogleCalendarUrl(
  ev: ApiEventRecord,
  guestEmail?: string
): string {
  const start = toIcsUtcStamp(ev.startsAt);
  const end = toIcsUtcStamp(addMinutesIso(ev.startsAt, 60));
  const detailsLines = [
    `Tipo: ${ev.type.replaceAll("_", " ")}`,
    ev.cnjNumber ? `Processo CNJ: ${ev.cnjNumber}` : "",
    ev.responsibleLawyer ? `Responsável: ${ev.responsibleLawyer}` : "",
    ev.notes ? `Observações: ${ev.notes}` : "",
    "Gerado automaticamente pelo JusMonitor",
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${start}/${end}`,
    location: ev.locationOrLink || "",
    details: detailsLines.join("\n"),
  });
  if (guestEmail?.trim()) {
    params.set("add", guestEmail.trim());
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function generateIcsForEvents(
  events: ApiEventRecord[],
  organizerEmail?: string
): string {
  const nowStamp = toIcsUtcStamp(new Date().toISOString());
  const vevents = events.map((ev) => {
    const dtStart = toIcsUtcStamp(ev.startsAt);
    const dtEnd = toIcsUtcStamp(addMinutesIso(ev.startsAt, 60));
    const description = [
      `Tipo: ${ev.type.replaceAll("_", " ")}`,
      ev.cnjNumber ? `Processo CNJ: ${ev.cnjNumber}` : "",
      ev.responsibleLawyer ? `Responsável: ${ev.responsibleLawyer}` : "",
      ev.notes || "",
    ]
      .filter(Boolean)
      .join("\n");

    const lines = [
      "BEGIN:VEVENT",
      `UID:${ev.id}@jusmonitor.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `LOCATION:${escapeIcsText(ev.locationOrLink || "JusMonitor")}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      organizerEmail ? `ORGANIZER;CN=JusMonitor:mailto:${organizerEmail}` : "",
      "BEGIN:VALARM",
      "TRIGGER:-PT30M",
      "ACTION:DISPLAY",
      `DESCRIPTION:Lembrete JusMonitor: ${escapeIcsText(ev.title)}`,
      "END:VALARM",
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:Amanhã: ${escapeIcsText(ev.title)}`,
      "END:VALARM",
      "END:VEVENT",
    ].filter(Boolean);
    return lines.join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//JusMonitor//Agenda Juridica//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:JusMonitor Agenda Jurídica",
    ...vevents,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function downloadEventIcs(ev: ApiEventRecord, organizerEmail?: string): void {
  const ics = generateIcsForEvents([ev], organizerEmail);
  const slug = ev.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  triggerBrowserDownload(ics, `jusmonitor-${slug || ev.id}.ics`, "text/calendar;charset=utf-8");
}

export function downloadAllEventsIcs(
  events: ApiEventRecord[],
  organizerEmail?: string
): void {
  const ics = generateIcsForEvents(events, organizerEmail);
  triggerBrowserDownload(
    ics,
    `jusmonitor-agenda-completa-${new Date().toISOString().slice(0, 10)}.ics`,
    "text/calendar;charset=utf-8"
  );
}

/* =========================================================================
 * GOOGLE CONTATOS (CSV) + IPHONE ICLOUD (VCARD 3.0 .VCF)
 * ========================================================================= */

export function generateVCardForClients(clients: ApiClientRecord[]): string {
  return clients
    .map((cl) => {
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `FN:${cl.name}`,
        `N:${cl.name};;;;`,
        cl.type === "PJ" ? `ORG:${cl.name}` : "",
        cl.phone ? `TEL;TYPE=CELL,VOICE:${cl.phone}` : "",
        cl.email ? `EMAIL;TYPE=INTERNET:${cl.email}` : "",
        `NOTE:Cliente JusMonitor (${cl.type}) · Doc: ${cl.documentMasked}${
          cl.notes ? ` · ${cl.notes}` : ""
        }`,
        "END:VCARD",
      ].filter(Boolean);
      return lines.join("\r\n");
    })
    .join("\r\n");
}

export function downloadClientsVCard(
  clients: ApiClientRecord[],
  fileName?: string
): void {
  const vcf = generateVCardForClients(clients);
  triggerBrowserDownload(
    vcf,
    fileName || `jusmonitor-contatos-icloud-${new Date().toISOString().slice(0, 10)}.vcf`,
    "text/vcard;charset=utf-8"
  );
}

export function generateGoogleContactsCsv(clients: ApiClientRecord[]): string {
  const header = ["Name", "E-mail 1 - Value", "Phone 1 - Type", "Phone 1 - Value", "Notes"];
  const esc = (v: string) => `"${(v || "").replaceAll('"', '""')}"`;
  const rows = clients.map((cl) =>
    [
      esc(cl.name),
      esc(cl.email),
      esc("Mobile"),
      esc(cl.phone),
      esc(`Cliente JusMonitor (${cl.type}) · ${cl.documentMasked} ${cl.notes || ""}`.trim()),
    ].join(",")
  );
  return [header.join(","), ...rows].join("\r\n");
}

export function downloadGoogleContactsCsv(clients: ApiClientRecord[]): void {
  const csv = generateGoogleContactsCsv(clients);
  triggerBrowserDownload(
    csv,
    `jusmonitor-google-contatos-${new Date().toISOString().slice(0, 10)}.csv`,
    "text/csv;charset=utf-8"
  );
}

/* =========================================================================
 * GOOGLE DRIVE BACKUP BUNDLE
 * ========================================================================= */

export function downloadGoogleDriveBackupBundle(params: {
  profile: WorkspaceProfile;
  events: ApiEventRecord[];
  clients: ApiClientRecord[];
}): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    source: "JusMonitor Cloud Sync",
    lawyer: params.profile.lawyerName,
    oab: params.profile.oabNumber ? `OAB/${params.profile.oabUf} ${params.profile.oabNumber}` : "",
    eventsCount: params.events.length,
    clientsCount: params.clients.length,
    events: params.events,
    clients: params.clients,
  };
  triggerBrowserDownload(
    JSON.stringify(payload, null, 2),
    `jusmonitor-backup-google-drive-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json;charset=utf-8"
  );
}

/* =========================================================================
 * NOTIFICAÇÃO AUTOMÁTICA POR E-MAIL (MAILTO ESTRUTURADO)
 * ========================================================================= */

export function buildEventEmailUrl(
  ev: ApiEventRecord,
  recipientEmail: string,
  profile: WorkspaceProfile
): string {
  const subject = `[JusMonitor Agenda] ${ev.title} (${ev.startsAt.slice(0, 10)})`;
  const body = [
    `Olá,`,
    "",
    `Segue compromisso registrado automaticamente na Agenda JusMonitor:`,
    "",
    `• Compromisso: ${ev.title}`,
    `• Tipo: ${ev.type.replaceAll("_", " ")}`,
    `• Data/Hora: ${ev.startsAt.replace("T", " ").slice(0, 16)}`,
    `• Local / Link: ${ev.locationOrLink}`,
    ev.cnjNumber ? `• Processo CNJ: ${ev.cnjNumber}` : "",
    ev.notes ? `• Observações: ${ev.notes}` : "",
    "",
    `Link para adicionar ao Google Agenda:`,
    buildGoogleCalendarUrl(ev, recipientEmail),
    "",
    `Atenciosamente,`,
    `${profile.lawyerName}${profile.contactPhone ? ` · Tel: ${profile.contactPhone}` : ""}`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export function buildGenericEmailUrl(params: {
  recipientEmail: string;
  subject: string;
  body: string;
}): string {
  return `mailto:${encodeURIComponent(params.recipientEmail)}?subject=${encodeURIComponent(
    params.subject
  )}&body=${encodeURIComponent(params.body)}`;
}

/* =========================================================================
 * COMPARTILHAMENTO WHATSAPP (CONFORME CONFIGURAÇÃO DA ALÇA WHATSAPP)
 * ========================================================================= */

export function buildWhatsappMessage(
  config: WhatsappConfig,
  ctx: WhatsappShareContext
): string {
  if (ctx.customBody?.trim()) {
    const sig = config.autoAttachSignature && config.signature ? `\n\n${config.signature}` : "";
    return `${ctx.customBody.trim()}${sig}`;
  }

  const template =
    ctx.targetType === "AGENDA"
      ? config.agendaTemplate
      : config.clientTemplate;

  const filled = template
    .replaceAll("{nome}", ctx.recipientName || "Cliente")
    .replaceAll("{titulo}", ctx.title || "Atualização Jurídica")
    .replaceAll("{data}", ctx.dateTimeBr || new Date().toLocaleDateString("pt-BR"))
    .replaceAll("{local}", ctx.location || "Conforme agendado")
    .replaceAll("{cnj}", ctx.cnjNumber || "Não vinculado")
    .replaceAll("{assinatura}", config.signature || "Equipe Jurídica JusMonitor");

  if (
    config.autoAttachSignature &&
    config.signature &&
    !filled.includes(config.signature)
  ) {
    return `${filled}\n\n${config.signature}`;
  }
  return filled;
}

export function buildWhatsappShareUrl(
  config: WhatsappConfig,
  ctx: WhatsappShareContext
): { url: string; digits: string; message: string; usedConfiguredContact: boolean } {
  const directDigits = ctx.recipientPhone ? normalizeWhatsappDigits(ctx.recipientPhone) : "";
  const configuredDigits = config.contactNumber
    ? normalizeWhatsappDigits(config.contactNumber)
    : "";
  const digits = directDigits || configuredDigits;
  const usedConfiguredContact = !directDigits && Boolean(configuredDigits);
  const message = buildWhatsappMessage(config, ctx);
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  return {
    url: `${base}?text=${encodeURIComponent(message)}`,
    digits,
    message,
    usedConfiguredContact,
  };
}
