import {
  buildPjeErrorResponse,
  callPjeStandardEndpoint,
  pjeConnectorQuerySchema,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

/**
 * POST /api/pje-legacy/api/v1/conector
 * Conector cliente padrão PJe / SSO Keycloak JWT:
 * Executa chamadas GET seguras (.jus.br allowlist + Trava Anti-Ciência) a qualquer serviço PJe 2.x/PDPJ-Br.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = pjeConnectorQuerySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        buildPjeErrorResponse(
          "400",
          parsed.error.issues.map((i) => i.message)
        ),
        { status: 400 }
      );
    }

    const result = await callPjeStandardEndpoint(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      buildPjeErrorResponse("403", [
        err instanceof Error ? err.message : "Requisição bloqueada pela política de segurança PJe.",
      ]),
      { status: 403 }
    );
  }
}
