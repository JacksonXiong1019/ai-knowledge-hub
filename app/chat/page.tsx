import KnowledgeHub from "../../components/knowledge-hub/shell/knowledge-hub";
import ChatWorkspace from "../../components/knowledge-hub/chat/chat-workspace";
import {
  readQueryParam,
  type HubSearchParams
} from "../../components/knowledge-hub/shared/routes";
import {
  listAgentSessions,
  listExpertAgents
} from "../../lib/knowledge-service";

export default async function ChatPage({
  searchParams
}: {
  searchParams: Promise<HubSearchParams>;
}) {
  const params = await searchParams;
  const agents = await listExpertAgents();
  const agentId = readQueryParam(params, "agent_id");
  const agent =
    agents.find((entry) => String(entry.id) === agentId) ?? agents[0];
  const sessions = agent ? await listAgentSessions(agent.id) : [];
  return (
    <KnowledgeHub view="chat">
      <ChatWorkspace
        key={agent?.id}
        agent={agent}
        initialSessionId={sessions[0]?.id}
        routeQuestion={readQueryParam(params, "question")}
      />
    </KnowledgeHub>
  );
}
