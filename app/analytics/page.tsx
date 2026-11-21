import { connection } from "next/server";
import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import AnalyticsSection from "../../components/knowledge-hub/platform/analytics-section";
import { summarizeAgentSessions } from "../../components/knowledge-hub/agents/agent-summary";
import {
  buildDashboardData,
  listAgentSessions,
  listExpertAgents,
  listKnowledge
} from "../../lib/knowledge-service";

export default async function AnalyticsPage() {
  await connection();
  const [dashboard, agents, sessions, knowledge] = await Promise.all([
    buildDashboardData(),
    listExpertAgents(),
    listAgentSessions(),
    listKnowledge()
  ]);

  return (
    <KnowledgeHub view="analytics">
      <AnalyticsSection
        dashboard={dashboard}
        expertAgents={agents}
        agentSummaryById={summarizeAgentSessions(sessions)}
        importedItems={knowledge
          .filter((item) => item.source_type === "document")
          .slice(0, 5)}
      />
    </KnowledgeHub>
  );
}
