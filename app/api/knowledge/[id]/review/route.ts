import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  idParamSchema,
  knowledgeReviewSchema
} from "../../../../../lib/api-schemas";
import { reviewKnowledge } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = idParamSchema.parse(await context.params);
    const payload = knowledgeReviewSchema.parse(await request.json());
    const item = await reviewKnowledge(id, payload);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const message = error instanceof Error ? error.message : "审核失败";
    const status = message === "知识条目不存在" ? 404 : 400;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
