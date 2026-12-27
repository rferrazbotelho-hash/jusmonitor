import type {
  ApiDeadlineRecord,
  ApiIntimationRecord,
} from "@/lib/api-client";
import { MOCK_OFFICE_NAME } from "@/data/mock-data";
import { formatDateBr } from "@/lib/utils";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeCsv(text: string): string {
  const safe = text.replaceAll('"', '""');
  return `"${safe}"`;
}

export function buildReportHtmlDocument(
  deadlines: ApiDeadlineRecord[],
  intimations: ApiIntimationRecord[]
): string {
  const generatedAt = new Date().toLocaleString("pt-BR");
  const unreviewedCount = deadlines.filter((d) => !d.conferido_por_humano).length;

  const deadlineRows = deadlines
    .map(
      (d) => `
      <tr>
        <td><strong>${escapeHtml(d.system)}</strong><br/><span style="color:#475569;font-size:10px;">${escapeHtml(d.court)}</span></td>
        <td style="font-family:monospace;font-size:10.5px;">${escapeHtml(d.cnjNumber)}<br/><span style="font-family:sans-serif;color:#334155;">${escapeHtml(d.partiesSummary)}</span></td>
        <td><strong>${formatDateBr(d.dueDate)}</strong><br/><span style="color:#475569;font-size:10px;">Início: ${formatDateBr(d.startDate)} (${d.effectiveDays} ${d.regime === "CPP_CALENDAR_DAYS" ? "dias corridos" : "dias úteis"})</span></td>
        <td><strong>${escapeHtml(d.suggestedAct)}</strong><br/><span style="color:#475569;font-size:10px;">Trecho literal: "${escapeHtml(d.literalExcerpt)}"</span></td>
        <td>${d.conferido_por_humano ? '<span style="color:#15803d;font-weight:700;">CONFERIDO</span>' : '<span style="color:#b91c1c;font-weight:700;">PENDENTE</span>'}</td>
      </tr>`
    )
    .join("");

  const intimationRows = intimations
    .map(
      (i) => `
      <tr>
        <td><strong>${escapeHtml(i.system)}</strong> · ${escapeHtml(i.court)}</td>
        <td style="font-family:monospace;font-size:10.5px;">${escapeHtml(i.cnjNumber)}</td>
        <td>${formatDateBr(i.expeditionDate)}</td>
        <td><strong>${formatDateBr(i.tacitScienceDeadlineDate)}</strong></td>
        <td>${escapeHtml(i.summary)}</td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Prazos e Atos Processuais — JusMonitor</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 11.5px; line-height: 1.45; }
    h1 { font-size: 18px; margin: 0 0 4px 0; color: #0f172a; }
    h2 { font-size: 13.5px; margin: 18px 0 8px 0; border-bottom: 1.5px solid #0f172a; padding-bottom: 4px; }
    .meta { color: #475569; font-size: 10.5px; margin-bottom: 12px; }
    .banner { background: #fef3c7; border: 1px solid #f59e0b; padding: 8px 10px; border-radius: 4px; font-size: 10.5px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.03em; }
    .footer { margin-top: 20px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 10px; color: #475569; }
  </style>
</head>
<body>
  <h1>JusMonitor — Relatório Nacional de Prazos e Atos Processuais</h1>
  <div class="meta">
    ${escapeHtml(MOCK_OFFICE_NAME)} | Gerado em: ${escapeHtml(generatedAt)}<br/>
    Cobertura Nacional: 93 Tribunais/Órgãos CNJ (PJe, JPE, eproc, SEEU, e-SAJ, PROJUDI) | READ_ONLY_SAFE_MODE = true
  </div>

  <div class="banner">
    <strong>CONFORMIDADE JURÍDICA:</strong> Datas fatais calculadas exclusivamente pelo motor determinístico (<code>prazo-calculator.ts</code> — CPC/CLT dias úteis e CPP/SEEU dias corridos). <strong>${unreviewedCount} prazo(s) ainda aguardam conferência humana obrigatória (conferido_por_humano: false).</strong>
  </div>

  <h2>1. Farol de Prazos e Atos Processuais a Realizar (${deadlines.length})</h2>
  <table>
    <thead>
      <tr>
        <th style="width:12%;">Sistema</th>
        <th style="width:22%;">Processo (CNJ) / Partes</th>
        <th style="width:17%;">Data Fatal</th>
        <th style="width:36%;">Ato Processual Sugerido &amp; Trecho Literal</th>
        <th style="width:13%;">Conferência</th>
      </tr>
    </thead>
    <tbody>${deadlineRows}</tbody>
  </table>

  <h2>2. Fila de Intimações Pendentes — SEM Ciência Automática (${intimations.length})</h2>
  <table>
    <thead>
      <tr>
        <th style="width:14%;">Tribunal / Sistema</th>
        <th style="width:22%;">Processo (CNJ)</th>
        <th style="width:12%;">Expedição</th>
        <th style="width:14%;">Ciência Tácita (+10d)</th>
        <th style="width:38%;">Resumo (Somente Leitura)</th>
      </tr>
    </thead>
    <tbody>${intimationRows}</tbody>
  </table>

  <div class="footer">
    Documento gerado pelo JusMonitor. Conferência obrigatória pelo(a) advogado(a) responsável antes do protocolo.
  </div>
</body>
</html>`;
}

export function buildDeadlinesCsv(deadlines: ApiDeadlineRecord[]): string {
  const header = [
    "Sistema",
    "Tribunal",
    "CNJ",
    "Partes",
    "Regime",
    "Inicio",
    "Data Fatal",
    "Dias",
    "Status",
    "Conferido Por Humano",
    "Ato Sugerido",
    "SHA-256",
  ].join(",");

  const rows = deadlines.map((d) =>
    [
      escapeCsv(d.system),
      escapeCsv(d.court),
      escapeCsv(d.cnjNumber),
      escapeCsv(d.partiesSummary),
      escapeCsv(d.regime),
      escapeCsv(formatDateBr(d.startDate)),
      escapeCsv(formatDateBr(d.dueDate)),
      String(d.effectiveDays),
      escapeCsv(d.status),
      String(d.conferido_por_humano),
      escapeCsv(d.suggestedAct),
      escapeCsv(d.sha256Hash),
    ].join(",")
  );

  return `\ufeff${[header, ...rows].join("\n")}`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
