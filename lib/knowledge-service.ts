// @ts-nocheck
import { Buffer } from "node:buffer";
import { execFile as execFileCallback } from "node:child_process";
import { access, copyFile, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import JSZip from "jszip";
import { PDFParse } from "pdf-parse";
import { createWorker } from "tesseract.js";

const execFile = promisify(execFileCallback);

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH =
  process.env.AI_KB_DB_PATH || path.join(DATA_DIR, "knowledge.db");
const LEGACY_JSON_PATH = path.join(DATA_DIR, "knowledge-store.json");
const TESSDATA_VERSION = "4.0.0_best_int";
const LOCAL_TESSDATA_DIR = path.join(DATA_DIR, "tessdata", TESSDATA_VERSION);
const TESSDATA_SOURCES = [
  {
    fileName: "eng.traineddata.gz",
    sourcePath: path.join(
      process.cwd(),
      "node_modules",
      "@tesseract.js-data",
      "eng",
      TESSDATA_VERSION,
      "eng.traineddata.gz"
    )
  },
  {
    fileName: "chi_sim.traineddata.gz",
    sourcePath: path.join(
      process.cwd(),
      "node_modules",
      "@tesseract.js-data",
      "chi_sim",
      TESSDATA_VERSION,
      "chi_sim.traineddata.gz"
    )
  }
];

const STATUS_OPTIONS = new Set(["available", "unavailable", "draft"]);
const REVIEW_STATUS_OPTIONS = new Set([
  "pending",
  "approved",
  "rejected",
  "none"
]);
const MEDIA_TYPES = new Set(["text", "image", "table", "mixed"]);
const IMAGE_SUFFIXES = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".heic"
]);
const OCR_IMAGE_SUFFIXES = new Set([".png", ".jpg", ".jpeg", ".webp", ".heic"]);

const TAG_KEYWORDS = [
  "AI",
  "Agent",
  "Prompt",
  "RAG",
  "API",
  "知识库",
  "知识管理",
  "知识治理",
  "文档导入",
  "自动提炼",
  "工作流",
  "标签",
  "检索",
  "语义搜索",
  "审批",
  "采购",
  "人事",
  "财务",
  "法务",
  "安全",
  "隐私",
  "合规",
  "SOP",
  "FAQ",
  "多模态",
  "表格",
  "图片"
];

const CHINESE_STOP_PHRASES = new Set([
  "我们",
  "他们",
  "这个",
  "那个",
  "可以",
  "需要",
  "支持",
  "通过",
  "以及",
  "为了",
  "一个",
  "一种",
  "内容",
  "方式",
  "能力",
  "平台",
  "用户",
  "企业",
  "基础",
  "要求",
  "项目",
  "方案"
]);

const ENGLISH_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "have",
  "will",
  "are",
  "not",
  "can",
  "use",
  "used"
]);

const CATEGORY_RULES = [
  ["安全合规", ["合规", "隐私", "安全", "audit", "compliance"]],
  ["AI 应用", ["agent", "prompt", "rag", "llm", "api", "知识消费"]],
  ["业务流程", ["审批", "采购", "财务", "人事", "制度", "sop", "流程"]],
  ["知识治理", ["知识库", "知识管理", "标签", "分类", "检索", "治理"]],
  ["多模态资料", ["图片", "表格", "多模态", "图像", "巡检"]]
];

const EMBEDDING_DIMENSION = 96;

let initPromise;
let writeQueue = Promise.resolve();
let ocrWorkerPromise;

function nowIso() {
  return new Date().toISOString();
}

function uniquePreserveOrder(values) {
  const result = [];
  const seen = new Set();

  for (const value of values) {
    const item = String(value || "").trim();
    if (!item) continue;
    const marker = item.toLowerCase();
    if (seen.has(marker)) continue;
    seen.add(marker);
    result.push(item);
  }

  return result;
}

function compactText(text, keepLines = false) {
  const normalized = String(text || "")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n");
  if (keepLines) {
    return normalized
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  }
  return normalized.replace(/\s+/g, " ").trim();
}

function splitSentences(text) {
  const normalized = compactText(text);
  if (!normalized) return [];
  return normalized
    .split(/(?<=[。！？!?；;.!])\s+|\n+/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

function buildSummary(text, maxSentences = 3, maxChars = 220) {
  const sentences = splitSentences(text);
  if (!sentences.length) return "";
  const summary = sentences.slice(0, maxSentences).join(" ").trim();
  if (summary.length <= maxChars) return summary;
  return `${summary.slice(0, maxChars - 1).trimEnd()}…`;
}

function normalizeTags(rawTags) {
  if (rawTags == null) return [];
  if (Array.isArray(rawTags)) return uniquePreserveOrder(rawTags);
  return uniquePreserveOrder(String(rawTags).split(/[，,、;/\s]+/u));
}

function extractCandidateTags(text, title = "", limit = 6) {
  const corpus = `${title}\n${text}`;
  const corpusLower = corpus.toLowerCase();
  const collected = [];

  for (const keyword of TAG_KEYWORDS) {
    if (corpusLower.includes(keyword.toLowerCase())) {
      collected.push(keyword);
    }
  }

  const englishCounts = new Map();
  for (const word of corpus.match(/[A-Za-z][A-Za-z0-9+#/\-]{2,20}/g) || []) {
    const lowered = word.toLowerCase();
    if (ENGLISH_STOPWORDS.has(lowered)) continue;
    englishCounts.set(lowered, (englishCounts.get(lowered) || 0) + 1);
  }
  [...englishCounts.entries()]
    .sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0])
    )
    .forEach(([word]) => collected.push(word));

  const chineseCounts = new Map();
  for (const phrase of corpus.match(/[\u4e00-\u9fff]{2,8}/gu) || []) {
    if (CHINESE_STOP_PHRASES.has(phrase)) continue;
    if (
      ["我们", "你们", "可以", "需要", "通过"].some((stop) =>
        phrase.includes(stop)
      )
    )
      continue;
    chineseCounts.set(phrase, (chineseCounts.get(phrase) || 0) + 1);
  }
  [...chineseCounts.entries()]
    .sort(
      (left, right) => right[1] - left[1] || right[0].length - left[0].length
    )
    .forEach(([phrase, count]) => {
      if (count < 2 && !title.includes(phrase)) return;
      collected.push(phrase);
    });

  return uniquePreserveOrder(collected).slice(0, limit);
}

function inferCategory(title, text, tags) {
  const corpus = `${title}\n${text}\n${tags.join(" ")}`.toLowerCase();
  for (const [category, markers] of CATEGORY_RULES) {
    if (markers.some((marker) => corpus.includes(marker.toLowerCase()))) {
      return category;
    }
  }
  return "通用知识";
}

function inferMediaType({
  fileName = "",
  content = "",
  attachmentUrl = ""
} = {}) {
  const suffix = path.extname(fileName).toLowerCase();
  if (IMAGE_SUFFIXES.has(suffix)) return "image";

  const lowerContent = content.toLowerCase();
  const hasImage =
    lowerContent.includes("<img") ||
    lowerContent.includes(".png") ||
    lowerContent.includes(".jpg") ||
    lowerContent.includes(".jpeg") ||
    lowerContent.includes(".gif");
  const hasAttachmentImage = IMAGE_SUFFIXES.has(
    path.extname(attachmentUrl).toLowerCase()
  );
  const hasTable =
    content.includes("|") || content.includes("\t") || content.includes("表格");

  if ((hasImage || hasAttachmentImage) && hasTable) return "mixed";
  if (hasImage || hasAttachmentImage)
    return content.trim().length < 60 ? "image" : "mixed";
  if (hasTable) return "table";
  return "text";
}

function buildQualityScore(content, summary, tags) {
  let score = 0;
  score += Math.min(content.length / 18, 50);
  score += Math.min(summary.length / 8, 20);
  score += Math.min(tags.length * 6, 24);
  if (content.length > 160 && summary) score += 6;
  return Math.round(Math.min(score, 100) * 10) / 10;
}

function defaultReviewStatus(status) {
  if (status === "available") return "approved";
  if (status === "unavailable") return "rejected";
  return "pending";
}

function normalizeReviewStatus(status, reviewStatus) {
  let normalized = String(reviewStatus || "")
    .trim()
    .toLowerCase();
  if (!REVIEW_STATUS_OPTIONS.has(normalized)) {
    normalized = defaultReviewStatus(status);
  }
  if (status === "available") return "approved";
  if (status === "unavailable" && normalized !== "rejected") return "rejected";
  if (status === "draft" && normalized === "approved") return "pending";
  return normalized;
}

function deriveTitle(text, fileName = "") {
  for (const line of String(text || "").split("\n")) {
    const candidate = line.trim().replace(/^[\s\-]+|[\s\-]+$/g, "");
    if (candidate.length >= 4 && candidate.length <= 32) {
      return candidate.slice(0, 32);
    }
  }
  if (fileName) return path.parse(fileName).name.slice(0, 32);
  return "未命名知识条目";
}

async function extractTextFromDocx(buffer) {
  const archive = await JSZip.loadAsync(buffer);
  const documentXml = await archive.file("word/document.xml")?.async("string");
  if (!documentXml) {
    throw new Error("导入文件内容无法解析");
  }
  const rawXml = documentXml
    .replaceAll("</w:p>", "\n")
    .replaceAll("</w:tr>", "\n")
    .replace(/<w:tab[^>]*\/>/gu, "\t")
    .replace(/<[^>]+>/gu, "");
  return compactText(rawXml, true);
}

function multimodalStubResponse(fileName) {
  const stub = process.env.AI_KB_MULTIMODAL_STUB_JSON;
  if (!stub) return null;

  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const kind =
    suffix === ".pdf" ? "pdf" : OCR_IMAGE_SUFFIXES.has(suffix) ? "image" : "";
  if (!kind) return null;

  const parsed = JSON.parse(stub);
  const payload = parsed[kind] || parsed.default;
  if (!payload) return null;

  return {
    text: compactText(payload.text || "", true),
    strategy: String(
      payload.strategy || (kind === "pdf" ? "pdf-text" : "image-ocr")
    ),
    ocr_used: Boolean(payload.ocr_used ?? kind === "image"),
    page_count: Number(payload.page_count || 1)
  };
}

function buildMultimodalFallbackText(fileName, strategy) {
  const baseName = path.parse(String(fileName || "")).name || "未命名文件";
  if (strategy.startsWith("image")) {
    return `图片文件《${baseName}》已进入 OCR 流程，但未提取到足够文字。请补充图片说明、关键结论和上下文信息后再入库。`;
  }
  return `PDF 文件《${baseName}》已进入解析流程，但未提取到足够文字。请补充文档摘要、关键结论或补传清晰版 PDF 后再入库。`;
}

async function ensureLocalTessdata() {
  await mkdir(LOCAL_TESSDATA_DIR, { recursive: true });

  await Promise.all(
    TESSDATA_SOURCES.map(async ({ fileName, sourcePath }) => {
      const targetPath = path.join(LOCAL_TESSDATA_DIR, fileName);
      const existsAlready = await stat(targetPath).catch(() => null);
      if (existsAlready) return;
      await copyFile(sourcePath, targetPath);
    })
  );

  return `${LOCAL_TESSDATA_DIR}${path.sep}`;
}

async function getOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const langPath = await ensureLocalTessdata();
      return createWorker(["eng", "chi_sim"], 1, { langPath });
    })().catch((error) => {
      ocrWorkerPromise = null;
      throw error;
    });
  }

  return ocrWorkerPromise;
}

async function recognizeTextWithTesseract(imagePath) {
  const worker = await getOcrWorker();
  const result = await worker.recognize(imagePath, { rotateAuto: true });
  return compactText(result?.data?.text || "", true);
}

async function extractTextFromPdfBuffer(buffer) {
  try {
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    await parser.destroy();
    return {
      text: compactText(result.text || "", true),
      page_count: Number(result.total || result.pages?.length || 1)
    };
  } catch {
    return {
      text: "",
      page_count: 0
    };
  }
}

async function renderPdfPages(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getScreenshot({
      desiredWidth: 1800,
      imageBuffer: true,
      imageDataUrl: false
    });
    return {
      page_buffers: Array.isArray(result.pages)
        ? result.pages.map((page) => Buffer.from(page.data))
        : [],
      page_count: Number(result.total || result.pages?.length || 1)
    };
  } finally {
    await parser.destroy();
  }
}

async function runImageOcr(fileName, buffer) {
  const extractedText = await recognizeTextWithTesseract(buffer);
  return {
    text: extractedText || buildMultimodalFallbackText(fileName, "image-ocr"),
    strategy: "image-ocr",
    ocr_used: true,
    page_count: 1,
    empty_text: !extractedText
  };
}

async function runPdfExtraction(fileName, buffer) {
  const parsedPdf = await extractTextFromPdfBuffer(buffer);
  if (parsedPdf.text.length >= 24) {
    return {
      text: parsedPdf.text,
      strategy: "pdf-text",
      ocr_used: false,
      page_count: parsedPdf.page_count || 1,
      empty_text: false
    };
  }

  const rendered = await renderPdfPages(buffer);
  const pageTexts = [];
  for (const pageBuffer of rendered.page_buffers.slice(0, 8)) {
    const recognized = await recognizeTextWithTesseract(pageBuffer);
    if (recognized) {
      pageTexts.push(recognized);
    }
  }

  const extractedText = compactText(pageTexts.join("\n\n"), true);
  return {
    text: extractedText || buildMultimodalFallbackText(fileName, "pdf-ocr"),
    strategy: parsedPdf.text ? "pdf-mixed" : "pdf-ocr",
    ocr_used: true,
    page_count: rendered.page_count || parsedPdf.page_count || 1,
    empty_text: !extractedText
  };
}

async function runMultimodalExtraction(fileName, buffer) {
  const stubbed = multimodalStubResponse(fileName);
  if (stubbed) {
    return stubbed;
  }

  const suffix = path.extname(String(fileName || "")).toLowerCase();
  if (suffix === ".pdf") {
    return runPdfExtraction(fileName, buffer);
  }

  return runImageOcr(fileName, buffer);
}

function decodeTextBuffer(buffer) {
  for (const encoding of ["utf-8", "gb18030", "big5", "latin1"]) {
    try {
      const decoder = new TextDecoder(encoding);
      return decoder.decode(buffer);
    } catch {
      continue;
    }
  }
  return buffer.toString("utf8");
}

export async function extractContentFromUpload(fileName, encodedContent) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const buffer = Buffer.from(String(encodedContent || ""), "base64");
  if (suffix === ".docx") {
    return extractTextFromDocx(buffer);
  }
  if (suffix === ".pdf" || OCR_IMAGE_SUFFIXES.has(suffix)) {
    const extracted = await runMultimodalExtraction(fileName, buffer);
    return extracted.text;
  }
  return compactText(decodeTextBuffer(buffer), true);
}

export function extractKnowledgeFields(content, fileName = "", titleHint = "") {
  const cleanedContent = compactText(content, true);
  const title =
    String(titleHint || "").trim() || deriveTitle(cleanedContent, fileName);
  const tags = extractCandidateTags(cleanedContent, title);
  const category = inferCategory(title, cleanedContent, tags);
  const summary = buildSummary(cleanedContent);
  const mediaType = inferMediaType({ fileName, content: cleanedContent });

  return {
    title,
    category,
    tags,
    status: "available",
    content: cleanedContent,
    summary,
    source_type: fileName ? "document" : "manual",
    source_name: fileName,
    media_type: mediaType,
    attachment_url: "",
    quality_score: buildQualityScore(cleanedContent, summary, tags)
  };
}

function tokenize(text) {
  const normalized = compactText(text).toLowerCase();
  if (!normalized) return [];

  const tokens = [];
  const englishTokens = normalized.match(/[a-z][a-z0-9+#/\-]{1,20}/g) || [];
  for (const token of englishTokens) {
    if (!ENGLISH_STOPWORDS.has(token)) {
      tokens.push(token);
    }
  }

  const chineseBlocks = normalized.match(/[\u4e00-\u9fff]{2,32}/gu) || [];
  for (const block of chineseBlocks) {
    if (!CHINESE_STOP_PHRASES.has(block) && block.length <= 8) {
      tokens.push(block);
    }
    for (let size = 2; size <= Math.min(4, block.length); size += 1) {
      for (let index = 0; index <= block.length - size; index += 1) {
        tokens.push(block.slice(index, index + size));
      }
    }
  }

  return uniquePreserveOrder(tokens);
}

function hashToken(token) {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeVector(vector) {
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );
  if (!magnitude) return vector;
  return vector.map(
    (value) => Math.round((value / magnitude) * 1_000_000) / 1_000_000
  );
}

function buildEmbedding(text) {
  const vector = new Array(EMBEDDING_DIMENSION).fill(0);
  const tokens = tokenize(text);

  for (const token of tokens) {
    const hash = hashToken(token);
    const index = hash % EMBEDDING_DIMENSION;
    const sign = (hash & 1) === 0 ? 1 : -1;
    const weight = Math.min(Math.max(token.length / 2, 1), 3.2);
    vector[index] += sign * weight;
  }

  return normalizeVector(vector);
}

function cosineSimilarity(left, right) {
  if (!left.length || !right.length) return 0;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }

  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

function composeEmbeddingDocument(item) {
  return [
    item.title,
    item.title,
    item.category,
    item.tags.join(" "),
    item.tags.join(" "),
    item.summary,
    item.content
  ]
    .filter(Boolean)
    .join("\n");
}

function sqlLiteral(value) {
  if (value == null) return "NULL";
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function serializeRow(row) {
  if (!row) return null;
  return {
    ...row,
    tags: JSON.parse(row.tags || "[]"),
    embedding: JSON.parse(row.embedding || "[]")
  };
}

function serializeVersionRow(row) {
  if (!row) return null;
  return {
    ...row,
    tags: JSON.parse(row.tags || "[]")
  };
}

function serializeAgentRow(row) {
  if (!row) return null;
  return {
    ...row,
    scope_tags: JSON.parse(row.scope_tags || "[]"),
    source_ids: JSON.parse(row.source_ids || "[]"),
    key_topics: JSON.parse(row.key_topics || "[]")
  };
}

function serializeAgentSessionRow(row) {
  if (!row) return null;
  return {
    ...row,
    messages: JSON.parse(row.messages || "[]"),
    last_sources: JSON.parse(row.last_sources || "[]")
  };
}

function presentKnowledgeItem(item) {
  if (!item) return null;
  const { embedding, ...rest } = item;
  return clone(rest);
}

function presentAgentItem(item) {
  if (!item) return null;
  return clone(item);
}

function buildVersionInsertStatement(item, actionType, snapshotAt = nowIso()) {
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

function queryTerms(query) {
  const normalized = String(query || "")
    .trim()
    .toLowerCase();
  if (!normalized) return [];

  const terms = [normalized];
  for (const token of normalized.split(/[\s,，;；]+/u)) {
    if (token && !terms.includes(token)) terms.push(token);
  }

  const simplified = normalized.replace(
    /(请问|请|如何|怎么|怎样|应该|需要|可以|一下|什么|哪些|是否|有关|关于|基于|帮我|总结|核心|要点|介绍)/gu,
    " "
  );
  for (const token of simplified.match(/[\u4e00-\u9fff]{2,8}/gu) || []) {
    if (!terms.includes(token)) terms.push(token);
  }
  for (const token of simplified.match(/[a-z][a-z0-9+#/\-]{1,20}/g) || []) {
    if (!terms.includes(token)) terms.push(token);
  }

  const compact = simplified.replace(/[^\u4e00-\u9fff]/gu, "");
  if (compact.length >= 2 && compact.length <= 12) {
    for (let size = 2; size <= Math.min(5, compact.length); size += 1) {
      for (let start = 0; start <= compact.length - size; start += 1) {
        const token = compact.slice(start, start + size);
        if (!terms.includes(token)) terms.push(token);
      }
    }
  }

  return terms;
}

function calculateLexicalScore(item, query) {
  const terms = queryTerms(query);
  if (!terms.length) return 1;

  const title = String(item.title).toLowerCase();
  const summary = String(item.summary).toLowerCase();
  const content = String(item.content).toLowerCase();
  const tags = item.tags.join(" ").toLowerCase();

  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 8;
    if (tags.includes(term)) score += 6;
    if (summary.includes(term)) score += 4;
    const count = content.split(term).length - 1;
    if (count > 0) score += Math.min(count, 6) * 1.6;
  }

  return Math.round(score * 100) / 100;
}

function calculateSemanticScore(item, queryVector) {
  if (!queryVector?.length || !item.embedding?.length) return 0;
  return (
    Math.round(cosineSimilarity(item.embedding, queryVector) * 10_000) / 10_000
  );
}

function combineScores(lexicalScore, semanticScore) {
  return Math.round((lexicalScore + semanticScore * 18) * 100) / 100;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function seedKnowledgeItems() {
  const timestamp = nowIso();
  const seeds = [
    {
      title: "企业知识库条目治理规范",
      category: "知识治理",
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
      category: "AI 应用",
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
      category: "业务流程",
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
      category: "安全合规",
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
      category: "多模态资料",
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

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function execSqlRaw(sql, { json = false } = {}) {
  const args = [];
  if (json) args.push("-json");
  args.push(DB_PATH, sql);
  const { stdout } = await execFile("sqlite3", args, {
    cwd: process.cwd(),
    maxBuffer: 16 * 1024 * 1024
  });
  return json ? JSON.parse(stdout || "[]") : stdout;
}

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = initializeDatabase();
  }
  return initPromise;
}

async function runSql(sql, options) {
  await ensureInitialized();
  return execSqlRaw(sql, options);
}

async function withWriteLock(action) {
  await ensureInitialized();
  const nextRun = writeQueue.then(() => action());
  writeQueue = nextRun.catch(() => {});
  return nextRun;
}

async function seedDatabaseFromItems(items) {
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
        ${sqlLiteral(record.review_status || defaultReviewStatus(record.status))},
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

async function initializeDatabase() {
  await mkdir(DATA_DIR, { recursive: true });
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
      scope_category TEXT NOT NULL DEFAULT '',
      scope_tags TEXT NOT NULL DEFAULT '[]',
      source_ids TEXT NOT NULL DEFAULT '[]',
      source_count INTEGER NOT NULL DEFAULT 0,
      key_topics TEXT NOT NULL DEFAULT '[]',
      coverage_summary TEXT NOT NULL DEFAULT '',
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

  const columns = await execSqlRaw("PRAGMA table_info(knowledge);", {
    json: true
  });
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

  const countRows = await execSqlRaw(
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
            category: item.category,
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
      const item = serializeRow(row);
      const embedding = buildEmbedding(composeEmbeddingDocument(item));
      return `UPDATE knowledge SET embedding = ${sqlLiteral(JSON.stringify(embedding))} WHERE id = ${Number(item.id)};`;
    });
    await execSqlRaw(statements.join("\n"));
  }

  const reviewRowsToBackfill = await execSqlRaw(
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

  const versionCountRows = await execSqlRaw(
    "SELECT COUNT(*) AS count FROM knowledge_versions;",
    { json: true }
  );
  const versionCount = Number(versionCountRows[0]?.count || 0);
  if (versionCount === 0) {
    const knowledgeRows = (
      await execSqlRaw("SELECT * FROM knowledge ORDER BY id ASC;", {
        json: true
      })
    ).map(serializeRow);
    if (knowledgeRows.length) {
      const statements = knowledgeRows.map((row) =>
        buildVersionInsertStatement(row, "seed", row.updated_at || nowIso())
      );
      await execSqlRaw(statements.join("\n"));
    }
  }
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
  let category = String(payload.category || existing.category || "").trim();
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

export function getAiConfig() {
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

function buildContextBlock(items) {
  return items
    .map(
      (item, index) =>
        `[${index + 1}] ${item.title}\n分类：${item.category}\n标签：${item.tags.join(", ")}\n摘要：${item.summary}\n正文摘录：${String(item.content).slice(0, 500)}`
    )
    .join("\n\n");
}

function buildConversationHistoryBlock(messages = []) {
  const history = messages
    .filter((entry) => entry && entry.role && entry.content)
    .slice(-6)
    .map(
      (entry) =>
        `${entry.role === "assistant" ? "Agent" : "User"}：${String(entry.content).slice(0, 280)}`
    );
  return history.join("\n");
}

async function callOpenAiCompatible(question, sources, options = {}) {
  const config = getAiConfig();
  if (!config.enabled) return null;

  try {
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
        body: JSON.stringify({
          model: config.model,
          temperature: 0.2,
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
    const result = await response.json();
    return result?.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

function buildGroundedAnswer(question, sources, options = {}) {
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

function buildScopedRankedKnowledge(items, query) {
  const queryVector = query ? buildEmbedding(query) : [];
  return items
    .map((item) => {
      const lexicalScore = calculateLexicalScore(item, query);
      const semanticScore = query
        ? calculateSemanticScore(item, queryVector)
        : 0;
      return {
        ...clone(item),
        lexical_score: lexicalScore,
        semantic_score: semanticScore,
        match_score: query ? combineScores(lexicalScore, semanticScore) : 1
      };
    })
    .filter((item) => {
      if (!query) return true;
      return item.lexical_score > 0 || item.semantic_score > 0.06;
    })
    .sort((left, right) => {
      if (right.match_score !== left.match_score)
        return right.match_score - left.match_score;
      if (right.semantic_score !== left.semantic_score)
        return right.semantic_score - left.semantic_score;
      if (right.usage_count !== left.usage_count)
        return right.usage_count - left.usage_count;
      return String(right.updated_at).localeCompare(String(left.updated_at));
    });
}

function countTopLabels(items, selector, limit = 5) {
  const counts = new Map();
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

function buildAgentCoverageSummary(items, scopeCategory = "") {
  const topCategories = countTopLabels(items, (item) => [item.category], 3);
  const topTags = countTopLabels(items, (item) => item.tags, 6);
  const scopeLabel = scopeCategory || topCategories[0] || "通用知识";
  return {
    scope_label: scopeLabel,
    top_categories: topCategories,
    top_tags: topTags,
    summary: `覆盖 ${items.length} 条知识，重点关注 ${topCategories.join("、") || "通用知识"}，常见主题包括 ${topTags.join("、") || "知识治理"}。`
  };
}

function buildAgentSystemPrompt(agent) {
  return [
    `你是 ${agent.name}。`,
    agent.description,
    `覆盖范围：${agent.coverage_summary}`,
    `回答要求：必须基于知识库内容作答，优先给出结论、执行建议和引用依据；如果知识不足，明确指出缺口。`,
    `禁止编造制度细节，也不要把没有出现在知识库中的信息说成确定事实。`
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildInsightCandidate(question, answer, sources, options = {}) {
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

export async function listExpertAgents() {
  const rows = await runSql(
    "SELECT * FROM expert_agents ORDER BY updated_at DESC, id DESC;",
    { json: true }
  );
  return rows.map((row) => presentAgentItem(serializeAgentRow(row)));
}

export async function getExpertAgent(id) {
  const rows = await runSql(
    `SELECT * FROM expert_agents WHERE id = ${Number(id)} LIMIT 1;`,
    { json: true }
  );
  return presentAgentItem(serializeAgentRow(rows[0] || null));
}

export async function listAgentSessions(agentId = null) {
  const clause = agentId ? `WHERE agent_id = ${Number(agentId)}` : "";
  const rows = await runSql(
    `SELECT * FROM agent_sessions ${clause} ORDER BY updated_at DESC, id DESC LIMIT 12;`,
    { json: true }
  );
  return rows.map((row) => clone(serializeAgentSessionRow(row)));
}

export async function listAgentInsights(agentId = null) {
  const clauses = [`source_type = 'insight'`, `source_name LIKE 'agent:%'`];
  if (agentId) {
    clauses.push(`source_name = ${sqlLiteral(`agent:${Number(agentId)}`)}`);
  }
  const rows = await runSql(
    `SELECT * FROM knowledge WHERE ${clauses.join(" AND ")} ORDER BY updated_at DESC, id DESC LIMIT 12;`,
    { json: true }
  );
  return rows.map((row) => presentKnowledgeItem(serializeRow(row)));
}

export async function generateExpertAgent(options = {}) {
  const scopeCategory = String(options.category || "").trim();
  const availableRows = (
    await runSql(
      "SELECT * FROM knowledge WHERE status = 'available' ORDER BY updated_at DESC;",
      {
        json: true
      }
    )
  ).map(serializeRow);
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
  const baseRecord = {
    name,
    description,
    scope_category: scopeCategory,
    scope_tags: coverage.top_tags,
    source_ids: scopedRows.map((item) => Number(item.id)),
    source_count: scopedRows.length,
    key_topics: uniquePreserveOrder([
      ...coverage.top_categories,
      ...coverage.top_tags
    ]).slice(0, 8),
    coverage_summary: coverage.summary,
    auto_extract_enabled: 1,
    created_at: timestamp,
    updated_at: timestamp
  };
  const systemPrompt = buildAgentSystemPrompt(baseRecord);

  return withWriteLock(async () => {
    const existingRows = await execSqlRaw(
      `SELECT * FROM expert_agents WHERE name = ${sqlLiteral(name)} AND scope_category = ${sqlLiteral(scopeCategory)} LIMIT 1;`,
      { json: true }
    );
    const existing = serializeAgentRow(existingRows[0] || null);
    const rows = existing
      ? await execSqlRaw(
          `
            UPDATE expert_agents
            SET
              description = ${sqlLiteral(description)},
              system_prompt = ${sqlLiteral(systemPrompt)},
              scope_tags = ${sqlLiteral(JSON.stringify(baseRecord.scope_tags))},
              source_ids = ${sqlLiteral(JSON.stringify(baseRecord.source_ids))},
              source_count = ${Number(baseRecord.source_count)},
              key_topics = ${sqlLiteral(JSON.stringify(baseRecord.key_topics))},
              coverage_summary = ${sqlLiteral(baseRecord.coverage_summary)},
              auto_extract_enabled = 1,
              updated_at = ${sqlLiteral(timestamp)}
            WHERE id = ${Number(existing.id)};
            SELECT * FROM expert_agents WHERE id = ${Number(existing.id)} LIMIT 1;
          `,
          { json: true }
        )
      : await execSqlRaw(
          `
            INSERT INTO expert_agents (
              name, description, system_prompt, scope_category, scope_tags, source_ids,
              source_count, key_topics, coverage_summary, auto_extract_enabled, created_at, updated_at
            ) VALUES (
              ${sqlLiteral(name)},
              ${sqlLiteral(description)},
              ${sqlLiteral(systemPrompt)},
              ${sqlLiteral(scopeCategory)},
              ${sqlLiteral(JSON.stringify(baseRecord.scope_tags))},
              ${sqlLiteral(JSON.stringify(baseRecord.source_ids))},
              ${Number(baseRecord.source_count)},
              ${sqlLiteral(JSON.stringify(baseRecord.key_topics))},
              ${sqlLiteral(baseRecord.coverage_summary)},
              1,
              ${sqlLiteral(timestamp)},
              ${sqlLiteral(timestamp)}
            );
            SELECT * FROM expert_agents WHERE id = last_insert_rowid();
          `,
          { json: true }
        );

    return presentAgentItem(serializeAgentRow(rows[0] || null));
  });
}

export async function listKnowledge(filters = {}) {
  const rows = await runSql(
    "SELECT * FROM knowledge ORDER BY updated_at DESC;",
    { json: true }
  );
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
  const queryVector = query ? buildEmbedding(query) : [];

  const filtered = items
    .map((item) => {
      const lexicalScore = calculateLexicalScore(item, query);
      const semanticScore = query
        ? calculateSemanticScore(item, queryVector)
        : 0;
      return {
        ...clone(item),
        lexical_score: lexicalScore,
        semantic_score: semanticScore,
        match_score: query ? combineScores(lexicalScore, semanticScore) : 1
      };
    })
    .filter((item) => {
      if (onlyAvailable && item.status !== "available") return false;
      if (status && item.status !== status) return false;
      if (category && item.category !== category) return false;
      if (
        tag &&
        !item.tags.some((candidate) => candidate.toLowerCase() === tag)
      )
        return false;
      if (!query) return true;
      return item.lexical_score > 0 || item.semantic_score > 0.06;
    })
    .sort((left, right) => {
      if (right.match_score !== left.match_score)
        return right.match_score - left.match_score;
      if (right.semantic_score !== left.semantic_score)
        return right.semantic_score - left.semantic_score;
      if (right.usage_count !== left.usage_count)
        return right.usage_count - left.usage_count;
      return String(right.updated_at).localeCompare(String(left.updated_at));
    });

  return filtered.map(presentKnowledgeItem);
}

export async function getKnowledgeItem(id) {
  const rows = await runSql(
    `SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;`,
    { json: true }
  );
  return presentKnowledgeItem(serializeRow(rows[0] || null));
}

export async function listKnowledgeVersions(id) {
  const rows = await runSql(
    `SELECT * FROM knowledge_versions WHERE knowledge_id = ${Number(id)} ORDER BY snapshot_at DESC, id DESC;`,
    { json: true }
  );
  return rows.map((row) => clone(serializeVersionRow(row)));
}

export async function createKnowledge(payload) {
  return withWriteLock(async () => {
    const prepared = prepareKnowledgePayload(payload);
    const rows = await execSqlRaw(
      `
        INSERT INTO knowledge (
          title, category, tags, status, content, summary, source_type, source_name,
          media_type, attachment_url, owner, reviewer, review_note, review_status, created_at, updated_at, last_used_at,
          usage_count, search_hits, chat_hits, quality_score, embedding
        ) VALUES (
          ${sqlLiteral(prepared.title)},
          ${sqlLiteral(prepared.category)},
          ${sqlLiteral(JSON.stringify(prepared.tags))},
          ${sqlLiteral(prepared.status)},
          ${sqlLiteral(prepared.content)},
          ${sqlLiteral(prepared.summary)},
          ${sqlLiteral(prepared.source_type)},
          ${sqlLiteral(prepared.source_name)},
          ${sqlLiteral(prepared.media_type)},
          ${sqlLiteral(prepared.attachment_url)},
          ${sqlLiteral(prepared.owner)},
          ${sqlLiteral(prepared.reviewer)},
          ${sqlLiteral(prepared.review_note)},
          ${sqlLiteral(prepared.review_status)},
          ${sqlLiteral(prepared.created_at)},
          ${sqlLiteral(prepared.updated_at)},
          ${sqlLiteral(prepared.last_used_at)},
          ${prepared.usage_count},
          ${prepared.search_hits},
          ${prepared.chat_hits},
          ${prepared.quality_score},
          ${sqlLiteral(JSON.stringify(prepared.embedding))}
        );
        SELECT * FROM knowledge WHERE id = last_insert_rowid();
      `,
      { json: true }
    );
    const created = serializeRow(rows[0] || null);
    if (created) {
      await execSqlRaw(
        buildVersionInsertStatement(created, "create", created.updated_at)
      );
    }
    return presentKnowledgeItem(created);
  });
}

export async function updateKnowledge(id, payload) {
  return withWriteLock(async () => {
    const existingRows = await execSqlRaw(
      `SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;`,
      { json: true }
    );
    const existing = serializeRow(existingRows[0] || null);
    if (!existing) {
      throw new Error("知识条目不存在");
    }

    const prepared = prepareKnowledgePayload(payload, existing);
    const rows = await execSqlRaw(
      `
        UPDATE knowledge
        SET
          title = ${sqlLiteral(prepared.title)},
          category = ${sqlLiteral(prepared.category)},
          tags = ${sqlLiteral(JSON.stringify(prepared.tags))},
          status = ${sqlLiteral(prepared.status)},
          content = ${sqlLiteral(prepared.content)},
          summary = ${sqlLiteral(prepared.summary)},
          source_type = ${sqlLiteral(prepared.source_type)},
          source_name = ${sqlLiteral(prepared.source_name)},
          media_type = ${sqlLiteral(prepared.media_type)},
          attachment_url = ${sqlLiteral(prepared.attachment_url)},
          owner = ${sqlLiteral(prepared.owner)},
          reviewer = ${sqlLiteral(prepared.reviewer)},
          review_note = ${sqlLiteral(prepared.review_note)},
          review_status = ${sqlLiteral(prepared.review_status)},
          created_at = ${sqlLiteral(prepared.created_at)},
          updated_at = ${sqlLiteral(prepared.updated_at)},
          last_used_at = ${sqlLiteral(prepared.last_used_at)},
          usage_count = ${prepared.usage_count},
          search_hits = ${prepared.search_hits},
          chat_hits = ${prepared.chat_hits},
          quality_score = ${prepared.quality_score},
          embedding = ${sqlLiteral(JSON.stringify(prepared.embedding))}
        WHERE id = ${Number(id)};
        SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;
      `,
      { json: true }
    );
    const updated = serializeRow(rows[0] || null);
    if (updated) {
      await execSqlRaw(
        buildVersionInsertStatement(updated, "update", updated.updated_at)
      );
    }
    return presentKnowledgeItem(updated);
  });
}

export async function deleteKnowledgeItem(id) {
  await withWriteLock(async () => {
    await execSqlRaw(
      `
        DELETE FROM knowledge_versions WHERE knowledge_id = ${Number(id)};
        DELETE FROM usage_events WHERE knowledge_id = ${Number(id)};
        DELETE FROM knowledge WHERE id = ${Number(id)};
      `
    );
  });

  return { ok: true };
}

export async function reviewKnowledge(id, payload = {}) {
  return withWriteLock(async () => {
    const existingRows = await execSqlRaw(
      `SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;`,
      { json: true }
    );
    const existing = serializeRow(existingRows[0] || null);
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

    const rows = await execSqlRaw(
      `
        UPDATE knowledge
        SET
          status = ${sqlLiteral(nextStatus)},
          owner = ${sqlLiteral(owner)},
          reviewer = ${sqlLiteral(reviewer)},
          review_note = ${sqlLiteral(reviewNote || existing.review_note || "")},
          review_status = ${sqlLiteral(nextReviewStatus)},
          updated_at = ${sqlLiteral(timestamp)}
        WHERE id = ${Number(id)};
        SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;
      `,
      { json: true }
    );

    const updated = serializeRow(rows[0] || null);
    if (updated) {
      await execSqlRaw(
        buildVersionInsertStatement(updated, actionType, timestamp)
      );
    }
    return presentKnowledgeItem(updated);
  });
}

export async function recordUsage(ids, eventType, query = "") {
  const uniqueIds = [...new Set(ids.map((id) => Number(id)).filter(Boolean))];
  if (!uniqueIds.length) return;

  await withWriteLock(async () => {
    const timestamp = nowIso();
    const statements = [];

    for (const knowledgeId of uniqueIds) {
      statements.push(
        `
          INSERT INTO usage_events (knowledge_id, event_type, query, created_at)
          VALUES (${knowledgeId}, ${sqlLiteral(eventType)}, ${sqlLiteral(query)}, ${sqlLiteral(timestamp)});
        `
      );

      if (eventType === "chat") {
        statements.push(
          `
            UPDATE knowledge
            SET usage_count = usage_count + 1,
                chat_hits = chat_hits + 1,
                last_used_at = ${sqlLiteral(timestamp)}
            WHERE id = ${knowledgeId};
          `
        );
      } else if (eventType === "search") {
        statements.push(
          `
            UPDATE knowledge
            SET usage_count = usage_count + 1,
                search_hits = search_hits + 1,
                last_used_at = ${sqlLiteral(timestamp)}
            WHERE id = ${knowledgeId};
          `
        );
      } else {
        statements.push(
          `
            UPDATE knowledge
            SET usage_count = usage_count + 1,
                last_used_at = ${sqlLiteral(timestamp)}
            WHERE id = ${knowledgeId};
          `
        );
      }
    }

    await execSqlRaw(statements.join("\n"));
  });
}

export async function trackKnowledgeUsage(id, eventType, query = "") {
  await recordUsage([Number(id)], eventType, query);
  return getKnowledgeItem(id);
}

async function getAgentKnowledgeScope(agent) {
  const availableRows = (
    await runSql(
      "SELECT * FROM knowledge WHERE status = 'available' ORDER BY updated_at DESC;",
      {
        json: true
      }
    )
  ).map(serializeRow);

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
      const rows = await execSqlRaw(
        `SELECT * FROM agent_sessions WHERE id = ${Number(sessionId)} LIMIT 1;`,
        { json: true }
      );
      existing = serializeAgentSessionRow(rows[0] || null);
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

    const rows = existing
      ? await execSqlRaw(
          `
            UPDATE agent_sessions
            SET
              messages = ${sqlLiteral(JSON.stringify(messages))},
              last_sources = ${sqlLiteral(JSON.stringify(lastSources))},
              auto_insight_id = ${insightId ? Number(insightId) : existing.auto_insight_id ? Number(existing.auto_insight_id) : "NULL"},
              question_count = ${Number(existing.question_count || 0) + 1},
              updated_at = ${sqlLiteral(timestamp)}
            WHERE id = ${Number(existing.id)};
            SELECT * FROM agent_sessions WHERE id = ${Number(existing.id)} LIMIT 1;
          `,
          { json: true }
        )
      : await execSqlRaw(
          `
            INSERT INTO agent_sessions (
              agent_id, title, messages, last_sources, auto_insight_id, question_count, created_at, updated_at
            ) VALUES (
              ${Number(agentId)},
              ${sqlLiteral(title)},
              ${sqlLiteral(JSON.stringify(messages))},
              ${sqlLiteral(JSON.stringify(lastSources))},
              ${insightId ? Number(insightId) : "NULL"},
              1,
              ${sqlLiteral(timestamp)},
              ${sqlLiteral(timestamp)}
            );
            SELECT * FROM agent_sessions WHERE id = last_insert_rowid();
          `,
          { json: true }
        );

    return clone(serializeAgentSessionRow(rows[0] || null));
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

  const existingRows = await runSql(
    `SELECT * FROM knowledge WHERE source_type = 'insight' AND source_name = ${sqlLiteral(`agent:${Number(agent.id)}`)} AND title = ${sqlLiteral(candidate.title)} ORDER BY updated_at DESC LIMIT 1;`,
    { json: true }
  );
  const existing = serializeRow(existingRows[0] || null);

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
    contextPrefix: `当前专家 Agent：${agent.name}\n覆盖摘要：${agent.coverage_summary}`
  });
  const answer =
    llmAnswer ||
    buildGroundedAnswer(question, sources, {
      agentName: agent.name,
      history,
      topics: agent.key_topics
    });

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
    sources,
    insightItem?.id
  );

  return {
    question,
    answer,
    mode: `${getAiConfig().mode}+expert-agent`,
    sources,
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
  const query = String(question || "").trim();
  if (!query) throw new Error("问题不能为空");

  if (options.agent_id || options.agentId) {
    return answerWithExpertAgent(query, options);
  }

  const ranked = await listKnowledge({ query, onlyAvailable: true });
  const sources = ranked.slice(0, 4);
  const llmAnswer = await callOpenAiCompatible(query, sources);
  const answer = llmAnswer || buildGroundedAnswer(query, sources);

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
  const knowledgeRows = await runSql("SELECT * FROM knowledge;", {
    json: true
  });
  const eventRows = await runSql(
    "SELECT knowledge_id, event_type, query, created_at FROM usage_events ORDER BY created_at DESC;",
    {
      json: true
    }
  );

  const rows = knowledgeRows.map(serializeRow);
  const totalUsage = rows.reduce(
    (sum, item) => sum + Number(item.usage_count || 0),
    0
  );
  const categoryCounts = new Map();
  const sourceCounts = new Map();
  const tagCounts = new Map();

  for (const item of rows) {
    categoryCounts.set(
      item.category,
      (categoryCounts.get(item.category) || 0) + 1
    );
    sourceCounts.set(
      item.source_type,
      (sourceCounts.get(item.source_type) || 0) + 1
    );
    item.tags.forEach((tag) =>
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
    );
  }

  const today = new Date();
  const trendMap = new Map();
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

  const isPendingReviewItem = (item) =>
    item.review_status === "pending" && item.status !== "available";
  const hotItems = rows
    .slice()
    .sort(
      (left, right) =>
        right.usage_count - left.usage_count || right.chat_hits - left.chat_hits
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
      ai_mode: getAiConfig().mode,
      retrieval_mode: "hybrid-lexical-vector"
    },
    hot_items: hotItems,
    recent_items: recentItems,
    review_queue: reviewQueue,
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

export async function importKnowledgePreview(fileName, encodedContent) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();
  const buffer = Buffer.from(String(encodedContent || ""), "base64");

  if (suffix === ".pdf" || OCR_IMAGE_SUFFIXES.has(suffix)) {
    const extracted = await runMultimodalExtraction(fileName, buffer);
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
