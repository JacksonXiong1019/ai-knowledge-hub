"use client";

import { useRouter } from "next/navigation";
import { formatDate } from "../../shared/client";
import { buildViewUrl } from "../../shared/routes";
import type { AiConfig, ExpertAgent } from "../../../../lib/knowledge-types";
import { useHubToast } from "../../shell/knowledge-hub";
import SkillManagementSection from "./skill-management-section";
import { copySkillSnippet } from "../agent-actions";

export default function SkillsWorkspace({
  agents,
  config,
  agentSummaryById
}: {
  agents: ExpertAgent[];
  config: AiConfig;
  agentSummaryById: Record<
    string,
    { questionCount: number; sessionCount: number }
  >;
}) {
  const router = useRouter();
  const showToast = useHubToast();
  return (
    <SkillManagementSection
      expertAgents={agents}
      activeAgentId={String(agents[0]?.id || "")}
      config={config}
      agentSummaryById={agentSummaryById}
      copySkillSnippet={(agent) => copySkillSnippet(agent, showToast)}
      launchAgentChat={(agent) =>
        router.push(buildViewUrl("chat", { agent_id: agent.id }))
      }
      showToast={showToast}
      formatDate={formatDate}
    />
  );
}
