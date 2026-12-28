"use client";

import { useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  DATAJUD_API_BASE_URL,
  DATAJUD_WIKI_ACCESS_URL,
  type DataJudProcessItem,
  type DataJudSearchResponse,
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
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
} from "lucide-react";

export function DataJudPanel({
  existingCnjNumbers,
  onImportProcesses,
}: {
  existingCnjNumbers: string[];
  onImportProcesses: (hits: UnifiedProcessSearchHit[]) => Promise<number> | number;
}) {
  const [courtAcronym, setCourtAcronym] = useState("TJMG");
  const [cnjNumber, setCnjNumber] = useState("");
  const [classQuery, setClassQuery] = useState("");
  const [courtUnitQuery, setCourtUnitQuery] = useState("");
  const [subjectQuery, setSubjectQuery] = useState("");
  const [grau, setGrau] = useState("");
  const [size, setSize] = useState(25);
  const [apiKeyOverride, setApiKeyOverride] = useState("");
  const [showKeyConfig, setShowKeyConfig] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [response, setResponse] = useState<DataJudSearchResponse | null>(null);
  const [items, setItems] = useState<DataJudProcessItem[]>([]);
  const [selectedCnjs, setSelectedCnjs] = useState<Set<string>>(new Set());
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const existingSet = useMemo(() => new Set(existingCnjNumbers), [existingCnjNumbers]);
  const selectedCourt = useMemo(
    () => BRAZILIAN_COURTS_CATALOG.find((c) => c.acronym === courtAcronym) ?? BRAZILIAN_COURTS_CATALOG[0],
    [courtAcronym]
  );

  const runQuery = async (appendWithCursor?: Array<string | number>) => {
    setImportFeedback(null);
    if (appendWithCursor) setLoadingMore(true);
    else setLoading(true);

    try {
      const res = await jusApi.searchDataJudPublic({
        courtAcronym,
        cnjNumber: cnjNumber.trim() || undefined,
        classQuery: classQuery.trim() || undefined,
        courtUnitQuery: courtUnitQuery.trim() || undefined,
        subjectQuery: subjectQuery.trim() || undefined,
        grau: grau || undefined,
        size,
        searchAfter: appendWithCursor,
        apiKeyOverride: apiKeyOverride.trim() || undefined,
      });
      setResponse(res);
      if (appendWithCursor) {
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.cnjNumber));
          const merged = [...prev];
          for (const it of res.items) {
            if (!seen.has(it.cnjNumber)) {
              seen.add(it.cnjNumber);
              merged.push(it);
            }
          }
          return merged;
        });
      } else {
        setItems(res.items);
        setSelectedCnjs(
          new Set(res.items.filter((i) => !existingSet.has(i.cnjNumber)).map((i) => i.cnjNumber))
        );
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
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
    const chosen = items.filter((i) => selectedCnjs.has(i.cnjNumber));
    if (chosen.length === 0) return;
    const hits: UnifiedProcessSearchHit[] = chosen.map((it) => ({
      id: it.id,
      cnjNumber: it.cnjNumber,
      checkDigitValid: it.checkDigitValid,
      courtAcronym: it.courtAcronym,
      courtName: it.courtName,
      uf: it.uf,
      system: it.system,
      countingRegime: it.countingRegime,
      courtUnit: it.courtUnit,
      proceduralClass: it.proceduralClass,
      subject: it.subjects.slice(0, 2).join(" / ") || "Metadados Oficiais DataJud CNJ",
      partiesSummary: `Processo ${it.cnjNumber} (${it.courtAcronym})`,
      filedOrPublishedAt:
        it.latestMovement?.occurredAt?.slice(0, 10) ||
        it.filingDate ||
        new Date().toISOString().slice(0, 10),
      excerpt: it.latestMovement
        ? `Última movimentação DataJud (${it.latestMovement.occurredAt.slice(0, 10)}): ${it.latestMovement.name}`
        : `${it.movementsCount} movimentação(ões) no DataJud (${it.courtAcronym}) · Grau ${it.grau}`,
      visibility: it.secrecyLevel > 0 ? "CONFIDENTIAL" : "PUBLIC",
      sources: ["DATAJUD_CNJ", it.system],
      tokenA3LoginUrl: it.tokenA3LoginUrl,
      publicConsultationUrl: it.publicConsultationUrl,
      jusbrasilProcessUrl: it.jusbrasilProcessUrl,
      sourceUrl: it.publicConsultationUrl,
    }));
    const imported = await onImportProcesses(hits);
    setImportFeedback(
      `${imported} processo(s) do DataJud CNJ importado(s) para Processos e Casos!`
    );
    setSelectedCnjs(new Set());
  };

  return (
    <div className="space-y-4" data-testid="datajud-panel">
      <Card className="border-emerald-200 bg-gradient-to-br from-white to-emerald-50/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-5 w-5 text-emerald-700" />
                API Pública do DataJud (CNJ — Portaria nº 160/2020)
              </CardTitle>
              <CardDescription className="text-xs">
                Consulta oficial aos metadados públicos de todos os{" "}
                <strong>{BRAZILIAN_COURTS_CATALOG.length} tribunais brasileiros</strong> com
                autenticação <code>Authorization: APIKey</code> vigente do DPJ/CNJ e paginação{" "}
                <code>search_after</code>.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                APIKey CNJ Atualizada
              </Badge>
              <a
                href={DATAJUD_WIKI_ACCESS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Wiki CNJ Oficial
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
            POST {DATAJUD_API_BASE_URL}/{selectedCourt.datajudAlias}/_search
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Tribunal / Alias DataJud (93 órgãos CNJ)
              </label>
              <select
                data-testid="datajud-court-select"
                value={courtAcronym}
                onChange={(e) => setCourtAcronym(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                {BRAZILIAN_COURTS_CATALOG.map((c) => (
                  <option key={c.acronym} value={c.acronym}>
                    {c.acronym} ({c.uf}) — {c.datajudAlias}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Número CNJ (auto-detecta o tribunal)
              </label>
              <input
                type="text"
                data-testid="datajud-cnj-input"
                value={cnjNumber}
                onChange={(e) => setCnjNumber(e.target.value)}
                placeholder="Ex.: 0010738-26.2025.5.03.0046"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Classe Processual (código TPU ou nome)
              </label>
              <input
                type="text"
                value={classQuery}
                onChange={(e) => setClassQuery(e.target.value)}
                placeholder="Ex.: 1116 ou Procedimento Comum"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Órgão Julgador (código ou nome da Vara)
              </label>
              <input
                type="text"
                value={courtUnitQuery}
                onChange={(e) => setCourtUnitQuery(e.target.value)}
                placeholder="Ex.: 1ª Vara Cível"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Assunto (código TPU ou termo)
              </label>
              <input
                type="text"
                value={subjectQuery}
                onChange={(e) => setSubjectQuery(e.target.value)}
                placeholder="Ex.: Indenização por Dano Moral"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Grau</label>
                <select
                  value={grau}
                  onChange={(e) => setGrau(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="">Todos</option>
                  <option value="G1">1º Grau (G1)</option>
                  <option value="G2">2º Grau (G2)</option>
                  <option value="JE">Juizado (JE)</option>
                  <option value="SUP">Superior (SUP)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Por página</label>
                <select
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowKeyConfig((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-700" />
              {showKeyConfig ? "Ocultar chave APIKey customizada" : "Sobrescrever APIKey CNJ (opcional)"}
            </button>

            <Button
              type="button"
              data-testid="datajud-search-btn"
              disabled={loading}
              onClick={() => void runQuery()}
              className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Consultando DataJud CNJ...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Consultar DataJud CNJ
                </>
              )}
            </Button>
          </div>

          {showKeyConfig && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1">
              <label className="block font-semibold text-slate-700">
                APIKey Pública DataJud CNJ (opcional — padrão já usa a chave vigente do DPJ/CNJ)
              </label>
              <input
                type="password"
                value={apiKeyOverride}
                onChange={(e) => setApiKeyOverride(e.target.value)}
                placeholder="Deixe vazio para usar a Chave Pública vigente oficial do CNJ"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
              />
            </div>
          )}

          {response && (
            <div
              data-testid="datajud-status-notice"
              className={`rounded-lg border p-2.5 text-xs ${
                response.status === "LIVE_OK"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : response.status === "AUTH_ROTATED"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{response.notice}</span>
                <span className="font-mono text-[10px] opacity-75">
                  {response.latencyMs}ms · HTTP {response.httpStatus ?? "—"}
                </span>
              </div>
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

      {items.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm">
                Processos Retornados do DataJud CNJ ({items.length}
                {response?.totalHits ? ` de ${response.totalHits.toLocaleString("pt-BR")}` : ""})
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedCnjs(new Set(items.map((i) => i.cnjNumber)))}
                >
                  Selecionar todos ({items.length})
                </Button>
                <Button
                  size="sm"
                  disabled={selectedCnjs.size === 0}
                  onClick={() => void handleImport()}
                  className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Importar ({selectedCnjs.size})
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {items.map((it) => {
              const checked = selectedCnjs.has(it.cnjNumber);
              const already = existingSet.has(it.cnjNumber);
              return (
                <div
                  key={it.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 hover:border-emerald-300"
                >
                  <label className="flex cursor-pointer items-start gap-2.5 flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(it.cnjNumber)}
                      className="mt-1 h-4 w-4 accent-emerald-600"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-950">{it.cnjNumber}</span>
                        <Badge variant="default">{it.courtAcronym}</Badge>
                        <Badge variant="info">{it.grau}</Badge>
                        {it.secrecyLevel > 0 && (
                          <Badge variant="warning">
                            <Lock className="h-3 w-3" />
                            Sigilo Nível {it.secrecyLevel}
                          </Badge>
                        )}
                        {already && <Badge variant="success">Já na listagem</Badge>}
                      </div>
                      <div className="mt-1 font-semibold text-slate-800">
                        {it.proceduralClass}
                        {it.proceduralClassCode ? ` (TPU ${it.proceduralClassCode})` : ""}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {it.courtUnit} · {it.movementsCount} movimentação(ões)
                        {it.filingDate ? ` · Ajuizado: ${formatDateBr(it.filingDate)}` : ""}
                      </div>
                      {it.latestMovement && (
                        <div className="mt-1 text-[11px] text-slate-600">
                          Último andamento ({formatDateBr(it.latestMovement.occurredAt)}):{" "}
                          <strong>{it.latestMovement.name}</strong>
                        </div>
                      )}
                    </div>
                  </label>
                  <a
                    href={it.jusbrasilProcessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    Jusbrasil
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              );
            })}

            {response?.nextSearchAfter && (
              <div className="pt-2 text-center">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={loadingMore}
                  onClick={() => void runQuery(response.nextSearchAfter ?? undefined)}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Carregando próxima página (search_after)...
                    </>
                  ) : (
                    "Carregar próxima página (search_after CNJ)"
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
