import { verifyBuscaProcessosWebhook } from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * Receptor oficial de Webhooks da BuscaProcessos API (`nova_movimentacao`, etc.)
 * Valida assinatura HMAC utilizando `verifyWebhookSignature` do `@buscaprocessos/sdk`.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret = (process.env.BUSCAPROCESSOS_WEBHOOK_SECRET || "").trim();
    const sigHeader =
      request.headers.get("x-buscaprocessos-signature") ||
      request.headers.get("x-webhook-signature") ||
      request.headers.get("x-hub-signature-256");

    if (secret) {
      const valid = await verifyBuscaProcessosWebhook(rawBody, sigHeader, secret);
      if (!valid) {
        return NextResponse.json(
          { ok: false, error: "INVALID_HMAC_SIGNATURE" },
          { status: 401 }
        );
      }
    }

    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawBody || "{}") as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { ok: false, error: "INVALID_JSON_PAYLOAD" },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        received: true,
        event: String(payload.event ?? payload.tipo ?? "nova_movimentacao"),
        uuid: payload.uuid ? String(payload.uuid) : null,
        hmacVerified: Boolean(secret),
        readOnlySafeMode: true,
        receivedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "WEBHOOK_ERROR",
        message: err instanceof Error ? err.message : "Erro ao processar webhook.",
      },
      { status: 500 }
    );
  }
}
