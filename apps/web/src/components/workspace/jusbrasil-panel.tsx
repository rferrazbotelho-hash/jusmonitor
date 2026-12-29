"use client";

import { useEffect, useState } from "react";
import {
  BRAZILIAN_STATES,
  buildJusbrasilJurisprudenceUrl,
  buildJusbrasilLawyerUrl,
  buildJusbrasilOabUrl,
  buildJusbrasilProcessUrl,
  normalizeOabNumber,
  type BrazilianUf,
  type JusbrasilIntegrationResponse,
  type JusbrasilProcessHit,
} from "@jusmonitor/shared";
import { jusApi, type ApiProcessRecord } from "@/lib/api-client";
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
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Webhook,
} from "lucide-react";

interface JusbrasilPanelProps {
  initialOabNumber: string;
  initialUf: BrazilianUf;
  lawyerName: string;
  existingProcesses: ApiProcessRecord[];
  onProcessImported: (proc: ApiProcessRecord) => void;
  onOpenTokenA3: (proc: ApiProcessRecord) => void;
}

/**
 * Hub Completo de Integração Jusbrasil / Digesto (API Oficial + Webhook + Consulta + Links Inteligentes).
 */
export function JusbrasilPanel({
  initialOabNumber,
  initialUf,
  lawyerName,
  existingProcesses,
  onProcessImported,
  onOpenTokenA3,
}: JusbrasilPanelProps) {
  const [apiToken, setApiToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    ok: boolean;
    status: string;
    message: string;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [mode, setMode] = useState<"CNJ" | "OAB" | "NAME">("OAB");
  const [cnjNumber, setCnjNumber] = useState("");
  const [oabNumber, setOabNumber] = useState(initialOabNumber);
  const [uf, setUf] = useState<BrazilianUf>(initialUf || "MG");
  const [queryText, setQueryText] = useState("");

  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<JusbrasilIntegrationResponse | null>(null);
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/integrations/jusbrasil/webhook`
      : "https://jusmonitor-zeta.vercel.app/api/integrations/jusbrasil/webhook";

  useEffect(() => {
    setApiToken(jusApi.getJusbrasilToken());
  }, []);

  const handleSaveAndTestToken = async () => {
    jusApi.setJusbrasilToken(apiToken);
    setTesting(true);
    try {
      const res = await jusApi.testJusbrasilConnection(apiToken);
      setConnStatus(res);
    } finally {
      setTesting(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await jusApi.searchJusbrasil({
        mode,
        cnjNumber: mode === "CNJ" ? cnjNumber.trim() : undefined,
        oabNumber: mode === "OAB" ? normalizeOabNumber(oabNumber) : undefined,
        uf: mode === "OAB" ? uf : undefined,
        queryText: mode === "NAME" ? queryText.trim() : undefined,
        apiToken: apiToken.trim() || undefined,
      });
      setResult(res);
    } finally {
      setSearching(false);
    }
  };

  const handleImportHit = async (hit: JusbrasilProcessHit) => {
    try {
      const created = await jusApi.createProcess({
        cnjNumber: hit.cnjNumber,
        system: hit.system,
        court: hit.courtAcronym,
        courtUnit: hit.courtUnit,
        proceduralClass: hit.proceduralClass,
        subject: hit.subject,
        partiesSummary: hit.partiesSummary,
        countingRegime: hit.countingRegime,
        responsibleLawyer: lawyerName || `OAB/${uf} ${normalizeOabNumber(oabNumber)}`,
        caseValueBrl: hit.caseValueBrl ?? undefined,
      });
      onProcessImported(created);
      setImportedIds((prev) => new Set(prev).add(hit.cnjNumber));
    } catch {
      setImportedIds((prev) => new Set(prev).add(hit.cnjNumber));
    }
  };

  const cleanOab = normalizeOabNumber(oabNumber);
  const existingCnjSet = new Set(existingProcesses.map((p) => p.cnjNumber));

  return (
    <div className="space-y-5">
      {/* Banner Jusbrasil */}
      <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">
                <Globe className="h-3 w-3" />
                Integração Oficial Jusbrasil / Digesto
              </Badge>
              <Badge variant="info">
                <ShieldCheck className="h-3 w-3" />
                Somente Leitura · Webhook SHA-256
              </Badge>
            </div>
            <h3 className="mt-2 text-lg font-bold text-slate-950">
              Integração Jusbrasil (Processos, Diários, Jurisprudência &amp; Webhook)
            </h3>
            <p className="mt-1 max-w-3xl text-xs text-slate-600 leading-relaxed">
              Conecte seu <strong>Bearer Token oficial Jusbrasil / Digesto</strong> (
              <a
                href="https://op.digesto.com.br/doc_api/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-700 underline"
              >
                op.digesto.com.br/doc_api
              </a>
              ) para capturar processos e andamentos JSON direto na listagem + receber notificações via Webhook,
              ou utilize imediatamente os <strong>links inteligentes Jusbrasil</strong> para cada processo e OAB.
            </p>
          </div>
          {cleanOab && (
            <div className="flex flex-wrap gap-2">
              <a
                href={buildJusbrasilOabUrl(cleanOab, uf)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Abrir OAB/{uf} {cleanOab} no Jusbrasil
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {lawyerName && (
                <a
                  href={buildJusbrasilLawyerUrl(lawyerName)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  Perfil Advogado no Jusbrasil
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Configuração Token API + Webhook */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <KeyRound className="h-4 w-4 text-emerald-600" />
              Credencial API Oficial Jusbrasil / Digesto
            </CardTitle>
            <CardDescription>
              Opcional — desbloqueia importação JSON direta de processos e movimentações via API corporativa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex gap-2">
              <input
                type="password"
                name="jusbrasil_api_token"
                autoComplete="new-password"
                data-lpignore="true"
                data-testid="jusbrasil-token-input"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="Cole seu Bearer Token Digesto / Jusbrasil"
                className="h-9 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-xs"
              />
              <Button
                type="button"
                size="sm"
                data-testid="jusbrasil-test-btn"
                disabled={testing}
                onClick={() => void handleSaveAndTestToken()}
                className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Salvar & Testar"}
              </Button>
            </div>
            {connStatus && (
              <div
                data-testid="jusbrasil-conn-status"
                className={`rounded-lg border p-2.5 text-[11px] ${
                  connStatus.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {connStatus.message}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Webhook className="h-4 w-4 text-[#0088e8]" />
              Endpoint Webhook Jusbrasil / Digesto (Tempo Real)
            </CardTitle>
            <CardDescription>
              Configure esta URL no painel Digesto/Jusbrasil para receber novas movimentações com SHA-256.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <code className="flex-1 truncate font-mono text-[11px] text-slate-800">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(webhookUrl);
                  setCopiedWebhook(true);
                  setTimeout(() => setCopiedWebhook(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {copiedWebhook ? "Copiado!" : "Copiar"}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Método <code className="font-mono">POST</code> · Header opcional:{" "}
              <code className="font-mono">X-JusMonitor-Webhook-Secret</code> · Trava Anti-Ciência ativa.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Formulário de Pesquisa Jusbrasil */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Search className="h-4 w-4 text-emerald-600" />
            Pesquisar no Jusbrasil (CNJ, OAB ou Jurisprudência/Parte)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              {(["OAB", "CNJ", "NAME"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                    mode === m
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m === "OAB"
                    ? "Por OAB + Estado"
                    : m === "CNJ"
                      ? "Por Número CNJ"
                      : "Por Nome / Jurisprudência"}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              {mode === "OAB" && (
                <>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      name="jusbrasil_oab_search"
                      autoComplete="off"
                      value={oabNumber}
                      onChange={(e) => setOabNumber(e.target.value)}
                      placeholder="Número da OAB"
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <select
                      value={uf}
                      onChange={(e) => setUf(e.target.value as BrazilianUf)}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      {BRAZILIAN_STATES.map((st) => (
                        <option key={st.uf} value={st.uf}>
                          {st.uf} — {st.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              {mode === "CNJ" && (
                <div className="sm:col-span-9">
                  <input
                    type="text"
                    name="jusbrasil_cnj_search"
                    autoComplete="off"
                    value={cnjNumber}
                    onChange={(e) => setCnjNumber(e.target.value)}
                    placeholder="Ex.: 0010738-26.2025.5.03.0046"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              )}
              {mode === "NAME" && (
                <div className="sm:col-span-9">
                  <input
                    type="text"
                    name="jusbrasil_name_search"
                    autoComplete="off"
                    data-testid="jusbrasil-name-input"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Nome do advogado, parte ou tema de jurisprudência"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              )}
              <div className="sm:col-span-3">
                <Button
                  type="submit"
                  data-testid="jusbrasil-search-submit"
                  disabled={searching}
                  className="h-10 w-full bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                >
                  {searching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Consultar Jusbrasil
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>

          {result && (
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-xs">
              <div
                data-testid="jusbrasil-search-notice"
                className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950"
              >
                {result.notice}
              </div>

              <div className="flex flex-wrap gap-2">
                {result.directLinks.oabUrl && (
                  <a
                    href={result.directLinks.oabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Ver Processos da OAB no Jusbrasil
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {result.directLinks.processUrl && (
                  <a
                    href={result.directLinks.processUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Abrir Processo CNJ no Jusbrasil
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {result.directLinks.jurisprudenceUrl && (
                  <a
                    href={result.directLinks.jurisprudenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 font-semibold text-[#0077cc] hover:bg-sky-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Pesquisar Jurisprudência Relacionada
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {result.hits.length > 0 && (
                <div className="space-y-2">
                  {result.hits.map((hit) => {
                    const imported =
                      existingCnjSet.has(hit.cnjNumber) || importedIds.has(hit.cnjNumber);
                    return (
                      <div
                        key={hit.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-950">
                              {hit.cnjNumber}
                            </span>
                            <Badge variant="default">{hit.courtAcronym}</Badge>
                            <Badge variant="success">Jusbrasil API</Badge>
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-800">
                            {hit.partiesSummary}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {hit.proceduralClass} · {formatDateBr(hit.lastMovementAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={imported ? "secondary" : "default"}
                            disabled={imported}
                            onClick={() => void handleImportHit(hit)}
                          >
                            {imported ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Importado
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Importar
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Atalhos Jusbrasil + Token A3 para todos os processos da carteira atual */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Processos da Carteira Integrados ao Jusbrasil &amp; Token A3 ({existingProcesses.length})
          </CardTitle>
          <CardDescription>
            Acesse diretamente cada processo no Jusbrasil, pesquise jurisprudência da tese ou baixe documentos com Token A3.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {existingProcesses.map((proc) => (
            <div
              key={proc.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
            >
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">
                  {proc.partiesSummary}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {proc.cnjNumber} · {proc.court} ({proc.system})
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={buildJusbrasilProcessUrl(proc.cnjNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  Jusbrasil
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={buildJusbrasilJurisprudenceUrl(proc.proceduralClass || proc.subject)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Jurisprudência
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => onOpenTokenA3(proc)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <KeyRound className="h-3 w-3" />
                  Token A3 / Docs
                </button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
