"use client";

import { useMemo, useState } from "react";
import {
  BRAZILIAN_STATES,
  BUSCAPROCESSOS_DOCS_URL,
  BUSCAPROCESSOS_REPO_URL,
  BUSCAPROCESSOS_SIGNUP_URL,
  type BrazilianUf,
  type BuscaProcessosResponse,
  type UnifiedProcessSearchHit,
} from "@jusmonitor/shared";
import { jusApi } from "@/lib/api-client";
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
import {
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";

export function BuscaProcessosPanel({
  initialOabNumber,
  initialUf,
  existingCnjNumbers,
  onImportProcesses,
}: {
  initialOabNumber: string;
  initialUf: BrazilianUf;
  existingCnjNumbers: string[];
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
}) {
  const [mode, setMode] = useState<"OAB" | "CNJ" | "CPF_CNPJ" | "PRECATORIOS" | "MONITOR">("OAB");
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [uf, setUf] = useState<BrazilianUf>(initialUf || "MG");
  const [cnjNumber, setCnjNumber] = useState("");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [apiKey, setApiKey] = useState("");

  const [loading, setLoading] = useState(false);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [response, setResponse] = useState<BuscaProcessosResponse | null>(null);
  const [selectedCnjs, setSelectedCnjs] = useState<Set<string>>(new Set());
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const existingSet = useMemo(() => new Set(existingCnjNumbers), [existingCnjNumbers]);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/integrations/buscaprocessos/webhook`
      : "https://jusmonitor-zeta.vercel.app/api/integrations/buscaprocessos/webhook";

  const handleCheckBalance = async () => {
    setBalanceLoading(true);
    setImportFeedback(null);
    try {
      const res = await jusApi.queryBuscaProcessos({
        mode: "BALANCE",
        apiKey: apiKey.trim() || undefined,
      });
      setResponse(res);
    } finally {
      setBalanceLoading(false);
    }
  };

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setImportFeedback(null);
    try {
      const res = await jusApi.queryBuscaProcessos({
        mode,
        oabNumber: oabNumber.trim() || undefined,
        uf,
        cnjNumber: cnjNumber.trim() || undefined,
        cpfCnpj: cpfCnpj.trim() || undefined,
        apiKey: apiKey.trim() || undefined,
      });
      setResponse(res);
      setSelectedCnjs(
        new Set(res.hits.filter((h) => !existingSet.has(h.cnjNumber)).map((h) => h.cnjNumber))
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (cnj: string) => {
    setSelectedCnjs((prev) => {
      const next = new Set(prev);
      if (next.has(cnj)) next.delete(cnj);
      else next.add(cnj);
      return next;
    });
  };

  const handleImport = async () => {
    if (!response) return;
    const chosen = response.hits.filter((h) => selectedCnjs.has(h.cnjNumber));
    if (chosen.length === 0) return;
    const hits: UnifiedProcessSearchHit[] = chosen.map((h) => ({
      id: h.id,
      cnjNumber: h.cnjNumber,
      checkDigitValid: h.checkDigitValid,
      courtAcronym: h.courtAcronym,
      courtName: h.courtName,
      uf: h.uf,
      system: h.system,
      countingRegime: h.countingRegime,
      courtUnit: h.courtUnit,
      proceduralClass: h.proceduralClass,
      subject: h.subject,
      partiesSummary: h.partiesSummary,
      filedOrPublishedAt: h.lastMovementAt,
      excerpt: h.lastMovementSummary,
      visibility: "PUBLIC",
      sources: ["BUSCAPROCESSOS_API", h.system],
      tokenA3LoginUrl: h.tokenA3LoginUrl,
      publicConsultationUrl: h.publicConsultationUrl,
      jusbrasilProcessUrl: h.jusbrasilProcessUrl,
      sourceUrl: h.publicConsultationUrl,
    }));
    const count = await onImportProcesses(hits);
    setImportFeedback(
      `${count} processo(s) da BuscaProcessos API importado(s) para Processos e Casos!`
    );
    setSelectedCnjs(new Set());
  };

  return (
    <div className="space-y-4" data-testid="buscaprocessos-panel">
      <Card className="border-indigo-200 bg-gradient-to-br from-white to-indigo-50/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="h-5 w-5 text-indigo-700" />
                BuscaProcessos API — SDK Oficial (@buscaprocessos/sdk v1.0.0)
              </CardTitle>
              <CardDescription className="text-xs">
                Consultas por <strong>CPF/CNPJ</strong>, <strong>CNJ</strong> e{" "}
                <strong>Intimações OAB</strong>, triagem de <strong>Precatórios &amp; RPVs</strong>{" "}
                e <strong>Monitoramento Diário com Webhook HMAC</strong>.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                SDK v1.0.0 Instalado
              </Badge>
              <a
                href={BUSCAPROCESSOS_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                GitHub
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={BUSCAPROCESSOS_SIGNUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
              >
                Criar Chave API
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {/* Chave da API + Testar Saldo (0 créditos) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5 text-indigo-700" />
                Chave BUSCAPROCESSOS_API_KEY (apenas em memória ou variável de ambiente no servidor)
              </label>
              <input
                type="password"
                data-testid="buscaprocessos-apikey-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Cole sua x-api-key (ou configure BUSCAPROCESSOS_API_KEY na Vercel)"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
              />
            </div>
            <div className="sm:col-span-4 flex items-end">
              <Button
                type="button"
                variant="outline"
                data-testid="buscaprocessos-balance-btn"
                disabled={balanceLoading}
                onClick={() => void handleCheckBalance()}
                className="h-9 w-full"
              >
                {balanceLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wallet className="h-3.5 w-3.5 text-indigo-700" />
                )}
                Consultar Saldo (0 créditos)
              </Button>
            </div>
          </div>

          {/* Modos de consulta */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "OAB", label: "Intimações por OAB" },
                { id: "CNJ", label: "Capa por CNJ" },
                { id: "CPF_CNPJ", label: "Processos por CPF/CNPJ" },
                { id: "PRECATORIOS", label: "Precatórios & RPVs" },
                { id: "MONITOR", label: "Monitoramento Diário" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                  mode === tab.id
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleExecute} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            {mode === "OAB" && (
              <>
                <div className="sm:col-span-5">
                  <label className="mb-1 block font-semibold text-slate-700">Número OAB</label>
                  <input
                    type="text"
                    value={oabNumber}
                    onChange={(e) => setOabNumber(e.target.value)}
                    placeholder="Ex.: 148359"
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block font-semibold text-slate-700">Seccional (UF)</label>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value as BrazilianUf)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    {BRAZILIAN_STATES.map((s) => (
                      <option key={s.uf} value={s.uf}>
                        {s.uf} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {(mode === "CNJ" || mode === "MONITOR") && (
              <div className="sm:col-span-9">
                <label className="mb-1 block font-semibold text-slate-700">
                  Número CNJ (20 dígitos)
                </label>
                <input
                  type="text"
                  value={cnjNumber}
                  onChange={(e) => setCnjNumber(e.target.value)}
                  placeholder="Ex.: 0010738-26.2025.5.03.0046"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
            )}

            {(mode === "CPF_CNPJ" || mode === "PRECATORIOS") && (
              <div className="sm:col-span-9">
                <label className="mb-1 block font-semibold text-slate-700">
                  CPF ou CNPJ {mode === "PRECATORIOS" ? "(opcional para filtrar)" : "*"}
                </label>
                <input
                  type="text"
                  value={cpfCnpj}
                  onChange={(e) => setCpfCnpj(e.target.value)}
                  placeholder="Apenas números (11 ou 14 dígitos)"
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
            )}

            <div className="sm:col-span-3 flex items-end">
              <Button
                type="submit"
                data-testid="buscaprocessos-submit-btn"
                disabled={loading}
                className="h-9 w-full bg-indigo-600 border-indigo-600 hover:bg-indigo-700"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "MONITOR" ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                {mode === "MONITOR" ? "Ativar Diário" : "Consultar"}
              </Button>
            </div>
          </form>

          {/* Endpoint de Webhook pronto */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">
              <strong>Webhook Receptor HMAC:</strong>{" "}
              <code className="text-indigo-700">{webhookUrl}</code>
            </span>
            <a
              href={BUSCAPROCESSOS_DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-700 font-semibold hover:underline shrink-0"
            >
              Docs SDK →
            </a>
          </div>

          {response && (
            <div
              data-testid="buscaprocessos-notice"
              className={`rounded-lg border p-2.5 text-xs ${
                response.mode === "API_LIVE"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : response.mode === "NEEDS_API_KEY"
                    ? "border-indigo-200 bg-indigo-50 text-indigo-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {response.notice}
            </div>
          )}

          {importFeedback && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {importFeedback}
            </div>
          )}
        </CardContent>
      </Card>

      {response && response.hits.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm">
                Resultados BuscaProcessos ({response.hits.length})
              </CardTitle>
              <Button
                size="sm"
                disabled={selectedCnjs.size === 0}
                onClick={() => void handleImport()}
                className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                Importar ({selectedCnjs.size}) para Processos e Casos
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {response.hits.map((h) => {
              const checked = selectedCnjs.has(h.cnjNumber);
              const already = existingSet.has(h.cnjNumber);
              return (
                <div
                  key={h.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <label className="flex flex-1 min-w-0 cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(h.cnjNumber)}
                      className="mt-1 h-4 w-4 accent-indigo-600"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-950">{h.cnjNumber}</span>
                        <Badge variant="default">{h.courtAcronym}</Badge>
                        <Badge variant="info">{h.system}</Badge>
                        {already && <Badge variant="success">Já na listagem</Badge>}
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-800">{h.partiesSummary}</div>
                      <div className="text-[11px] text-slate-500">
                        {h.proceduralClass} · {h.courtUnit} · {formatDateBr(h.lastMovementAt)}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                        {h.lastMovementSummary}
                      </p>
                    </div>
                  </label>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
