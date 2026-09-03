import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { agentPayloadSchema } from "../../../lib/api-schemas";
import {
  generateExpertAgent,
  listAgentInsights,
  listAgentSessions,
  listExpertAgents
} from "../../../lib/knowledge-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get("agent_id") || "";
    const [agents, sessions, insights] = await Promise.all([
      listExpertAgents(),
      listAgentSessions(agentId || null),
      listAgentInsights(agentId || null)
    ]);

    return NextResponse.json({ ok: true, agents, sessions, insights });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "获取专家 Agent 失败" },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = agentPayloadSchema.parse(
      await request.json().catch(() => ({}))
    );
    const agent = await generateExpertAgent(payload || {});
    return NextResponse.json({ ok: true, agent }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "生成专家 Agent 失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
