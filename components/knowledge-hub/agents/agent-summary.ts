import type { AgentSession } from "../../../lib/knowledge-types";

export function summarizeAgentSessions(sessions: AgentSession[]) {
  const summary: Record<
    string,
    { sessionCount: number; questionCount: number }
  > = {};
  for (const session of sessions) {
    const counts = (summary[session.agent_id] ??= {
      sessionCount: 0,
      questionCount: 0
    });
    counts.sessionCount += 1;
    counts.questionCount += Number(session.question_count || 0);
  }
  return summary;
}
