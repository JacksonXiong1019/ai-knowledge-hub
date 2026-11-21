"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatDate, requestJson } from "../shared/client";
import { buildViewUrl, DEFAULT_KNOWLEDGE_CATEGORIES } from "../shared/routes";
import type { summarizeAgentSessions } from "./agent-summary";
import type { AiConfig, ExpertAgent } from "../../../lib/knowledge-types";
import { useHubToast } from "../shell/knowledge-hub";
import AgentManagementSection from "./agent-management-section";
import { copySkillSnippet } from "./agent-actions";

const emptyAgentBuilder = {
  id: "",
  name: "",
  description: "",
  category: "",
  model_name: "",
  temperature: "0.2",
  citations_enabled: true,
  auto_extract_enabled: true,
  system_prompt: ""
};

type AgentBuilder = typeof emptyAgentBuilder;

function createBuilder(
  defaultModel: string,
  agent?: ExpertAgent
): AgentBuilder {
  if (!agent) return { ...emptyAgentBuilder, model_name: defaultModel };
  return {
    id: String(agent.id),
    name: agent.name || "",
    description: agent.description || "",
    category: agent.scope_category || "",
    model_name: agent.model_name || defaultModel,
    temperature: String(
      Number.isFinite(Number(agent.temperature))
        ? Number(agent.temperature)
        : 0.2
    ),
    citations_enabled: Boolean(agent.citations_enabled),
    auto_extract_enabled: Boolean(agent.auto_extract_enabled),
    system_prompt: agent.system_prompt || ""
  };
}

export default function AgentsWorkspace({
  initialAgents,
  agentSummaryById,
  config
}: {
  initialAgents: ExpertAgent[];
  agentSummaryById: ReturnType<typeof summarizeAgentSessions>;
  config: AiConfig;
}) {
  const router = useRouter();
  const showToast = useHubToast();
  const [expertAgents, setExpertAgents] = useState(initialAgents);
  const [activeAgentId, setActiveAgentId] = useState(
    String(initialAgents[0]?.id || "")
  );
  const [agentBuilder, setAgentBuilder] = useState(() =>
    createBuilder(config.model)
  );
  const agentNameInputRef = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const activeAgent = expertAgents.find(
    (agent) => String(agent.id) === activeAgentId
  );
  const availableAgentCategories = [
    ...new Set([
      ...DEFAULT_KNOWLEDGE_CATEGORIES,
      ...expertAgents.map((agent) => agent.scope_category).filter(Boolean)
    ])
  ];

  function updateAgentBuilder<K extends keyof AgentBuilder>(
    field: K,
    value: AgentBuilder[K]
  ) {
    setAgentBuilder((current) => ({ ...current, [field]: value }));
  }

  function resetAgentBuilder() {
    setAgentBuilder(createBuilder(config.model));
  }

  function editAgent(agent: ExpertAgent) {
    setAgentBuilder(createBuilder(config.model, agent));
    setActiveAgentId(String(agent.id));
  }

  async function saveAgentBuilder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agentBuilder.name.trim()) {
      showToast("先填写 Agent 名称");
      return false;
    }
    if (saving.current) return false;
    saving.current = true;
    try {
      const { agent } = await requestJson<{ agent: ExpertAgent }>(
        "/api/agents",
        {
          method: "POST",
          body: JSON.stringify({
            id: agentBuilder.id || undefined,
            name: agentBuilder.name.trim(),
            description: agentBuilder.description.trim(),
            category: agentBuilder.category.trim(),
            model_name: agentBuilder.model_name.trim(),
            temperature: Number(agentBuilder.temperature || 0.2),
            citations_enabled: agentBuilder.citations_enabled,
            auto_extract_enabled: agentBuilder.auto_extract_enabled,
            system_prompt: agentBuilder.system_prompt.trim()
          })
        }
      );
      setExpertAgents((current) => [
        agent,
        ...current.filter((item) => item.id !== agent.id)
      ]);
      setActiveAgentId(String(agent.id));
      setAgentBuilder(createBuilder(config.model, agent));
      showToast(agentBuilder.id ? "Agent 配置已更新" : "专家 Agent 已创建");
      return true;
    } finally {
      saving.current = false;
    }
  }

  function activateAgent(id: string) {
    setActiveAgentId(id);
    showToast("已切换到新的专家 Agent");
  }

  return (
    <AgentManagementSection
      agentNameInputRef={agentNameInputRef}
      expertAgents={expertAgents}
      activeAgentId={activeAgentId}
      activeAgent={activeAgent}
      editAgent={editAgent}
      saveAgentBuilder={saveAgentBuilder}
      resetAgentBuilder={resetAgentBuilder}
      launchAgentChat={(agent: ExpertAgent) =>
        router.push(buildViewUrl("chat", { agent_id: agent.id }))
      }
      activateAgent={activateAgent}
      showToast={showToast}
      agentBuilder={agentBuilder}
      updateAgentBuilder={updateAgentBuilder}
      availableAgentCategories={availableAgentCategories}
      config={config}
      agentSummaryById={agentSummaryById}
      formatDate={formatDate}
      copySkillSnippet={(agent: ExpertAgent) =>
        copySkillSnippet(agent, showToast)
      }
    />
  );
}
