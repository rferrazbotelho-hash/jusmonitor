"use client";

import { useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  buildValidCnjNumber,
  normalizeWhatsappDigits,
  parseCnjNumber,
  type ClientType,
  type CountingRegime,
  type FinancialEntryType,
  type JudicialSystem,
  type LegalEventType,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiClientRecord,
  type ApiEventRecord,
  type ApiFinancialRecord,
  type ApiProcessRecord,
  type JuridiquesResult,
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
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Copy,
  DollarSign,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";

/* =========================================================================
 * 1. PAINEL DE PROCESSOS (93 TRIBUNAIS + AUTO-DETECÇÃO CNJ MOD-97)
 * ========================================================================= */
export function ProcessesManagerPanel({
  processes,
  clients,
  onProcessCreated,
}: {
  processes: ApiProcessRecord[];
  clients: ApiClientRecord[];
  onProcessCreated: (proc: ApiProcessRecord) => void;
}) {
  const [cnjNumber, setCnjNumber] = useState("");
  const [courtUnit, setCourtUnit] = useState("");
  const [proceduralClass, setProceduralClass] = useState("Procedimento Comum Cível");
  const [subject, setSubject] = useState("");
  const [partiesSummary, setPartiesSummary] = useState("");
  const [responsibleLawyer, setResponsibleLawyer] = useState("Dra. Camila Duarte");
  const [clientId, setClientId] = useState("");
  const [systemOverride, setSystemOverride] = useState<JudicialSystem | "">("");
  const [regimeOverride, setRegimeOverride] = useState<CountingRegime | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseCnjNumber(cnjNumber), [cnjNumber]);

  const fillExampleCnj = (segmentCode: string, tribunalCode: string) => {
    const seq = String(Math.floor(1000000 + Math.random() * 8000000));
    const sample = buildValidCnjNumber({
      sequenceNumber: seq,
      year: 2026,
      segmentCode,
      tribunalCode,
      originUnitCode: "0100",
    });
    setCnjNumber(sample);
    setSystemOverride("");
    setRegimeOverride("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!parsed) {
      setError("Informe um número CNJ com 20 dígitos (ex.: 1004821-88.2026.8.26.0100).");
      return;
    }
    setSubmitting(true);
    try {
      const created = await jusApi.createProcess({
        cnjNumber: parsed.formatted,
        system: (systemOverride || parsed.court?.primarySystem || "PJE") as JudicialSystem,
        court: parsed.court?.acronym,
        courtUnit: courtUnit.trim() || "Vara / Câmara Cadastrada",
        proceduralClass: proceduralClass.trim(),
        subject: subject.trim() || "Acompanhamento Processual",
        partiesSummary: partiesSummary.trim() || "Autor × Réu",
        countingRegime: (regimeOverride ||
          parsed.court?.defaultCountingRegime ||
          "CPC_BUSINESS_DAYS") as CountingRegime,
        clientId: clientId || undefined,
        responsibleLawyer: responsibleLawyer.trim() || "Dr(a). Responsável",
      });
      onProcessCreated(created);
      setFeedback(`Processo ${created.cnjNumber} (${created.court} · ${created.system}) cadastrado!`);
      setCnjNumber("");
      setCourtUnit("");
      setSubject("");
      setPartiesSummary("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao cadastrar processo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-slate-900" />
            Cadastrar Processo (Qualquer Tribunal do Brasil)
          </CardTitle>
          <CardDescription>
            Auto-detecção instantânea dos {BRAZILIAN_COURTS_CATALOG.length} órgãos CNJ via
            Módulo 97 (TJ, TRF, TRT, TRE, TJM, STF, STJ, TST, TSE, STM).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-medium text-slate-700">Número CNJ (20 dígitos)</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => fillExampleCnj("8", "26")}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] hover:bg-slate-200 cursor-pointer"
                  >
                    Ex. TJSP
                  </button>
                  <button
                    type="button"
                    onClick={() => fillExampleCnj("4", "06")}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] hover:bg-slate-200 cursor-pointer"
                  >
                    Ex. TRF6
                  </button>
                  <button
                    type="button"
                    onClick={() => fillExampleCnj("5", "03")}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] hover:bg-slate-200 cursor-pointer"
                  >
                    Ex. TRT3
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={cnjNumber}
                onChange={(e) => setCnjNumber(e.target.value)}
                placeholder="NNNNNNN-DD.AAAA.J.TR.OOOO"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                required
              />
              {parsed && (
                <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px]">
                  {parsed.court ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="default">{parsed.court.acronym}</Badge>
                      <span className="text-slate-700">{parsed.court.name}</span>
                      <Badge variant={parsed.checkDigitValid ? "success" : "destructive"}>
                        {parsed.checkDigitValid ? "DV OK" : `DV esperado: ${parsed.expectedCheckDigit}`}
                      </Badge>
                    </div>
                  ) : (
                    <span className="text-amber-800">Código de tribunal não reconhecido.</span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-medium text-slate-700">Sistema Judicial</label>
                <select
                  value={systemOverride || parsed?.court?.primarySystem || "PJE"}
                  onChange={(e) => setSystemOverride(e.target.value as JudicialSystem)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  {(parsed?.court?.systems ?? ["PJE", "EPROC", "JPE", "SEEU", "ESAJ", "PROJUDI"]).map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    )
                  )}
                  <option value="SEEU">SEEU (Execução Penal)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Regime de Prazos</label>
                <select
                  value={regimeOverride || parsed?.court?.defaultCountingRegime || "CPC_BUSINESS_DAYS"}
                  onChange={(e) => setRegimeOverride(e.target.value as CountingRegime)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="CPC_BUSINESS_DAYS">CPC (Dias Úteis)</option>
                  <option value="CLT_BUSINESS_DAYS">CLT (Dias Úteis)</option>
                  <option value="CPP_CALENDAR_DAYS">CPP / SEEU (Corridos)</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              value={courtUnit}
              onChange={(e) => setCourtUnit(e.target.value)}
              placeholder="Vara / Câmara / Turma (ex.: 2ª Vara Cível)"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              required
            />
            <input
              type="text"
              value={partiesSummary}
              onChange={(e) => setPartiesSummary(e.target.value)}
              placeholder="Partes (ex.: Empresa Alpha Ltda. × Banco Beta S.A.)"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              required
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={proceduralClass}
                onChange={(e) => setProceduralClass(e.target.value)}
                placeholder="Classe Processual"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Assunto Principal"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="">Vincular Cliente (opcional)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={responsibleLawyer}
                onChange={(e) => setResponsibleLawyer(e.target.value)}
                placeholder="Advogado(a) responsável"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700">
                {error}
              </div>
            )}
            {feedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
                {feedback}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              <Briefcase className="h-4 w-4" />
              {submitting ? "Cadastrando..." : "Salvar Processo Monitorado"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Carteira de Processos Ativos ({processes.length})</CardTitle>
          <CardDescription>
            Visão unificada multi-tribunais estilo Astrea com modo somente leitura e rastreabilidade.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {processes.map((proc) => (
            <div
              key={proc.id}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="default">{proc.court}</Badge>
                  <Badge variant="info">{proc.system}</Badge>
                  <span className="font-mono font-bold text-slate-950">{proc.cnjNumber}</span>
                </div>
                <Badge variant="outline">
                  {proc.countingRegime === "CPC_BUSINESS_DAYS"
                    ? "CPC · Úteis"
                    : proc.countingRegime === "CLT_BUSINESS_DAYS"
                      ? "CLT · Úteis"
                      : "CPP/SEEU · Corridos"}
                </Badge>
              </div>
              <div className="font-semibold text-slate-900">{proc.partiesSummary}</div>
              <div className="text-slate-600">
                {proc.courtUnit} · {proc.proceduralClass} ({proc.subject})
              </div>
              <div className="flex flex-wrap items-center justify-between pt-1 text-[11px] text-slate-500">
                <span>Responsável: {proc.responsibleLawyer}</span>
                <span>Última varredura: {formatDateTimeBr(proc.lastScannedAt)}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

/* =========================================================================
 * 2. CRM DE CLIENTES (LGPD) + TRADUTOR DE JURIDIQUÊS (ESTILO ASTREA/JUX)
 * ========================================================================= */
export function ClientsAndTranslatorPanel({
  clients,
  initialTechnicalText,
  onClientCreated,
}: {
  clients: ApiClientRecord[];
  initialTechnicalText?: string;
  onClientCreated: (client: ApiClientRecord) => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<ClientType>("PF");
  const [document, setDocument] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [savingClient, setSavingClient] = useState(false);

  // Tradutor de Juridiquês
  const [techText, setTechText] = useState(
    initialTechnicalText ||
      "Julgo parcialmente procedentes os pedidos iniciais para condenar a ré ao pagamento de R$ 84.500,00. Publique-se. Intimem-se."
  );
  const [selectedClientName, setSelectedClientName] = useState(clients[0]?.name ?? "");
  const [selectedClientPhone, setSelectedClientPhone] = useState(clients[0]?.phone ?? "");
  const [translation, setTranslation] = useState<JuridiquesResult | null>(null);
  const [translating, setTranslating] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingClient(true);
    try {
      const created = await jusApi.createClient({
        name,
        type,
        document,
        email,
        phone,
        notes,
      });
      onClientCreated(created);
      setName("");
      setDocument("");
      setEmail("");
      setPhone("");
      setNotes("");
    } finally {
      setSavingClient(false);
    }
  };

  const handleTranslate = async () => {
    if (!techText.trim()) return;
    setTranslating(true);
    setCopied(false);
    try {
      const res = await jusApi.translateJuridiques({
        technicalText: techText,
        clientName: selectedClientName || undefined,
      });
      setTranslation(res);
    } finally {
      setTranslating(false);
    }
  };

  const whatsappUrl =
    translation && selectedClientPhone
      ? `https://wa.me/${normalizeWhatsappDigits(selectedClientPhone)}?text=${encodeURIComponent(
          translation.clientFriendlyMessage
        )}`
      : null;

  return (
    <div className="space-y-6">
      {/* Tradutor de Juridiquês estilo Astrea/Jux */}
      <Card className="border-indigo-200 bg-gradient-to-br from-white to-indigo-50/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-indigo-700" />
            Tradutor de Juridiquês para o Cliente (WhatsApp / Portal)
          </CardTitle>
          <CardDescription>
            Transforme movimentações técnicas dos tribunais em mensagens claras e acolhedoras para o
            cliente — sem jamais inventar datas fatais.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={selectedClientName}
                onChange={(e) => {
                  const cl = clients.find((c) => c.name === e.target.value);
                  setSelectedClientName(e.target.value);
                  setSelectedClientPhone(cl?.phone ?? "");
                }}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="">Cliente genérico</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Button onClick={handleTranslate} disabled={translating} className="w-full">
                <Sparkles className="h-3.5 w-3.5" />
                {translating ? "Traduzindo..." : "Traduzir para Cliente"}
              </Button>
            </div>
            <textarea
              rows={5}
              value={techText}
              onChange={(e) => setTechText(e.target.value)}
              placeholder="Cole aqui o despacho, sentença ou andamento técnico..."
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            {!translation ? (
              <div className="py-8 text-center text-slate-400">
                Clique em <strong>Traduzir para Cliente</strong> para gerar a mensagem pronta para
                WhatsApp.
              </div>
            ) : (
              <>
                <div className="whitespace-pre-line text-slate-800 leading-relaxed">
                  {translation.clientFriendlyMessage}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(translation.clientFriendlyMessage);
                      setCopied(true);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Copiado!" : "Copiar Texto"}
                  </Button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Enviar no WhatsApp
                    </a>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">{translation.disclaimer}</div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* CRM de Clientes com Mascaramento LGPD */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-900" />
              Novo Cliente (CRM + Mascaramento LGPD)
            </CardTitle>
            <CardDescription>
              CPF/CNPJ é automaticamente mascarado na camada de apresentação conforme LGPD.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateClient} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome completo / Razão Social"
                  className="col-span-2 h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ClientType)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="PF">Pessoa Física</option>
                  <option value="PJ">Pessoa Jurídica</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  placeholder="CPF ou CNPJ"
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="WhatsApp (ex.: (11) 99999-0000)"
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail (opcional)"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações de atendimento"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
              />
              <Button type="submit" className="w-full" disabled={savingClient}>
                {savingClient ? "Salvando..." : "Cadastrar Cliente"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Base de Clientes ({clients.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {clients.map((cl) => (
              <div
                key={cl.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{cl.name}</span>
                    <Badge variant="secondary">{cl.type}</Badge>
                    <span className="font-mono text-[11px] text-slate-500">
                      {cl.documentMasked}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {cl.phone} {cl.email ? `· ${cl.email}` : ""}
                  </div>
                  {cl.notes && <div className="mt-1 text-[11px] text-slate-600">{cl.notes}</div>}
                </div>
                <a
                  href={`https://wa.me/${normalizeWhatsappDigits(cl.phone)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* =========================================================================
 * 3. AGENDA JURÍDICA & FINANCEIRO (ESTILO ASTREA INTEGRADO)
 * ========================================================================= */
export function AgendaAndFinancePanel({
  events,
  finance,
  processes,
  onEventCreated,
  onEventToggled,
  onFinanceCreated,
  onFinanceUpdated,
}: {
  events: ApiEventRecord[];
  finance: ApiFinancialRecord[];
  processes: ApiProcessRecord[];
  onEventCreated: (ev: ApiEventRecord) => void;
  onEventToggled: (ev: ApiEventRecord) => void;
  onFinanceCreated: (entry: ApiFinancialRecord) => void;
  onFinanceUpdated: (entry: ApiFinancialRecord) => void;
}) {
  // Form Agenda
  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState<LegalEventType>("AUDIENCIA_INSTRUCAO");
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState("14:00");
  const [evLocation, setEvLocation] = useState("");
  const [evCnj, setEvCnj] = useState("");

  // Form Financeiro
  const [finClient, setFinClient] = useState("");
  const [finDesc, setFinDesc] = useState("");
  const [finType, setFinType] = useState<FinancialEntryType>("HONORARIO");
  const [finDirection, setFinDirection] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [finAmount, setFinAmount] = useState("2500");
  const [finDue, setFinDue] = useState(new Date().toISOString().slice(0, 10));

  const totals = useMemo(() => {
    const received = finance
      .filter((f) => f.direction === "INCOME" && f.status === "PAID")
      .reduce((acc, f) => acc + f.amountBrl, 0);
    const receivable = finance
      .filter((f) => f.direction === "INCOME" && f.status === "PENDING")
      .reduce((acc, f) => acc + f.amountBrl, 0);
    const expenses = finance
      .filter((f) => f.direction === "EXPENSE")
      .reduce((acc, f) => acc + f.amountBrl, 0);
    return { received, receivable, expenses };
  }, [finance]);

  const formatBrl = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await jusApi.createEvent({
      title: evTitle,
      type: evType,
      startsAt: `${evDate}T${evTime}:00-03:00`,
      locationOrLink: evLocation || "Videoconferência / Fórum",
      cnjNumber: evCnj || undefined,
      responsibleLawyer: "Dra. Camila Duarte",
    });
    onEventCreated(created);
    setEvTitle("");
    setEvLocation("");
  };

  const handleAddFinance = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await jusApi.createFinancialEntry({
      clientName: finClient,
      description: finDesc,
      type: finType,
      direction: finDirection,
      amountBrl: Number(finAmount),
      dueDate: finDue,
      status: "PENDING",
    });
    onFinanceCreated(created);
    setFinClient("");
    setFinDesc("");
  };

  return (
    <div className="space-y-6">
      {/* Agenda */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-slate-900" />
            Agenda Jurídica — Audiências, Perícias e Compromissos ({events.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form onSubmit={handleAddEvent} className="lg:col-span-5 space-y-2.5">
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Título da audiência ou compromisso"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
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
                <option value="">Sem processo vinculado</option>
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
              placeholder="Local / Link Zoom / Balcão Virtual"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
              required
            />
            <Button type="submit" size="sm" className="w-full">
              Agendar Compromisso
            </Button>
          </form>

          <div className="lg:col-span-7 space-y-2">
            {events.map((ev) => (
              <div
                key={ev.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                  ev.completed ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{ev.type.replaceAll("_", " ")}</Badge>
                    <span className="font-semibold text-slate-900">{ev.title}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {formatDateTimeBr(ev.startsAt)} · {ev.locationOrLink}
                  </div>
                  {ev.cnjNumber && (
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                      CNJ: {ev.cnjNumber}
                    </div>
                  )}
                </div>
                <Button
                  variant={ev.completed ? "outline" : "secondary"}
                  size="sm"
                  onClick={async () => {
                    const updated = await jusApi.toggleEvent(ev.id);
                    onEventToggled(updated);
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {ev.completed ? "Realizado" : "Concluir"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Financeiro Jurídico */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-slate-900" />
            Financeiro — Honorários, Custas e Reembolsos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="text-[11px] text-emerald-800">Honorários Recebidos</div>
              <div className="mt-1 text-lg font-bold text-emerald-900">
                {formatBrl(totals.received)}
              </div>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
              <div className="text-[11px] text-sky-800">A Receber (Pendente)</div>
              <div className="mt-1 text-lg font-bold text-sky-900">
                {formatBrl(totals.receivable)}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
              <div className="text-[11px] text-rose-800">Custas &amp; Despesas</div>
              <div className="mt-1 text-lg font-bold text-rose-900">
                {formatBrl(totals.expenses)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={handleAddFinance} className="lg:col-span-5 space-y-2.5">
              <input
                type="text"
                value={finClient}
                onChange={(e) => setFinClient(e.target.value)}
                placeholder="Cliente / Parte"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                required
              />
              <input
                type="text"
                value={finDesc}
                onChange={(e) => setFinDesc(e.target.value)}
                placeholder="Descrição (ex.: Honorários iniciais / Guia GRU)"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={finType}
                  onChange={(e) => setFinType(e.target.value as FinancialEntryType)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="HONORARIO">Honorário</option>
                  <option value="CUSTA">Custa Processual</option>
                  <option value="DESPESA">Despesa</option>
                  <option value="REEMBOLSO">Reembolso</option>
                </select>
                <select
                  value={finDirection}
                  onChange={(e) => setFinDirection(e.target.value as "INCOME" | "EXPENSE")}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="INCOME">Entrada (Receita)</option>
                  <option value="EXPENSE">Saída (Despesa/Custa)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={finAmount}
                  onChange={(e) => setFinAmount(e.target.value)}
                  placeholder="Valor (R$)"
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
                <input
                  type="date"
                  value={finDue}
                  onChange={(e) => setFinDue(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5"
                  required
                />
              </div>
              <Button type="submit" size="sm" className="w-full">
                Registrar Lançamento
              </Button>
            </form>

            <div className="lg:col-span-7 space-y-2">
              {finance.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={entry.direction === "INCOME" ? "success" : "destructive"}>
                        {entry.type}
                      </Badge>
                      <span className="font-semibold text-slate-900">{entry.clientName}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{entry.description}</div>
                    <div className="text-[10px] text-slate-500">
                      Vencimento: {formatDateBr(entry.dueDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-950">
                      {entry.direction === "EXPENSE" ? "- " : "+ "}
                      {formatBrl(entry.amountBrl)}
                    </span>
                    {entry.status === "PAID" ? (
                      <Badge variant="success">PAGO</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const updated = await jusApi.patchFinancialStatus(entry.id, "PAID");
                          onFinanceUpdated(updated);
                        }}
                      >
                        Marcar Pago
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
