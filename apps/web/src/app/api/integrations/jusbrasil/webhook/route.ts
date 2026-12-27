import { createHash } from "node:crypto";
import {
  jusbrasilWebhookPayloadSchema,
  parseCnjNumber,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function GET() {
  return NextResponse.json(
    {
      service: "@jusmonitor/jusbrasil-webhook",
      status: "ready",
      readOnlySafeMode: true,
      documentation: "https://op.digesto.com.br/doc_api/",
      acceptedMethod: "POST",
      authHeader: "X-JusMonitor-Webhook-Secret (opcional via env JUSBRASIL_WEBHOOK_SECRET)",
    },
    { status: 200 }
  );
}

export async function POST(request: Request) {
  try {
    const expectedSecret = process.env.JUSBRASIL_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const provided = request.headers.get("x-jusmonitor-webhook-secret")?.trim() || "";
      if (provided !== expectedSecret) {
        return NextResponse.json(
          { error: "UNAUTHORIZED_WEBHOOK", message: "Segredo de webhook inválido." },
          { status: 401 }
        );
      }
    }

    const rawBody = await request.text();
    const jsonBody = JSON.parse(rawBody || "{}");
    const parsed = jusbrasilWebhookPayloadSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_WEBHOOK_PAYLOAD",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const sha256Hash = createHash("sha256").update(rawBody).digest("hex");
    const cnjParsed = parseCnjNumber(parsed.data.numero);

    return NextResponse.json(
      {
        accepted: true,
        readOnlySafeMode: true,
        cnjNumber: cnjParsed?.formatted || parsed.data.numero,
        courtDetected: cnjParsed?.court?.acronym || parsed.data.tribunal || "CNJ",
        sha256Hash,
        receivedAt: new Date().toISOString(),
        notice:
          "Evento Jusbrasil/Digesto recebido com rastreabilidade SHA-256 e modo Anti-Ciência ativo.",
      },
      { status: 202 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "WEBHOOK_PARSE_ERROR",
        message: err instanceof Error ? err.message : "Payload inválido.",
      },
      { status: 400 }
    );
  }
}
