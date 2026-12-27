import {
  jusbrasilSearchInputSchema,
  queryJusbrasilIntegration,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = jusbrasilSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_JUSBRASIL_QUERY",
          message:
            parsed.error.issues[0]?.message ||
            "Parâmetros de consulta Jusbrasil inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await queryJusbrasilIntegration(
      parsed.data,
      process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || ""
    );

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "JUSBRASIL_QUERY_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao consultar integração Jusbrasil.",
      },
      { status: 500 }
    );
  }
}
