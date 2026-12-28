import {
  buscaProcessosInputSchema,
  queryBuscaProcessosIntegration,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * Rota oficial da integração BuscaProcessos API (@buscaprocessos/sdk v1.0.0)
 * Repositório: https://github.com/claujs/buscaprocessos-api
 * Suporta: Saldo (0 créditos), OAB, CNJ, CPF/CNPJ, Precatórios/RPVs e Monitoramento Diário.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = buscaProcessosInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          mode: "API_ERROR",
          message:
            parsed.error.issues[0]?.message ||
            "Parâmetros inválidos para consulta na BuscaProcessos API.",
        },
        { status: 400 }
      );
    }

    const result = await queryBuscaProcessosIntegration(
      parsed.data,
      process.env.BUSCAPROCESSOS_API_KEY || ""
    );

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        mode: "API_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao executar consulta na BuscaProcessos API.",
      },
      { status: 500 }
    );
  }
}
