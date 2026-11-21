import Link from "next/link";
import {
  IconArticle,
  IconCloudUploadStroked,
  IconPlus,
  IconUserGroup
} from "@douyinfe/semi-icons";
import { formatDate, statusLabel } from "../shared/client";
import { buildViewUrl, SECTION_IDS } from "../shared/routes";
import type { DashboardData } from "../../../lib/knowledge-types";
import styles from "./dashboard-section.module.css";

type DashboardSectionProps = {
  dashboard: DashboardData | null;
};

export default function DashboardSection({
  dashboard
}: DashboardSectionProps) {
  const stats = dashboard?.stats;
  const recentItems = dashboard?.recent_items ?? [];
  const reviewItems = dashboard?.review_queue ?? [];
  const missQuestions = dashboard?.miss_questions ?? [];
  const activity = dashboard?.recent_activity ?? [];
  const hotItems = (dashboard?.hot_items ?? []).filter(
    (item) => item.usage_count > 0
  );
  const staleCount = stats?.stale_knowledge ?? 0;
  const insightCount = stats?.insight_drafts ?? 0;
  const metrics = [
    ["知识总数", stats?.total ?? 0],
    ["可用知识", stats?.available ?? 0],
    ["Agent 数量", stats?.agent_count ?? 0],
    ["今日问答", stats?.today_chat ?? 0]
  ] as const;

  return (
    <section id={SECTION_IDS.dashboard} className={`panel active ${styles.root}`}>
      <div className={styles.overview}>
        <dl className={styles.metrics} aria-label="知识库概况">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.actions}>
          <Link className={styles.button} href={buildViewUrl("import")}>
            <IconCloudUploadStroked aria-hidden="true" /> 导入文档
          </Link>
          <Link className={styles.primary} href={buildViewUrl("editor")}>
            <IconPlus aria-hidden="true" /> 新建知识
          </Link>
        </div>
      </div>

      <div className={styles.columns}>
        <section
          className={styles.block}
          aria-labelledby="dashboard-recent-title"
        >
          <header className={styles.heading}>
            <h3 id="dashboard-recent-title">最近更新知识</h3>
            <Link href={buildViewUrl("knowledge")}>全部知识</Link>
          </header>
          {recentItems.length ? (
            <>
              <div className={styles.tableHeader} aria-hidden="true">
                <span>标题</span>
                <span>部门</span>
                <span>状态</span>
                <span>更新时间</span>
              </div>
              <ul className={styles.list}>
                {recentItems.map((item) => (
                  <li key={item.id} className={styles.knowledgeRow}>
                    <Link
                      className={styles.itemTitle}
                      href={buildViewUrl("editor", { edit: item.id })}
                      title={item.summary || undefined}
                    >
                      {item.title}
                    </Link>
                    <span className={styles.meta}>
                      {item.category || "未分类"}
                    </span>
                    <span className={styles.status} data-status={item.status}>
                      {statusLabel(item.status)}
                    </span>
                    <time className={styles.time} dateTime={item.updated_at}>
                      {formatDate(item.updated_at)}
                    </time>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className={styles.empty}>暂无知识更新</p>
          )}
        </section>

        <div className={styles.side}>
          <section
            className={styles.block}
            aria-labelledby="dashboard-queue-title"
          >
            <header className={styles.heading}>
              <h3 id="dashboard-queue-title">待处理</h3>
            </header>
            <div className={styles.group}>
              <h4>
                待审核知识{" "}
                <span>{stats?.pending_review ?? reviewItems.length} 条</span>
              </h4>
              {reviewItems.length > 0 && (
                <ul className={styles.list}>
                  {reviewItems.map((item) => (
                    <li key={item.id} className={styles.taskRow}>
                      <div>
                        <span className={styles.itemTitle}>{item.title}</span>
                        {item.owner && (
                          <span className={styles.meta}>
                            负责人 {item.owner}
                          </span>
                        )}
                      </div>
                      <Link
                        href={buildViewUrl("editor", { edit: item.id })}
                        aria-label={`处理 ${item.title}`}
                      >
                        去处理
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className={styles.group}>
              <h4>
                无命中问题{" "}
                <span>
                  {missQuestions.length === 5
                    ? "最近 5 条"
                    : `${missQuestions.length} 条`}
                </span>
              </h4>
              {missQuestions.length > 0 && (
                <ul className={styles.list}>
                  {missQuestions.map(({ query }) => (
                    <li key={query} className={styles.taskRow}>
                      <span className={styles.itemTitle}>{query}</span>
                      <Link
                        href={buildViewUrl("chat", { question: query })}
                        aria-label={`重试 ${query}`}
                      >
                        重试
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section
            className={styles.block}
            aria-labelledby="dashboard-hot-title"
          >
            <header className={styles.heading}>
              <h3 id="dashboard-hot-title">热门知识</h3>
              <Link href={buildViewUrl("analytics")}>数据分析</Link>
            </header>
            {hotItems.length ? (
              <ol className={styles.list}>
                {hotItems.map((item, index) => (
                  <li key={item.id} className={styles.rankRow}>
                    <span className={styles.meta}>{index + 1}</span>
                    <Link
                      className={styles.itemTitle}
                      href={buildViewUrl("editor", { edit: item.id })}
                    >
                      {item.title}
                    </Link>
                    <span className={styles.meta}>{item.usage_count} 次</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.empty}>暂无使用记录</p>
            )}
          </section>
        </div>
      </div>

      <section
        className={styles.block}
        aria-labelledby="dashboard-reminders-title"
      >
        <header className={styles.heading}>
          <h3 id="dashboard-reminders-title">治理提醒</h3>
          {!staleCount && !insightCount && (
            <span className={styles.meta}>暂无提醒</span>
          )}
        </header>
        {(staleCount > 0 || insightCount > 0) && (
          <ul className={styles.list}>
            {staleCount > 0 && (
              <li className={styles.taskRow}>
                <span>
                  {staleCount} 条知识超过 30 天未更新，建议确认内容是否仍有效
                </span>
                <Link href={buildViewUrl("knowledge")}>查看知识库</Link>
              </li>
            )}
            {insightCount > 0 && (
              <li className={styles.taskRow}>
                <span>{insightCount} 条对话沉淀草稿待整理</span>
                <Link
                  href={buildViewUrl("knowledge", {
                    status: "draft",
                    category: "对话洞察"
                  })}
                >
                  查看草稿
                </Link>
              </li>
            )}
          </ul>
        )}
      </section>

      <section
        className={styles.block}
        aria-labelledby="dashboard-activity-title"
      >
        <header className={styles.heading}>
          <h3 id="dashboard-activity-title">最近动态</h3>
        </header>
        {activity.length ? (
          <ul className={styles.list}>
            {activity.map((entry) => {
              const isImport = entry.kind === "import";
              return (
                <li
                  className={styles.activityRow}
                  key={`${entry.kind}-${entry.id}`}
                >
                  <span className={styles.activityKind}>
                    {isImport ? (
                      <IconArticle aria-hidden="true" />
                    ) : (
                      <IconUserGroup aria-hidden="true" />
                    )}
                    {isImport ? "导入文档" : "创建 Agent"}
                  </span>
                  <Link
                    className={styles.itemTitle}
                    href={
                      isImport
                        ? buildViewUrl("editor", { edit: entry.id })
                        : buildViewUrl("agents")
                    }
                  >
                    {entry.title}
                  </Link>
                  <time className={styles.time} dateTime={entry.created_at}>
                    {formatDate(entry.created_at)}
                  </time>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.empty}>暂无导入文档或创建 Agent 的记录</p>
        )}
      </section>
    </section>
  );
}
