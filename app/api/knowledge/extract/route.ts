import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractKnowledgeFields } from "../../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const preview = extractKnowledgeFields(
      payload.content || "",
      payload.file_name || "",
      payload.title || ""
    );
    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "提炼失败" },
      { status: 400 }
    );
  }
}
