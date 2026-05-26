import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  deleteKnowledgeItem,
  getKnowledgeItem,
  updateKnowledge
} from "../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: IdRouteContext) {
  const { id } = await context.params;
  const item = await getKnowledgeItem(id);
  if (!item) {
    return NextResponse.json(
      { ok: false, error: "资源不存在" },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, item });
}

export async function PUT(request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = await context.params;
    const payload = await request.json();
    const item = await updateKnowledge(id, payload);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const status = error.message === "知识条目不存在" ? 404 : 400;
    return NextResponse.json(
      { ok: false, error: error.message || "更新失败" },
      { status }
    );
  }
}

export async function DELETE(_request: NextRequest, context: IdRouteContext) {
  const { id } = await context.params;
  await deleteKnowledgeItem(id);
  return NextResponse.json({ ok: true });
}
