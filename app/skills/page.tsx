import { connection } from "next/server";
import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import SkillsWorkspace from "../../components/knowledge-hub/agents/skills/skills-workspace";
import { summarizeAgentSessions } from "../../components/knowledge-hub/agents/agent-summary";
import {
  getAiConfig,
  listAgentSessions,
  listExpertAgents
} from "../../lib/knowledge-service";

export default async function SkillsPage() {
  await connection();
  const [agents, sessions] = await Promise.all([
    listExpertAgents(),
    listAgentSessions()
  ]);
  return (
    <KnowledgeHub view="skills">
      <SkillsWorkspace
        agents={agents}
        config={getAiConfig()}
        agentSummaryById={summarizeAgentSessions(sessions)}
      />
    </KnowledgeHub>
  );
}
