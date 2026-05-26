import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  createKnowledge,
  importKnowledgePreview
} from "../../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    if (!payload.file_name || !payload.encoded_content) {
      return NextResponse.json(
        { ok: false, error: "导入文件名和内容不能为空" },
        { status: 400 }
      );
    }

    const preview = await importKnowledgePreview(
      payload.file_name,
      payload.encoded_content
    );
    if (payload.commit) {
      const item = await createKnowledge(preview);
      return NextResponse.json({ ok: true, preview, item }, { status: 201 });
    }

    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "导入失败" },
      { status: 400 }
    );
  }
}
