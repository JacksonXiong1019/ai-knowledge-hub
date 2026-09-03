// @ts-nocheck
"use client";

import { useEffect, useState } from "react";
import EmptyState from "./empty-state";

export default function AgentManagementSection({
  sectionId,
  isActive,
  setPanelRef,
  agentNameInputRef,
  expertAgents,
  activeAgentId,
  activeAgent,
  startNewAgent,
  editAgent,
  saveAgentBuilder,
  resetAgentBuilder,
  launchAgentChat,
  activateAgent,
  showToast,
  agentBuilder,
  updateAgentBuilder,
  availableAgentCategories,
  config,
  agentSummaryById,
  formatDate,
  copySkillSnippet
}) {
  const [builderOpen, setBuilderOpen] = useState(false);

  useEffect(() => {
    if (!builderOpen) return undefined;

    const frameId = window.requestAnimationFrame(() => {
      agentNameInputRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setBuilderOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [agentNameInputRef, builderOpen]);

  function openCreateBuilder() {
    setBuilderOpen(true);
    startNewAgent();
  }

  function openEditBuilder(agent) {
    setBuilderOpen(true);
    editAgent(agent);
  }

  function closeBuilder() {
    setBuilderOpen(false);
  }

  async function submitBuilder(event) {
    await saveAgentBuilder(event);
    setBuilderOpen(false);
  }

  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      {/* <div className="section-heading">
        <div>
          <p className="eyebrow">Agent Center</p>
          <h3>专家 Agent 管理</h3>
        </div>
      </div> */}

      <div className="stack-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              {/* <p className="card-label">Agent Directory</p> */}
              <h4>已创建的专家 Agent</h4>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="primary-btn"
                onClick={openCreateBuilder}
              >
                创建 Agent
              </button>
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
                          绑定知识库：
                          {agent.scope_category || "全局知识库"} ·{" "}
                          {agent.source_count} 条知识
                        </p>
                      </div>
                      <span className="score-pill">
                        {summary.questionCount} 次问答
                      </span>
                    </div>
                    <p className="inline-note">{agent.description}</p>
                    <div className="meta-line">
                      <span className="meta-pill">
                        模型：{agent.model_name || config?.model || "本地默认"}
                      </span>
                      <span className="meta-pill">回复：流式输出</span>
                      <span className="meta-pill">
                        温度：{Number(agent.temperature || 0.2).toFixed(1)}
                      </span>
                      <span className="meta-pill">
                        引用：{agent.citations_enabled ? "开启" : "关闭"}
                      </span>
                      <span className="meta-pill">
                        自动沉淀：{agent.auto_extract_enabled ? "开启" : "关闭"}
                      </span>
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => openEditBuilder(agent)}
                      >
                        配置
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          activateAgent(String(agent.id)).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        设为当前 Agent
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => launchAgentChat(agent)}
                      >
                        开始对话
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          copySkillSnippet(agent).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        生成 Skill
                      </button>
                    </div>
                    <p className="recent-meta">
                      最近更新：{formatDate(agent.updated_at)}
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              eyebrow="Agent Directory"
              title="当前还没有专家 Agent"
              copy="先创建一个 Agent，把知识库绑定进去，后续就能在对话页直接发起带引用的问答。"
              hint="Create the first expert agent"
            />
          )}
          {activeAgent ? (
            <article className="inline-insight-card">
              <p className="card-label">当前生效 Agent</p>
              <p className="inline-note">{activeAgent.coverage_summary}</p>
            </article>
          ) : null}
        </article>
      </div>

      {builderOpen ? (
        <div className="agent-builder-overlay" onClick={closeBuilder}>
          <article
            className="surface-card agent-builder-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="agent-builder-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="card-head">
              <div>
                <p className="card-label">Agent Builder</p>
                <h4 id="agent-builder-title">
                  {agentBuilder.id
                    ? `配置：${agentBuilder.name}`
                    : "创建专家 Agent"}
                </h4>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={closeBuilder}
              >
                关闭
              </button>
            </div>

            <form
              className="editor-form"
              onSubmit={(event) =>
                submitBuilder(event).catch((error) => showToast(error.message))
              }
            >
              <label>
                <span>Agent 名称</span>
                <input
                  ref={agentNameInputRef}
                  value={agentBuilder.name}
                  onChange={(event) =>
                    updateAgentBuilder("name", event.target.value)
                  }
                  required
                  placeholder="例如：财务报销专家"
                />
              </label>

              <label>
                <span>绑定知识库 / 分类</span>
                <select
                  value={agentBuilder.category}
                  onChange={(event) =>
                    updateAgentBuilder("category", event.target.value)
                  }
                >
                  <option value="">全局知识库</option>
                  {availableAgentCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Agent 描述</span>
                <textarea
                  rows={4}
                  value={agentBuilder.description}
                  onChange={(event) =>
                    updateAgentBuilder("description", event.target.value)
                  }
                  placeholder="说明这个 Agent 主要回答什么问题"
                />
              </label>

              <div className="split-grid">
                <label>
                  <span>模型选择</span>
                  <select
                    value={agentBuilder.model_name}
                    onChange={(event) =>
                      updateAgentBuilder("model_name", event.target.value)
                    }
                  >
                    <option value="Doubao">Doubao</option>
                    <option value="GPT">GPT</option>
                    <option value="Qwen">Qwen</option>
                    <option value={config?.model || "gpt-4.1-mini"}>
                      {config?.model || "gpt-4.1-mini"}
                    </option>
                  </select>
                </label>
                <label>
                  <span>温度参数</span>
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.1"
                    value={agentBuilder.temperature}
                    onChange={(event) =>
                      updateAgentBuilder("temperature", event.target.value)
                    }
                  />
                </label>
              </div>

              <article className="inline-insight-card">
                <p className="card-label">回复方式</p>
                <p className="inline-note">
                  当前前端工作台已启用流式输出体验，对话页会逐段展示回答内容和引用来源。
                </p>
              </article>

              <label>
                <span>系统提示词</span>
                <textarea
                  rows={6}
                  value={agentBuilder.system_prompt}
                  onChange={(event) =>
                    updateAgentBuilder("system_prompt", event.target.value)
                  }
                  placeholder="你是一个企业制度专家，请严格基于知识库内容回答。"
                />
              </label>

              <div className="agent-toggle-list">
                <label className="toggle-card">
                  <input
                    type="checkbox"
                    checked={Boolean(agentBuilder.citations_enabled)}
                    onChange={(event) =>
                      updateAgentBuilder(
                        "citations_enabled",
                        event.target.checked
                      )
                    }
                  />
                  <div>
                    <strong>开启引用来源</strong>
                    <p>回答时暴露知识引用，增强可追溯性。</p>
                  </div>
                </label>

                <label className="toggle-card">
                  <input
                    type="checkbox"
                    checked={Boolean(agentBuilder.auto_extract_enabled)}
                    onChange={(event) =>
                      updateAgentBuilder(
                        "auto_extract_enabled",
                        event.target.checked
                      )
                    }
                  />
                  <div>
                    <strong>允许自动沉淀知识</strong>
                    <p>问答后自动提炼新洞察为草稿知识。</p>
                  </div>
                </label>
              </div>

              <div className="action-row">
                <button type="submit" className="primary-btn">
                  {agentBuilder.id ? "保存配置" : "创建 Agent"}
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={resetAgentBuilder}
                >
                  重置表单
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={closeBuilder}
                >
                  取消
                </button>
              </div>
            </form>
          </article>
        </div>
      ) : null}
    </section>
  );
}
