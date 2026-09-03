import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  idParamSchema,
  knowledgePayloadSchema
} from "../../../../lib/api-schemas";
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
  const { id } = idParamSchema.parse(await context.params);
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
    const { id } = idParamSchema.parse(await context.params);
    const payload = knowledgePayloadSchema
      .partial()
      .parse(await request.json());
    const item = await updateKnowledge(id, payload);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新失败";
    const status = message === "知识条目不存在" ? 404 : 400;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}

export async function DELETE(_request: NextRequest, context: IdRouteContext) {
  const { id } = idParamSchema.parse(await context.params);
  await deleteKnowledgeItem(id);
  return NextResponse.json({ ok: true });
}
