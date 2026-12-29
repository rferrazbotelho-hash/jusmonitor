import { NextResponse } from "next/server";
import { z } from "zod";

export const preferredRegion = ["gru1"];

const sendSchema = z.object({
  provider: z.enum(["META_CLOUD", "EVOLUTION_API"]),
  toPhoneDigits: z.string().trim().min(10).max(20),
  message: z.string().trim().min(1).max(4000),
  // Meta Cloud API
  metaPhoneNumberId: z.string().trim().max(80).optional(),
  metaAccessToken: z.string().trim().max(1024).optional(),
  // Evolution API (self-hosted WhatsApp Web gateway)
  evolutionBaseUrl: z.string().trim().max(260).optional(),
  evolutionInstance: z.string().trim().max(120).optional(),
  evolutionApiKey: z.string().trim().max(512).optional(),
});

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost"));
  } catch {
    return false;
  }
}

/**
 * Envio interno de mensagens WhatsApp sem sair do JusMonitor:
 * - META_CLOUD: API Oficial WhatsApp Business Cloud (graph.facebook.com)
 * - EVOLUTION_API: Gateway WhatsApp Web (Evolution API / WPPConnect)
 * Nenhuma credencial é gravada em disco ou logs.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = sendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          message: parsed.error.issues[0]?.message || "Dados inválidos para envio WhatsApp.",
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const cleanDigits = input.toPhoneDigits.replace(/\D/g, "");
    const targetDigits = cleanDigits.startsWith("55") ? cleanDigits : `55${cleanDigits}`;

    if (input.provider === "META_CLOUD") {
      const phoneId = (input.metaPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
      const token = (input.metaAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
      if (!phoneId || !token) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Informe o Phone Number ID e o Access Token da Meta Cloud API (ou configure no servidor).",
          },
          { status: 400 }
        );
      }

      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: targetDigits,
          type: "text",
          text: { body: input.message },
        }),
        signal: AbortSignal.timeout(12_000),
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const errObj = data.error as { message?: string } | undefined;
        return NextResponse.json(
          {
            ok: false,
            message: errObj?.message || `Meta Cloud API retornou HTTP ${res.status}.`,
          },
          { status: 200 }
        );
      }

      const msgs = data.messages as Array<{ id?: string }> | undefined;
      return NextResponse.json({
        ok: true,
        provider: "META_CLOUD",
        messageId: msgs?.[0]?.id ?? null,
        to: targetDigits,
        sentAt: new Date().toISOString(),
        message: "Mensagem enviada internamente via WhatsApp Cloud API Oficial!",
      });
    }

    // EVOLUTION_API
    const baseUrl = (input.evolutionBaseUrl || process.env.EVOLUTION_API_URL || "").replace(/\/+$/, "");
    const instance = (input.evolutionInstance || process.env.EVOLUTION_INSTANCE || "").trim();
    const apiKey = (input.evolutionApiKey || process.env.EVOLUTION_API_KEY || "").trim();

    if (!baseUrl || !instance || !apiKey || !isSafeHttpsUrl(baseUrl)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Informe a URL HTTPS da sua Evolution API, o nome da instância e a API Key.",
        },
        { status: 400 }
      );
    }

    const res = await fetch(
      `${baseUrl}/message/sendText/${encodeURIComponent(instance)}`,
      {
        method: "POST",
        headers: {
          apikey: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          number: targetDigits,
          text: input.message,
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          message: String(data.message ?? `Evolution API retornou HTTP ${res.status}.`),
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      ok: true,
      provider: "EVOLUTION_API",
      messageId: String((data.key as { id?: string } | undefined)?.id ?? ""),
      to: targetDigits,
      sentAt: new Date().toISOString(),
      message: "Mensagem enviada internamente via Evolution API (WhatsApp Web conectado)!",
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : "Erro ao enviar mensagem WhatsApp.",
      },
      { status: 500 }
    );
  }
}
