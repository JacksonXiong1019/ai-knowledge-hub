import { NextResponse } from "next/server";
import { answerQuestion } from "../../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const payload = await request.json();
    const data = await answerQuestion(payload.question || "", {
      agent_id: payload.agent_id || "",
      session_id: payload.session_id || ""
    });
    return NextResponse.json({
      ok: true,
      answer: data.answer,
      mode: data.mode,
      sources: data.sources,
      agent: data.agent || null,
      session_id: data.session_id || null
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "调用失败" },
      { status: 400 }
    );
  }
}
