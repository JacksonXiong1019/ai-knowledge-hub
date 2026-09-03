export const emptyForm = {
  id: "",
  title: "",
  category: "",
  status: "available",
  review_status: "approved",
  tags: "",
  source_type: "manual",
  summary: "",
  content: "",
  source_name: "",
  attachment_url: "",
  owner: "",
  reviewer: "",
  review_note: ""
};

export const emptyAgentBuilder = {
  id: "",
  name: "",
  description: "",
  category: "",
  model_name: "",
  temperature: "0.2",
  citations_enabled: true,
  auto_extract_enabled: true,
  system_prompt: ""
};

export const defaultChatLog = [
  {
    id: "assistant-welcome",
    role: "assistant",
    content:
      "欢迎使用专家 Agent。你可以直接询问制度、流程、SOP、导入策略或平台设计问题。",
    sources: [],
    streaming: false,
    feedback: ""
  }
];

export function statusLabel(status: string) {
  if (status === "available") return "可用";
  if (status === "draft") return "草稿";
  return "不可用";
}

export function reviewStatusLabel(status: string) {
  if (status === "approved") return "已通过";
  if (status === "rejected") return "已驳回";
  if (status === "pending") return "待审核";
  return "未设置";
}

export function versionActionLabel(action: string) {
  if (action === "create") return "创建条目";
  if (action === "update") return "更新内容";
  if (action === "submit_review") return "提交审核";
  if (action === "approve") return "审核通过";
  if (action === "reject") return "驳回退回";
  if (action === "seed") return "初始化导入";
  return "变更记录";
}

export function formatDate(value: unknown) {
  if (!value) return "暂无";
  return String(value).replace("T", " ").slice(0, 16);
}

export function formatFileSize(bytes: number | null | undefined) {
  const value = Number(bytes || 0);
  if (!value) return "暂无";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function summarizeSentences(text: unknown, limit = 4) {
  return String(text || "")
    .split(/\n+|(?<=[。！？!?；;])\s*/u)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);
}

export function buildFaqCandidates(title: string, content: string) {
  const seeds = summarizeSentences(content, 3);
  return seeds.map((answer, index) => ({
    question: `${title || "当前知识"}的关键点 ${index + 1} 是什么？`,
    answer
  }));
}

export function buildKnowledgeSlices(content: string) {
  return String(content || "")
    .split(/\n{2,}|(?=^\d+[.、])/m)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((item, index) => ({
      title: `知识切片 ${index + 1}`,
      content: item
    }));
}

export function scoreKnowledgeSimilarity(
  item: {
    title?: string;
    category?: string;
    tags?: string[];
    content?: string;
  },
  title: string,
  category: string,
  tags: string[],
  content: string
) {
  const itemTags = Array.isArray(item?.tags) ? item.tags : [];
  let score = 0;
  if (title && String(item.title || "").includes(title)) score += 4;
  if (category && item.category === category) score += 3;
  tags.forEach((tag) => {
    if (itemTags.includes(tag)) score += 2;
  });
  if (content && String(item.content || "").includes(content.slice(0, 24))) {
    score += 3;
  }
  return score;
}

export async function requestJson(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "请求失败，请稍后再试");
  }
  return data;
}

export function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsDataURL(file);
  });
}

export function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
