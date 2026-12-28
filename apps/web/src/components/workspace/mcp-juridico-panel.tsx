"use client";

import { useState } from "react";
import {
  BRAZILIAN_STATES,
  type CountingRegime,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import { jusApi } from "@/lib/api-client";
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
  Activity,
  Building2,
  Calculator,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Search,
  ShieldCheck,
} from "lucide-react";

type McpToolId =
  | "buscar_processo_por_numero"
  | "listar_movimentacoes"
  | "monitorar_processo"
  | "resumir_andamento"
  | "calcular_proximo_prazo"
  | "listar_tribunais";

const MCP_TOOLS: ReadonlyArray<{
  id: McpToolId;
  label: string;
  shortDesc: string;
  icon: typeof Search;
}> = [
  {
    id: "buscar_processo_por_numero",
    label: "Buscar por CNJ",
    shortDesc: "Consulta completa por CNJ nos 93 tribunais (DataJud)",
    icon: Search,
  },
  {
    id: "listar_movimentacoes",
    label: "Movimentações c/ Filtro",
    shortDesc: "Filtra andamentos por data inicial e final",
    icon: History,
  },
  {
    id: "monitorar_processo",
    label: "Monitorar Novidades",
    shortDesc: "Verifica se houve andamento novo desde uma data",
    icon: Activity,
  },
  {
    id: "resumir_andamento",
    label: "Resumir Andamento",
    shortDesc: "Resumo executivo estruturado da capa e últimos atos",
    icon: FileText,
  },
  {
    id: "calcular_proximo_prazo",
    label: "Calcular Próximo Prazo",
    shortDesc: "Cálculo determinístico CPC art. 219/220/224 por UF",
    icon: Calculator,
  },
  {
    id: "listar_tribunais",
    label: "Listar 93 Tribunais",
    shortDesc: "Catálogo completo com aliases DataJud (Portaria 160/2020)",
    icon: Building2,
  },
];

export function McpJuridicoPanel({
  defaultUf,
  onImportProcesses,
}: {
  defaultUf: string;
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
}) {
  const [tool, setTool] = useState<McpToolId>("calcular_proximo_prazo");
  const [cnjNumber, setCnjNumber] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sinceDate, setSinceDate] = useState(
    new Date(Date.now() - 15 * 86_400_000).toISOString().slice(0, 10)
  );
  const [triggerDate, setTriggerDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadlineDays, setDeadlineDays] = useState(15);
  const [regime, setRegime] = useState<CountingRegime>("CPC_BUSINESS_DAYS");
  const [uf, setUf] = useState(defaultUf || "MG");
  const [branchFilter, setBranchFilter] = useState("ALL");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setImportFeedback(null);
    try {
      const res = await jusApi.runMcpJuridicoBrasilTool({
        tool,
        cnjNumber: cnjNumber.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sinceDate: sinceDate || undefined,
        triggerDate: triggerDate || undefined,
        deadlineDays,
        regime,
        uf: uf || undefined,
        branchFilter,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  const importableProcess =
    result && result.process && typeof result.process === "object"
      ? (result.process as UnifiedProcessSearchHit)
      : null;

  return (
    <div className="space-y-4" data-testid="mcp-juridico-panel">
      <Card className="border-violet-200 bg-gradient-to-br from-white to-violet-50/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Cpu className="h-5 w-5 text-violet-700" />
                MCP Jurídico Brasil — Ferramentas Inteligentes de Pesquisa
              </CardTitle>
              <CardDescription className="text-xs">
                Integração baseada em <code>DeHor-Labs/mcp-juridico-brasil</code> (MIT): consulta
                CNJ, filtro de movimentações por data, monitoramento de novidades, resumo
                estruturado e cálculo de prazo determinístico (CPC art. 219/220/224).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                MCP Instalado + .mcp.json
              </Badge>
              <a
                href="https://github.com/DeHor-Labs/mcp-juridico-brasil"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                GitHub MCP
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {/* Seletor das 6 Tools MCP */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MCP_TOOLS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`mcp-tool-${t.id}`}
                  onClick={() => {
                    setTool(t.id);
                    setResult(null);
                  }}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-violet-500 bg-violet-50 text-violet-950"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      active ? "text-violet-700" : "text-slate-400"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold">{t.label}</div>
                    <div className="text-[11px] text-slate-500">{t.shortDesc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleRun} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            {(tool === "buscar_processo_por_numero" ||
              tool === "listar_movimentacoes" ||
              tool === "monitorar_processo" ||
              tool === "resumir_andamento") && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Número do Processo CNJ (20 dígitos) *
                </label>
                <input
                  type="text"
                  data-testid="mcp-cnj-input"
                  value={cnjNumber}
                  onChange={(e) => setCnjNumber(e.target.value)}
                  placeholder="Ex.: 0010738-26.2025.5.03.0046"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs"
                  required
                />
              </div>
            )}

            {tool === "listar_movimentacoes" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Data Inicial (opcional)
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Data Final (opcional)
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
              </div>
            )}

            {tool === "monitorar_processo" && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Verificar movimentações novas desde:
                </label>
                <input
                  type="date"
                  value={sinceDate}
                  onChange={(e) => setSinceDate(e.target.value)}
                  className="h-9 w-full max-w-xs rounded-lg border border-slate-300 px-2.5 text-xs"
                />
              </div>
            )}

            {tool === "calcular_proximo_prazo" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Data da Intimação / Gatilho
                  </label>
                  <input
                    type="date"
                    value={triggerDate}
                    onChange={(e) => setTriggerDate(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Prazo (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Regime</label>
                  <select
                    value={regime}
                    onChange={(e) => setRegime(e.target.value as CountingRegime)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="CPC_BUSINESS_DAYS">CPC (Dias Úteis)</option>
                    <option value="CLT_BUSINESS_DAYS">CLT (Dias Úteis)</option>
                    <option value="CPP_CALENDAR_DAYS">CPP/SEEU (Corridos)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">UF (Feriados)</label>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    {BRAZILIAN_STATES.map((s) => (
                      <option key={s.uf} value={s.uf}>
                        {s.uf} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {tool === "listar_tribunais" && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Filtrar por Ramo da Justiça
                </label>
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="h-9 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                >
                  <option value="ALL">Todos os 93 Tribunais</option>
                  <option value="ESTADUAL">Justiça Estadual (27 TJs)</option>
                  <option value="FEDERAL">Justiça Federal (6 TRFs)</option>
                  <option value="TRABALHO">Justiça do Trabalho (24 TRTs)</option>
                  <option value="ELEITORAL">Justiça Eleitoral (27 TREs)</option>
                  <option value="MILITAR_ESTADUAL">Militar Estadual (3 TJMs)</option>
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                Tool selecionada: <code className="font-semibold text-violet-700">{tool}</code> ·
                Modo Somente Leitura (Anti-Ciência ON)
              </span>
              <Button
                type="submit"
                data-testid="mcp-run-tool-btn"
                disabled={loading}
                className="bg-violet-600 border-violet-600 hover:bg-violet-700"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Executando tool MCP...
                  </>
                ) : (
                  <>
                    <Cpu className="h-4 w-4" />
                    Executar Tool MCP
                  </>
                )}
              </Button>
            </div>
          </form>

          {importFeedback && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {importFeedback}
            </div>
          )}

          {result && (
            <div
              data-testid="mcp-tool-result"
              className="rounded-xl border border-violet-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-900">
                  {String(result.notice || "Resultado da execução MCP")}
                </div>
                {importableProcess && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      const count = await onImportProcesses([importableProcess]);
                      setImportFeedback(
                        `${count} processo importado para Processos e Casos!`
                      );
                    }}
                    className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Importar para Processos e Casos
                  </Button>
                )}
              </div>

              {typeof result.summaryText === "string" && (
                <div className="whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                  {result.summaryText}
                </div>
              )}

              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
