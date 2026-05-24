import {
  buildDashboardData,
  getAiConfig,
  listAgentInsights,
  listAgentSessions,
  listExpertAgents,
  listKnowledge
} from "./knowledge-service";

export async function getKnowledgeHubBootstrapData() {
  const [
    initialDashboard,
    initialKnowledge,
    initialAgents,
    initialAgentSessions,
    initialAgentInsights
  ] = await Promise.all([
    buildDashboardData(),
    listKnowledge(),
    listExpertAgents(),
    listAgentSessions(),
    listAgentInsights()
  ]);

  return {
    bootstrapped: true,
    initialDashboard,
    initialKnowledge,
    initialConfig: getAiConfig(),
    initialAgents,
    initialAgentSessions,
    initialAgentInsights
  };
}
