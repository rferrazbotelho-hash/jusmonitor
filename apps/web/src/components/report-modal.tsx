"use client";

import type {
  ApiDeadlineRecord,
  ApiIntimationRecord,
} from "@/lib/api-client";
import {
  buildDeadlinesCsv,
  buildReportHtmlDocument,
  triggerFileDownload,
} from "@/lib/report-export";
import { Button } from "@/components/ui/button";
import { ReportDocument } from "@/components/report-document";
import {
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  X,
} from "lucide-react";
import Link from "next/link";

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  deadlines: ApiDeadlineRecord[];
  intimations: ApiIntimationRecord[];
}

export function ReportModal({
  open,
  onClose,
  deadlines,
  intimations,
}: ReportModalProps) {
  if (!open) return null;

  const handlePrintPdf = () => window.print();

  const handleDownloadWord = () => {
    const html = buildReportHtmlDocument(deadlines, intimations);
    triggerFileDownload(
      `\ufeff${html}`,
      "jusmonitor-relatorio-prazos-atos.doc",
      "application/msword;charset=utf-8"
    );
  };

  const handleDownloadHtml = () => {
    const html = buildReportHtmlDocument(deadlines, intimations);
    triggerFileDownload(
      html,
      "jusmonitor-relatorio-prazos-atos-A4.html",
      "text/html;charset=utf-8"
    );
  };

  const handleDownloadCsv = () => {
    const csv = buildDeadlinesCsv(deadlines);
    triggerFileDownload(
      csv,
      "jusmonitor-prazos-deterministico.csv",
      "text/csv;charset=utf-8"
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/60 backdrop-blur-xs print:static print:block print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-label="Relatório de Prazos e Atos Processuais"
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-slate-900" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Pré-visualização A4 — Relatório de Prazos e Atos
            </div>
            <div className="text-xs text-slate-500">
              Impressão PDF (A4), Word editável (.doc), HTML A4 e Planilha CSV
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" size="sm" onClick={handlePrintPdf}>
            <Printer className="h-4 w-4" />
            Imprimir / PDF (A4)
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadWord}>
            <Download className="h-4 w-4" />
            Word (.doc)
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadHtml}>
            <FileCode2 className="h-4 w-4" />
            HTML A4
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadCsv}>
            <FileSpreadsheet className="h-4 w-4" />
            CSV
          </Button>
          <Link
            href="/relatorio"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Página A4
          </Link>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-slate-100 p-6 print:overflow-visible print:bg-white print:p-0">
        <ReportDocument deadlines={deadlines} intimations={intimations} />
      </div>
    </div>
  );
}
