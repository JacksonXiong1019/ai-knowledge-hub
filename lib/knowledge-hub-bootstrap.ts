import {
  buildDashboardData,
  getAiConfig,
  listAgentInsights,
  listAgentSessions,
  listExpertAgents,
  listKnowledge
} from "./knowledge-service";

export type KnowledgeHubView = "dashboard" | "knowledge" | "import" | "agent";

export type KnowledgeHubBootstrapData = {
  bootstrapped: true;
  initialDashboard: Awaited<ReturnType<typeof buildDashboardData>>;
  initialKnowledge: Awaited<ReturnType<typeof listKnowledge>>;
  initialConfig: ReturnType<typeof getAiConfig>;
  initialAgents: Awaited<ReturnType<typeof listExpertAgents>>;
  initialAgentSessions: Awaited<ReturnType<typeof listAgentSessions>>;
  initialAgentInsights: Awaited<ReturnType<typeof listAgentInsights>>;
};

function createEmptyBootstrapData(): KnowledgeHubBootstrapData {
  return {
    bootstrapped: true,
    initialDashboard: null,
    initialKnowledge: [],
    initialConfig: getAiConfig(),
    initialAgents: [],
    initialAgentSessions: [],
    initialAgentInsights: []
  };
}

export async function getKnowledgeHubBootstrapData(
  view: KnowledgeHubView = "dashboard"
): Promise<KnowledgeHubBootstrapData> {
  const base = createEmptyBootstrapData();

  if (view === "dashboard") {
    return {
      ...base,
      initialDashboard: await buildDashboardData()
    };
  }

  if (view === "knowledge") {
    return {
      ...base,
      initialKnowledge: await listKnowledge()
    };
  }

  if (view === "import") {
    return {
      ...base,
      initialDashboard: await buildDashboardData()
    };
  }

  const [initialDashboard, initialAgents, initialAgentSessions, initialAgentInsights] =
    await Promise.all([
      buildDashboardData(),
      listExpertAgents(),
      listAgentSessions(),
      listAgentInsights()
    ]);

  return {
    bootstrapped: true,
    initialDashboard,
    initialKnowledge: [],
    initialConfig: base.initialConfig,
    initialAgents,
    initialAgentSessions,
    initialAgentInsights
  };
}
