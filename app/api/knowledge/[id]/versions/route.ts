import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { listKnowledgeVersions } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = await context.params;
    const items = await listKnowledgeVersions(id);
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "获取版本历史失败" },
      { status: 400 }
    );
  }
}
