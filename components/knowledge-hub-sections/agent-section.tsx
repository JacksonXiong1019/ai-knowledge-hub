// @ts-nocheck
"use client";

import { useEffect, useRef, useState } from "react";
import EmptyState from "./empty-state";
import { VirtualList } from "./virtual-list";

export default function AgentSection({
  sectionId,
  isActive,
  setPanelRef,
  activeAgent,
  config,
  agentSessionId,
  generateAgentNow,
  resetAgentSession,
  agentBusy,
  showToast,
  agentMetrics,
  chatLog,
  populateEditor,
  chatInputRef,
  chatQuestion,
  setChatQuestion,
  sendQuestion,
  expertAgents,
  activeAgentId,
  activateAgent,
  loadAgentWorkspace,
  latestAgentSession,
  formatDate,
  suggestedQuestions,
  recentAgentQuestions,
  askQuestion,
  latestAnswerSources,
  latestInsight,
  latestInsightSaved,
  saveInsight,
  currentAgentInsights
}) {
  const chatListRef = useRef(null);
  const previousChatLength = useRef(chatLog.length);
  const [userScrolledUp, setUserScrolledUp] = useState(false);

  useEffect(() => {
    const previousLength = previousChatLength.current;
    previousChatLength.current = chatLog.length;

    if (!chatLog.length) return;

    if (chatLog.length < previousLength) {
      setUserScrolledUp(false);
    }

    if (userScrolledUp && chatLog.length >= previousLength) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      chatListRef.current?.scrollToIndex(chatLog.length - 1, "end");
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [chatLog.length, userScrolledUp]);

  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">Knowledge Consumption</p>
          <h3>专家 Agent 与可复用接口</h3>
        </div>
      </div>

      <div className="two-column">
        <article className="surface-card chat-card">
          <div className="card-head">
            <div>
              <p className="card-label">Expert Agent</p>
              <h4>
                {activeAgent ? `${activeAgent.name} 问答中` : "基于知识库问答"}
              </h4>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="mini-btn"
                onClick={() =>
                  generateAgentNow().catch((error) => showToast(error.message))
                }
                disabled={agentBusy}
              >
                一键生成 Agent
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={resetAgentSession}
                disabled={!activeAgent}
              >
                新会话
              </button>
            </div>
          </div>
          <div className="meta-line">
            <span className="mode-chip">
              {activeAgent ? activeAgent.name : "未生成 Agent"}
            </span>
            <span className="meta-pill">
              回答模式：{config?.enabled ? "LLM + 引用" : "本地 Grounded 回答"}
            </span>
            <span className="meta-pill">召回策略：关键词 + 轻量向量</span>
            <span className="meta-pill">自动沉淀：问答后自动提炼草稿</span>
            {activeAgent ? (
              <span className="meta-pill">
                覆盖知识：{activeAgent.source_count}
              </span>
            ) : null}
            {agentSessionId ? (
              <span className="meta-pill">会话 ID：{agentSessionId}</span>
            ) : null}
          </div>
          {activeAgent ? (
            <article className="inline-insight-card">
              <p className="card-label">Agent Scope</p>
              <p className="inline-note">{activeAgent.coverage_summary}</p>
              <div className="chip-cloud">
                {(activeAgent.key_topics || []).map((topic) => (
                  <span className="chip" key={topic}>
                    {topic}
                  </span>
                ))}
              </div>
            </article>
          ) : (
            <EmptyState
              eyebrow="Agent Scope"
              title="等待生成专家 Agent"
              copy="先点击“一键生成 Agent”，系统会基于当前知识库自动生成一个可对话的专家 Agent，并接管后续问答与沉淀流程。"
              hint="Create an agent to unlock conversation and insight loops"
            />
          )}
          <div className="mini-stat-grid compact">
            {agentMetrics.map(([label, value]) => (
              <div className="info-mini-card" key={label}>
                <p className="card-label">{label}</p>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          <VirtualList
            ref={chatListRef}
            items={chatLog}
            estimateSize={(index, item) => {
              const contentLength = String(item?.content || "").length;
              const lineCount = String(item?.content || "").split("\n").length;
              const sourceCount = Array.isArray(item?.sources)
                ? item.sources.length
                : 0;
              return (
                96 +
                Math.min(lineCount, 8) * 20 +
                Math.min(Math.ceil(contentLength / 72), 10) * 8 +
                sourceCount * 38
              );
            }}
            overscan={4}
            viewportClassName="chat-log"
            getItemKey={(message, index) =>
              `${message.role}-${message.content.slice(0, 24)}-${index}`
            }
            onScrollStateChange={({ distanceFromBottom }) => {
              setUserScrolledUp(distanceFromBottom > 96);
            }}
            renderItem={(message, index) => (
              <div className="virtual-item-slot compact">
                <div className={`chat-message ${message.role}`}>
                  <strong>
                    {message.role === "user" ? "User" : "Expert Agent"}
                  </strong>
                  <p className="chat-content">{message.content}</p>
                  {message.sources?.length ? (
                    <div className="chat-sources">
                      {message.sources.map((source) => (
                        <button
                          type="button"
                          className="chip interactive-chip"
                          key={`${index}-${source.id}`}
                          onClick={() => populateEditor(source)}
                        >
                          {source.title}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          />

          <label>
            <span>提问内容</span>
            <textarea
              ref={chatInputRef}
              rows={4}
              value={chatQuestion}
              onChange={(event) => setChatQuestion(event.target.value)}
              disabled={agentBusy}
              placeholder="例如：如何把审批制度文档接入知识库并生成可追溯回答？"
            />
          </label>

          <div className="action-row">
            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                sendQuestion().catch((error) => showToast(error.message))
              }
              disabled={agentBusy}
            >
              发送问题
            </button>
          </div>
        </article>

        <div className="stack-column">
          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Agent Factory</p>
                <h4>从知识库生成专家 Agent</h4>
              </div>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="primary-btn"
                onClick={() =>
                  generateAgentNow().catch((error) => showToast(error.message))
                }
                disabled={agentBusy}
              >
                一键生成专家 Agent
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() =>
                  loadAgentWorkspace(activeAgentId).catch((error) =>
                    showToast(error.message)
                  )
                }
              >
                刷新 Agent 列表
              </button>
            </div>
            <label>
              <span>当前 Agent</span>
              <select
                value={activeAgentId}
                onChange={(event) =>
                  activateAgent(event.target.value).catch((error) =>
                    showToast(error.message)
                  )
                }
              >
                <option value="">请选择已生成 Agent</option>
                {expertAgents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} · {agent.source_count} 条知识
                  </option>
                ))}
              </select>
            </label>
            {activeAgent ? (
              <div className="bullet-list">
                <p>{activeAgent.description}</p>
                <p>覆盖范围：{activeAgent.coverage_summary}</p>
                <p>系统提示词已根据知识库自动生成，可直接进入问答。</p>
              </div>
            ) : (
              <EmptyState
                eyebrow="Agent Factory"
                title="当前还没有可用 Agent"
                copy="点击上方按钮即可根据知识库一键生成一个专家 Agent，后续就可以直接切换问答角色和知识覆盖范围。"
                hint="Generate the first expert agent"
              />
            )}
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Session Memory</p>
                <h4>最近会话与记忆</h4>
              </div>
            </div>
            {latestAgentSession ? (
              <div className="version-list">
                <article className="version-item">
                  <div className="version-top">
                    <div>
                      <p className="version-title">
                        {latestAgentSession.title}
                      </p>
                      <p className="recent-meta">
                        更新时间：{formatDate(latestAgentSession.updated_at)}
                      </p>
                    </div>
                    <span className="score-pill">
                      {latestAgentSession.question_count} 轮问答
                    </span>
                  </div>
                  <p className="inline-note">
                    最近会话会自动作为下一轮问答的上下文，帮助 Agent
                    连续追问而不是每次重头开始。
                  </p>
                </article>
              </div>
            ) : (
              <EmptyState
                eyebrow="Session Memory"
                title="还没有会话记录"
                copy="发起第一轮问答后，系统会自动保留最近会话记忆，帮助 Agent 持续理解上下文而不是每次从零开始。"
                hint="Start the first conversation to build memory"
              />
            )}
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Starter Prompts</p>
                <h4>推荐问题</h4>
              </div>
            </div>
            <div className="suggestion-grid">
              {suggestedQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="suggestion-chip"
                  onClick={() =>
                    askQuestion(question).catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  {question}
                </button>
              ))}
            </div>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Recent Questions</p>
                <h4>最近会话问题</h4>
              </div>
            </div>
            <div className="suggestion-grid">
              {recentAgentQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="suggestion-chip"
                  onClick={() =>
                    askQuestion(question).catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  {question}
                </button>
              ))}
            </div>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Evidence Board</p>
                <h4>最近回答引用</h4>
              </div>
            </div>
            {latestAnswerSources.length ? (
              <div className="evidence-list">
                {latestAnswerSources.map((source) => (
                  <article className="evidence-item" key={source.id}>
                    <div className="knowledge-card-head">
                      <div>
                        <h5>{source.title}</h5>
                        <p className="knowledge-meta">
                          {source.summary || "暂无摘要"}
                        </p>
                      </div>
                      <span className="score-pill">引用</span>
                    </div>
                    <div className="meta-line">
                      <span className="meta-pill">分类：{source.category}</span>
                      <span className="meta-pill">
                        标签数：{(source.tags || []).length}
                      </span>
                    </div>
                    <div className="chip-cloud">
                      {(source.tags || []).slice(0, 4).map((tag) => (
                        <span className="chip" key={`${source.id}-${tag}`}>
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => populateEditor(source)}
                      >
                        查看条目
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          askQuestion(
                            `请继续围绕《${source.title}》补充执行建议。`
                          ).catch((error) => showToast(error.message))
                        }
                      >
                        继续追问
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                eyebrow="Evidence Board"
                title="等待第一批引用证据"
                copy="完成一次带引用的问答后，这里会自动展示最近回答依赖过的知识条目，方便继续追问和回查来源。"
                hint="Grounded answers will populate this board"
              />
            )}
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Skill API</p>
                <h4>给其他 Agent 调用的接口</h4>
              </div>
            </div>
            <pre className="code-block">{`POST /api/skill/query
{
  "question": "如何设计企业知识库治理规范？",
  "agent_id": ${activeAgent ? activeAgent.id : 1}
}`}</pre>
            <p className="sidebar-copy sidebar-copy-dark">
              这个接口现在支持直接指定专家
              Agent，返回答案、引用来源以及会话上下文编号，可直接作为其他 Agent
              的知识 Skill。
            </p>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Insight Loop</p>
                <h4>自动沉淀的知识草稿</h4>
              </div>
            </div>
            {latestInsight ? (
              <div className="knowledge-card">
                <div className="knowledge-card-head">
                  <div>
                    <h5>{latestInsight.title}</h5>
                    <p className="knowledge-meta">
                      {latestInsight.summary || "暂无摘要"}
                    </p>
                  </div>
                  <span className="status-badge status-draft">
                    {latestInsightSaved ? "已自动保存" : "草稿"}
                  </span>
                </div>
                <div className="chip-cloud">
                  {(latestInsight.tags || []).map((tag) => (
                    <span className="chip" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState
                eyebrow="Insight Loop"
                title="还没有可沉淀的对话知识"
                copy="完成一次问答后，系统会自动提炼关键信息并沉淀为草稿知识，方便回到治理工作台继续编辑和发布。"
                hint="Insights from conversations will appear here"
              />
            )}
            <div className="action-row">
              <button
                type="button"
                className="ghost-btn"
                onClick={() =>
                  saveInsight().catch((error) => showToast(error.message))
                }
                disabled={!latestInsight}
              >
                {latestInsightSaved ? "已自动保存" : "手动补存"}
              </button>
              {currentAgentInsights[0]?.id ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => populateEditor(currentAgentInsights[0])}
                >
                  查看最新草稿
                </button>
              ) : null}
            </div>
            {currentAgentInsights.length ? (
              <div className="evidence-list">
                {currentAgentInsights.slice(0, 3).map((item) => (
                  <article className="evidence-item" key={item.id}>
                    <div className="knowledge-card-head">
                      <div>
                        <h5>{item.title}</h5>
                        <p className="knowledge-meta">
                          {item.summary || "暂无摘要"}
                        </p>
                      </div>
                      <span className="status-badge status-draft">草稿</span>
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => populateEditor(item)}
                      >
                        打开草稿
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </article>
        </div>
      </div>
    </section>
  );
}
