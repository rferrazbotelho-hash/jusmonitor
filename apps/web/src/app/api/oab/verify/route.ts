import {
  oabVerifyInputSchema,
  verifyOabRegistration,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export const preferredRegion = ["gru1"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = oabVerifyInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_OAB_VERIFY",
          message:
            parsed.error.issues[0]?.message ||
            "Informe o número da OAB e o Estado (UF).",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await verifyOabRegistration(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "OAB_VERIFY_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Erro ao verificar cadastro da OAB.",
      },
      { status: 500 }
    );
  }
}
