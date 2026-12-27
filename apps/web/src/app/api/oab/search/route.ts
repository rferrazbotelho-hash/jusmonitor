import {
  oabSearchInputSchema,
  searchProcessesByOab,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = oabSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_OAB_SEARCH",
          message: parsed.error.issues[0]?.message || "Dados de pesquisa OAB inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await searchProcessesByOab(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "OAB_SEARCH_ERROR",
        message:
          err instanceof Error ? err.message : "Erro ao pesquisar processos por OAB.",
      },
      { status: 500 }
    );
  }
}
