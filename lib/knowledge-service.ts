// @ts-nocheck
import path from "node:path";
import { createRuleBasedKnowledgeExtractionStrategy } from "./knowledge-extraction-strategies";
import { buildKnowledgeDashboardData } from "./knowledge-dashboard";
import {
  buildAgentCoverageSummary,
  buildAgentSystemPrompt,
  buildGroundedAnswer,
  buildInsightCandidate,
  callOpenAiCompatible,
  getAiConfig
} from "./knowledge-service-agent";
import {
  OCR_IMAGE_SUFFIXES,
  extractContentFromUpload,
  extractUploadPreview
} from "./knowledge-service-import";
import {
  buildEmbedding,
  buildScopedRankedKnowledge,
  composeEmbeddingDocument
} from "./knowledge-service-search";
import {
  clone,
  presentAgentItem,
  presentKnowledgeItem,
  serializeAgentSessionRow,
  serializeExpertAgentRow as serializeAgentRow,
  serializeKnowledgeRow as serializeRow,
  serializeKnowledgeVersionRow as serializeVersionRow
} from "./knowledge-service-serializers";
import {
  MEDIA_TYPES,
  STATUS_OPTIONS,
  buildQualityScore,
  buildSummary,
  compactText,
  defaultReviewStatus,
  deriveTitle,
  extractCandidateTags,
  inferCategory,
  inferMediaType,
  normalizeKnowledgeCategory,
  normalizeReviewStatus,
  normalizeTags,
  uniquePreserveOrder
} from "./knowledge-service-text";
import {
  listAgentInsightRows,
  findAgentInsightRow
} from "./server/agent-insights-repository";
import {
  getAgentSessionRow,
  insertAgentSessionRow,
  listAgentSessionRows,
  updateAgentSessionRow
} from "./server/agent-sessions-repository";
import {
  findExpertAgentRowByNameAndCategory,
  getExpertAgentRow,
  insertExpertAgentRow,
  listExpertAgentRows,
  updateExpertAgentRow
} from "./server/expert-agents-repository";
import {
  appendKnowledgeVersionRow,
  deleteKnowledgeCascade,
  getKnowledgeRowById,
  insertKnowledgeRow,
  insertMissQuestion,
  listKnowledgeRowsOrdered,
  listAvailableKnowledgeRows,
  listKnowledgeVersionRows,
  recordUsageForKnowledgeIds,
  updateKnowledgeReviewRow,
  updateKnowledgeRow
} from "./server/knowledge-items-repository";
import { ensureKnowledgeStoreInitialized } from "./server/knowledge-bootstrap";
import { knowledgeRuntime } from "./server/knowledge-runtime";
import { getKnowledgeDbPath } from "./server/knowledge-repository";

export { buildInsightCandidate, getAiConfig } from "./knowledge-service-agent";

let knowledgeExtractionStrategy;

function nowIso() {
  return new Date().toISOString();
}

export function extractKnowledgeFields(content, fileName = "", titleHint = "") {
  if (!knowledgeExtractionStrategy) {
    knowledgeExtractionStrategy = createRuleBasedKnowledgeExtractionStrategy({
      compactText,
      deriveTitle,
      extractCandidateTags,
      inferCategory,
      buildSummary,
      inferMediaType,
      buildQualityScore
    });
  }

  return knowledgeExtractionStrategy.extract({
    content,
    fileName,
    titleHint
  });
}
async function ensureInitialized() {
  return ensureKnowledgeStoreInitialized();
}

/**
 * 将同一数据库的多步写操作按顺序执行。失败交给当前调用方处理，后续操作仍可继续。
 */
async function withWriteLock(action) {
  await ensureInitialized();
  const path = getKnowledgeDbPath();
  const queue = knowledgeRuntime.writes.get(path) ?? Promise.resolve();
  const nextRun = queue.then(() => action());
  knowledgeRuntime.writes.set(
    path,
    nextRun.catch(() => {})
  );
  return nextRun;
}

function prepareKnowledgePayload(payload, existing = {}) {
  const title = String(payload.title || existing.title || "").trim();
  const content = compactText(
    String(payload.content || existing.content || ""),
    true
  );
  if (!title) throw new Error("标题不能为空");
  if (!content) throw new Error("正文不能为空");

  const tags = normalizeTags(payload.tags ?? existing.tags ?? []);
  let summary = compactText(String(payload.summary || existing.summary || ""));
  if (!summary) summary = buildSummary(content);

  let status = String(payload.status || existing.status || "available")
    .trim()
    .toLowerCase();
  if (!STATUS_OPTIONS.has(status)) status = "available";

  const sourceType =
    String(payload.source_type || existing.source_type || "manual").trim() ||
    "manual";
  const sourceName = String(
    payload.source_name || existing.source_name || ""
  ).trim();
  const attachmentUrl = String(
    payload.attachment_url || existing.attachment_url || ""
  ).trim();
  const owner = String(payload.owner || existing.owner || "").trim();
  const reviewer = String(payload.reviewer || existing.reviewer || "").trim();
  const reviewNote = String(
    payload.review_note || existing.review_note || ""
  ).trim();
  let category = normalizeKnowledgeCategory(
    payload.category || existing.category || ""
  );
  if (!category) category = inferCategory(title, content, tags);

  let mediaType = String(payload.media_type || existing.media_type || "")
    .trim()
    .toLowerCase();
  if (!MEDIA_TYPES.has(mediaType)) {
    mediaType = inferMediaType({
      fileName: sourceName,
      content,
      attachmentUrl
    });
  }

  const createdAt = String(existing.created_at || nowIso());
  const reviewStatus = normalizeReviewStatus(
    status,
    payload.review_status || existing.review_status
  );
  const embedding = buildEmbedding(
    composeEmbeddingDocument({
      title,
      category,
      tags,
      summary,
      content
    })
  );

  return {
    title,
    category,
    tags,
    status,
    content,
    summary,
    source_type: sourceType,
    source_name: sourceName,
    media_type: mediaType,
    attachment_url: attachmentUrl,
    owner,
    reviewer,
    review_note: reviewNote,
    review_status: reviewStatus,
    created_at: createdAt,
    updated_at: nowIso(),
    last_used_at: String(existing.last_used_at || ""),
    usage_count: Number(existing.usage_count || 0),
    search_hits: Number(existing.search_hits || 0),
    chat_hits: Number(existing.chat_hits || 0),
    quality_score: buildQualityScore(content, summary, tags),
    embedding
  };
}

export async function listExpertAgents() {
  await ensureInitialized();
  const rows = await listExpertAgentRows();
  return rows.map((row) => presentAgentItem(serializeAgentRow(row)));
}

export async function getExpertAgent(id) {
  await ensureInitialized();
  const row = await getExpertAgentRow(Number(id));
  return presentAgentItem(serializeAgentRow(row || null));
}

export async function listAgentSessions(agentId = null) {
  await ensureInitialized();
  const rows = await listAgentSessionRows(
    agentId == null ? null : Number(agentId)
  );
  return rows.map((row) => clone(serializeAgentSessionRow(row)));
}

export async function listAgentInsights(agentId = null) {
  await ensureInitialized();
  const rows = await listAgentInsightRows(
    agentId == null ? null : Number(agentId)
  );
  return rows.map((row) => presentKnowledgeItem(serializeRow(row)));
}

export async function generateExpertAgent(options = {}) {
  await ensureInitialized();
  const scopeCategory = normalizeKnowledgeCategory(options.category || "");
  const aiConfig = getAiConfig();
  const availableRows = (await listAvailableKnowledgeRows()).map(serializeRow);
  const scopedRows = scopeCategory
    ? availableRows.filter((item) => item.category === scopeCategory)
    : availableRows;
  if (!scopedRows.length) {
    throw new Error("当前知识库没有可用于生成专家 Agent 的可用知识");
  }

  const coverage = buildAgentCoverageSummary(scopedRows, scopeCategory);
  const timestamp = nowIso();
  const name =
    String(options.name || "").trim() || `${coverage.scope_label}专家 Agent`;
  const description =
    String(options.description || "").trim() ||
    `${name} 已加载知识库中与 ${coverage.scope_label} 相关的资料，可直接基于知识条目完成可追溯问答。`;
  const modelName =
    String(options.model_name || options.model || "").trim() ||
    aiConfig.model ||
    "gpt-4.1-mini";
  const numericTemperature = Number(options.temperature);
  const temperature = Number.isFinite(numericTemperature)
    ? Math.min(Math.max(numericTemperature, 0), 1)
    : 0.2;
  const citationsEnabled =
    options.citations_enabled === undefined
      ? true
      : !["false", "0", "off"].includes(
          String(options.citations_enabled).trim().toLowerCase()
        );
  const autoExtractEnabled =
    options.auto_extract_enabled === undefined
      ? true
      : !["false", "0", "off"].includes(
          String(options.auto_extract_enabled).trim().toLowerCase()
        );
  const baseRecord = {
    id: options.id ? Number(options.id) : null,
    name,
    description,
    model_name: modelName,
    temperature,
    scope_category: scopeCategory,
    scope_tags: coverage.top_tags,
    source_ids: scopedRows.map((item) => Number(item.id)),
    source_count: scopedRows.length,
    key_topics: uniquePreserveOrder([
      ...coverage.top_categories,
      ...coverage.top_tags
    ]).slice(0, 8),
    coverage_summary: coverage.summary,
    citations_enabled: citationsEnabled,
    auto_extract_enabled: autoExtractEnabled,
    created_at: timestamp,
    updated_at: timestamp
  };
  const systemPrompt =
    String(options.system_prompt || "").trim() ||
    buildAgentSystemPrompt(baseRecord);

  return withWriteLock(async () => {
    const existing = baseRecord.id
      ? serializeAgentRow(await getExpertAgentRow(Number(baseRecord.id)))
      : serializeAgentRow(
          await findExpertAgentRowByNameAndCategory(name, scopeCategory)
        );

    const record = existing
      ? await updateExpertAgentRow(Number(existing.id), {
          description,
          system_prompt: systemPrompt,
          model_name: baseRecord.model_name,
          temperature: baseRecord.temperature,
          scope_category: scopeCategory,
          scope_tags: baseRecord.scope_tags,
          source_ids: baseRecord.source_ids,
          source_count: baseRecord.source_count,
          key_topics: baseRecord.key_topics,
          coverage_summary: baseRecord.coverage_summary,
          citations_enabled: baseRecord.citations_enabled,
          auto_extract_enabled: baseRecord.auto_extract_enabled,
          updated_at: timestamp
        })
      : await insertExpertAgentRow({
          name,
          description,
          system_prompt: systemPrompt,
          model_name: baseRecord.model_name,
          temperature: baseRecord.temperature,
          scope_category: scopeCategory,
          scope_tags: baseRecord.scope_tags,
          source_ids: baseRecord.source_ids,
          source_count: baseRecord.source_count,
          key_topics: baseRecord.key_topics,
          coverage_summary: baseRecord.coverage_summary,
          citations_enabled: baseRecord.citations_enabled,
          auto_extract_enabled: baseRecord.auto_extract_enabled,
          created_at: timestamp,
          updated_at: timestamp
        });

    return presentAgentItem(serializeAgentRow(record || null));
  });
}

export async function listKnowledge(filters = {}) {
  await ensureInitialized();
  const rows = await listKnowledgeRowsOrdered();
  const items = rows.map(serializeRow);

  const query = String(filters.query || "");
  const status = String(filters.status || "")
    .trim()
    .toLowerCase();
  const category = String(filters.category || "").trim();
  const tag = String(filters.tag || "")
    .trim()
    .toLowerCase();
  const onlyAvailable = Boolean(filters.onlyAvailable);
  const filtered = buildScopedRankedKnowledge(items, query)
    .filter((item) => {
      if (onlyAvailable && item.status !== "available") return false;
      if (status && item.status !== status) return false;
      if (category && item.category !== category) return false;
      if (
        tag &&
        !item.tags.some((candidate) => candidate.toLowerCase() === tag)
      )
        return false;
      return true;
    })
    .sort((left, right) => right.match_score - left.match_score);

  return filtered.map(presentKnowledgeItem);
}

export async function getKnowledgeItem(id) {
  await ensureInitialized();
  const row = await getKnowledgeRowById(Number(id));
  return presentKnowledgeItem(serializeRow(row || null));
}

export async function listKnowledgeVersions(id) {
  await ensureInitialized();
  const rows = await listKnowledgeVersionRows(Number(id));
  return rows.map((row) => clone(serializeVersionRow(row)));
}

export async function createKnowledge(payload) {
  return withWriteLock(async () => {
    const prepared = prepareKnowledgePayload(payload);
    const created = serializeRow(await insertKnowledgeRow(prepared));
    if (created) {
      await appendKnowledgeVersionRow(
        created,
        "create",
        String(created.updated_at)
      );
    }
    return presentKnowledgeItem(created);
  });
}

export async function updateKnowledge(id, payload) {
  return withWriteLock(async () => {
    const existing = serializeRow(await getKnowledgeRowById(Number(id)));
    if (!existing) {
      throw new Error("知识条目不存在");
    }

    const prepared = prepareKnowledgePayload(payload, existing);
    const updated = serializeRow(
      await updateKnowledgeRow(Number(id), prepared)
    );
    if (updated) {
      await appendKnowledgeVersionRow(
        updated,
        "update",
        String(updated.updated_at)
      );
    }
    return presentKnowledgeItem(updated);
  });
}

export async function deleteKnowledgeItem(id) {
  await withWriteLock(async () => {
    await deleteKnowledgeCascade(Number(id));
  });

  return { ok: true };
}

export async function reviewKnowledge(id, payload = {}) {
  return withWriteLock(async () => {
    const existing = serializeRow(await getKnowledgeRowById(Number(id)));
    if (!existing) {
      throw new Error("知识条目不存在");
    }

    const decision = String(payload.decision || "")
      .trim()
      .toLowerCase();
    const reviewer = String(payload.reviewer || existing.reviewer || "").trim();
    const reviewNote = String(payload.review_note || "").trim();
    const owner = String(payload.owner || existing.owner || "").trim();
    const timestamp = nowIso();

    let nextStatus = existing.status;
    let nextReviewStatus =
      existing.review_status || defaultReviewStatus(existing.status);
    let actionType = "review";

    if (decision === "submit") {
      nextStatus = "draft";
      nextReviewStatus = "pending";
      actionType = "submit_review";
    } else if (decision === "approve") {
      nextStatus = "available";
      nextReviewStatus = "approved";
      actionType = "approve";
    } else if (decision === "reject") {
      nextStatus = "draft";
      nextReviewStatus = "rejected";
      actionType = "reject";
    } else {
      throw new Error("审核动作不合法");
    }

    const updated = serializeRow(
      await updateKnowledgeReviewRow(Number(id), {
        status: nextStatus,
        owner,
        reviewer,
        review_note: reviewNote || existing.review_note || "",
        review_status: nextReviewStatus,
        updated_at: timestamp
      })
    );
    if (updated) {
      await appendKnowledgeVersionRow(updated, actionType, timestamp);
    }
    return presentKnowledgeItem(updated);
  });
}

export async function recordUsage(ids, eventType, query = "") {
  const uniqueIds = [...new Set(ids.map((id) => Number(id)).filter(Boolean))];
  if (!uniqueIds.length) return;

  await withWriteLock(async () => {
    const timestamp = nowIso();
    await recordUsageForKnowledgeIds(uniqueIds, eventType, query, timestamp);
  });
}

export async function trackKnowledgeUsage(id, eventType, query = "") {
  await recordUsage([Number(id)], eventType, query);
  return getKnowledgeItem(id);
}

async function recordMissQuestion(query) {
  const normalized = String(query || "").trim();
  if (!normalized) return;

  await withWriteLock(async () => {
    await insertMissQuestion(normalized, nowIso());
  });
}

async function getAgentKnowledgeScope(agent) {
  const availableRows = (await listAvailableKnowledgeRows()).map(serializeRow);

  let scopedRows = availableRows;
  if (agent.scope_category) {
    scopedRows = scopedRows.filter(
      (item) => item.category === agent.scope_category
    );
  }
  if (agent.source_ids?.length) {
    const allowed = new Set(agent.source_ids.map((id) => Number(id)));
    scopedRows = scopedRows.filter((item) => allowed.has(Number(item.id)));
  }
  return scopedRows;
}

async function saveAgentSession(
  agentId,
  sessionId,
  question,
  answer,
  sources,
  insightId = null
) {
  return withWriteLock(async () => {
    const timestamp = nowIso();
    let existing = null;

    if (sessionId) {
      existing = serializeAgentSessionRow(
        await getAgentSessionRow(Number(sessionId))
      );
    }

    const messages = [
      ...(existing?.messages || []),
      { role: "user", content: question, created_at: timestamp },
      { role: "assistant", content: answer, created_at: timestamp }
    ].slice(-12);
    const lastSources = sources.slice(0, 4).map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      summary: item.summary,
      tags: item.tags
    }));
    const title = existing?.title || `会话：${String(question).slice(0, 20)}`;

    const row = existing
      ? await updateAgentSessionRow(Number(existing.id), {
          messages,
          last_sources: lastSources,
          auto_insight_id: insightId
            ? Number(insightId)
            : existing.auto_insight_id
              ? Number(existing.auto_insight_id)
              : null,
          question_count: Number(existing.question_count || 0) + 1,
          updated_at: timestamp
        })
      : await insertAgentSessionRow({
          agent_id: Number(agentId),
          title,
          messages,
          last_sources: lastSources,
          auto_insight_id: insightId ? Number(insightId) : null,
          question_count: 1,
          created_at: timestamp,
          updated_at: timestamp
        });

    return clone(serializeAgentSessionRow(row || null));
  });
}

async function autoPersistAgentInsight(
  agent,
  sessionId,
  question,
  answer,
  sources
) {
  const candidate = buildInsightCandidate(question, answer, sources, {
    title_prefix: `${agent.name}沉淀`,
    source_name: `agent:${Number(agent.id)}`,
    owner: agent.name,
    review_note: `自动从 ${agent.name} 的会话 #${sessionId || "new"} 提炼，待人工确认。`,
    extra_tags: agent.key_topics || []
  });

  const existing = serializeRow(
    await findAgentInsightRow(Number(agent.id), candidate.title)
  );

  if (existing) {
    return updateKnowledge(existing.id, {
      ...existing,
      ...candidate,
      status: "draft",
      review_status: "pending",
      source_type: "insight"
    });
  }

  return createKnowledge({
    ...candidate,
    status: "draft",
    review_status: "pending",
    source_type: "insight"
  });
}

async function answerWithExpertAgent(question, options = {}) {
  const agent = await getExpertAgent(options.agent_id || options.agentId);
  if (!agent) {
    throw new Error("专家 Agent 不存在，请先生成 Agent");
  }

  const scopedRows = await getAgentKnowledgeScope(agent);
  const ranked = buildScopedRankedKnowledge(scopedRows, question);
  const sources = ranked.slice(0, 4).map(presentKnowledgeItem);
  const previousSession =
    options.session_id || options.sessionId
      ? await listAgentSessions(agent.id).then(
          (items) =>
            items.find(
              (item) =>
                Number(item.id) ===
                Number(options.session_id || options.sessionId)
            ) || null
        )
      : null;
  const history = previousSession?.messages || [];
  const llmAnswer = await callOpenAiCompatible(question, sources, {
    systemPrompt: agent.system_prompt,
    history,
    contextPrefix: `当前专家 Agent：${agent.name}\n覆盖摘要：${agent.coverage_summary}`,
    model: agent.model_name,
    temperature: agent.temperature,
    onDelta: options.onDelta,
    signal: options.signal
  });
  const answer =
    llmAnswer ||
    buildGroundedAnswer(question, sources, {
      agentName: agent.name,
      history,
      topics: agent.key_topics
    });
  const exposedSources = agent.citations_enabled ? sources : [];
  options.signal?.throwIfAborted();
  if (!llmAnswer) options.onDelta?.(answer);

  if (!sources.length) {
    await recordMissQuestion(question);
  }

  await recordUsage(
    sources.map((item) => Number(item.id)),
    "chat",
    question
  );

  let insightItem = null;
  if (agent.auto_extract_enabled) {
    insightItem = await autoPersistAgentInsight(
      agent,
      options.session_id || options.sessionId,
      question,
      answer,
      sources
    );
  }
  const session = await saveAgentSession(
    agent.id,
    options.session_id || options.sessionId,
    question,
    answer,
    exposedSources,
    insightItem?.id
  );

  return {
    question,
    answer,
    mode: `${getAiConfig().mode}+expert-agent`,
    sources: exposedSources,
    agent,
    session_id: session.id,
    session,
    insight_candidate:
      insightItem ||
      buildInsightCandidate(question, answer, sources, {
        title_prefix: `${agent.name}沉淀`,
        source_name: `agent:${Number(agent.id)}`
      }),
    insight_saved: Boolean(insightItem),
    insight_item: insightItem
  };
}

export async function answerQuestion(question, options = {}) {
  await ensureInitialized();
  options.signal?.throwIfAborted();
  const query = String(question || "").trim();
  if (!query) throw new Error("问题不能为空");

  if (options.agent_id || options.agentId) {
    return answerWithExpertAgent(query, options);
  }

  const ranked = await listKnowledge({ query, onlyAvailable: true });
  const sources = ranked.slice(0, 4);
  const llmAnswer = await callOpenAiCompatible(query, sources, {
    onDelta: options.onDelta,
    signal: options.signal
  });
  const answer = llmAnswer || buildGroundedAnswer(query, sources);
  options.signal?.throwIfAborted();
  if (!llmAnswer) options.onDelta?.(answer);

  if (!sources.length) {
    await recordMissQuestion(query);
  }

  await recordUsage(
    sources.map((item) => Number(item.id)),
    "chat",
    query
  );

  return {
    question: query,
    answer,
    mode: getAiConfig().mode,
    sources,
    insight_candidate: buildInsightCandidate(query, answer, sources)
  };
}

export async function buildDashboardData() {
  await ensureInitialized();
  return buildKnowledgeDashboardData();
}

export async function importKnowledgePreview(fileName, encodedContent) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();

  if (suffix === ".pdf" || OCR_IMAGE_SUFFIXES.has(suffix)) {
    const extracted = await extractUploadPreview(fileName, encodedContent);
    const preview = extractKnowledgeFields(extracted.text, fileName);
    const extraTags = [];
    if (suffix === ".pdf") extraTags.push("PDF");
    if (OCR_IMAGE_SUFFIXES.has(suffix)) extraTags.push("图片", "OCR");

    return {
      ...preview,
      tags: uniquePreserveOrder([...extraTags, ...preview.tags]).slice(0, 8),
      ingest_meta: {
        extraction_strategy: extracted.strategy,
        ocr_used: extracted.ocr_used,
        page_count: extracted.page_count,
        empty_text: Boolean(extracted.empty_text)
      }
    };
  }

  const content = await extractContentFromUpload(fileName, encodedContent);
  return extractKnowledgeFields(content, fileName);
}
