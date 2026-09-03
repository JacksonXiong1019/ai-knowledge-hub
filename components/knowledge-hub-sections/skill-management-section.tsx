"use client";

import type { AiConfig, ExpertAgent } from "../../lib/knowledge-types";
import EmptyState from "./empty-state";

export default function SkillManagementSection({
  sectionId,
  isActive,
  setPanelRef,
  expertAgents,
  activeAgentId,
  agentSummaryById,
  config,
  copySkillSnippet,
  launchAgentChat,
  showToast,
  formatDate
}: {
  sectionId: string;
  isActive: boolean;
  setPanelRef: (node: HTMLElement | null) => void;
  expertAgents: ExpertAgent[];
  activeAgentId: string;
  agentSummaryById: Record<
    string,
    { questionCount: number; sessionCount: number }
  >;
  config: AiConfig | null;
  copySkillSnippet: (agent: ExpertAgent) => Promise<void>;
  launchAgentChat: (agent: ExpertAgent) => void;
  showToast: (message: string) => void;
  formatDate: (value: string) => string;
}) {
  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">Skill Center</p>
          <h3>Skill 管理</h3>
        </div>
      </div>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Skill Endpoint</p>
              <h4>统一调用入口</h4>
            </div>
            <span className="mode-chip">POST /api/skill/query</span>
          </div>
          <div className="bullet-list">
            <p>其他 Agent 或系统可以通过 `agent_id` 指定专家 Agent。</p>
            <p>Skill 调用会复用当前知识库检索、引用来源和自动沉淀能力。</p>
            <p>
              当前默认模型：{config?.model || "local-hybrid"}，支持继续接真实
              MaaS。
            </p>
          </div>
          <pre className="code-block">{`POST /api/skill/query
{
  "question": "请回答当前业务问题",
  "agent_id": 1
}`}</pre>
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Delivery Guide</p>
              <h4>演示建议</h4>
            </div>
          </div>
          <div className="bullet-list">
            <p>先在 Agent 中心创建一个绑定知识库的专家 Agent。</p>
            <p>在对话测试页完成一次问答，确认引用来源和自动沉淀知识正常。</p>
            <p>最后在这里复制 Skill 调用示例，展示平台可复用能力。</p>
          </div>
        </article>
      </div>

      <article className="surface-card">
        <div className="card-head">
          <div>
            <p className="card-label">Skill Catalog</p>
            <h4>可复用专家 Skill</h4>
          </div>
        </div>

        {expertAgents.length ? (
          <div className="agent-card-list">
            {expertAgents.map((agent) => {
              const summary = agentSummaryById[String(agent.id)] || {
                questionCount: 0,
                sessionCount: 0
              };
              return (
                <article
                  className={`agent-card ${String(activeAgentId) === String(agent.id) ? "active" : ""}`}
                  key={agent.id}
                >
                  <div className="knowledge-card-head">
                    <div>
                      <h5>{agent.name}</h5>
                      <p className="knowledge-meta">
                        绑定知识库：{agent.scope_category || "全局知识库"} ·
                        覆盖 {agent.source_count} 条知识
                      </p>
                    </div>
                    <span className="score-pill">
                      {summary.questionCount} 次问答
                    </span>
                  </div>
                  <div className="meta-line">
                    <span className="meta-pill">
                      会话数：{summary.sessionCount}
                    </span>
                    <span className="meta-pill">
                      引用：{agent.citations_enabled ? "开启" : "关闭"}
                    </span>
                    <span className="meta-pill">
                      自动沉淀：{agent.auto_extract_enabled ? "开启" : "关闭"}
                    </span>
                    <span className="meta-pill">
                      更新于：{formatDate(agent.updated_at)}
                    </span>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() =>
                        copySkillSnippet(agent).catch((error) =>
                          showToast(error.message)
                        )
                      }
                    >
                      复制 Skill
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => launchAgentChat(agent)}
                    >
                      测试对话
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            eyebrow="Skill Catalog"
            title="还没有可复用 Skill"
            copy="先在 Agent 中心创建一个专家 Agent，这里就会自动生成可复用的 Skill 列表。"
            hint="Create expert agents to expose reusable skills"
          />
        )}
      </article>
    </section>
  );
}
