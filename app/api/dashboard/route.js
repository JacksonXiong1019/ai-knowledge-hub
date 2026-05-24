import { NextResponse } from "next/server";
import { buildDashboardData } from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ ok: true, data: await buildDashboardData() });
}
