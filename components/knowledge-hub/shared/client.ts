import type { KnowledgePreview } from "../../../lib/knowledge-types";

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

export function formatDate(value: unknown) {
  if (!value) return "暂无";
  return String(value).replace("T", " ").slice(0, 16);
}

export async function requestJson<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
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

export function extractKnowledgePreview(
  content: string,
  title = "",
  fileName = "",
  signal?: AbortSignal
) {
  return requestJson<{ preview: KnowledgePreview }>("/api/knowledge/extract", {
    method: "POST",
    body: JSON.stringify({ content, title, file_name: fileName }),
    signal
  });
}

export function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
