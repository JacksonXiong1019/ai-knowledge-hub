import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { reviewKnowledge } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = await context.params;
    const payload = await request.json();
    const item = await reviewKnowledge(id, payload);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const status = error.message === "知识条目不存在" ? 404 : 400;
    return NextResponse.json(
      { ok: false, error: error.message || "审核失败" },
      { status }
    );
  }
}
