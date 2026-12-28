import {
  autoProcessSearchInputSchema,
  runAutomaticProcessSearch,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = autoProcessSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_AUTO_SEARCH",
          message:
            parsed.error.issues[0]?.message ||
            "Parâmetros da busca automática inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await runAutomaticProcessSearch(parsed.data, {
      serverJusbrasilToken:
        process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || "",
      serverBuscaProcessosKey: process.env.BUSCAPROCESSOS_API_KEY || "",
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "AUTO_SEARCH_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao executar busca automática multi-sistemas.",
      },
      { status: 500 }
    );
  }
}
