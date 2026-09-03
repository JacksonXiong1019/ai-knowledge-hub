import path from "node:path";

export const STATUS_OPTIONS = new Set(["available", "unavailable", "draft"]);
export const REVIEW_STATUS_OPTIONS = new Set([
  "pending",
  "approved",
  "rejected",
  "none"
]);
export const MEDIA_TYPES = new Set(["text", "image", "table", "mixed"]);
const IMAGE_SUFFIXES = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".heic"
]);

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

export const CHINESE_STOP_PHRASES = new Set([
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

export const ENGLISH_STOPWORDS = new Set([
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

export const LEGACY_CATEGORY_MAPPINGS = new Map([
  ["AI 应用", "研发部门"],
  ["多模态资料", "测试部门"],
  ["知识治理", "产品部门"],
  ["业务流程", "运营部门"],
  ["安全合规", "法务合规部"],
  ["通用知识", "其他部门"]
]);

const CATEGORY_RULES: Array<[string, string[]]> = [
  [
    "研发部门",
    ["研发", "开发", "代码", "接口", "agent", "prompt", "rag", "llm", "api"]
  ],
  [
    "测试部门",
    ["测试", "qa", "用例", "缺陷", "bug", "回归", "验收", "巡检", "多模态"]
  ],
  ["产品部门", ["产品", "需求", "prd", "原型", "roadmap", "知识治理"]],
  ["运营部门", ["运营", "审批", "流程", "sop", "制度", "导入", "归档", "上架"]],
  ["市场部门", ["市场", "品牌", "投放", "线索", "campaign", "转化"]],
  ["人力资源部", ["人事", "招聘", "面试", "入职", "绩效", "考勤"]],
  ["财务部门", ["财务", "报销", "预算", "发票", "付款", "结算", "采购"]],
  [
    "法务合规部",
    ["法务", "合规", "隐私", "安全", "审计", "合同", "compliance", "audit"]
  ],
  ["行政部门", ["行政", "办公", "会议室", "后勤", "资产", "物业"]]
];

export function uniquePreserveOrder(values: unknown[]) {
  const result: string[] = [];
  const seen = new Set<string>();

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

export function compactText(text: unknown, keepLines = false) {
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

export function splitSentences(text: unknown) {
  const normalized = compactText(text);
  if (!normalized) return [];
  return normalized
    .split(/(?<=[。！？!?；;.!])\s+|\n+/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function buildSummary(text: unknown, maxSentences = 3, maxChars = 220) {
  const sentences = splitSentences(text);
  if (!sentences.length) return "";
  const summary = sentences.slice(0, maxSentences).join(" ").trim();
  if (summary.length <= maxChars) return summary;
  return `${summary.slice(0, maxChars - 1).trimEnd()}…`;
}

export function normalizeTags(rawTags: unknown) {
  if (rawTags == null) return [];
  if (Array.isArray(rawTags)) return uniquePreserveOrder(rawTags);
  return uniquePreserveOrder(String(rawTags).split(/[，,、;/\s]+/u));
}

export function extractCandidateTags(text: unknown, title = "", limit = 6) {
  const corpus = `${title}\n${text}`;
  const corpusLower = corpus.toLowerCase();
  const collected: string[] = [];

  for (const keyword of TAG_KEYWORDS) {
    if (corpusLower.includes(keyword.toLowerCase())) {
      collected.push(keyword);
    }
  }

  const englishCounts = new Map<string, number>();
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

  const chineseCounts = new Map<string, number>();
  for (const phrase of corpus.match(/[\u4e00-\u9fff]{2,8}/gu) || []) {
    if (CHINESE_STOP_PHRASES.has(phrase)) continue;
    if (
      ["我们", "你们", "可以", "需要", "通过"].some((stop) =>
        phrase.includes(stop)
      )
    ) {
      continue;
    }
    chineseCounts.set(phrase, (chineseCounts.get(phrase) || 0) + 1);
  }
  [...chineseCounts.entries()]
    .sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0])
    )
    .forEach(([phrase]) => collected.push(phrase));

  return uniquePreserveOrder(collected).slice(0, limit);
}

export function inferCategory(title: string, text: string, tags: string[]) {
  const corpus = `${title}\n${tags.join(" ")}\n${text}`.toLowerCase();
  for (const [category, keywords] of CATEGORY_RULES) {
    if (keywords.some((keyword) => corpus.includes(keyword.toLowerCase()))) {
      return category;
    }
  }
  return "其他部门";
}

export function normalizeKnowledgeCategory(value: unknown) {
  const category = String(value || "").trim();
  if (!category) return "";
  return LEGACY_CATEGORY_MAPPINGS.get(category) || category;
}

export function inferMediaType({
  fileName = "",
  content = "",
  attachmentUrl = ""
}: {
  fileName?: string;
  content?: string;
  attachmentUrl?: string;
}) {
  const suffix = path.extname(String(fileName || "")).toLowerCase();
  if (IMAGE_SUFFIXES.has(suffix)) return "image";

  const lowerContent = String(content || "").toLowerCase();
  const hasImage =
    lowerContent.includes("<img") ||
    lowerContent.includes(".png") ||
    lowerContent.includes(".jpg") ||
    lowerContent.includes(".jpeg") ||
    lowerContent.includes(".gif");
  const hasAttachmentImage = IMAGE_SUFFIXES.has(
    path.extname(String(attachmentUrl || "")).toLowerCase()
  );
  const hasTable =
    String(content || "").includes("|") ||
    String(content || "").includes("\t") ||
    String(content || "").includes("表格");

  if ((hasImage || hasAttachmentImage) && hasTable) return "mixed";
  if (hasImage || hasAttachmentImage)
    return String(content || "").trim().length < 60 ? "image" : "mixed";
  if (hasTable) return "table";
  return "text";
}

export function buildQualityScore(
  content: unknown,
  summary: unknown,
  tags: string[]
) {
  const contentLength = compactText(content).length;
  const summaryLength = compactText(summary).length;
  const tagCount = Array.isArray(tags) ? tags.length : 0;
  let score = 40;
  score += Math.min(contentLength / 18, 28);
  score += Math.min(summaryLength / 12, 16);
  score += Math.min(tagCount * 3, 12);
  if (contentLength > 180) score += 4;
  return Math.max(1, Math.min(100, Math.round(score)));
}

export function defaultReviewStatus(status: string) {
  if (status === "available") return "approved";
  if (status === "unavailable") return "rejected";
  return "pending";
}

export function normalizeReviewStatus(status: string, reviewStatus: unknown) {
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

export function deriveTitle(text: unknown, fileName = "") {
  for (const line of String(text || "").split("\n")) {
    const candidate = line.trim().replace(/^[\s\-]+|[\s\-]+$/g, "");
    if (candidate.length >= 4 && candidate.length <= 32) {
      return candidate.slice(0, 32);
    }
  }
  if (fileName) return path.parse(fileName).name.slice(0, 32);
  return "未命名知识条目";
}

export function queryTerms(query: unknown) {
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
