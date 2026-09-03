import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { knowledgeExtractSchema } from "../../../../lib/api-schemas";
import { extractKnowledgeFields } from "../../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = knowledgeExtractSchema.parse(await request.json());
    const preview = extractKnowledgeFields(
      payload.content || "",
      payload.file_name || "",
      payload.title || ""
    );
    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    const message = error instanceof Error ? error.message : "提炼失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
