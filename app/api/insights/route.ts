import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createKnowledge } from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const item = await createKnowledge({
      ...payload,
      status: payload.status || "draft",
      source_type: payload.source_type || "insight"
    });
    return NextResponse.json({ ok: true, item }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "沉淀失败" },
      { status: 400 }
    );
  }
}
