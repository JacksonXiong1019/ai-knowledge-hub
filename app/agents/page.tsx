import { connection } from "next/server";
import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import AgentsWorkspace from "../../components/knowledge-hub/agents/agents-workspace";
import { summarizeAgentSessions } from "../../components/knowledge-hub/agents/agent-summary";
import {
  getAiConfig,
  listAgentSessions,
  listExpertAgents
} from "../../lib/knowledge-service";

export default async function AgentsPage() {
  await connection();
  const [agents, sessions] = await Promise.all([
    listExpertAgents(),
    listAgentSessions()
  ]);
  return (
    <KnowledgeHub view="agents">
      <AgentsWorkspace
        initialAgents={agents}
        agentSummaryById={summarizeAgentSessions(sessions)}
        config={getAiConfig()}
      />
    </KnowledgeHub>
  );
}
