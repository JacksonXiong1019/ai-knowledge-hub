import {
  buildQualityScore,
  buildSummary,
  uniquePreserveOrder
} from "./knowledge-service-text";
import type { AiConfig } from "./knowledge-types";
import { readServerSentEvents } from "./server-sent-events";

export function getAiConfig(): AiConfig {
  const baseUrl = String(process.env.AI_BASE_URL || "").trim();
  const apiKey = String(process.env.AI_API_KEY || "").trim();
  const model = String(process.env.AI_MODEL || "").trim() || "gpt-4.1-mini";
  const enabled = Boolean(baseUrl && apiKey);
  return {
    enabled,
    mode: enabled ? "llm+grounded" : "hybrid-retrieval",
    model,
    base_url: baseUrl
  };
}

function buildContextBlock(
  items: Array<{
    title: string;
    category: string;
    tags: string[];
    summary: string;
    content: string;
  }>
) {
  return items
    .map(
      (item, index) =>
        `[${index + 1}] ${item.title}\n分类：${item.category}\n标签：${item.tags.join(", ")}\n摘要：${item.summary}\n正文摘录：${String(item.content).slice(0, 500)}`
    )
    .join("\n\n");
}

function buildConversationHistoryBlock(
  messages: Array<{ role: string; content: string }> = []
) {
  const history = messages
    .filter((entry) => entry && entry.role && entry.content)
    .slice(-6)
    .map(
      (entry) =>
        `${entry.role === "assistant" ? "Agent" : "User"}：${String(entry.content).slice(0, 280)}`
    );
  return history.join("\n");
}

export async function callOpenAiCompatible(
  question: string,
  sources: Array<{
    title: string;
    category: string;
    tags: string[];
    summary: string;
    content: string;
  }>,
  options: {
    systemPrompt?: string;
    history?: Array<{ role: string; content: string }>;
    contextPrefix?: string;
    model?: string;
    temperature?: number;
    onDelta?: (text: string) => void;
    signal?: AbortSignal;
  } = {}
) {
  const config = getAiConfig();
  if (!config.enabled) return null;

  let emitted = false;
  try {
    options.signal?.throwIfAborted();
    const systemPrompt = String(
      options.systemPrompt ||
        "你必须基于知识上下文回答，并避免编造未提供的制度细节。"
    ).trim();
    const historyMessages = Array.isArray(options.history)
      ? options.history.slice(-6)
      : [];
    const historyBlock = buildConversationHistoryBlock(historyMessages);
    const scopedContext = options.contextPrefix
      ? `${options.contextPrefix}\n\n`
      : "";

    const response = await fetch(
      `${config.base_url.replace(/\/$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.AI_API_KEY || ""}`
        },
        signal: options.signal,
        body: JSON.stringify({
          model: String(options.model || "").trim() || config.model,
          ...(options.onDelta ? { stream: true } : {}),
          temperature: Number.isFinite(Number(options.temperature))
            ? Number(options.temperature)
            : 0.2,
          messages: [
            {
              role: "system",
              content: systemPrompt
            },
            ...historyMessages
              .filter(
                (message) =>
                  message.role === "user" || message.role === "assistant"
              )
              .map((message) => ({
                role: message.role,
                content: String(message.content || "").slice(0, 1200)
              })),
            {
              role: "user",
              content:
                `${scopedContext}你是一名企业知识库专家 Agent。请严格基于给定知识回答，优先输出结论、执行建议和可追溯依据；如果知识不足，明确说明缺口。\n\n` +
                `${historyBlock ? `最近会话：\n${historyBlock}\n\n` : ""}` +
                `问题：${question}\n\n知识上下文：\n${buildContextBlock(sources)}`
            }
          ]
        })
      }
    );
    if (!response.ok) return null;
    if (
      options.onDelta &&
      response.headers.get("content-type")?.includes("text/event-stream")
    ) {
      if (!response.body) return null;
      let answer = "";
      let completed = false;
      for await (const event of readServerSentEvents(
        response.body,
        options.signal
      )) {
        if (event.data === "[DONE]") {
          completed = true;
          break;
        }
        const payload = JSON.parse(event.data);
        if (payload.error) throw new Error("模型流输出失败");
        const choice = payload.choices?.[0];
        const text = choice?.delta?.content;
        if (typeof text === "string" && text) {
          answer += text;
          emitted = true;
          options.onDelta(text);
        }
        if (choice?.finish_reason != null) completed = true;
      }
      if (!completed) throw new Error("模型流意外结束");
      return answer.trim() || null;
    }
    const result = await response.json();
    const answer = result?.choices?.[0]?.message?.content?.trim() || null;
    if (answer && options.onDelta) {
      emitted = true;
      options.onDelta(answer);
    }
    return answer;
  } catch {
    options.signal?.throwIfAborted();
    if (emitted) throw new Error("模型流中断，请重试");
    return null;
  }
}

export function buildGroundedAnswer(
  question: string,
  sources: Array<{
    title: string;
    summary: string;
    category: string;
    tags: string[];
    semantic_score?: number;
  }>,
  options: {
    agentName?: string;
    history?: Array<{ role: string }>;
    topics?: string[];
  } = {}
) {
  if (!sources.length) {
    return "当前知识库里没有命中可直接回答该问题的条目。建议先补充相关制度、SOP 或 FAQ，再通过导入或手动录入沉淀进平台。";
  }

  const agentName = String(options.agentName || "").trim();
  const historyCount = Array.isArray(options.history)
    ? options.history.filter((entry) => entry.role === "user").length
    : 0;
  const lines = [
    agentName
      ? `${agentName}基于当前知识库给出如下回答：`
      : "基于当前知识库，我建议这样理解和执行："
  ];
  if (historyCount) {
    lines.push(`我已经结合最近 ${historyCount} 轮会话上下文进行回答。`);
  }
  if (options.topics?.length) {
    lines.push(
      `当前 Agent 擅长主题：${options.topics.slice(0, 5).join("、")}。`
    );
  }
  lines.push("");
  sources.slice(0, 3).forEach((item, index) => {
    const semanticHint =
      typeof item.semantic_score === "number"
        ? `（语义相似度 ${item.semantic_score.toFixed(2)}）`
        : "";
    lines.push(`${index + 1}. ${item.title}${semanticHint}：${item.summary}`);
  });
  lines.push("", "可追溯依据：");
  sources.slice(0, 4).forEach((item) => {
    lines.push(
      `- ${item.title}（${item.category} / 标签：${item.tags.join(", ")}）`
    );
  });
  lines.push("", `问题聚焦：${question}`);
  return lines.join("\n");
}

function countTopLabels<T>(
  items: T[],
  selector: (item: T) => unknown[],
  limit = 5
) {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    const values = selector(item);
    values.forEach((value) => {
      const label = String(value || "").trim();
      if (!label) return;
      counts.set(label, (counts.get(label) || 0) + 1);
    });
  });
  return [...counts.entries()]
    .sort(
      (left, right) =>
        right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN")
    )
    .slice(0, limit)
    .map(([label]) => label);
}

export function buildAgentCoverageSummary(
  items: Array<{ category: string; tags: string[] }>,
  scopeCategory = ""
) {
  const topCategories = countTopLabels(items, (item) => [item.category], 3);
  const topTags = countTopLabels(items, (item) => item.tags, 6);
  const scopeLabel = scopeCategory || topCategories[0] || "其他部门";
  return {
    scope_label: scopeLabel,
    top_categories: topCategories,
    top_tags: topTags,
    summary: `覆盖 ${items.length} 条知识，重点关注 ${topCategories.join("、") || "其他部门"}，常见主题包括 ${topTags.join("、") || "研发规范"}。`
  };
}

export function buildAgentSystemPrompt(agent: {
  name: string;
  description: string;
  coverage_summary: string;
  citations_enabled: boolean;
}) {
  return [
    `你是 ${agent.name}。`,
    agent.description,
    `覆盖范围：${agent.coverage_summary}`,
    agent.citations_enabled
      ? `回答要求：必须基于知识库内容作答，优先给出结论、执行建议和引用依据；如果知识不足，明确指出缺口。`
      : `回答要求：必须基于知识库内容作答，优先给出结论和执行建议；如果知识不足，明确指出缺口。`,
    `禁止编造制度细节，也不要把没有出现在知识库中的信息说成确定事实。`
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildInsightCandidate(
  question: string,
  answer: string,
  sources: Array<{ title: string; tags: string[] }>,
  options: {
    extra_tags?: string[];
    title_prefix?: string;
    category?: string;
    source_type?: string;
    source_name?: string;
    owner?: string;
    review_note?: string;
  } = {}
) {
  const extraTags = Array.isArray(options.extra_tags) ? options.extra_tags : [];
  const tags = uniquePreserveOrder([
    "对话沉淀",
    "Agent",
    ...extraTags,
    ...sources.flatMap((item) => item.tags.slice(0, 2))
  ]).slice(0, 6);
  const content = `问题：${question}\n\n回答：${answer}\n\n参考条目：${sources.map((item) => item.title).join(", ") || "暂无"}`;
  const summary = buildSummary(content);
  const titlePrefix = String(options.title_prefix || "对话沉淀").trim();

  return {
    title: `${titlePrefix}：${String(question).slice(0, 18)}`,
    category: String(options.category || "对话洞察"),
    tags,
    status: "draft",
    content,
    summary,
    source_type: String(options.source_type || "insight"),
    source_name: String(options.source_name || "chat-session"),
    media_type: "text",
    attachment_url: "",
    owner: String(options.owner || ""),
    review_note: String(options.review_note || ""),
    review_status: "pending",
    quality_score: buildQualityScore(content, summary, tags)
  };
}
