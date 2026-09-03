import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { chatPayloadSchema } from "../../../lib/api-schemas";
import { answerQuestion } from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = chatPayloadSchema.parse(await request.json());
    const data = await answerQuestion(payload.question || "", {
      agent_id: payload.agent_id || "",
      session_id: payload.session_id || ""
    });
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "问答失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
