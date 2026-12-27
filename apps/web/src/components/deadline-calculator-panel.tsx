"use client";

import { useEffect, useState } from "react";
import type {
  CountingRegime,
  DeadlineCalculationResult,
  UrgencyLevel,
} from "@jusmonitor/shared";
import {
  jusApi,
  type ApiDeadlineRecord,
  type ApiProcessRecord,
} from "@/lib/api-client";
import { formatDateBr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Calculator, CheckCircle2, PlusCircle, ShieldAlert } from "lucide-react";

interface DeadlineCalculatorPanelProps {
  processes: ApiProcessRecord[];
  onDeadlineCreated: (created: ApiDeadlineRecord) => void;
}

export function DeadlineCalculatorPanel({
  processes,
  onDeadlineCreated,
}: DeadlineCalculatorPanelProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [triggerDate, setTriggerDate] = useState(todayIso);
  const [days, setDays] = useState(15);
  const [regime, setRegime] = useState<CountingRegime>("CPC_BUSINESS_DAYS");
  const [isDje, setIsDje] = useState(true);
  const [doubleDeadline, setDoubleDeadline] = useState(false);
  const [applyRecess, setApplyRecess] = useState(true);
  const [extraHolidaysRaw, setExtraHolidaysRaw] = useState("");
  const [result, setResult] = useState<DeadlineCalculationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCnj, setSelectedCnj] = useState(processes[0]?.cnjNumber ?? "");
  const [taskTitle, setTaskTitle] = useState("");
  const [suggestedAct, setSuggestedAct] = useState("");
  const [urgency, setUrgency] = useState<UrgencyLevel>("HIGH");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCnj && processes.length > 0) {
      setSelectedCnj(processes[0].cnjNumber);
    }
  }, [processes, selectedCnj]);

  const parseExtraHolidays = (): string[] =>
    extraHolidaysRaw
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

  const handleCalculate = async () => {
    setError(null);
    setSavedNotice(null);
    setLoading(true);
    try {
      const calc = await jusApi.calculateDeadline({
        triggerDate,
        days: Number(days),
        regime,
        doubleDeadline,
        applyArt220Recess: applyRecess,
        extraHolidays: parseExtraHolidays(),
        isDjeDisponibilizacao: isDje,
      });
      setResult(calc);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao calcular prazo.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTask = async () => {
    if (!result || !selectedCnj || !taskTitle.trim() || !suggestedAct.trim()) {
      setError("Preencha o processo CNJ, título e ato processual antes de salvar no Farol.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await jusApi.createDeadline({
        cnjNumber: selectedCnj,
        title: taskTitle.trim(),
        suggestedAct: suggestedAct.trim(),
        urgency,
        calculation: {
          triggerDate,
          days: Number(days),
          regime,
          doubleDeadline,
          applyArt220Recess: applyRecess,
          extraHolidays: parseExtraHolidays(),
          isDjeDisponibilizacao: isDje,
        },
      });
      onDeadlineCreated(created);
      setSavedNotice(
        `Prazo salvo no Farol (Data Fatal ${formatDateBr(created.dueDate)}) com conferido_por_humano: false.`
      );
      setTaskTitle("");
      setSuggestedAct("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar tarefa de prazo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-slate-900" />
            Motor Determinístico de Prazos
          </CardTitle>
          <CardDescription>
            Zero IA no cálculo. Suporta CPC (dias úteis + Art. 220), CLT (Art. 775) e CPP/LEP/SEEU
            (dias corridos + Art. 798 §3º).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Data do Marco / DJe
              </label>
              <input
                type="date"
                value={triggerDate}
                onChange={(e) => setTriggerDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Prazo Legal (dias)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">Regime Processual</label>
            <select
              value={regime}
              onChange={(e) => {
                const next = e.target.value as CountingRegime;
                setRegime(next);
                setApplyRecess(next !== "CPP_CALENDAR_DAYS");
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="CPC_BUSINESS_DAYS">
                CPC/2015 — Dias Úteis (Arts. 219, 220 e 224)
              </option>
              <option value="CLT_BUSINESS_DAYS">
                CLT Trabalhista — Dias Úteis (Arts. 775 e 775-A)
              </option>
              <option value="CPP_CALENDAR_DAYS">
                CPP / LEP / SEEU — Dias Corridos (Art. 798)
              </option>
            </select>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDje}
                onChange={(e) => setIsDje(e.target.checked)}
                className="accent-slate-900"
              />
              Data informada é Disponibilização DJe/DEJT (+1 dia útil p/ publicação)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={applyRecess}
                onChange={(e) => setApplyRecess(e.target.checked)}
                className="accent-slate-900"
              />
              Aplicar suspensão de Recesso Forense (20/12 a 20/01)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={doubleDeadline}
                onChange={(e) => setDoubleDeadline(e.target.checked)}
                className="accent-slate-900"
              />
              Aplicar Dobra de Prazo (Fazenda / Defensoria / Art. 229 CPC)
            </label>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">
              Feriados Locais / Suspensões do Tribunal (opcional, YYYY-MM-DD)
            </label>
            <input
              type="text"
              value={extraHolidaysRaw}
              onChange={(e) => setExtraHolidaysRaw(e.target.value)}
              placeholder="Ex.: 2026-07-09, 2026-12-08"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-700">
              {error}
            </div>
          )}

          <Button className="w-full" onClick={handleCalculate} disabled={loading}>
            <Calculator className="h-4 w-4" />
            {loading ? "Calculando..." : "Calcular Data Fatal Determinística"}
          </Button>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Resultado &amp; Trilha de Auditoria Dia a Dia</CardTitle>
          <CardDescription>
            Conferência transparente de cada dia contado, fim de semana, feriado nacional ou recesso.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {!result ? (
            <div className="rounded-lg border border-dashed border-slate-300 py-14 text-center text-slate-500 px-4">
              Configure os parâmetros ao lado e clique em{" "}
              <strong>Calcular Data Fatal Determinística</strong> para gerar a trilha auditável.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] uppercase text-slate-500">Publicação</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatDateBr(result.publicationDate)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] uppercase text-slate-500">1º Dia do Prazo</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatDateBr(result.startDate)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-900 bg-slate-900 p-3 text-white">
                  <div className="text-[10px] uppercase text-slate-300">Data Fatal</div>
                  <div className="mt-1 text-base font-bold">{formatDateBr(result.dueDate)}</div>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                  <div className="text-[10px] uppercase text-red-700">Conferência</div>
                  <div className="mt-1 flex items-center gap-1 font-bold text-red-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    false
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700">
                <strong>Base legal:</strong> {result.legalBasis}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <PlusCircle className="h-4 w-4 text-emerald-700" />
                  Salvar este prazo no Farol de Prazos
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={selectedCnj}
                    onChange={(e) => setSelectedCnj(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {processes.map((p) => (
                      <option key={p.id} value={p.cnjNumber}>
                        {p.court} · {p.cnjNumber}
                      </option>
                    ))}
                  </select>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="CRITICAL">Urgência: Crítica</option>
                    <option value="HIGH">Urgência: Alta</option>
                    <option value="MEDIUM">Urgência: Média</option>
                    <option value="LOW">Urgência: Baixa</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Título do prazo (ex.: Apelação contra sentença improcedente)"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={suggestedAct}
                  onChange={(e) => setSuggestedAct(e.target.value)}
                  placeholder="Ato processual a realizar (ex.: Protocolar Apelação — Art. 1.009 CPC)"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                />
                {savedNotice && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{savedNotice}</span>
                  </div>
                )}
                <Button size="sm" onClick={handleSaveTask} disabled={saving || !selectedCnj}>
                  {saving ? "Salvando..." : "Adicionar ao Farol (conferido_por_humano: false)"}
                </Button>
              </div>

              <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[480px] text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-100 text-slate-600 uppercase">
                    <tr>
                      <th className="px-2.5 py-2">Data</th>
                      <th className="px-2.5 py-2">Dia</th>
                      <th className="px-2.5 py-2">Contagem</th>
                      <th className="px-2.5 py-2">Justificativa Legal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.auditTrail.map((step, idx) => (
                      <tr
                        key={`${step.date}-${idx}`}
                        className={step.counted ? "bg-white" : "bg-slate-50/70 text-slate-500"}
                      >
                        <td className="px-2.5 py-1.5 font-mono font-medium whitespace-nowrap">
                          {formatDateBr(step.date)}
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{step.dayOfWeek}</td>
                        <td className="px-2.5 py-1.5">
                          {step.counted ? (
                            <Badge variant="info">Dia {step.dayNumber}</Badge>
                          ) : (
                            <Badge variant="outline">—</Badge>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">{step.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
