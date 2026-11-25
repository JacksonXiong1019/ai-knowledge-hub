export const SECTION_IDS = {
  dashboard: "dashboard-panel",
  knowledge: "knowledge-panel",
  editor: "editor-panel",
  import: "import-panel",
  agents: "agents-panel",
  chat: "chat-panel",
  skills: "skills-panel",
  analytics: "analytics-panel",
  settings: "settings-panel"
} as const;

export const VIEW_PATHS = {
  dashboard: "/dashboard",
  knowledge: "/knowledge",
  editor: "/editor",
  import: "/import",
  agents: "/agents",
  chat: "/chat",
  skills: "/skills",
  analytics: "/analytics",
  settings: "/settings"
} as const;

export type KnowledgeHubView = keyof typeof VIEW_PATHS;

export type HubSearchParams = Record<string, string | string[] | undefined>;

/** 重复的查询参数取第一个值，与浏览器的 `URLSearchParams.get()` 一致。 */
export function readQueryParam(params: HubSearchParams, key: string) {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export const SIDEBAR_STORAGE_KEY = "ai-knowledge-hub:sidebar-collapsed";
export const SIDEBAR_WIDTH_STORAGE_KEY = "ai-knowledge-hub:sidebar-width";
export const DEFAULT_SIDEBAR_WIDTH = 244;
export const MIN_SIDEBAR_WIDTH = 220;
export const MAX_SIDEBAR_WIDTH = 720;

export const DEFAULT_KNOWLEDGE_CATEGORIES = [
  "对话洞察",
  "研发部门",
  "测试部门",
  "产品部门",
  "运营部门",
  "市场部门",
  "人力资源部",
  "财务部门",
  "法务合规部",
  "行政部门",
  "其他部门"
] as const;

/** 构造工作台内部链接，省略空参数并对知识 ID、搜索词等参数统一编码。 */
export function buildViewUrl(
  view: keyof typeof VIEW_PATHS,
  params: Record<string, string | number | null | undefined> = {}
) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value == null) return;
    const normalized = String(value).trim();
    if (!normalized) return;
    search.set(key, normalized);
  });
  const query = search.toString();
  return query ? `${VIEW_PATHS[view]}?${query}` : VIEW_PATHS[view];
}
