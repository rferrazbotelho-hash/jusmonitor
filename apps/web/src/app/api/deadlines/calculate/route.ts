import {
  calculateDeterministicDeadline,
  deadlineCalculationInputSchema,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = deadlineCalculationInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_INPUT", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = calculateDeterministicDeadline(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "CALCULATION_ERROR",
        message: err instanceof Error ? err.message : "Erro ao calcular prazo.",
      },
      { status: 400 }
    );
  }
}
