"use client";

import { useEffect, useState } from "react";
import {
  jusApi,
  type ApiDeadlineRecord,
  type ApiIntimationRecord,
} from "@/lib/api-client";
import {
  buildDeadlinesCsv,
  buildReportHtmlDocument,
  triggerFileDownload,
} from "@/lib/report-export";
import { ReportDocument } from "@/components/report-document";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, FileCode2, FileSpreadsheet, Printer } from "lucide-react";
import Link from "next/link";

export default function StandaloneReportPage() {
  const [deadlines, setDeadlines] = useState<ApiDeadlineRecord[]>([]);
  const [intimations, setIntimations] = useState<ApiIntimationRecord[]>([]);

  useEffect(() => {
    void jusApi.getDashboard().then(({ data }) => {
      setDeadlines(data.deadlines);
      setIntimations(data.intimations);
    });
  }, []);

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
    <div className="min-h-screen overflow-x-hidden bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 sm:px-0">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Dashboard
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" size="sm" onClick={() => window.print()}>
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
        </div>
      </div>

      <div className="px-4 sm:px-0 print:px-0">
        <ReportDocument deadlines={deadlines} intimations={intimations} />
      </div>
    </div>
  );
}
