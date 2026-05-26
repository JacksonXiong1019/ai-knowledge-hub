import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { trackKnowledgeUsage } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = await context.params;
    const payload = await request.json();
    const item = await trackKnowledgeUsage(
      id,
      payload.event_type || "view",
      payload.query || ""
    );
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "记录失败" },
      { status: 400 }
    );
  }
}
