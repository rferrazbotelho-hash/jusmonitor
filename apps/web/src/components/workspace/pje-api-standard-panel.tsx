"use client";

import { useState } from "react";
import type { BrazilianUf } from "@jusmonitor/shared";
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
  Code2,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  Radio,
  ShieldCheck,
} from "lucide-react";

interface PjeApiStandardPanelProps {
  initialOabNumber: string;
  initialUf: BrazilianUf;
}

/**
 * Painel Interativo 100% aderente ao Manual Oficial CNJ "Padrões de API do PJe":
 *  - Consulta ao vivo /api/pje-legacy/api/v1/processos e /orgaos-julgadores com filter, fields, order e page -> page-info
 *  - Conector SSO Keycloak JWT para instâncias PJe 2.x / PDPJ-Br (.jus.br) com Allowlist + Trava Anti-Ciência
 *  - Validador/Receptor do Barramento de Eventos RabbitMQ (exchange pje-exchange, routingKey <JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO>)
 */
export function PjeApiStandardPanel({
  initialOabNumber,
  initialUf,
}: PjeApiStandardPanelProps) {
  // 1. Consulta padrão PJe (filter / fields / order / page)
  const [resource, setResource] = useState<"processos" | "orgaos-julgadores">("orgaos-julgadores");
  const [filterExpr, setFilterExpr] = useState(
    initialOabNumber
      ? `uf eq ${initialUf}`
      : "uf eq MG"
  );
  const [fieldsExpr, setFieldsExpr] = useState("sigla,nome,uf,jtr,sistema-principal");
  const [orderExpr, setOrderExpr] = useState("sigla asc");
  const [pageExpr, setPageExpr] = useState("size:10,page:1");
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryResponse, setQueryResponse] = useState<string | null>(null);

  // 2. Conector Externo PJe 2.x / SSO Keycloak JWT
  const [pjeBaseUrl, setPjeBaseUrl] = useState("https://pje.tjmg.jus.br");
  const [pjeModule, setPjeModule] = useState("pje-legacy");
  const [pjeResource, setPjeResource] = useState("processos");
  const [ssoJwt, setSsoJwt] = useState("");
  const [connectorLoading, setConnectorLoading] = useState(false);
  const [connectorResponse, setConnectorResponse] = useState<string | null>(null);

  // 3. Teste de Evento RabbitMQ (pje-exchange)
  const [routingKey, setRoutingKey] = useState("813.1.pje-legacy.ProcessoJudicial.POST");
  const [eventCnj, setEventCnj] = useState("5003105-63.2026.8.13.0352");
  const [eventLoading, setEventLoading] = useState(false);
  const [eventResponse, setEventResponse] = useState<string | null>(null);

  const handleRunStandardQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    setQueryLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterExpr.trim()) qs.set("filter", filterExpr.trim());
      if (fieldsExpr.trim()) qs.set("fields", fieldsExpr.trim());
      if (orderExpr.trim()) qs.set("order", orderExpr.trim());
      if (pageExpr.trim()) qs.set("page", pageExpr.trim());

      const res = await fetch(`/api/pje-legacy/api/v1/${resource}?${qs.toString()}`);
      const json = await res.json();
      setQueryResponse(JSON.stringify(json, null, 2));
    } catch (err) {
      setQueryResponse(
        JSON.stringify({ status: "error", code: "500", messages: [String(err)] }, null, 2)
      );
    } finally {
      setQueryLoading(false);
    }
  };

  const handleCallExternalPje = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectorLoading(true);
    try {
      const res = await fetch("/api/pje-legacy/api/v1/conector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: pjeBaseUrl.trim(),
          moduleName: pjeModule.trim() || "pje-legacy",
          apiVersion: "v1",
          resourcePath: pjeResource.trim() || "processos",
          page: "size:10,page:1",
          ssoBearerToken: ssoJwt.trim() || undefined,
        }),
      });
      const json = await res.json();
      setConnectorResponse(JSON.stringify(json, null, 2));
    } finally {
      setConnectorLoading(false);
    }
  };

  const handleTestPjeEvent = async () => {
    setEventLoading(true);
    try {
      const res = await fetch("/api/pje-legacy/api/v1/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uuid: `evt-${Date.now()}`,
          appName: "pje-legacy",
          appVersion: "2.14.0",
          routingKey: routingKey.trim(),
          timestamp: new Date().toISOString(),
          "payload-hash": "sha256-pje-exchange-check",
          payload: { numero: eventCnj.trim(), acao: "movimentacao" },
          links: [
            {
              rel: "self",
              link: `/pje-legacy/api/v1/processos/${encodeURIComponent(eventCnj.trim())}`,
            },
          ],
        }),
      });
      const json = await res.json();
      setEventResponse(JSON.stringify(json, null, 2));
    } finally {
      setEventLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Banner Padrão Oficial CNJ */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-sky-50/70 to-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">
                <Code2 className="h-3 w-3" />
                Manual Oficial CNJ — Padrões de API do PJe
              </Badge>
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                Anti-Ciência + Allowlist .jus.br
              </Badge>
            </div>
            <h3 className="mt-2 text-lg font-bold text-slate-950">
              Integração Padrão API PJe (`/pje-legacy/api/v1/*`, SSO Keycloak &amp; `pje-exchange`)
            </h3>
            <p className="mt-1 max-w-3xl text-xs text-slate-600 leading-relaxed">
              Implementação completa das diretrizes de{" "}
              <a
                href="https://docs.pje.jus.br/manuais-basicos/padroes-de-api-do-pje"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0077cc] underline"
              >
                docs.pje.jus.br/manuais-basicos/padroes-de-api-do-pje
              </a>
              : envelope JSON (<code className="font-mono">status / code / messages / result / page-info</code>),{" "}
              <code className="font-mono">simpleFilter</code>, <code className="font-mono">filter</code> (JSON e inline),{" "}
              <code className="font-mono">fields</code>, <code className="font-mono">order</code>,{" "}
              <code className="font-mono">page</code>, conector <strong>SSO PJe-JC (JWT)</strong> e barramento de eventos{" "}
              <strong>RabbitMQ `pje-exchange`</strong>.
            </p>
          </div>
          <a
            href="https://docs.pje.jus.br/manuais-basicos/padroes-de-api-do-pje"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50"
          >
            Manual Oficial PJe
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* 1. Explorer REST Padrão PJe */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Play className="h-4 w-4 text-[#0088e8]" />
            1. Consulta REST Padrão PJe (`/api/pje-legacy/api/v1/{resource}`)
          </CardTitle>
          <CardDescription>
            Teste consultas ao vivo usando exatamente os parâmetros do manual CNJ (`filter`, `fields`, `order`, `page`).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <form onSubmit={handleRunStandardQuery} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setResource("orgaos-julgadores");
                  setFilterExpr(`uf eq ${initialUf || "MG"}`);
                  setFieldsExpr("sigla,nome,uf,jtr,sistema-principal");
                  setOrderExpr("sigla asc");
                }}
                className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                  resource === "orgaos-julgadores"
                    ? "border-[#0088e8] bg-sky-50 text-[#0077cc]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                GET /orgaos-julgadores
              </button>
              <button
                type="button"
                onClick={() => {
                  setResource("processos");
                  setFilterExpr(
                    `oab eq ${initialOabNumber || "148359"}; uf eq ${initialUf || "MG"}`
                  );
                  setFieldsExpr("numero,tribunal,classe-nome,partes,data-da-distribuicao");
                  setOrderExpr("data-da-distribuicao desc");
                }}
                className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                  resource === "processos"
                    ? "border-[#0088e8] bg-sky-50 text-[#0077cc]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                GET /processos
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">filter (inline ou JSON)</label>
                <input
                  type="text"
                  data-testid="pje-api-filter-input"
                  value={filterExpr}
                  onChange={(e) => setFilterExpr(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">fields</label>
                <input
                  type="text"
                  value={fieldsExpr}
                  onChange={(e) => setFieldsExpr(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">order</label>
                <input
                  type="text"
                  value={orderExpr}
                  onChange={(e) => setOrderExpr(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">page (size / page)</label>
                <input
                  type="text"
                  value={pageExpr}
                  onChange={(e) => setPageExpr(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
            </div>

            <Button
              type="submit"
              data-testid="pje-api-run-btn"
              disabled={queryLoading}
              className="bg-[#0088e8] border-[#0088e8] hover:bg-[#0077cc]"
            >
              {queryLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Executar Consulta Padrão PJe
            </Button>
          </form>

          {queryResponse && (
            <pre
              data-testid="pje-api-response"
              className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-[11px] text-emerald-300"
            >
              {queryResponse}
            </pre>
          )}
        </CardContent>
      </Card>

      {/* 2. Conector SSO Keycloak JWT + 3. Barramento RabbitMQ pje-exchange */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <KeyRound className="h-4 w-4 text-amber-600" />
              2. Conector Tribunal PJe / SSO PJe-JC (JWT)
            </CardTitle>
            <CardDescription>
              Conecta diretamente em endpoints `.jus.br` usando Bearer JWT do SSO Keycloak (Allowlist + Anti-Ciência).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <form onSubmit={handleCallExternalPje} className="space-y-2.5">
              <input
                type="url"
                value={pjeBaseUrl}
                onChange={(e) => setPjeBaseUrl(e.target.value)}
                placeholder="https://pje.tjmg.jus.br"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={pjeModule}
                  onChange={(e) => setPjeModule(e.target.value)}
                  placeholder="Módulo (pje-legacy)"
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-mono"
                />
                <input
                  type="text"
                  value={pjeResource}
                  onChange={(e) => setPjeResource(e.target.value)}
                  placeholder="Recurso (processos)"
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-mono"
                />
              </div>
              <input
                type="password"
                value={ssoJwt}
                onChange={(e) => setSsoJwt(e.target.value)}
                placeholder="Bearer JWT SSO PJe-JC / Keycloak (opcional — nunca persistido)"
                className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
              />
              <Button type="submit" size="sm" variant="outline" disabled={connectorLoading}>
                {connectorLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Testar Endpoint PJe (.jus.br)"}
              </Button>
            </form>
            {connectorResponse && (
              <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[10px] text-sky-300">
                {connectorResponse}
              </pre>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Radio className="h-4 w-4 text-emerald-600" />
              3. Mensageria RabbitMQ (`pje-exchange`)
            </CardTitle>
            <CardDescription>
              Receptor e validador oficial de eventos `<code className="font-mono">&lt;JTR&gt;.&lt;GRAU&gt;.&lt;ID-SERVICO&gt;.&lt;MODELO&gt;.&lt;VERBO&gt;</code>`.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <input
              type="text"
              value={routingKey}
              onChange={(e) => setRoutingKey(e.target.value)}
              placeholder="813.1.pje-legacy.ProcessoJudicial.POST"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
            />
            <input
              type="text"
              value={eventCnj}
              onChange={(e) => setEventCnj(e.target.value)}
              placeholder="CNJ no payload do evento"
              className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono"
            />
            <Button
              type="button"
              size="sm"
              data-testid="pje-event-test-btn"
              disabled={eventLoading}
              onClick={() => void handleTestPjeEvent()}
              className="bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
            >
              {eventLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Validar Evento `pje-exchange`
            </Button>
            {eventResponse && (
              <pre
                data-testid="pje-event-response"
                className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[10px] text-emerald-300"
              >
                {eventResponse}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
