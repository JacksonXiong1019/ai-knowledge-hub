import {
  buildDashboardData,
  getAiConfig,
  listAgentInsights,
  listAgentSessions,
  listExpertAgents,
  listKnowledge
} from "./knowledge-service";

export type KnowledgeHubView =
  | "dashboard"
  | "knowledge"
  | "editor"
  | "import"
  | "agents"
  | "chat"
  | "skills"
  | "analytics"
  | "settings";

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
    const initialDashboard = await buildDashboardData();
    return {
      ...base,
      initialDashboard
    };
  }

  if (view === "analytics" || view === "settings") {
    const initialDashboard = await buildDashboardData();
    return {
      ...base,
      initialDashboard
    };
  }

  if (view === "knowledge" || view === "editor") {
    const initialKnowledge = await listKnowledge();
    return {
      ...base,
      initialKnowledge
    };
  }

  if (view === "import") {
    return base;
  }

  if (view === "agents" || view === "skills") {
    const initialAgents = await listExpertAgents();
    return {
      ...base,
      initialAgents
    };
  }

  const [initialAgents, initialAgentSessions, initialAgentInsights] =
    await Promise.all([
      listExpertAgents(),
      listAgentSessions(),
      listAgentInsights()
    ]);

  return {
    ...base,
    initialAgents,
    initialAgentSessions,
    initialAgentInsights
  };
}
