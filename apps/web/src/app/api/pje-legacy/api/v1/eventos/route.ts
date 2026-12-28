import { createHash } from "node:crypto";
import {
  buildPjeErrorResponse,
  buildPjeOkResponse,
  extractCnjFromPjePayload,
  parsePjeRoutingKey,
  PJE_EXCHANGE_NAME,
  pjeEventMessageSchema,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * GET /api/pje-legacy/api/v1/eventos
 * Retorna especificação do barramento de eventos RabbitMQ ("pje-exchange") conforme manual PJe.
 */
export async function GET() {
  return NextResponse.json(
    buildPjeOkResponse({
      exchange: PJE_EXCHANGE_NAME,
      routingKeyPattern: "<JTR>.<GRAU>.<ID-SERVICO>.<MODELO>.<VERBO>",
      routingKeyExample: "813.1.pje-legacy.ProcessoJudicial.POST",
      readOnlySafeMode: true,
      requiredFields: [
        "uuid",
        "appName",
        "appVersion",
        "routingKey",
        "timestamp",
        "payload-hash",
        "payload",
        "links",
      ],
    }),
    { status: 200 }
  );
}

/**
 * POST /api/pje-legacy/api/v1/eventos
 * Receptor de eventos no padrão oficial RabbitMQ pje-exchange do CNJ.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const bodyJson = JSON.parse(rawBody || "{}");
    const parsed = pjeEventMessageSchema.safeParse(bodyJson);

    if (!parsed.success) {
      return NextResponse.json(
        buildPjeErrorResponse(
          "400",
          parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
        ),
        { status: 400 }
      );
    }

    const event = parsed.data;
    const routing = parsePjeRoutingKey(event.routingKey);
    const computedSha256 = createHash("sha256")
      .update(JSON.stringify(event.payload))
      .digest("hex");
    const detectedCnj = extractCnjFromPjePayload(event.payload);

    return NextResponse.json(
      buildPjeOkResponse(
        {
          accepted: true,
          exchange: PJE_EXCHANGE_NAME,
          uuid: event.uuid,
          routingKeyParsed: routing,
          detectedCnj,
          receivedPayloadHash: event["payload-hash"],
          computedSha256,
          readOnlySafeMode: true,
          receivedAt: new Date().toISOString(),
        },
        {
          code: "200",
          messages: [
            `Evento PJe (${event.routingKey}) validado com rastreabilidade SHA-256 e modo Anti-Ciência ativo.`,
          ],
        }
      ),
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      buildPjeErrorResponse("400", [
        err instanceof Error ? err.message : "Payload JSON inválido.",
      ]),
      { status: 400 }
    );
  }
}
