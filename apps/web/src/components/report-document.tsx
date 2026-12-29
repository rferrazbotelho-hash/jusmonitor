"use client";

import type {
  ApiDeadlineRecord,
  ApiIntimationRecord,
} from "@/lib/api-client";
import { MOCK_OFFICE_NAME } from "@/data/mock-data";
import { formatDateBr, formatDateTimeBr } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, Lock, Scale, ShieldCheck } from "lucide-react";

interface ReportDocumentProps {
  deadlines: ApiDeadlineRecord[];
  intimations: ApiIntimationRecord[];
}

export function ReportDocument({ deadlines, intimations }: ReportDocumentProps) {
  const criticalCount = deadlines.filter(
    (d) => d.trafficLight === "RED" || d.trafficLight === "OVERDUE"
  ).length;
  const warningCount = deadlines.filter((d) => d.trafficLight === "YELLOW").length;
  const unreviewedCount = deadlines.filter((d) => !d.conferido_por_humano).length;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <article className="a4-sheet mx-auto w-full max-w-[210mm] rounded-xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Scale className="h-4 w-4 text-slate-900" />
              JusMonitor — Relatório Jurídico Consolidado Nacional
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
              Relatório de Prazos e Atos Processuais
            </h1>
            <p className="mt-1 text-xs text-slate-600">{MOCK_OFFICE_NAME}</p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">
              Emissão: {formatDateBr(todayIso)}
            </div>
            <div>Cobertura: 93 Tribunais CNJ (PJe · JPE · eproc · SEEU · e-SAJ · PROJUDI)</div>
            <div className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 border border-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Modo Somente Leitura (Anti-Ciência)
            </div>
          </div>
        </div>
      </header>

      <section className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 avoid-break">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              Conformidade Jurídica &amp; Zero Alucinação em Prazos
            </p>
            <p className="mt-0.5 leading-relaxed">
              As datas fatais abaixo foram calculadas exclusivamente por motor determinístico
              (<code>prazo-calculator.ts</code>), respeitando dias úteis do CPC (Art. 219/220),
              CLT (Art. 775/775-A) e dias corridos do CPP/LEP/SEEU (Art. 798).{" "}
              <strong>
                {unreviewedCount} de {deadlines.length} prazo(s) ainda estão com{" "}
                <code>conferido_por_humano: false</code>.
              </strong>
            </p>
          </div>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-4 gap-3 avoid-break">
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="text-[11px] font-medium text-slate-500">Total de Prazos</div>
          <div className="mt-1 text-xl font-bold text-slate-900">{deadlines.length}</div>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50/50 p-3">
          <div className="text-[11px] font-medium text-red-700">Farol Vermelho (Crítico)</div>
          <div className="mt-1 text-xl font-bold text-red-800">{criticalCount}</div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
          <div className="text-[11px] font-medium text-amber-800">Farol Amarelo (Atenção)</div>
          <div className="mt-1 text-xl font-bold text-amber-900">{warningCount}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-medium text-slate-600">Intimações Não Abertas</div>
          <div className="mt-1 text-xl font-bold text-slate-900">{intimations.length}</div>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
          1. Prazos Fatais Determinísticos e Atos Processuais a Realizar
        </h2>

        <div className="mt-3 space-y-3">
          {deadlines.map((item) => (
            <div key={item.id} className="avoid-break rounded-lg border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={
                      item.trafficLight === "RED" || item.trafficLight === "OVERDUE"
                        ? "inline-block h-2.5 w-2.5 rounded-full bg-red-600"
                        : item.trafficLight === "YELLOW"
                          ? "inline-block h-2.5 w-2.5 rounded-full bg-amber-500"
                          : "inline-block h-2.5 w-2.5 rounded-full bg-emerald-600"
                    }
                  />
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.system} · {item.court}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {item.cnjNumber}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Data Fatal: {formatDateBr(item.dueDate)}
                  </span>
                  {item.conferido_por_humano ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      CONFERIDO
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                      NÃO CONFERIDO
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-700">Partes:</span>{" "}
                  {item.partiesSummary}
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Contagem:</span>{" "}
                  Início {formatDateBr(item.startDate)} · {item.effectiveDays}{" "}
                  {item.regime === "CPP_CALENDAR_DAYS"
                    ? "dias corridos (CPP/LEP)"
                    : item.regime === "CLT_BUSINESS_DAYS"
                      ? "dias úteis (CLT)"
                      : "dias úteis (CPC)"}
                </div>
              </div>

              <div className="mt-2 rounded bg-slate-50 p-2.5 text-xs">
                <div className="font-semibold text-slate-900">
                  Ato Processual Sugerido (IA — Triagem):
                </div>
                <p className="mt-0.5 text-slate-800">{item.suggestedAct}</p>
                <div className="mt-1.5 border-l-2 border-slate-400 pl-2 text-[11px] italic text-slate-600">
                  Trecho literal coletado: &ldquo;{item.literalExcerpt}&rdquo;
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                <span>Base legal: {item.legalBasis}</span>
                <span className="font-mono">
                  SHA-256: {item.sha256Hash.slice(0, 16)}… · Varredura:{" "}
                  {formatDateTimeBr(item.scannedAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 avoid-break">
        <h2 className="border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
          2. Fila de Intimações Pendentes (Preservadas sem Ciência Automática)
        </h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600">
          <Lock className="h-3.5 w-3.5 text-emerald-700" />
          Nenhuma das intimações abaixo foi aberta pelo agente local.
        </p>

        <table className="mt-2.5 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-y border-slate-300 bg-slate-100 text-[10px] uppercase text-slate-700">
              <th className="px-2 py-2">Tribunal / Sistema</th>
              <th className="px-2 py-2">Processo (CNJ) / Partes</th>
              <th className="px-2 py-2">Expedição</th>
              <th className="px-2 py-2">Limite Ciência Tácita</th>
              <th className="px-2 py-2">Resumo (Somente Leitura)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {intimations.map((intim) => (
              <tr key={intim.id} className="align-top">
                <td className="px-2 py-2 font-bold">
                  {intim.court} · {intim.system}
                </td>
                <td className="px-2 py-2">
                  <div className="font-mono text-[11px] font-semibold">{intim.cnjNumber}</div>
                  <div className="text-[11px] text-slate-600">{intim.partiesSummary}</div>
                </td>
                <td className="px-2 py-2 whitespace-nowrap">
                  {formatDateBr(intim.expeditionDate)}
                </td>
                <td className="px-2 py-2 font-semibold text-amber-800 whitespace-nowrap">
                  {formatDateBr(intim.tacitScienceDeadlineDate)}
                </td>
                <td className="px-2 py-2 text-[11px] text-slate-700">{intim.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="mt-8 border-t border-slate-300 pt-4 text-[11px] text-slate-600 avoid-break">
        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="font-semibold text-slate-800">Conferência Técnica Obrigatória</div>
            <p className="mt-1">
              Declaro ter revisado os prazos determinísticos e os teores integrais diretamente nos
              respectivos sistemas judiciais antes do protocolo.
            </p>
          </div>
          <div className="flex flex-col justify-end text-right">
            <div className="mt-6 border-t border-slate-400 pt-1 text-slate-800">
              Advogado(a) Responsável — OAB/____ nº ________
            </div>
          </div>
        </div>
      </footer>
    </article>
  );
}
