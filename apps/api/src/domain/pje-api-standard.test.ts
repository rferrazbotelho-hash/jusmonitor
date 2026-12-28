import { describe, expect, it } from "vitest";
import {
  applyPjeFieldsProjection,
  applyPjeFilterToRecords,
  applyPjeOrderToRecords,
  assertSafePjeEndpoint,
  buildPjeErrorResponse,
  buildPjeInProgressResponse,
  buildPjeOkResponse,
  buildPjeStandardUrl,
  paginatePjeRecords,
  parsePjeComplexFilter,
  parsePjeFields,
  parsePjeOrder,
  parsePjePagination,
  parsePjeRoutingKey,
  parsePjeSimpleFilter,
  pjeEventMessageSchema,
} from "@jusmonitor/shared";

describe("Manual Oficial CNJ — Padrões de API do PJe (docs.pje.jus.br)", () => {
  it("gera envelopes oficiais PJe (ok 200, in-progress 202, error 403) e page-info", () => {
    const ok = buildPjeOkResponse([{ id: "1" }], {
      pageInfo: { current: 1, last: 5, size: 1, count: 5 },
    });
    expect(ok.status).toBe("ok");
    expect(ok.code).toBe("200");
    expect(ok["page-info"]).toEqual({ current: 1, last: 5, size: 1, count: 5 });

    const asyncRes = buildPjeInProgressResponse("/processos:download:status/123");
    expect(asyncRes.status).toBe("in-progress");
    expect(asyncRes.code).toBe("202");
    expect(asyncRes.result.link).toBe("/processos:download:status/123");

    const err = buildPjeErrorResponse("403", ["Sem permissão para visualizar o processo"]);
    expect(err.status).toBe("error");
    expect(err.code).toBe("403");
    expect(err.messages).toContain("Sem permissão para visualizar o processo");
  });

  it("parseia e aplica simpleFilter, filter (JSON e inline), fields, order e page", () => {
    const simple = parsePjeSimpleFilter('{"numero":"00012345620182000000"}');
    expect(simple).toEqual([
      { field: "numero", operator: "eq", value: "00012345620182000000" },
    ]);

    const inline = parsePjeComplexFilter(
      "uf eq MG; sigla like TJ*; ramo in ESTADUAL,TRABALHO; ativo not-eq false"
    );
    expect(inline).toHaveLength(4);

    const jsonFilter = parsePjeComplexFilter(
      '{"data-da-distribuicao":[{"ge":"2025-01-01"},{"le":"2026-12-31"}]}'
    );
    expect(jsonFilter).toHaveLength(2);

    const rows = [
      { id: "1", sigla: "TJMG", uf: "MG", ramo: "ESTADUAL", ativo: true },
      { id: "2", sigla: "TJSP", uf: "SP", ramo: "ESTADUAL", ativo: true },
      { id: "3", sigla: "TRT3", uf: "MG", ramo: "TRABALHO", ativo: true },
    ];
    const filtered = applyPjeFilterToRecords(rows, inline);
    expect(filtered.map((r) => r.sigla)).toEqual(["TJMG"]);

    const ordered = applyPjeOrderToRecords(rows, parsePjeOrder("sigla desc"));
    expect(ordered[0].sigla).toBe("TRT3");

    const { items, pageInfo } = paginatePjeRecords(
      ordered,
      parsePjePagination("size:2,page:1")
    );
    expect(items).toHaveLength(2);
    expect(pageInfo).toEqual({ current: 1, last: 2, size: 2, count: 3 });

    const projected = applyPjeFieldsProjection(items, parsePjeFields("sigla,uf"));
    expect(projected[0]).toEqual({ sigla: "TRT3", uf: "MG" });
  });

  it("valida routingKey oficial RabbitMQ pje-exchange (<JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO>)", () => {
    const parsed = parsePjeRoutingKey("813.1.pje-legacy.ProcessoJudicial.POST");
    expect(parsed).toEqual({
      jtr: "813",
      grau: "1",
      serviceId: "pje-legacy",
      model: "ProcessoJudicial",
      verb: "POST",
      courtAcronym: "TJMG",
    });

    expect(parsePjeRoutingKey("invalid.key")).toBeNull();

    const validEvent = pjeEventMessageSchema.safeParse({
      uuid: "evt-2026-0001",
      appName: "pje-legacy",
      appVersion: "2.14.0",
      routingKey: "813.1.pje-legacy.ProcessoJudicial.POST",
      timestamp: "2026-12-28T00:00:00Z",
      "payload-hash": "abcdef1234567890",
      payload: { numero: "5003105-63.2026.8.13.0352" },
      links: [{ rel: "self", link: "/pje-legacy/api/v1/processos/5003105-63.2026.8.13.0352" }],
    });
    expect(validEvent.success).toBe(true);
  });

  it("impõe Allowlist Anti-SSRF (.jus.br) e Trava Anti-Ciência em verbos personalizados (:intimar)", () => {
    const safeUrl = buildPjeStandardUrl({
      baseUrl: "https://pje.tjmg.jus.br",
      moduleName: "pje-legacy",
      apiVersion: "v1",
      resourcePath: "processos",
      filter: "numero eq 5003105-63.2026.8.13.0352",
      page: "size:20,page:1",
    });
    expect(safeUrl).toContain("https://pje.tjmg.jus.br/pje-legacy/api/v1/processos");

    expect(() =>
      assertSafePjeEndpoint("https://evil.example.com/pje-legacy/api/v1/processos")
    ).toThrow(/Anti-SSRF/i);

    expect(() =>
      assertSafePjeEndpoint("https://pje.tjmg.jus.br/pje-legacy/api/v1/processos/123/partes:intimar")
    ).toThrow(/Anti-Ciência/i);
  });
});
