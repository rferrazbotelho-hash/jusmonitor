import {
  enrichProcessFromPortals,
  processEnrichInputSchema,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = processEnrichInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_ENRICH_INPUT",
          message:
            parsed.error.issues[0]?.message ||
            "Informe um número CNJ válido para sincronizar dados e históricos.",
        },
        { status: 400 }
      );
    }

    const result = await enrichProcessFromPortals(parsed.data, {
      datajudApiKey: process.env.DATAJUD_API_KEY,
      serverJusbrasilToken:
        process.env.JUSBRASIL_API_KEY || process.env.DIGESTO_API_TOKEN || "",
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "PROCESS_ENRICH_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao sincronizar dados e históricos do processo.",
      },
      { status: 500 }
    );
  }
}
