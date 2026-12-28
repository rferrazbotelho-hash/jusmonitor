"use client";

import { useMemo, useRef, useState } from "react";
import { resolveCourtPortalAccess } from "@jusmonitor/shared";
import {
  jusApi,
  type ApiDocumentRecord,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { triggerFileDownload } from "@/lib/report-export";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";

interface TokenA3ModalProps {
  process: ApiProcessRecord | null;
  activeOabLabel: string;
  lawyerName: string;
  onClose: () => void;
  onDocumentSaved: (doc: ApiDocumentRecord) => void;
}

/**
 * Modal de Acesso ao Processo via Site Oficial do Tribunal com Certificado Digital Token A3
 * para baixar documentos/autos oficiais com Trava Anti-Ciência (READ_ONLY_SAFE_MODE = true).
 */
export function TokenA3Modal({
  process,
  activeOabLabel,
  lawyerName,
  onClose,
  onDocumentSaved,
}: TokenA3ModalProps) {
  const [authMethod, setAuthMethod] = useState<
    "BROWSER_CAPI_A3" | "PJEOFFICE_A3" | "LOCAL_AGENT_A3"
  >("BROWSER_CAPI_A3");
  const [agentStatus, setAgentStatus] = useState<{
    checked: boolean;
    online: boolean;
    version?: string;
  }>({ checked: false, online: false });
  const [copiedCnj, setCopiedCnj] = useState(false);
  const [portalStatusMsg, setPortalStatusMsg] = useState<string | null>(null);
  const [downloadingDossier, setDownloadingDossier] = useState(false);
  const [dossierFeedback, setDossierFeedback] = useState<string | null>(null);
  const [uploadAbout, setUploadAbout] = useState(
    "Autos digitais / documento oficial baixado do tribunal via Token A3"
  );
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const portalInfo = useMemo(() => {
    if (!process) return null;
    return resolveCourtPortalAccess({
      cnjNumber: process.cnjNumber,
      courtAcronym: process.court,
      system: process.system,
      proceduralClass: process.proceduralClass,
    });
  }, [process]);

  const [probingAgent, setProbingAgent] = useState(false);
  const [validatingPjeOffice, setValidatingPjeOffice] = useState(false);
  const [pjeValidation, setPjeValidation] = useState<Awaited<
    ReturnType<typeof jusApi.validatePjeOfficePro>
  > | null>(null);

  const handleValidatePjeOffice = async () => {
    setValidatingPjeOffice(true);
    try {
      const report = await jusApi.validatePjeOfficePro();
      setPjeValidation(report);
      if (report.source === "LOCAL_AGENT") {
        setAgentStatus({ checked: true, online: true, version: "1.7.0" });
      }
      if (report.pjeOfficeRunning) {
        setAuthMethod("PJEOFFICE_A3");
      }
    } finally {
      setValidatingPjeOffice(false);
    }
  };

  const handleProbeLocalAgent = async () => {
    setProbingAgent(true);
    try {
      const probe = await jusApi.probeLocalAgentA3();
      setAgentStatus({
        checked: true,
        online: probe.online,
        version: probe.version,
      });
      if (probe.online) {
        setAuthMethod("LOCAL_AGENT_A3");
        setPortalStatusMsg(
          `Agente Desktop Token A3 v${probe.version || "1.3.0"} conectado em 127.0.0.1:43110 (READ_ONLY_SAFE_MODE = true).`
        );
      } else {
        setPortalStatusMsg(
          "Agente Desktop não detectado em 127.0.0.1:43110. Você pode abrir o portal diretamente no navegador com seu Token A3 (Windows CAPI / PJeOffice)."
        );
      }
    } finally {
      setProbingAgent(false);
    }
  };

  if (!process || !portalInfo) return null;

  const copyCnj = async () => {
    try {
      await navigator.clipboard.writeText(portalInfo.cnjNumber);
      setCopiedCnj(true);
      setTimeout(() => setCopiedCnj(false), 2500);
    } catch {
      // ignore clipboard errors in headless environments
    }
  };

  const handleOpenPortalWithA3 = async () => {
    await copyCnj();
    setPortalStatusMsg(null);

    if (authMethod === "LOCAL_AGENT_A3" && agentStatus.online) {
      try {
        const res = await jusApi.openPortalViaLocalAgentA3({
          portalUrl: portalInfo.tokenA3LoginUrl,
          cnjNumber: portalInfo.cnjNumber,
        });
        setPortalStatusMsg(res.notice);
        return;
      } catch (err) {
        setPortalStatusMsg(
          err instanceof Error
            ? `${err.message} Abrindo portal diretamente no navegador...`
            : "Abrindo portal diretamente no navegador..."
        );
      }
    }

    window.open(portalInfo.tokenA3LoginUrl, "_blank", "noopener,noreferrer");
    setPortalStatusMsg(
      `Portal oficial ${portalInfo.courtAcronym} aberto em nova aba com CNJ copiado (${portalInfo.cnjNumber}). Selecione seu Certificado Digital Token A3 quando o navegador/PJeOffice solicitar.`
    );
  };

  const handleDownloadOfficialDossier = async () => {
    setDownloadingDossier(true);
    setDossierFeedback(null);
    try {
      let movementsHtml = "<li>Nenhuma movimentação pública extra retornada pelo DataJud no momento.</li>";
      let movementsCount = 0;
      try {
        const dj = await jusApi.lookupDataJud(portalInfo.cnjNumber);
        if (dj.movements.length > 0) {
          movementsCount = dj.movements.length;
          movementsHtml = dj.movements
            .slice(0, 40)
            .map(
              (m) =>
                `<li><strong>${formatDateBr(m.occurredAt.slice(0, 10))}</strong> — ${m.name}</li>`
            )
            .join("\n");
        }
      } catch {
        // continua com dados locais do processo
      }

      const todayBr = new Date().toLocaleDateString("pt-BR");
      const htmlDoc = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Dossiê do Processo ${portalInfo.cnjNumber}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; max-width: 820px; margin: 28px auto; line-height: 1.5; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  .meta { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 13px; }
  .warn { background: #ecfdf5; border: 1px solid #6ee7b7; color: #065f46; padding: 10px 14px; border-radius: 8px; font-size: 12px; }
</style>
</head>
<body>
  <h1>Dossiê Processual — ${portalInfo.cnjNumber}</h1>
  <p><strong>${portalInfo.courtAcronym}</strong> (${portalInfo.courtName}) · Sistema: ${portalInfo.system}</p>
  <div class="warn">Gerado pelo JusMonitor em modo Somente Leitura (READ_ONLY_SAFE_MODE = true) em ${todayBr} — Responsável: ${lawyerName} (${activeOabLabel || "OAB"}).</div>
  <div class="meta">
    <div><strong>Partes:</strong> ${process.partiesSummary}</div>
    <div><strong>Classe / Ação:</strong> ${process.proceduralClass}</div>
    <div><strong>Órgão Julgador:</strong> ${process.courtUnit}</div>
    <div><strong>Portal Token A3:</strong> ${portalInfo.tokenA3LoginUrl}</div>
    <div><strong>Jusbrasil:</strong> ${portalInfo.jusbrasilProcessUrl}</div>
  </div>
  <h2>Movimentações Públicas (${movementsCount})</h2>
  <ol>${movementsHtml}</ol>
</body>
</html>`;

      const fileName = `dossie-${portalInfo.cnjNumber.replace(/[^0-9]/g, "")}.html`;
      triggerFileDownload(fileName, htmlDoc, "text/html;charset=utf-8");

      const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(htmlDoc)}`;
      const saved = await jusApi.createDocument({
        ownerOab: activeOabLabel,
        cnjNumber: portalInfo.cnjNumber,
        title: `Dossiê Oficial — ${portalInfo.cnjNumber}`,
        category: "PETICAO",
        aboutDescription: `Dossiê de movimentações (${movementsCount} registros DataJud/CNJ) baixado para o processo ${portalInfo.cnjNumber}`,
        fileName,
        mimeType: "text/html",
        fileDataUrl: dataUrl,
        sizeKb: Math.max(4, Math.round(htmlDoc.length / 1024)),
        notes: `Gerado via Integração Oficial ${portalInfo.courtAcronym} (modo Anti-Ciência)`,
      });
      onDocumentSaved(saved);
      setDossierFeedback(
        `Dossiê baixado (${fileName}) e arquivado automaticamente na pasta de Documentos da OAB!`
      );
    } finally {
      setDownloadingDossier(false);
    }
  };

  const handleAttachDownloadedFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const saveRecord = async (fileDataUrl?: string) => {
      const saved = await jusApi.createDocument({
        ownerOab: activeOabLabel,
        cnjNumber: portalInfo.cnjNumber,
        title: file.name.replace(/\.[^.]+$/, ""),
        category: "PETICAO",
        aboutDescription:
          uploadAbout.trim() ||
          `Documento oficial baixado via Token A3 do portal ${portalInfo.courtAcronym}`,
        fileName: file.name,
        mimeType: file.type || "application/pdf",
        fileDataUrl,
        sizeKb,
        notes: `Baixado do portal ${portalInfo.courtAcronym} (${portalInfo.system}) com Token A3`,
      });
      onDocumentSaved(saved);
      setUploadSuccess(
        `Arquivo "${file.name}" anexado ao processo ${portalInfo.cnjNumber} e salvo nos Documentos da OAB!`
      );
    };

    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        void saveRecord(typeof reader.result === "string" ? reader.result : undefined);
      };
      reader.readAsDataURL(file);
    } else {
      void saveRecord(undefined);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Acesso ao Processo com Token A3"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Acessar Processo via Site com Token A3 &amp; Baixar Documentos
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span className="font-mono font-bold text-slate-900">
                  {portalInfo.cnjNumber}
                </span>
                <Badge variant="default">{portalInfo.courtAcronym}</Badge>
                <Badge variant="info">{portalInfo.system}</Badge>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal Token A3"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {/* Aviso de Segurança & Anti-Ciência */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <div className="font-bold">
                  Trava Anti-Ciência ATIVA + Zero Persistência de PIN do Token A3
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-900">
                  O JusMonitor <strong>nunca armazena o PIN do seu Certificado A3</strong> em disco,
                  banco ou logs. A autenticação ocorre diretamente no portal oficial{" "}
                  <strong className="font-mono">{portalInfo.officialDomain}</strong> (Windows CAPI /
                  PJeOffice) exclusivamente para consulta e download dos autos digitais.
                </p>
              </div>
            </div>
          </div>

          {/* Seletor do Método de Autenticação Token A3 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">
                Método de Autenticação com Certificado Digital A3
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  agentStatus.online
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Lock className="h-3 w-3" />
                {agentStatus.online
                  ? `Agente Desktop A3 Online (v${agentStatus.version || "1.3"})`
                  : "Modo Navegador (Windows CAPI / PJeOffice)"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setAuthMethod("BROWSER_CAPI_A3")}
                className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                  authMethod === "BROWSER_CAPI_A3"
                    ? "border-[#0088e8] bg-sky-50 text-sky-950"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="font-bold">Token A3 no Navegador</div>
                <div className="text-[10px] text-slate-500">
                  Windows CAPI / SafeNet / Certisign
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAuthMethod("PJEOFFICE_A3")}
                className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                  authMethod === "PJEOFFICE_A3"
                    ? "border-[#0088e8] bg-sky-50 text-sky-950"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="font-bold">PJeOffice Local</div>
                <div className="text-[10px] text-slate-500">
                  Assinador CNJ (127.0.0.1:8800)
                </div>
              </button>
              <button
                type="button"
                disabled={probingAgent}
                onClick={() => {
                  setAuthMethod("LOCAL_AGENT_A3");
                  void handleProbeLocalAgent();
                }}
                className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                  authMethod === "LOCAL_AGENT_A3"
                    ? "border-[#0088e8] bg-sky-50 text-sky-950"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="font-bold">
                  {probingAgent ? "Detectando Agente..." : "Agente Desktop A3"}
                </div>
                <div className="text-[10px] text-slate-500">
                  {agentStatus.online
                    ? "Conectado (127.0.0.1:43110)"
                    : "Clique para conectar ao app .exe"}
                </div>
              </button>
            </div>

            {/* Validação direta PJeOffice Pro (porta 8800) + Certificados Windows CAPI */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">
                    Validação Direta — PJeOffice Pro &amp; Certificado A3/A1
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Verifica o serviço oficial <code className="font-mono">127.0.0.1:8800/pjeOffice/</code> e os certificados ICP-Brasil válidos.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="btn-validate-pjeoffice"
                  disabled={validatingPjeOffice}
                  onClick={() => void handleValidatePjeOffice()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {validatingPjeOffice ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Validar PJeOffice Pro
                </button>
              </div>

              {pjeValidation && (
                <div
                  data-testid="pjeoffice-validation-result"
                  className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-[11px]"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={pjeValidation.pjeOfficeRunning ? "success" : "warning"}>
                      {pjeValidation.pjeOfficeRunning
                        ? `PJeOffice Pro ATIVO (HTTP ${pjeValidation.pjeOfficeHttpStatus || 200})`
                        : "PJeOffice Pro Inativo"}
                    </Badge>
                    {pjeValidation.source === "LOCAL_AGENT" && (
                      <Badge variant="info">
                        {pjeValidation.validCertificatesCount} Certificado(s) ICP-Brasil Válido(s)
                      </Badge>
                    )}
                    {!pjeValidation.pjeOfficeRunning &&
                      pjeValidation.pjeOfficeInstalled &&
                      pjeValidation.source === "LOCAL_AGENT" && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await jusApi.launchPjeOfficeProLocal();
                            setPortalStatusMsg(res.message);
                          }}
                          className="rounded bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                        >
                          Iniciar PJeOffice Pro
                        </button>
                      )}
                  </div>
                  <p className="text-slate-700">{pjeValidation.notice}</p>

                  {pjeValidation.certificates.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-100 pt-2">
                      {pjeValidation.certificates.map((cert, i) => (
                        <div
                          key={`${cert.thumbprintShort}-${i}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {cert.holderName}{" "}
                              {cert.documentMasked && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  ({cert.documentMasked})
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Emissor: {cert.issuer} · Validade: {cert.validUntil}
                            </div>
                          </div>
                          <Badge variant={cert.isExpired ? "destructive" : "success"}>
                            {cert.isExpired ? "Expirado" : "Válido · Pronto A3/A1"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Ação 1: Abrir Site Oficial do Tribunal com Token A3 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">
                  1. Acessar Portal Oficial {portalInfo.courtAcronym} ({portalInfo.system}) com Token A3
                </div>
                <div className="font-mono text-[11px] text-slate-500 break-all">
                  {portalInfo.tokenA3LoginUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyCnj()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedCnj ? "CNJ Copiado!" : "Copiar CNJ"}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="token-a3-open-portal-btn"
                onClick={() => void handleOpenPortalWithA3()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0088e8] px-4 text-xs font-bold text-white hover:bg-[#0077cc] cursor-pointer"
              >
                <KeyRound className="h-4 w-4" />
                Abrir Portal {portalInfo.courtAcronym} com Token A3
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <a
                href={portalInfo.publicConsultationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Consulta Pública
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href={portalInfo.jusbrasilProcessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Jusbrasil
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            {portalStatusMsg && (
              <div
                data-testid="token-a3-portal-feedback"
                className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] font-medium text-sky-900"
              >
                {portalStatusMsg}
              </div>
            )}

            <ol className="list-decimal space-y-1 pl-4 text-[11px] text-slate-600">
              {portalInfo.safeDownloadSteps.map((stepText, idx) => (
                <li key={idx}>{stepText}</li>
              ))}
            </ol>
          </div>

          {/* Ação 2: Baixar Dossiê Oficial (DataJud + CNJ) imediatamente */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">
                  2. Baixar Dossiê Oficial de Movimentações (DataJud CNJ)
                </div>
                <p className="text-[11px] text-slate-500">
                  Gera o dossiê completo das movimentações públicas e já arquiva nos Documentos da sua OAB.
                </p>
              </div>
              <button
                type="button"
                data-testid="token-a3-download-dossier-btn"
                disabled={downloadingDossier}
                onClick={() => void handleDownloadOfficialDossier()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {downloadingDossier ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Baixar Dossiê Agora
              </button>
            </div>
            {dossierFeedback && (
              <div
                data-testid="token-a3-dossier-feedback"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {dossierFeedback}
              </div>
            )}
          </div>

          {/* Ação 3: Anexar PDF baixado do portal do tribunal direto neste processo */}
          <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/40 p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <FileText className="h-4 w-4 text-[#0088e8]" />
              3. Arquivar PDF/Autos Baixados do Portal {portalInfo.courtAcronym} neste Processo
            </div>
            <input
              type="text"
              value={uploadAbout}
              onChange={(e) => setUploadAbout(e.target.value)}
              placeholder="Do que se trata este documento baixado do tribunal?"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
            />
            <input
              ref={fileInputRef}
              type="file"
              data-testid="token-a3-attach-file-input"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.html,.txt"
              onChange={handleAttachDownloadedFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#0088e8] bg-white px-3.5 text-xs font-semibold text-[#0077cc] hover:bg-sky-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Selecionar PDF Baixado do Tribunal para Salvar na OAB
            </button>
            {uploadSuccess && (
              <div
                data-testid="token-a3-upload-success"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {uploadSuccess}
              </div>
            )}
          </div>

          {!agentStatus.online && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong>Dica Desktop:</strong> para integração local direta com seu Token A3/PKCS#11 e
                PJeOffice sem sair do app, use o{" "}
                <a
                  href="https://github.com/rferrazbotelho-hash/jusmonitor/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  JusMonitor Desktop (.exe)
                </a>
                .
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
