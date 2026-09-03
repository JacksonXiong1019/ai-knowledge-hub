// @ts-nocheck
import { getAiConfig } from "./knowledge-service-agent";
import {
  presentKnowledgeItem,
  serializeKnowledgeRow
} from "./knowledge-service-serializers";
import { listExpertAgentIdRows } from "./server/expert-agents-repository";
import {
  listKnowledgeRows,
  listUsageEventRows
} from "./server/knowledge-items-repository";

function buildUsageTrend(eventRows: Record<string, unknown>[]) {
  const today = new Date();
  const trendMap = new Map<string, number>();

  for (const event of eventRows) {
    const day = String(event.created_at).slice(0, 10);
    trendMap.set(day, (trendMap.get(day) || 0) + 1);
  }

  const usageTrend = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setDate(today.getDate() - offset);
    const label = day.toISOString().slice(0, 10);
    usageTrend.push({ day: label, count: trendMap.get(label) || 0 });
  }

  return {
    today_label: today.toISOString().slice(0, 10),
    usage_trend: usageTrend
  };
}

export async function buildKnowledgeDashboardData() {
  const [knowledgeRows, agentRows, eventRows] = await Promise.all([
    listKnowledgeRows(),
    listExpertAgentIdRows(),
    listUsageEventRows()
  ]);

  const rows = knowledgeRows
    .map(serializeKnowledgeRow)
    .filter(Boolean) as Record<string, unknown>[];
  const totalUsage = rows.reduce(
    (sum, item) => sum + Number(item.usage_count || 0),
    0
  );
  const categoryCounts = new Map<string, number>();
  const sourceCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();

  for (const item of rows) {
    categoryCounts.set(
      String(item.category),
      (categoryCounts.get(String(item.category)) || 0) + 1
    );
    sourceCounts.set(
      String(item.source_type),
      (sourceCounts.get(String(item.source_type)) || 0) + 1
    );
    const tags = Array.isArray(item.tags) ? item.tags : [];
    tags.forEach((tag) =>
      tagCounts.set(String(tag), (tagCounts.get(String(tag)) || 0) + 1)
    );
  }

  const { today_label: todayLabel, usage_trend: usageTrend } =
    buildUsageTrend(eventRows);
  const isPendingReviewItem = (item: Record<string, unknown>) =>
    item.review_status === "pending" && item.status !== "available";
  const hotItems = rows
    .slice()
    .sort(
      (left, right) =>
        Number(right.usage_count || 0) - Number(left.usage_count || 0) ||
        Number(right.chat_hits || 0) - Number(left.chat_hits || 0)
    )
    .slice(0, 5)
    .map(presentKnowledgeItem);
  const recentItems = rows
    .slice()
    .sort((left, right) =>
      String(right.updated_at).localeCompare(String(left.updated_at))
    )
    .slice(0, 5)
    .map(presentKnowledgeItem);
  const reviewQueue = rows
    .filter(isPendingReviewItem)
    .sort((left, right) =>
      String(right.updated_at).localeCompare(String(left.updated_at))
    )
    .slice(0, 5)
    .map(presentKnowledgeItem);
  const missQuestions = [];
  const seenMissQueries = new Set<string>();
  for (const event of eventRows) {
    if (event.event_type !== "miss") continue;
    const query = String(event.query || "").trim();
    if (!query || seenMissQueries.has(query)) continue;
    seenMissQueries.add(query);
    missQuestions.push({
      query,
      created_at: event.created_at
    });
    if (missQuestions.length >= 5) break;
  }

  const insightDraftCount = rows.filter(
    (item) => item.source_type === "insight" && item.status === "draft"
  ).length;
  const todayChatCount = eventRows.filter(
    (event) =>
      event.event_type === "chat" &&
      String(event.created_at).slice(0, 10) === todayLabel
  ).length;
  return {
    stats: {
      total: rows.length,
      available: rows.filter((item) => item.status === "available").length,
      unavailable: rows.filter((item) => item.status === "unavailable").length,
      draft: rows.filter((item) => item.status === "draft").length,
      pending_review: rows.filter(isPendingReviewItem).length,
      imported: rows.filter((item) => item.source_type === "document").length,
      categories: categoryCounts.size,
      total_usage: totalUsage,
      today_chat: todayChatCount,
      agent_count: agentRows.length,
      insight_drafts: insightDraftCount,
      ai_mode: getAiConfig().mode,
      retrieval_mode: "hybrid-lexical-vector"
    },
    hot_items: hotItems,
    recent_items: recentItems,
    review_queue: reviewQueue,
    miss_questions: missQuestions,
    category_distribution: [...categoryCounts.entries()]
      .sort(
        (left, right) =>
          right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN")
      )
      .map(([label, count]) => ({ label, count })),
    source_distribution: [...sourceCounts.entries()]
      .sort(
        (left, right) =>
          right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN")
      )
      .map(([label, count]) => ({ label, count })),
    top_tags: [...tagCounts.entries()]
      .sort(
        (left, right) =>
          right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN")
      )
      .slice(0, 8)
      .map(([label, count]) => ({ label, count })),
    usage_trend: usageTrend
  };
}
