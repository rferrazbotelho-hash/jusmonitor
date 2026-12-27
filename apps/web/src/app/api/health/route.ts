import { BRAZILIAN_COURTS_CATALOG } from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "@jusmonitor/web-api",
      deterministicEngine: true,
      readOnlySafeMode: true,
      supportedBrazilianCourts: BRAZILIAN_COURTS_CATALOG.length,
      timestamp: new Date().toISOString(),
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
