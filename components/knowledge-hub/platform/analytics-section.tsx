import Link from "next/link";
import type { CSSProperties } from "react";
import { buildViewUrl, SECTION_IDS } from "../shared/routes";
import { formatDate, statusLabel } from "../shared/client";
import type {
  DashboardData,
  ExpertAgent,
  KnowledgeItem
} from "../../../lib/knowledge-types";
import EmptyState from "../shared/empty-state";

function buildDistributionPanels(dashboard: DashboardData) {
  const groups = [
    {
      key: "category",
      eyebrow: "Category Mix",
      title: "分类分布",
      subtitle: "看哪些主题正在承接更多知识沉淀",
      items: dashboard.category_distribution,
      hint: "Categories are distributed from current knowledge coverage"
    },
    {
      key: "source",
      eyebrow: "Source Footprint",
      title: "来源分布",
      subtitle: "观察知识来自人工录入、导入还是对话沉淀",
      items: dashboard.source_distribution,
      hint: "Source types will grow as production pipelines expand"
    },
    {
      key: "tag",
      eyebrow: "Tag Signal",
      title: "热门标签",
      subtitle: "识别最常被复用和关联的主题关键词",
      items: dashboard.top_tags,
      hint: "Tag strength will emerge after more governance and usage"
    }
  ];

  return groups.map((group) => {
    const total = group.items.reduce(
      (sum, item) => sum + Number(item.count || 0),
      0
    );
    const max = Math.max(
      1,
      ...group.items.map((item) => Number(item.count || 0))
    );
    const items = group.items.slice(0, 5).map((item, index) => {
      const count = Number(item.count || 0);
      return {
        ...item,
        count,
        rank: index + 1,
        share: total ? Math.round((count / total) * 100) : 0,
        width: Math.max((count / max) * 100, count ? 14 : 0)
      };
    });
    return { ...group, total, lead: items[0] || null, items };
  });
}

export default function AnalyticsSection({
  dashboard,
  importedItems,
  expertAgents,
  agentSummaryById
}: {
  dashboard: DashboardData;
  importedItems: KnowledgeItem[];
  expertAgents: ExpertAgent[];
  agentSummaryById: Record<
    string,
    { questionCount: number; sessionCount: number }
  >;
}) {
  const {
    stats,
    usage_trend: usageTrend,
    hot_items: hotItems,
    review_queue: pendingReviewItems,
    miss_questions: missQuestions
  } = dashboard;
  const distributionPanels = buildDistributionPanels(dashboard);
  const peakValue = Math.max(
    0,
    ...usageTrend.map((entry) => Number(entry.count || 0))
  );
  const maxTrendValue = Math.max(peakValue, 1);
  const maxHotValue = Math.max(
    ...hotItems.map((entry) => Number(entry.usage_count || 0)),
    1
  );

  return (
    <section id={SECTION_IDS.analytics} className="panel active">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Analytics</p>
          <h3>数据分析页</h3>
        </div>
      </div>

      <div className="stats-grid">
        {[
          ["今日问答数", usageTrend.at(-1)?.count || 0, "今日最新交互数"],
          ["知识命中量", stats?.total_usage ?? 0, "累计知识命中与查看"],
          ["可用知识", stats?.available ?? 0, "可以直接参与问答的知识"],
          ["已创建 Agent", expertAgents.length, "当前可对话的专家 Agent"]
        ].map(([label, value, caption]) => (
          <article key={label} className="stat-card">
            <p className="card-label">{label}</p>
            <p className="stat-value">{value}</p>
            <p className="stat-caption">{caption}</p>
          </article>
        ))}
      </div>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head chart-head">
            <div>
              <p className="card-label">Trend</p>
              <h4>问答趋势折线替代图</h4>
            </div>
            <div className="chart-pill-list">
              <span className="chart-pill">7 Days</span>
              <span className="chart-pill strong">Peak · {peakValue}</span>
            </div>
          </div>
          {usageTrend.length ? (
            <div className="trend-shell">
              <div className="trend-grid">
                {usageTrend.map((item, index) => (
                  <div className="trend-bar" key={item.day}>
                    <span className="trend-value">{item.count || 0}</span>
                    <div className="trend-column-wrap">
                      <div
                        className="trend-column"
                        style={
                          {
                            "--trend-height": `${Math.max(((item.count || 0) / maxTrendValue) * 100, 8)}%`,
                            animationDelay: `${index * 60}ms`
                          } as CSSProperties
                        }
                      />
                    </div>
                    <span className="trend-label">{item.day.slice(5)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              eyebrow="Trend"
              title="还没有趋势数据"
              copy="当平台产生更多问答和知识调用之后，这里会形成更完整的交互趋势。"
              hint="Trend signals will appear here"
            />
          )}
        </article>

        <article className="surface-card">
          <div className="card-head chart-head">
            <div>
              <p className="card-label">Top Knowledge</p>
              <h4>热门知识 Top 10</h4>
            </div>
          </div>
          <div className="bar-list enhanced">
            {hotItems.length ? (
              hotItems.slice(0, 10).map((item, index) => (
                <div className="bar-row" key={item.id}>
                  <span className="bar-rank">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="bar-copy">
                    <span className="bar-title">{item.title}</span>
                    <span className="bar-subtext">
                      {item.category} · {statusLabel(item.status)}
                    </span>
                  </div>
                  <div className="bar-data">
                    <div className="bar-meta">
                      <span className="bar-count-label">usage</span>
                      <strong>{item.usage_count || 0}</strong>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={
                          {
                            "--bar-width": `${Math.max(((item.usage_count || 0) / maxHotValue) * 100, 10)}%`,
                            animationDelay: `${index * 70}ms`
                          } as CSSProperties
                        }
                      />
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                eyebrow="Top Knowledge"
                title="还没有热度排名"
                copy="先去浏览知识或发起问答，平台才会逐步形成热门知识排行。"
                hint="Usage heat will rank entries here"
              />
            )}
          </div>
        </article>
      </div>

      <div className="two-column">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <p className="card-label">Distribution</p>
              <h4>标签、来源与分类分布</h4>
            </div>
          </div>
          <div className="distribution-grid compact">
            {distributionPanels.map((panel) => (
              <article
                className={`distribution-card ${panel.key}`}
                key={panel.key}
              >
                <div className="distribution-card-head">
                  <div>
                    <p className="mini-title">{panel.title}</p>
                    <p className="distribution-subtitle">{panel.subtitle}</p>
                  </div>
                </div>
                {panel.items.length ? (
                  <div className="distribution-row-list">
                    {panel.items.map((item, index) => (
                      <div className="distribution-row" key={item.label}>
                        <span className="distribution-row-index">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="distribution-row-copy">
                          <span className="distribution-row-title">
                            {item.label}
                          </span>
                          <span className="distribution-row-meta">
                            {item.count} 条信号
                          </span>
                        </div>
                        <div className="distribution-track">
                          <div
                            className="distribution-fill"
                            style={
                              {
                                "--distribution-width": `${item.width}%`
                              } as CSSProperties
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    eyebrow={panel.eyebrow}
                    title={`等待${panel.title}数据`}
                    copy="当知识录入和使用积累起来后，这里会形成更清晰的主题分布。"
                    hint="Distribution data will appear here"
                  />
                )}
              </article>
            ))}
          </div>
        </article>

        <div className="stack-column">
          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Governance Queue</p>
                <h4>待审核与治理待办</h4>
              </div>
            </div>
            <div className="queue-list">
              {pendingReviewItems.length ? (
                pendingReviewItems.map((item) => (
                  <div className="queue-item" key={item.id}>
                    <div>
                      <p>
                        <strong>{item.title}</strong>
                      </p>
                      <p className="recent-meta">
                        {item.category} · 更新于 {formatDate(item.updated_at)}
                      </p>
                    </div>
                    <Link
                      className="mini-btn"
                      href={buildViewUrl("editor", { edit: item.id })}
                    >
                      去处理
                    </Link>
                  </div>
                ))
              ) : (
                <EmptyState
                  eyebrow="Governance Queue"
                  title="当前没有待审核条目"
                  copy="审核队列已经清空，新的草稿进入治理流程后会出现在这里。"
                  hint="No pending governance items"
                />
              )}
            </div>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Miss Questions</p>
                <h4>无命中问题列表</h4>
              </div>
            </div>
            <div className="recent-list">
              {missQuestions?.length ? (
                missQuestions.map((question) => (
                  <div className="recent-item" key={question.query}>
                    <p>
                      <strong>{question.query}</strong>
                    </p>
                    <p className="recent-meta">
                      建议补充对应 FAQ、制度说明或业务切片
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState
                  eyebrow="Miss Questions"
                  title="当前没有无命中问题"
                  copy="问答暂未出现明显知识盲区，新的无命中问题会在这里自动沉淀。"
                  hint="No unresolved misses right now"
                />
              )}
            </div>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Recent Imports</p>
                <h4>最近导入文档</h4>
              </div>
            </div>
            <div className="recent-list">
              {importedItems.length ? (
                importedItems.map((item) => (
                  <div className="recent-item" key={item.id}>
                    <p>
                      <strong>{item.title}</strong>
                    </p>
                    <p className="recent-meta">
                      {item.source_name || "导入文档"} ·{" "}
                      {formatDate(item.updated_at)}
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState
                  eyebrow="Recent Imports"
                  title="最近没有新的导入记录"
                  copy="从导入页上传 PDF、Word 或图片后，这里会出现最近导入的文档结果。"
                  hint="Imported documents will show up here"
                />
              )}
            </div>
          </article>

          <article className="surface-card">
            <div className="card-head">
              <div>
                <p className="card-label">Agent Activity</p>
                <h4>专家 Agent 活跃概览</h4>
              </div>
            </div>
            {expertAgents.length ? (
              <div className="recent-list">
                {expertAgents.slice(0, 4).map((agent) => {
                  const summary = agentSummaryById[String(agent.id)] || {
                    questionCount: 0,
                    sessionCount: 0
                  };
                  return (
                    <div className="recent-item" key={agent.id}>
                      <p>
                        <strong>{agent.name}</strong>
                      </p>
                      <p className="recent-meta">
                        {summary.questionCount} 次问答 · {summary.sessionCount}{" "}
                        个会话
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                eyebrow="Agent Activity"
                title="还没有 Agent 活跃数据"
                copy="创建并使用专家 Agent 后，这里会逐步形成更清晰的活跃概览。"
                hint="Agent activity will appear here"
              />
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
