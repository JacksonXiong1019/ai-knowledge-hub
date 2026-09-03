import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { knowledgePayloadSchema } from "../../../lib/api-schemas";
import { createKnowledge, listKnowledge } from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const items = await listKnowledge({
    query: searchParams.get("query") || "",
    status: searchParams.get("status") || "",
    category: searchParams.get("category") || "",
    tag: searchParams.get("tag") || ""
  });

  return NextResponse.json({ ok: true, items });
}

export async function POST(request: NextRequest) {
  try {
    const payload = knowledgePayloadSchema.parse(await request.json());
    const item = await createKnowledge(payload);
    return NextResponse.json({ ok: true, item }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
