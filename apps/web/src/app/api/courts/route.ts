import {
  BRAZILIAN_COURTS_CATALOG,
  searchBrazilianCourts,
} from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const branch = searchParams.get("branch") ?? "ALL";
  const system = searchParams.get("system") ?? "ALL";

  let items = q ? searchBrazilianCourts(q) : [...BRAZILIAN_COURTS_CATALOG];
  if (branch !== "ALL") {
    items = items.filter((c) => c.branch === branch);
  }
  if (system !== "ALL") {
    items = items.filter((c) => c.systems.includes(system as never));
  }

  return NextResponse.json({
    totalCatalog: BRAZILIAN_COURTS_CATALOG.length,
    count: items.length,
    items,
  });
}
