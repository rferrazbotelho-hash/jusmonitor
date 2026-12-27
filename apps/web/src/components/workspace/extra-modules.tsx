"use client";

import { useMemo, useState } from "react";
import {
  jusApi,
  type ApiAttendanceRecord,
  type ApiDeadlineRecord,
  type ApiDocumentRecord,
  type ApiFinancialRecord,
  type ApiIntimationRecord,
  type ApiProcessRecord,
  type ApiScanLogRecord,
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
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  FileText,
  Handshake,
  Paperclip,
  ShieldAlert,
  ShieldCheck,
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
 * DOCUMENTOS
 * ========================================================================= */
export function DocumentosPanel({
  documents,
  processes,
  onCreated,
}: {
  documents: ApiDocumentRecord[];
  processes: ApiProcessRecord[];
  onCreated: (doc: ApiDocumentRecord) => void;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ApiDocumentRecord["category"]>("CONTRATO");
  const [cnjNumber, setCnjNumber] = useState("");
  const [fileName, setFileName] = useState("");
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = await jusApi.createDocument({
      title: title.trim(),
      category,
      cnjNumber: cnjNumber || null,
      fileName: fileName.trim() || `${title.trim().toLowerCase().replace(/\s+/g, "-")}.pdf`,
      sizeKb: 320,
      notes: notes.trim(),
    });
    onCreated(created);
    setTitle("");
    setFileName("");
    setNotes("");
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-normal tracking-tight text-slate-900">Documentos</h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Paperclip className="h-4 w-4 text-[#0088e8]" />
              Cadastrar / Anexar Documento
            </CardTitle>
            <CardDescription>
              Organize contratos, procurações, petições, laudos e comprovantes por processo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título do documento *"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ApiDocumentRecord["category"])}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="CONTRATO">Contrato</option>
                  <option value="PROCURACAO">Procuração</option>
                  <option value="PETICAO">Petição</option>
                  <option value="LAUDO">Laudo</option>
                  <option value="COMPROVANTE">Comprovante</option>
                  <option value="OUTRO">Outro</option>
                </select>
                <select
                  value={cnjNumber}
                  onChange={(e) => setCnjNumber(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="">Geral do escritório</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.cnjNumber}>
                      {p.court} · {p.cnjNumber}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Nome do arquivo (ex.: contrato-assinado.pdf)"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações / assinatura digital"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
              />
              <Button type="submit" size="sm" className="w-full bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]">
                Salvar Documento
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm">Repositório de Documentos ({documents.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
              >
                <div className="flex items-start gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#0088e8]" />
                  <div>
                    <div className="font-semibold text-slate-900">{doc.title}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {doc.fileName} · {doc.sizeKb} KB {doc.cnjNumber ? `· CNJ ${doc.cnjNumber}` : ""}
                    </div>
                    {doc.notes && <div className="text-[11px] text-slate-600">{doc.notes}</div>}
                  </div>
                </div>
                <Badge variant="secondary">{doc.category}</Badge>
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
 * ALERTAS
 * ========================================================================= */
export function AlertasPanel({
  deadlines,
  intimations,
  onGoToDeadlines,
  onGoToPublications,
}: {
  deadlines: ApiDeadlineRecord[];
  intimations: ApiIntimationRecord[];
  onGoToDeadlines: () => void;
  onGoToPublications: () => void;
}) {
  const criticalDeadlines = deadlines.filter(
    (d) => d.trafficLight === "RED" || d.trafficLight === "OVERDUE" || !d.conferido_por_humano
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-normal tracking-tight text-slate-900">Alertas</h2>
        <Badge variant="success">
          <ShieldCheck className="h-3.5 w-3.5" />
          Trava Anti-Ciência Ativa
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-red-800">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              Prazos Críticos &amp; Pendentes de Conferência ({criticalDeadlines.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {criticalDeadlines.map((dl) => (
              <div
                key={dl.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-red-200/70 bg-red-50/40 p-3"
              >
                <div>
                  <div className="font-semibold text-slate-900">{dl.title}</div>
                  <div className="font-mono text-[11px] text-slate-600">
                    {dl.court} · {dl.cnjNumber}
                  </div>
                  <div className="mt-1 text-[11px] text-red-700">
                    Data Fatal: <strong>{formatDateBr(dl.dueDate)}</strong> ·{" "}
                    <code>conferido_por_humano: {String(dl.conferido_por_humano)}</code>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={onGoToDeadlines}>
                  Revisar
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-amber-900">
              <Bell className="h-4 w-4 text-amber-600" />
              Intimações Não Abertas — Ciência Tácita (+10 dias) ({intimations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {intimations.map((intim) => (
              <div
                key={intim.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3"
              >
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    {intim.court} · {intim.system}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">{intim.cnjNumber}</div>
                  <div className="mt-1 text-[11px] text-amber-900">
                    Ciência tácita prevista: <strong>{formatDateBr(intim.tacitScienceDeadlineDate)}</strong>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={onGoToPublications}>
                  Abrir Fila
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
