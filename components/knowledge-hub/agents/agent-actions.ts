import type { ExpertAgent } from "../../../lib/knowledge-types";

export async function copySkillSnippet(
  agent: ExpertAgent,
  showToast: (message: string) => void
) {
  const snippet = `POST /api/skill/query\n{\n  "question": "请回答当前业务问题",\n  "agent_id": ${agent.id}\n}`;
  try {
    await navigator.clipboard.writeText(snippet);
    showToast("Skill 调用示例已复制");
  } catch {
    showToast("当前环境不支持自动复制，但 Skill 接口已经可用");
  }
}
