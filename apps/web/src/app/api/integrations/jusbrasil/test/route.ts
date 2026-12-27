import { testJusbrasilConnection } from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { apiToken?: string };
    const token =
      body.apiToken?.trim() ||
      process.env.JUSBRASIL_API_KEY ||
      process.env.DIGESTO_API_TOKEN ||
      "";
    const result = await testJusbrasilConnection(token);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: "UNAVAILABLE",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao testar conexão com API Jusbrasil / Digesto.",
      },
      { status: 500 }
    );
  }
}
