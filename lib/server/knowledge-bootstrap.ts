// @ts-nocheck
import { access, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
  buildEmbedding,
  composeEmbeddingDocument
} from "../knowledge-service-search";
import { serializeKnowledgeRow } from "../knowledge-service-serializers";
import {
  LEGACY_CATEGORY_MAPPINGS,
  buildQualityScore,
  buildSummary,
  defaultReviewStatus,
  inferMediaType,
  normalizeKnowledgeCategory,
  normalizeTags
} from "../knowledge-service-text";
import {
  getKnowledgeDbPath,
  repositoryExecute,
  repositoryQueryRows,
  sqlLiteral
} from "./knowledge-repository";
import { knowledgeRuntime } from "./knowledge-runtime";

const DATA_DIR = path.join(process.cwd(), "data");
const LEGACY_JSON_PATH = path.join(DATA_DIR, "knowledge-store.json");

function nowIso() {
  return new Date().toISOString();
}

async function exists(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function execSqlRaw<T = Record<string, unknown>>(
  sql: string,
  { json = false }: { json?: boolean } = {}
) {
  if (json) {
    return repositoryQueryRows<T>(sql);
  }
  await repositoryExecute(sql);
  return "";
}

function buildVersionInsertStatement(
  item: Record<string, unknown>,
  actionType: string,
  snapshotAt = nowIso()
) {
  return `
    INSERT INTO knowledge_versions (
      knowledge_id, action_type, title, category, tags, status, content, summary,
      source_type, source_name, media_type, attachment_url, owner, reviewer,
      review_note, review_status, created_at, snapshot_at
    ) VALUES (
      ${Number(item.id)},
      ${sqlLiteral(actionType)},
      ${sqlLiteral(item.title)},
      ${sqlLiteral(item.category)},
      ${sqlLiteral(JSON.stringify(item.tags))},
      ${sqlLiteral(item.status)},
      ${sqlLiteral(item.content)},
      ${sqlLiteral(item.summary)},
      ${sqlLiteral(item.source_type)},
      ${sqlLiteral(item.source_name)},
      ${sqlLiteral(item.media_type)},
      ${sqlLiteral(item.attachment_url)},
      ${sqlLiteral(item.owner || "")},
      ${sqlLiteral(item.reviewer || "")},
      ${sqlLiteral(item.review_note || "")},
      ${sqlLiteral(item.review_status || defaultReviewStatus(item.status))},
      ${sqlLiteral(item.created_at)},
      ${sqlLiteral(snapshotAt)}
    );
  `;
}

function seedKnowledgeItems() {
  const timestamp = nowIso();
  const seeds = [
    {
      title: "企业知识库条目治理规范",
      category: "产品部门",
      tags: ["知识库", "知识治理", "标签", "检索"],
      status: "available",
      content:
        "知识条目应围绕稳定复用的信息资产建立，优先沉淀 SOP、FAQ、制度说明与项目复盘。每条知识至少包含标题、摘要、正文、标签、状态和责任边界。检索层应同时支持关键词、标签筛选与可追溯引用，避免知识只存不活。",
      summary:
        "围绕可复用的信息资产沉淀知识条目，要求具备摘要、标签、状态与可追溯引用能力。",
      source_type: "manual",
      source_name: "seed",
      media_type: "text",
      attachment_url: "",
      owner: "CIS 知识运营",
      reviewer: "系统预置",
      review_note: "初始化样例数据",
      review_status: "approved",
      created_at: timestamp,
      updated_at: timestamp,
      last_used_at: "",
      usage_count: 0,
      search_hits: 0,
      chat_hits: 0
    },
    {
      title: "专家 Agent 回答链路设计",
      category: "研发部门",
      tags: ["Agent", "RAG", "Prompt", "API"],
      status: "available",
      content:
        "专家 Agent 的基础链路包括问题改写、知识检索、证据整理、答案生成与引用回传。当外部 LLM 不可用时，系统仍需基于检索结果输出结构化回答，保证演示可用。回答内容应尽量展示来源条目，降低幻觉风险。",
      summary:
        "回答链路由检索、证据整理、生成与引用组成，并要求在无外部模型时仍可稳定工作。",
      source_type: "manual",
      source_name: "seed",
      media_type: "text",
      attachment_url: "",
      owner: "CIS 知识运营",
      reviewer: "系统预置",
      review_note: "初始化样例数据",
      review_status: "approved",
      created_at: timestamp,
      updated_at: timestamp,
      last_used_at: "",
      usage_count: 0,
      search_hits: 0,
      chat_hits: 0
    },
    {
      title: "审批与制度文档导入 SOP",
      category: "运营部门",
      tags: ["文档导入", "审批", "SOP", "流程"],
      status: "available",
      content:
        "文档导入时应先抽取正文，再自动生成标题、摘要、标签与类别建议。导入后的知识条目默认为可用状态，但高风险内容需要人工校验。当内容存在版本差异时，建议保留历史条目并通过标签区分。",
      summary:
        "文档导入流程需要自动抽取结构化元数据，并为高风险内容保留人工校验环节。",
      source_type: "document",
      source_name: "seed",
      media_type: "text",
      attachment_url: "",
      owner: "CIS 知识运营",
      reviewer: "系统预置",
      review_note: "初始化样例数据",
      review_status: "approved",
      created_at: timestamp,
      updated_at: timestamp,
      last_used_at: "",
      usage_count: 0,
      search_hits: 0,
      chat_hits: 0
    },
    {
      title: "安全与合规知识启用规则",
      category: "法务合规部",
      tags: ["合规", "安全", "隐私", "审计"],
      status: "available",
      content:
        "涉及隐私、安全或财务制度的知识条目上线前需经过责任人复核。对外部 Agent 开放时应返回摘要与引用，不直接暴露敏感原文。知识使用记录需要可追踪，用于后续热度分析和审计复盘。",
      summary:
        "敏感知识上线前需复核，并在消费侧保留引用与使用日志，满足审计需要。",
      source_type: "manual",
      source_name: "seed",
      media_type: "text",
      attachment_url: "",
      owner: "CIS 知识运营",
      reviewer: "系统预置",
      review_note: "初始化样例数据",
      review_status: "approved",
      created_at: timestamp,
      updated_at: timestamp,
      last_used_at: "",
      usage_count: 0,
      search_hits: 0,
      chat_hits: 0
    },
    {
      title: "多模态知识录入样例：职场巡检说明",
      category: "测试部门",
      tags: ["多模态", "图片", "表格", "巡检"],
      status: "draft",
      content:
        "该类知识可录入图片链接、表格说明和结论摘要。例如：会议室巡检结果图配套说明中，需要同时记录设备状态、问题定位和整改建议。在当前 Demo 中，多模态资料以图片链接和文字说明方式管理。",
      summary:
        "多模态知识以图片链接、表格说明与摘要组合管理，适合巡检与场景说明类内容。",
      source_type: "manual",
      source_name: "seed",
      media_type: "mixed",
      attachment_url: "https://example.com/inspection.png",
      owner: "CIS 知识运营",
      reviewer: "",
      review_note: "待补充更完整素材",
      review_status: "pending",
      created_at: timestamp,
      updated_at: timestamp,
      last_used_at: "",
      usage_count: 0,
      search_hits: 0,
      chat_hits: 0
    }
  ];

  return seeds.map((item) => {
    const qualityScore = buildQualityScore(
      item.content,
      item.summary,
      item.tags
    );
    const embedding = buildEmbedding(composeEmbeddingDocument(item));
    return {
      ...item,
      quality_score: qualityScore,
      embedding
    };
  });
}

async function seedDatabaseFromItems(items: Record<string, unknown>[]) {
  const statements = items.map((item) => {
    const record = {
      ...item,
      embedding:
        item.embedding || buildEmbedding(composeEmbeddingDocument(item))
    };
    return `
      INSERT INTO knowledge (
        title, category, tags, status, content, summary, source_type, source_name,
        media_type, attachment_url, owner, reviewer, review_note, review_status, created_at, updated_at, last_used_at,
        usage_count, search_hits, chat_hits, quality_score, embedding
      ) VALUES (
        ${sqlLiteral(record.title)},
        ${sqlLiteral(record.category)},
        ${sqlLiteral(JSON.stringify(record.tags, null, 0))},
        ${sqlLiteral(record.status)},
        ${sqlLiteral(record.content)},
        ${sqlLiteral(record.summary)},
        ${sqlLiteral(record.source_type)},
        ${sqlLiteral(record.source_name)},
        ${sqlLiteral(record.media_type)},
        ${sqlLiteral(record.attachment_url)},
        ${sqlLiteral(record.owner || "")},
        ${sqlLiteral(record.reviewer || "")},
        ${sqlLiteral(record.review_note || "")},
        ${sqlLiteral(
          record.review_status || defaultReviewStatus(record.status)
        )},
        ${sqlLiteral(record.created_at)},
        ${sqlLiteral(record.updated_at)},
        ${sqlLiteral(record.last_used_at)},
        ${Number(record.usage_count || 0)},
        ${Number(record.search_hits || 0)},
        ${Number(record.chat_hits || 0)},
        ${Number(record.quality_score || 0)},
        ${sqlLiteral(JSON.stringify(record.embedding))}
      );
    `;
  });

  if (statements.length) {
    await execSqlRaw(statements.join("\n"));
  }
}

async function initializeKnowledgeStore() {
  await mkdir(path.dirname(getKnowledgeDbPath()), { recursive: true });
  await execSqlRaw(`
    CREATE TABLE IF NOT EXISTS knowledge (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'available',
      content TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_name TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'text',
      attachment_url TEXT NOT NULL DEFAULT '',
      owner TEXT NOT NULL DEFAULT '',
      reviewer TEXT NOT NULL DEFAULT '',
      review_note TEXT NOT NULL DEFAULT '',
      review_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL DEFAULT '',
      usage_count INTEGER NOT NULL DEFAULT 0,
      search_hits INTEGER NOT NULL DEFAULT 0,
      chat_hits INTEGER NOT NULL DEFAULT 0,
      quality_score REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      knowledge_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      query TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      knowledge_id INTEGER NOT NULL,
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'available',
      content TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_name TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'text',
      attachment_url TEXT NOT NULL DEFAULT '',
      owner TEXT NOT NULL DEFAULT '',
      reviewer TEXT NOT NULL DEFAULT '',
      review_note TEXT NOT NULL DEFAULT '',
      review_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      snapshot_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expert_agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      system_prompt TEXT NOT NULL DEFAULT '',
      model_name TEXT NOT NULL DEFAULT '',
      temperature REAL NOT NULL DEFAULT 0.2,
      scope_category TEXT NOT NULL DEFAULT '',
      scope_tags TEXT NOT NULL DEFAULT '[]',
      source_ids TEXT NOT NULL DEFAULT '[]',
      source_count INTEGER NOT NULL DEFAULT 0,
      key_topics TEXT NOT NULL DEFAULT '[]',
      coverage_summary TEXT NOT NULL DEFAULT '',
      citations_enabled INTEGER NOT NULL DEFAULT 1,
      auto_extract_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_id INTEGER NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      messages TEXT NOT NULL DEFAULT '[]',
      last_sources TEXT NOT NULL DEFAULT '[]',
      auto_insight_id INTEGER,
      question_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const columns = await execSqlRaw<{ name: string }>(
    "PRAGMA table_info(knowledge);",
    { json: true }
  );
  if (!columns.some((column) => column.name === "embedding")) {
    await execSqlRaw(
      "ALTER TABLE knowledge ADD COLUMN embedding TEXT NOT NULL DEFAULT '[]';"
    );
  }
  if (!columns.some((column) => column.name === "owner")) {
    await execSqlRaw(
      "ALTER TABLE knowledge ADD COLUMN owner TEXT NOT NULL DEFAULT '';"
    );
  }
  if (!columns.some((column) => column.name === "reviewer")) {
    await execSqlRaw(
      "ALTER TABLE knowledge ADD COLUMN reviewer TEXT NOT NULL DEFAULT '';"
    );
  }
  if (!columns.some((column) => column.name === "review_note")) {
    await execSqlRaw(
      "ALTER TABLE knowledge ADD COLUMN review_note TEXT NOT NULL DEFAULT '';"
    );
  }
  if (!columns.some((column) => column.name === "review_status")) {
    await execSqlRaw(
      "ALTER TABLE knowledge ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending';"
    );
  }

  const agentColumns = await execSqlRaw<{ name: string }>(
    "PRAGMA table_info(expert_agents);",
    { json: true }
  );
  if (!agentColumns.some((column) => column.name === "model_name")) {
    await execSqlRaw(
      "ALTER TABLE expert_agents ADD COLUMN model_name TEXT NOT NULL DEFAULT '';"
    );
  }
  if (!agentColumns.some((column) => column.name === "temperature")) {
    await execSqlRaw(
      "ALTER TABLE expert_agents ADD COLUMN temperature REAL NOT NULL DEFAULT 0.2;"
    );
  }
  if (!agentColumns.some((column) => column.name === "citations_enabled")) {
    await execSqlRaw(
      "ALTER TABLE expert_agents ADD COLUMN citations_enabled INTEGER NOT NULL DEFAULT 1;"
    );
  }

  const countRows = await execSqlRaw<{ count: number }>(
    "SELECT COUNT(*) AS count FROM knowledge;",
    { json: true }
  );
  const count = Number(countRows[0]?.count || 0);

  if (count === 0) {
    let seededItems = null;

    if (await exists(LEGACY_JSON_PATH)) {
      try {
        const legacyContent = JSON.parse(
          await readFile(LEGACY_JSON_PATH, "utf8")
        );
        const legacyKnowledge = Array.isArray(legacyContent?.knowledge)
          ? legacyContent.knowledge
          : [];
        if (legacyKnowledge.length) {
          seededItems = legacyKnowledge.map((item) => ({
            title: item.title,
            category: normalizeKnowledgeCategory(item.category),
            tags: normalizeTags(item.tags),
            status: item.status || "available",
            content: item.content,
            summary: item.summary || buildSummary(item.content),
            source_type: item.source_type || "manual",
            source_name: item.source_name || "",
            media_type:
              item.media_type ||
              inferMediaType({
                fileName: item.source_name,
                content: item.content,
                attachmentUrl: item.attachment_url
              }),
            attachment_url: item.attachment_url || "",
            owner: item.owner || "",
            reviewer: item.reviewer || "",
            review_note: item.review_note || "",
            review_status:
              item.review_status || defaultReviewStatus(item.status || "draft"),
            created_at: item.created_at || nowIso(),
            updated_at: item.updated_at || nowIso(),
            last_used_at: item.last_used_at || "",
            usage_count: Number(item.usage_count || 0),
            search_hits: Number(item.search_hits || 0),
            chat_hits: Number(item.chat_hits || 0),
            quality_score: Number(
              item.quality_score ||
                buildQualityScore(
                  item.content,
                  item.summary || "",
                  normalizeTags(item.tags)
                )
            ),
            embedding: item.embedding?.length
              ? item.embedding
              : buildEmbedding(
                  composeEmbeddingDocument({
                    ...item,
                    tags: normalizeTags(item.tags)
                  })
                )
          }));
        }
      } catch {
        seededItems = null;
      }
    }

    await seedDatabaseFromItems(seededItems || seedKnowledgeItems());
  }

  const rowsToBackfill = await execSqlRaw(
    "SELECT id, title, category, tags, summary, content, embedding FROM knowledge WHERE embedding IS NULL OR embedding = '' OR embedding = '[]';",
    { json: true }
  );
  if (rowsToBackfill.length) {
    const statements = rowsToBackfill.map((row) => {
      const item = serializeKnowledgeRow(row);
      const embedding = buildEmbedding(composeEmbeddingDocument(item));
      return `UPDATE knowledge SET embedding = ${sqlLiteral(JSON.stringify(embedding))} WHERE id = ${Number(item.id)};`;
    });
    await execSqlRaw(statements.join("\n"));
  }

  const reviewRowsToBackfill = await execSqlRaw<{
    id: number;
    status: string;
  }>(
    "SELECT id, status, review_status FROM knowledge WHERE review_status IS NULL OR review_status = '';",
    { json: true }
  );
  if (reviewRowsToBackfill.length) {
    const statements = reviewRowsToBackfill.map(
      (row) =>
        `UPDATE knowledge SET review_status = ${sqlLiteral(defaultReviewStatus(row.status))} WHERE id = ${Number(row.id)};`
    );
    await execSqlRaw(statements.join("\n"));
  }

  await execSqlRaw(`
    UPDATE knowledge
    SET review_status = 'approved'
    WHERE status = 'available' AND review_status <> 'approved';

    UPDATE knowledge
    SET review_status = 'rejected'
    WHERE status = 'unavailable' AND review_status <> 'rejected';

    UPDATE knowledge
    SET review_status = 'pending'
    WHERE status = 'draft' AND review_status = 'approved';

    UPDATE knowledge_versions
    SET review_status = 'approved'
    WHERE status = 'available' AND review_status <> 'approved';

    UPDATE knowledge_versions
    SET review_status = 'rejected'
    WHERE status = 'unavailable' AND review_status <> 'rejected';

    UPDATE knowledge_versions
    SET review_status = 'pending'
    WHERE status = 'draft' AND review_status = 'approved';
  `);

  const categoryMigrationStatements = [...LEGACY_CATEGORY_MAPPINGS.entries()]
    .flatMap(([legacyCategory, nextCategory]) => [
      `UPDATE knowledge SET category = ${sqlLiteral(nextCategory)} WHERE category = ${sqlLiteral(legacyCategory)};`,
      `UPDATE knowledge_versions SET category = ${sqlLiteral(nextCategory)} WHERE category = ${sqlLiteral(legacyCategory)};`,
      `UPDATE expert_agents SET scope_category = ${sqlLiteral(nextCategory)} WHERE scope_category = ${sqlLiteral(legacyCategory)};`
    ])
    .join("\n");
  await execSqlRaw(categoryMigrationStatements);

  const versionCountRows = await execSqlRaw<{ count: number }>(
    "SELECT COUNT(*) AS count FROM knowledge_versions;",
    { json: true }
  );
  const versionCount = Number(versionCountRows[0]?.count || 0);
  if (versionCount === 0) {
    const knowledgeRows = (
      await execSqlRaw("SELECT * FROM knowledge ORDER BY id ASC;", {
        json: true
      })
    ).map(serializeKnowledgeRow);
    if (knowledgeRows.length) {
      const statements = knowledgeRows.map((row) =>
        buildVersionInsertStatement(
          row,
          "seed",
          String(row.updated_at || nowIso())
        )
      );
      await execSqlRaw(statements.join("\n"));
    }
  }
}

/** 同一路径的首次访问共用初始化任务。任务失败后，下一次访问可重试。 */
export async function ensureKnowledgeStoreInitialized() {
  const path = getKnowledgeDbPath();
  const existing = knowledgeRuntime.initializations.get(path);
  if (existing) return existing;

  const initialization = initializeKnowledgeStore().catch((error) => {
    knowledgeRuntime.initializations.delete(path);
    throw error;
  });
  knowledgeRuntime.initializations.set(path, initialization);
  return initialization;
}
