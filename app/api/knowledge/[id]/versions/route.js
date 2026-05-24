import { NextResponse } from "next/server";
import { listKnowledgeVersions } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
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
