"use client";

import { useMemo, useRef, useState } from "react";
import type { BrazilianUf } from "@jusmonitor/shared";
import {
  LEGAL_DOCUMENT_TEMPLATES,
  type DocumentTemplate,
} from "@/data/document-templates";
import {
  jusApi,
  type ApiClientRecord,
  type ApiDocumentRecord,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { triggerFileDownload } from "@/lib/report-export";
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
  CheckCircle2,
  Copy,
  Download,
  FileSearch,
  FileSignature,
  FileText,
  FolderOpen,
  Printer,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { RaioXPreProtocoloPanel } from "@/components/workspace/raio-x-panel";

interface DocumentsHubProps {
  activeOabLabel: string;
  oabUf: BrazilianUf;
  lawyerName: string;
  documents: ApiDocumentRecord[];
  processes: ApiProcessRecord[];
  clients: ApiClientRecord[];
  onCreated: (doc: ApiDocumentRecord) => void;
  onDeleted: (id: string) => void;
}

export function DocumentsHub({
  activeOabLabel,
  oabUf,
  lawyerName,
  documents,
  processes,
  clients,
  onCreated,
  onDeleted,
}: DocumentsHubProps) {
  const [subTab, setSubTab] = useState<"meus" | "contratos" | "clientes" | "raio-x">("meus");
  const [search, setSearch] = useState("");

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAbout, setUploadAbout] = useState("");
  const [uploadCategory, setUploadCategory] = useState<ApiDocumentRecord["category"]>("COMPROVANTE");
  const [uploadCnj, setUploadCnj] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeKb: number;
    mimeType: string;
    dataUrl?: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Template generator modal state
  const [activeTemplate, setActiveTemplate] = useState<DocumentTemplate | null>(null);
  const [tplClientName, setTplClientName] = useState(clients[0]?.name ?? "Nome do Cliente");
  const [tplClientDoc, setTplClientDoc] = useState(clients[0]?.documentMasked ?? "000.000.000-00");
  const [tplCnj, setTplCnj] = useState(processes[0]?.cnjNumber ?? "");
  const [tplEditedText, setTplEditedText] = useState("");
  const [copiedTpl, setCopiedTpl] = useState(false);

  const contractTemplates = useMemo(
    () => LEGAL_DOCUMENT_TEMPLATES.filter((t) => t.group === "CONTRATOS"),
    []
  );
  const clientTemplates = useMemo(
    () => LEGAL_DOCUMENT_TEMPLATES.filter((t) => t.group === "CLIENTES"),
    []
  );

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.aboutDescription.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        (d.cnjNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [documents, search]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, ""));
    }

    // Armazena DataURL para download direto em arquivos até 2 MB
    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedFile({
          name: file.name,
          sizeKb,
          mimeType: file.type || "application/octet-stream",
          dataUrl: typeof reader.result === "string" ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      setSelectedFile({
        name: file.name,
        sizeKb,
        mimeType: file.type || "application/octet-stream",
      });
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!uploadAbout.trim()) {
      setUploadError("Informe do que se trata este documento antes de enviar.");
      return;
    }
    const finalTitle = uploadTitle.trim() || selectedFile?.name || "Documento enviado";
    const finalFileName =
      selectedFile?.name || `${finalTitle.toLowerCase().replace(/\s+/g, "-")}.pdf`;

    const created = await jusApi.createDocument({
      ownerOab: activeOabLabel || "GERAL",
      title: finalTitle,
      aboutDescription: uploadAbout.trim(),
      category: uploadCategory,
      cnjNumber: uploadCnj || null,
      fileName: finalFileName,
      mimeType: selectedFile?.mimeType,
      fileDataUrl: selectedFile?.dataUrl,
      sizeKb: selectedFile?.sizeKb ?? 120,
      notes: uploadAbout.trim(),
    });

    onCreated(created);
    setFeedback(`Documento "${created.title}" enviado e vinculado à ${created.ownerOab}!`);
    setUploadTitle("");
    setUploadAbout("");
    setUploadCnj("");
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setUploadOpen(false);
    setSubTab("meus");
  };

  const openTemplateEditor = (tpl: DocumentTemplate) => {
    const todayBr = formatDateBr(new Date().toISOString().slice(0, 10));
    const defaultClient = clients[0]?.name ?? "Nome Completo do Cliente";
    const defaultDoc = clients[0]?.documentMasked ?? "000.000.000-00";
    const defaultCnj = processes[0]?.cnjNumber ?? "";

    setTplClientName(defaultClient);
    setTplClientDoc(defaultDoc);
    setTplCnj(defaultCnj);
    setActiveTemplate(tpl);
    setCopiedTpl(false);
    setTplEditedText(
      tpl.buildContent({
        oabLabel: activeOabLabel || `OAB/${oabUf}`,
        oabUf,
        lawyerName: lawyerName || activeOabLabel || "Advogado(a) Responsável",
        clientName: defaultClient,
        clientDoc: defaultDoc,
        cnjNumber: defaultCnj,
        todayBr,
      })
    );
  };

  const regenerateTemplateText = (
    tpl: DocumentTemplate,
    clientName: string,
    clientDoc: string,
    cnj: string
  ) => {
    const todayBr = formatDateBr(new Date().toISOString().slice(0, 10));
    setTplEditedText(
      tpl.buildContent({
        oabLabel: activeOabLabel || `OAB/${oabUf}`,
        oabUf,
        lawyerName: lawyerName || activeOabLabel || "Advogado(a) Responsável",
        clientName: clientName || "Nome Completo do Cliente",
        clientDoc: clientDoc || "000.000.000-00",
        cnjNumber: cnj,
        todayBr,
      })
    );
  };

  const handleDownloadWordFromTemplate = () => {
    if (!activeTemplate) return;
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${activeTemplate.title}</title><style>body{font-family:Arial,sans-serif;font-size:12pt;line-height:1.6;margin:25mm;white-space:pre-wrap;}</style></head><body>${tplEditedText
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")}</body></html>`;
    triggerFileDownload(
      `\ufeff${html}`,
      `${activeTemplate.id}-${(activeOabLabel || "oab").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.doc`,
      "application/msword;charset=utf-8"
    );
  };

  const handleSaveTemplateToOab = async () => {
    if (!activeTemplate) return;
    const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(tplEditedText)}`;
    const created = await jusApi.createDocument({
      ownerOab: activeOabLabel || "GERAL",
      title: `${activeTemplate.title} — ${tplClientName}`,
      aboutDescription: `${activeTemplate.aboutSummary} (Gerado para ${tplClientName} sob ${activeOabLabel || "Geral"})`,
      category: activeTemplate.category,
      cnjNumber: tplCnj || null,
      fileName: `${activeTemplate.id}.txt`,
      mimeType: "text/plain",
      fileDataUrl: dataUrl,
      sizeKb: Math.max(1, Math.ceil(tplEditedText.length / 1024)),
      notes: activeTemplate.aboutSummary,
    });
    onCreated(created);
    setFeedback(`Modelo "${created.title}" salvo na pasta de documentos da ${created.ownerOab}!`);
    setActiveTemplate(null);
    setSubTab("meus");
  };

  const handleDownloadStoredDoc = (doc: ApiDocumentRecord) => {
    if (doc.fileDataUrl) {
      const a = document.createElement("a");
      a.href = doc.fileDataUrl;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    triggerFileDownload(
      `Documento: ${doc.title}\nOAB: ${doc.ownerOab}\nDo que se trata: ${doc.aboutDescription}\nArquivo: ${doc.fileName}\nCNJ: ${doc.cnjNumber ?? "Geral"}\n`,
      `${doc.fileName}.txt`,
      "text/plain;charset=utf-8"
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Botão Upload */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-normal tracking-tight text-slate-900">
            Documentos e Modelos
          </h2>
          <p className="text-xs text-slate-500">
            Exibição filtrada pela conta ativa:{" "}
            <strong className="text-slate-800">{activeOabLabel || "Todas as OABs"}</strong> ·
            Contratos, modelos para clientes e upload com descrição
          </p>
        </div>

        <Button
          data-testid="btn-upload-document"
          onClick={() => {
            setUploadError(null);
            setUploadOpen(true);
          }}
          className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
        >
          <Upload className="h-4 w-4" />
          Upload de Documento
        </Button>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Sub-abas: Meus Documentos | Modelos de Contratos | Modelos para Clientes */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            data-testid="docs-tab-meus"
            onClick={() => setSubTab("meus")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold cursor-pointer ${
              subTab === "meus"
                ? "bg-[#0088e8] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Documentos da OAB ({documents.length})
          </button>
          <button
            type="button"
            data-testid="docs-tab-contratos"
            onClick={() => setSubTab("contratos")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold cursor-pointer ${
              subTab === "contratos"
                ? "bg-[#0088e8] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <FileSignature className="h-3.5 w-3.5" />
            Modelos de Contratos ({contractTemplates.length})
          </button>
          <button
            type="button"
            data-testid="docs-tab-clientes"
            onClick={() => setSubTab("clientes")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold cursor-pointer ${
              subTab === "clientes"
                ? "bg-[#0088e8] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Modelos para Clientes ({clientTemplates.length})
          </button>
          <button
            type="button"
            data-testid="docs-tab-raio-x"
            onClick={() => setSubTab("raio-x")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold cursor-pointer ${
              subTab === "raio-x"
                ? "bg-indigo-600 text-white"
                : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            Raio X Pré-Protocolo
          </button>
        </div>

        {subTab === "meus" && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por título, assunto ou CNJ..."
            className="h-8 w-full rounded-lg border border-slate-300 px-3 text-xs sm:w-64"
          />
        )}
      </div>

      {/* ABA 1: MEUS DOCUMENTOS (FILTRADOS PELA OAB ATIVA) */}
      {subTab === "meus" && (
        <div className="space-y-3">
          {filteredDocs.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-xs text-slate-500 space-y-3">
                <p>
                  Nenhum documento encontrado para{" "}
                  <strong>{activeOabLabel || "esta visualização"}</strong>.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={() => setUploadOpen(true)}>
                    <Upload className="h-3.5 w-3.5" />
                    Fazer Upload de Documento
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setSubTab("contratos")}>
                    Usar Modelo de Contrato
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            filteredDocs.map((doc) => (
              <Card key={doc.id}>
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0088e8]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">{doc.title}</span>
                        <Badge variant="secondary">{doc.category}</Badge>
                        <Badge variant="info">{doc.ownerOab}</Badge>
                      </div>
                      <div className="rounded-md bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-slate-700">
                        <strong className="text-slate-900">Do que se trata:</strong>{" "}
                        {doc.aboutDescription}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
                        <span>{doc.fileName}</span>
                        <span>{doc.sizeKb} KB</span>
                        {doc.cnjNumber && <span>CNJ: {doc.cnjNumber}</span>}
                        <span>{formatDateTimeBr(doc.uploadedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadStoredDoc(doc)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Excluir documento"
                      onClick={async () => {
                        await jusApi.deleteDocument(doc.id);
                        onDeleted(doc.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ABA 2: MODELOS DE CONTRATOS */}
      {subTab === "contratos" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {contractTemplates.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="info">MODELO DE CONTRATO</Badge>
                  <span className="text-[11px] font-medium text-slate-500">
                    {activeOabLabel || `OAB/${oabUf}`}
                  </span>
                </div>
                <CardTitle className="pt-1 text-sm">{tpl.title}</CardTitle>
                <CardDescription>{tpl.subtitle}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2 pt-0">
                <span className="text-[11px] text-slate-500">Editável · Word (.doc) · PDF</span>
                <Button
                  size="sm"
                  data-testid={`use-template-${tpl.id}`}
                  onClick={() => openTemplateEditor(tpl)}
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  Usar Modelo
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ABA 3: MODELOS DE DOCUMENTOS PARA CLIENTES */}
      {subTab === "clientes" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {clientTemplates.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="success">MODELO PARA CLIENTE</Badge>
                  <span className="text-[11px] font-medium text-slate-500">
                    {activeOabLabel || `OAB/${oabUf}`}
                  </span>
                </div>
                <CardTitle className="pt-1 text-sm">{tpl.title}</CardTitle>
                <CardDescription>{tpl.subtitle}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2 pt-0">
                <span className="text-[11px] text-slate-500">Pronto p/ assinatura / WhatsApp</span>
                <Button
                  size="sm"
                  data-testid={`use-template-${tpl.id}`}
                  onClick={() => openTemplateEditor(tpl)}
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  Usar Modelo
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ABA 4: RAIO X PRÉ-PROTOCOLO */}
      {subTab === "raio-x" && <RaioXPreProtocoloPanel documents={documents} />}

      {/* MODAL DE UPLOAD DE DOCUMENTO COM "DO QUE SE TRATA" */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Upload de Documento"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Upload de Documento</h3>
                <p className="text-xs text-slate-500">
                  Será vinculado automaticamente à conta <strong>{activeOabLabel || "Ativa"}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3.5 text-xs">
              {/* Seletor de arquivo real */}
              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                <input
                  ref={fileInputRef}
                  data-testid="upload-file-input"
                  type="file"
                  onChange={handleFileChange}
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.xlsx,.csv"
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#0088e8] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0077cc] cursor-pointer"
                />
                {selectedFile ? (
                  <p className="mt-2 font-mono text-[11px] text-emerald-700">
                    Arquivo selecionado: {selectedFile.name} ({selectedFile.sizeKb} KB)
                  </p>
                ) : (
                  <p className="mt-2 text-[11px] text-slate-500">
                    PDF, Word (.doc/.docx), imagens, planilhas ou TXT (até 2 MB para download direto)
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-800">
                  Do que se trata este documento? *
                </label>
                <textarea
                  data-testid="upload-about-input"
                  rows={3}
                  value={uploadAbout}
                  onChange={(e) => setUploadAbout(e.target.value)}
                  placeholder="Ex.: Comprovante de residência atualizado do cliente para pedido de Justiça Gratuita / Contrato de honorários assinado..."
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-[#0088e8] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  Título do documento (opcional — usa o nome do arquivo se vazio)
                </label>
                <input
                  type="text"
                  data-testid="upload-title-input"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Ex.: Contrato Honorários — João Silva"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Categoria</label>
                  <select
                    value={uploadCategory}
                    onChange={(e) =>
                      setUploadCategory(e.target.value as ApiDocumentRecord["category"])
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="CONTRATO">Contrato</option>
                    <option value="PROCURACAO">Procuração / Cliente</option>
                    <option value="COMPROVANTE">Comprovante</option>
                    <option value="PETICAO">Petição</option>
                    <option value="LAUDO">Laudo / Perícia</option>
                    <option value="OUTRO">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Vincular Processo (opcional)
                  </label>
                  <select
                    value={uploadCnj}
                    onChange={(e) => setUploadCnj(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="">Documento geral da OAB</option>
                    {processes.map((p) => (
                      <option key={p.id} value={p.cnjNumber}>
                        {p.court} · {p.cnjNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {uploadError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700">
                  {uploadError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setUploadOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  data-testid="upload-submit-btn"
                  className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Enviar e Salvar na OAB
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITOR / GERADOR DE MODELOS DE CONTRATOS E CLIENTES */}
      {activeTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Editor de Modelo Jurídico"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{activeTemplate.title}</h3>
                <p className="text-xs text-slate-500">
                  Preenchido automaticamente para <strong>{activeOabLabel || `OAB/${oabUf}`}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTemplate(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Nome do Cliente</label>
                  <input
                    type="text"
                    value={tplClientName}
                    onChange={(e) => {
                      setTplClientName(e.target.value);
                      regenerateTemplateText(activeTemplate, e.target.value, tplClientDoc, tplCnj);
                    }}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">CPF / CNPJ</label>
                  <input
                    type="text"
                    value={tplClientDoc}
                    onChange={(e) => {
                      setTplClientDoc(e.target.value);
                      regenerateTemplateText(activeTemplate, tplClientName, e.target.value, tplCnj);
                    }}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Processo CNJ (opcional)</label>
                  <input
                    type="text"
                    value={tplCnj}
                    onChange={(e) => {
                      setTplCnj(e.target.value);
                      regenerateTemplateText(activeTemplate, tplClientName, tplClientDoc, e.target.value);
                    }}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
                  />
                </div>
              </div>

              <textarea
                rows={16}
                value={tplEditedText}
                onChange={(e) => setTplEditedText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50/40 p-4 font-serif text-xs leading-relaxed text-slate-900 focus:border-[#0088e8] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(tplEditedText);
                    setCopiedTpl(true);
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedTpl ? "Copiado!" : "Copiar"}
                </Button>
                <Button size="sm" variant="outline" onClick={handleDownloadWordFromTemplate}>
                  <Download className="h-3.5 w-3.5" />
                  Baixar Word (.doc)
                </Button>
                <Button size="sm" variant="outline" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir
                </Button>
              </div>
              <Button
                size="sm"
                data-testid="save-template-to-oab"
                onClick={() => void handleSaveTemplateToOab()}
                className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
              >
                Salvar na Pasta da OAB
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
