"use client";

import { useMemo, useState } from "react";
import {
  BRAZILIAN_COURTS_CATALOG,
  JUSTICE_BRANCH_LABELS,
  parseCnjNumber,
  type JusticeBranch,
} from "@jusmonitor/shared";
import { jusApi, type DataJudLookupResponse } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Building2, CheckCircle2, Globe, Search, ShieldAlert } from "lucide-react";

export function CourtsExplorerPanel() {
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState<JusticeBranch | "ALL">("ALL");
  const [cnjInput, setCnjInput] = useState("");
  const [datajudRes, setDatajudRes] = useState<DataJudLookupResponse | null>(null);
  const [loadingDj, setLoadingDj] = useState(false);

  const parsedCnj = useMemo(() => parseCnjNumber(cnjInput), [cnjInput]);

  const filteredCourts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BRAZILIAN_COURTS_CATALOG.filter((c) => {
      if (branch !== "ALL" && c.branch !== branch) return false;
      if (!q) return true;
      return (
        c.acronym.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.uf.toLowerCase().includes(q) ||
        c.systems.some((s) => s.toLowerCase().includes(q)) ||
        c.officialDomain.toLowerCase().includes(q)
      );
    });
  }, [query, branch]);

  const handleDataJudLookup = async () => {
    if (!parsedCnj) return;
    setLoadingDj(true);
    try {
      const res = await jusApi.lookupDataJud(parsedCnj.formatted);
      setDatajudRes(res);
    } catch (err) {
      setDatajudRes({
        found: false,
        source: "API_OFFLINE",
        cnjNumber: parsedCnj.formatted,
        court: parsedCnj.court,
        movements: [],
        notice:
          err instanceof Error
            ? err.message
            : "Inicie a API (porta 4000) para consultar o DataJud CNJ.",
      });
    } finally {
      setLoadingDj(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Validador CNJ Mod-97 + Consulta DataJud */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-slate-900" />
            Detector Automático CNJ (Módulo 97 — Res. CNJ 65/2008) &amp; DataJud
          </CardTitle>
          <CardDescription>
            Cole qualquer número CNJ do Brasil (20 dígitos) para validar o dígito verificador,
            identificar automaticamente o tribunal entre os {BRAZILIAN_COURTS_CATALOG.length} órgãos
            oficiais e consultar andamentos públicos no DataJud sem disparar ciência.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={cnjInput}
              onChange={(e) => {
                setCnjInput(e.target.value);
                setDatajudRes(null);
              }}
              placeholder="Ex.: 1004821-88.2026.8.26.0100 ou 20 dígitos"
              className="h-9 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-xs"
            />
            <Button
              size="md"
              onClick={handleDataJudLookup}
              disabled={!parsedCnj || loadingDj}
            >
              {loadingDj ? "Consultando DataJud..." : "Consultar DataJud CNJ (Somente Leitura)"}
            </Button>
          </div>

          {parsedCnj && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-slate-950">
                    {parsedCnj.formatted}
                  </span>
                  {parsedCnj.checkDigitValid ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      DV Módulo 97 Válido
                    </Badge>
                  ) : (
                    <Badge variant="destructive">
                      <ShieldAlert className="h-3 w-3" />
                      DV Inválido (esperado {parsedCnj.expectedCheckDigit})
                    </Badge>
                  )}
                </div>
                {parsedCnj.court ? (
                  <div className="text-slate-700">
                    <strong>{parsedCnj.court.acronym}</strong> — {parsedCnj.court.name} (
                    {parsedCnj.court.uf}) · Sistemas:{" "}
                    <strong>{parsedCnj.court.systems.join(", ")}</strong> · Domínio oficial:{" "}
                    <code>{parsedCnj.court.officialDomain}</code>
                  </div>
                ) : (
                  <div className="text-amber-800">
                    Segmento {parsedCnj.segmentCode}.{parsedCnj.tribunalCode} não encontrado no
                    catálogo oficial CNJ.
                  </div>
                )}
              </div>
            </div>
          )}

          {datajudRes && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 space-y-2">
              <div className="font-semibold text-sky-950">
                Retorno DataJud ({datajudRes.source}): {datajudRes.notice}
              </div>
              {datajudRes.found && datajudRes.movements.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {datajudRes.movements.slice(0, 6).map((m, i) => (
                    <li key={i}>
                      <strong>{m.occurredAt.slice(0, 10)}</strong> — {m.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Catálogo Completo dos 93 Tribunais */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-slate-900" />
                Catálogo Nacional de Tribunais do Brasil ({filteredCourts.length} /{" "}
                {BRAZILIAN_COURTS_CATALOG.length})
              </CardTitle>
              <CardDescription>
                Cobertura completa: STF, STJ, TST, TSE, STM, CNJ, 6 TRFs, 27 TJs, 24 TRTs, 27 TREs
                e 3 TJMs — todos com allowlist <code>.jus.br</code> e Trava Anti-Ciência.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar sigla, UF, sistema..."
                  className="h-8 rounded-lg border border-slate-300 pr-3 pl-8 text-xs"
                />
              </div>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value as JusticeBranch | "ALL")}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="ALL">Todos os Ramos (93)</option>
                {Object.entries(JUSTICE_BRANCH_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase text-slate-600">
                <tr>
                  <th className="px-2.5 py-2">Tribunal</th>
                  <th className="px-2.5 py-2">CNJ (J.TR)</th>
                  <th className="px-2.5 py-2">UF</th>
                  <th className="px-2.5 py-2">Sistemas Suportados</th>
                  <th className="px-2.5 py-2">Regime Padrão</th>
                  <th className="px-2.5 py-2">Domínio Oficial / DataJud</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCourts.map((court) => (
                  <tr key={`${court.segmentCode}.${court.tribunalCode}`} className="hover:bg-slate-50">
                    <td className="px-2.5 py-2">
                      <div className="font-bold text-slate-900">{court.acronym}</div>
                      <div className="text-[11px] text-slate-500">{court.name}</div>
                    </td>
                    <td className="px-2.5 py-2 font-mono text-slate-700">
                      {court.segmentCode}.{court.tribunalCode}
                    </td>
                    <td className="px-2.5 py-2 font-medium">{court.uf}</td>
                    <td className="px-2.5 py-2">
                      <div className="flex flex-wrap gap-1">
                        {court.systems.map((sys) => (
                          <Badge
                            key={sys}
                            variant={sys === court.primarySystem ? "default" : "secondary"}
                          >
                            {sys}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-[11px]">
                      {court.defaultCountingRegime === "CPC_BUSINESS_DAYS"
                        ? "CPC (Úteis)"
                        : court.defaultCountingRegime === "CLT_BUSINESS_DAYS"
                          ? "CLT (Úteis)"
                          : "CPP/LEP (Corridos)"}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-slate-500">
                      <div>{court.officialDomain}</div>
                      <div className="text-[10px] text-slate-400">{court.datajudAlias}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
