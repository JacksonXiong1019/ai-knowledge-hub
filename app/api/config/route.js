import { NextResponse } from "next/server";
import { getAiConfig } from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ ok: true, config: getAiConfig() });
}
