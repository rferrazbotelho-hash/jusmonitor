"use client";

import { useState } from "react";
import {
  formatRaioXReportText,
  runRaioXPreProtocolo,
  type RaioXReport,
} from "@jusmonitor/shared";
import type { ApiDocumentRecord } from "@/lib/api-client";
import { triggerFileDownload } from "@/lib/report-export";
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
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileSearch,
  Scale,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";

interface RaioXPanelProps {
  documents: ApiDocumentRecord[];
}

function extractTextFromDocument(doc: ApiDocumentRecord): string | null {
  const url = doc.fileDataUrl;
  if (!url || !url.startsWith("data:text/")) return null;
  const commaIdx = url.indexOf(",");
  if (commaIdx < 0) return null;
  const meta = url.slice(0, commaIdx);
  const payload = url.slice(commaIdx + 1);
  try {
    if (meta.includes(";base64")) {
      const bin = atob(payload);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return new TextDecoder("utf-8").decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

export function RaioXPreProtocoloPanel({ documents }: RaioXPanelProps) {
  const [documentLabel, setDocumentLabel] = useState("");
  const [petitionText, setPetitionText] = useState("");
  const [attachmentsList, setAttachmentsList] = useState("");
  const [report, setReport] = useState<RaioXReport | null>(null);
  const [copied, setCopied] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const handleLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice(null);
    const isTextLike =
      file.type.startsWith("text/") || /\.(txt|md|csv|html|rtf|json)$/i.test(file.name);
    if (!isTextLike) {
      setUploadNotice(
        `O arquivo "${file.name}" não é texto puro (.txt/.md). Copie o texto do seu editor (Word/PDF) e cole no campo abaixo para auditar com 100% de precisão.`
      );
      e.target.value = "";
      return;
    }
    const content = await file.text();
    setPetitionText(content);
    if (!documentLabel.trim()) {
      setDocumentLabel(file.name.replace(/\.[^.]+$/, ""));
    }
    setUploadNotice(`Texto carregado de "${file.name}" (${content.length} caracteres).`);
    e.target.value = "";
  };

  const handleLoadSavedDocument = (docId: string) => {
    const doc = documents.find((d) => d.id === docId);
    if (!doc) return;
    setDocumentLabel(doc.title);
    const extracted = extractTextFromDocument(doc);
    if (extracted) {
      setPetitionText(extracted);
      setUploadNotice(`Documento "${doc.title}" carregado para auditoria.`);
    } else {
      setUploadNotice(
        `O arquivo "${doc.fileName}" é binário (ex.: PDF/DOCX). Cole o texto da peça no campo abaixo para executar o Raio X.`
      );
    }
  };

  const handleRunAudit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = runRaioXPreProtocolo({
      text: petitionText,
      attachmentsList,
      documentLabel: documentLabel.trim() || "Petição / Peça Jurídica",
    });
    setReport(result);
    setCopied(false);
  };

  const handleCopyReport = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(formatRaioXReportText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadReport = () => {
    if (!report) return;
    const slug = (report.documentLabel || "peca")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    triggerFileDownload(
      formatRaioXReportText(report),
      `raio-x-pre-protocolo-${slug || "peca"}.txt`,
      "text/plain;charset=utf-8"
    );
  };

  const textDocuments = documents.filter((d) => Boolean(d.fileDataUrl?.startsWith("data:text/")));

  return (
    <div className="space-y-4" data-testid="raio-x-panel">
      {/* Cabeçalho informativo */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-sky-50/70 to-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">
                <FileSearch className="h-3 w-3" />
                Auditoria Pré-Protocolo
              </Badge>
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                100% Local &amp; Determinístico
              </Badge>
            </div>
            <h3 className="text-base font-bold text-slate-950 sm:text-lg">
              Raio X Pré-Protocolo — Conferência de Erros de Desatenção
            </h3>
            <p className="max-w-3xl text-xs text-slate-600 leading-relaxed">
              Varre a peça inteira antes do protocolo procurando placeholders esquecidos (
              <code>[CIDADE]</code>, <code>XXXX</code>), CPF/CNPJ com dígito verificador inválido,
              anexos órfãos, datas impossíveis, divergência entre valor numérico e por extenso,
              numeração quebrada, fechamento/OAB incompletos, sobras de outro caso e avisos de IA
              colados no texto. <strong>Não avalia mérito nem substitui sua revisão final.</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Formulário de Entrada */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">1. Informe o texto da peça e (opcional) a lista de anexos</CardTitle>
          <CardDescription>
            O texto é auditado diretamente no seu dispositivo, sem envio para servidores externos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRunAudit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <label className="mb-1 block font-semibold text-slate-700">
                  Identificação da Peça (opcional)
                </label>
                <input
                  type="text"
                  data-testid="raio-x-label-input"
                  value={documentLabel}
                  onChange={(e) => setDocumentLabel(e.target.value)}
                  placeholder="Ex.: Petição Inicial — Ação de Indenização"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>

              <div className="md:col-span-4">
                <label className="mb-1 block font-semibold text-slate-700">
                  Carregar documento salvo da OAB
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleLoadSavedDocument(e.target.value);
                  }}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                >
                  <option value="">
                    {textDocuments.length > 0
                      ? `Selecionar documento (${textDocuments.length} em texto)`
                      : "Nenhum documento em texto salvo ainda"}
                  </option>
                  {textDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-end">
                <label className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 font-semibold text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" />
                  Abrir .txt / .md
                  <input
                    type="file"
                    accept=".txt,.md,.html,.rtf"
                    onChange={(e) => void handleLoadFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {uploadNotice && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
                {uploadNotice}
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="raio-x-petition-text" className="font-semibold text-slate-700">
                  Texto completo da petição / peça jurídica *
                </label>
                <span className="text-[11px] text-slate-500">
                  {petitionText.trim() ? petitionText.trim().split(/\s+/).length : 0} palavra(s)
                </span>
              </div>
              <textarea
                id="raio-x-petition-text"
                data-testid="raio-x-text-input"
                value={petitionText}
                onChange={(e) => setPetitionText(e.target.value)}
                rows={10}
                placeholder="Cole aqui o texto integral da petição, do cabeçalho à assinatura (incluindo local, data e OAB)..."
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-[11.5px] leading-relaxed focus:border-[#0088e8] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="raio-x-attachments" className="mb-1 block font-semibold text-slate-700">
                Lista de documentos anexos (opcional — um por linha, para conferência cruzada)
              </label>
              <textarea
                id="raio-x-attachments"
                data-testid="raio-x-attachments-input"
                value={attachmentsList}
                onChange={(e) => setAttachmentsList(e.target.value)}
                rows={3}
                placeholder={"1 - Procuração\n2 - Contrato assinado\n3 - Comprovante de pagamento"}
                className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-[11.5px] focus:border-[#0088e8] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  data-testid="raio-x-run-btn"
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  <FileSearch className="h-4 w-4" />
                  Executar Raio X Pré-Protocolo
                </Button>
                {(petitionText || attachmentsList || report) && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setPetitionText("");
                      setAttachmentsList("");
                      setDocumentLabel("");
                      setReport(null);
                      setUploadNotice(null);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>

              {report && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyReport()}>
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Relatório Copiado!" : "Copiar Relatório"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handleDownloadReport}>
                    <Download className="h-3.5 w-3.5" />
                    Baixar .txt
                  </Button>
                </div>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Resultado do Raio X */}
      {report && (
        <div className="space-y-4" data-testid="raio-x-report">
          {report.incompleteReason ? (
            <Card className="border-amber-300 bg-amber-50/70">
              <CardContent className="p-4 text-xs text-amber-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  Documento incompleto ou ilegível — auditoria não executada pela metade
                </div>
                <p>{report.incompleteReason}</p>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Placar Geral */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card
                  className={
                    report.graves.length > 0 ? "border-red-300 bg-red-50/50" : "border-emerald-200 bg-emerald-50/40"
                  }
                >
                  <CardContent className="p-4">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Achados Graves (impedem o protocolo)
                    </div>
                    <div
                      data-testid="raio-x-graves-count"
                      className={`mt-1 text-2xl font-bold ${
                        report.graves.length > 0 ? "text-red-700" : "text-emerald-700"
                      }`}
                    >
                      {report.graves.length}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-amber-200 bg-amber-50/40">
                  <CardContent className="p-4">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Pra Conferir (decisão do advogado)
                    </div>
                    <div
                      data-testid="raio-x-conferir-count"
                      className="mt-1 text-2xl font-bold text-amber-800"
                    >
                      {report.conferir.length}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-sky-200 bg-sky-50/40">
                  <CardContent className="p-4">
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Citações p/ Conferência Manual
                    </div>
                    <div
                      data-testid="raio-x-citations-count"
                      className="mt-1 text-2xl font-bold text-[#0077cc]"
                    >
                      {report.citations.length}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Tabela 1: ACHADOS GRAVES */}
              <Card className="border-red-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-red-900">
                    <AlertOctagon className="h-4 w-4 text-red-600" />
                    ACHADOS GRAVES (impedem o protocolo) — {report.graves.length}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs">
                  {report.graves.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      Nada encontrado nos blocos de achados graves.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-red-50/60 text-[11px] uppercase text-red-900">
                            <th className="p-2">#</th>
                            <th className="p-2">O que</th>
                            <th className="p-2">Onde (linha / trecho citado)</th>
                            <th className="p-2">Como corrigir</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.graves.map((item) => (
                            <tr key={item.id} className="align-top">
                              <td className="p-2 font-mono font-bold text-red-700">{item.id}</td>
                              <td className="p-2 font-semibold text-slate-900">{item.what}</td>
                              <td className="p-2 text-slate-600">
                                {item.where ? (
                                  <>
                                    <span className="font-semibold text-slate-800">
                                      Linha {item.where.line}:
                                    </span>{" "}
                                    <span className="font-mono text-[11px]">
                                      &ldquo;{item.where.excerpt}&rdquo;
                                    </span>
                                  </>
                                ) : (
                                  <span>Documento (geral)</span>
                                )}
                              </td>
                              <td className="p-2 text-slate-700">{item.guidance}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Tabela 2: PRA CONFERIR */}
              <Card className="border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-amber-950">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    PRA CONFERIR (decisão do advogado) — {report.conferir.length}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs">
                  {report.conferir.length === 0 ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
                      Nada encontrado para conferência neste bloco.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-amber-50/60 text-[11px] uppercase text-amber-950">
                            <th className="p-2">#</th>
                            <th className="p-2">O que</th>
                            <th className="p-2">Onde</th>
                            <th className="p-2">Por que chamou atenção</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.conferir.map((item) => (
                            <tr key={item.id} className="align-top">
                              <td className="p-2 font-mono font-bold text-amber-700">{item.id}</td>
                              <td className="p-2 font-semibold text-slate-900">{item.what}</td>
                              <td className="p-2 text-slate-600">
                                {item.where ? (
                                  <>
                                    <span className="font-semibold text-slate-800">
                                      Linha {item.where.line}:
                                    </span>{" "}
                                    <span className="font-mono text-[11px]">
                                      &ldquo;{item.where.excerpt}&rdquo;
                                    </span>
                                  </>
                                ) : (
                                  <span>Documento (geral)</span>
                                )}
                              </td>
                              <td className="p-2 text-slate-700">{item.guidance}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Tabela 3: CITAÇÕES PRA CONFERÊNCIA MANUAL OBRIGATÓRIA */}
              <Card className="border-sky-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-sky-950">
                    <BookOpen className="h-4 w-4 text-[#0088e8]" />
                    CITAÇÕES PRA CONFERÊNCIA MANUAL OBRIGATÓRIA — {report.citations.length}
                  </CardTitle>
                  <CardDescription className="text-sky-900 font-medium">
                    {report.citationsNotice}
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-xs">
                  {report.citations.length === 0 ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
                      Nenhuma citação de jurisprudência ou doutrina identificada neste bloco.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-sky-50/60 text-[11px] uppercase text-sky-950">
                            <th className="p-2">#</th>
                            <th className="p-2">Citação</th>
                            <th className="p-2">Onde</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.citations.map((c) => (
                            <tr key={c.id} className="align-top">
                              <td className="p-2 font-mono font-bold text-[#0077cc]">{c.id}</td>
                              <td className="p-2 font-semibold text-slate-900">{c.citation}</td>
                              <td className="p-2 text-slate-600">
                                <span className="font-semibold text-slate-800">
                                  Linha {c.where.line}:
                                </span>{" "}
                                <span className="font-mono text-[11px]">
                                  &ldquo;{c.where.excerpt}&rdquo;
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Resumo dos 10 Blocos */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs uppercase tracking-wide text-slate-500">
                    Resumo dos 10 Blocos Verificados
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {report.blocks.map((b) => (
                    <div
                      key={b.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2"
                    >
                      <span className="font-medium text-slate-800">{b.label}</span>
                      {b.nothingFound ? (
                        <span className="text-[11px] text-slate-500">nada encontrado neste bloco</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          {b.graves > 0 && <Badge variant="destructive">{b.graves} grave(s)</Badge>}
                          {b.conferir > 0 && <Badge variant="warning">{b.conferir} conferir</Badge>}
                          {b.citations > 0 && <Badge variant="info">{b.citations} citação(ões)</Badge>}
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}

          {/* Fechamento obrigatório */}
          <div
            data-testid="raio-x-closing-notice"
            className="flex items-start gap-2.5 rounded-xl border border-slate-300 bg-slate-900 p-4 text-xs text-slate-100"
          >
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <p className="leading-relaxed">&ldquo;{report.closingNotice}&rdquo;</p>
          </div>
        </div>
      )}
    </div>
  );
}
