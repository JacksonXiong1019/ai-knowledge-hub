export type KnowledgeStatus = "available" | "unavailable" | "draft";
export type ReviewStatus = "pending" | "approved" | "rejected" | "none";
export type KnowledgeSourceType = "manual" | "document" | "insight";
export type KnowledgeMediaType = "text" | "image" | "table" | "mixed";

export type KnowledgeItem = {
  id: number;
  title: string;
  category: string;
  tags: string[];
  status: KnowledgeStatus;
  content: string;
  summary: string;
  source_type: KnowledgeSourceType | string;
  source_name: string;
  media_type: KnowledgeMediaType | string;
  attachment_url: string;
  owner: string;
  reviewer: string;
  review_note: string;
  review_status: ReviewStatus;
  created_at: string;
  updated_at: string;
  last_used_at: string;
  usage_count: number;
  search_hits: number;
  chat_hits: number;
  quality_score: number;
  embedding?: number[];
};

export type KnowledgeVersion = Omit<
  KnowledgeItem,
  | "last_used_at"
  | "usage_count"
  | "search_hits"
  | "chat_hits"
  | "quality_score"
  | "embedding"
> & {
  id: number;
  knowledge_id: number;
  action_type: string;
  snapshot_at: string;
};

export type ExpertAgent = {
  id: number;
  name: string;
  description: string;
  system_prompt: string;
  model_name: string;
  temperature: number;
  scope_category: string;
  scope_tags: string[];
  source_ids: number[];
  source_count: number;
  key_topics: string[];
  coverage_summary: string;
  citations_enabled: boolean;
  auto_extract_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type AgentMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AgentSession = {
  id: number;
  agent_id: number;
  title: string;
  messages: AgentMessage[];
  last_sources: KnowledgeItem[];
  auto_insight_id: number | null;
  question_count: number;
  created_at: string;
  updated_at: string;
};

export type DashboardDistributionItem = {
  label: string;
  count: number;
};

export type DashboardMissQuestion = {
  query: string;
  created_at: string;
};

export type DashboardTrendItem = {
  day: string;
  count: number;
};

export type DashboardActivity = {
  id: number;
  kind: "import" | "agent";
  title: string;
  created_at: string;
};

export type DashboardData = {
  stats: {
    total: number;
    available: number;
    unavailable: number;
    draft: number;
    pending_review: number;
    imported: number;
    categories: number;
    total_usage: number;
    today_chat: number;
    agent_count: number;
    insight_drafts: number;
    stale_knowledge: number;
    ai_mode: string;
    retrieval_mode: string;
  };
  hot_items: KnowledgeItem[];
  recent_items: KnowledgeItem[];
  review_queue: KnowledgeItem[];
  miss_questions: DashboardMissQuestion[];
  recent_activity: DashboardActivity[];
  category_distribution: DashboardDistributionItem[];
  source_distribution: DashboardDistributionItem[];
  top_tags: DashboardDistributionItem[];
  usage_trend: DashboardTrendItem[];
};

export type AiConfig = {
  enabled: boolean;
  mode: "llm+grounded" | "hybrid-retrieval";
  model: string;
  base_url: string;
};

export type ImportIngestMeta = {
  extraction_strategy: string;
  ocr_used: boolean;
  page_count: number;
  empty_text?: boolean;
};

export type KnowledgePreview = Omit<
  KnowledgeItem,
  | "id"
  | "created_at"
  | "updated_at"
  | "last_used_at"
  | "usage_count"
  | "search_hits"
  | "chat_hits"
  | "embedding"
> & {
  ingest_meta?: ImportIngestMeta;
};

export type ChatAnswerResult = {
  question: string;
  answer: string;
  sources: KnowledgeItem[];
  session_id?: number | string;
  agent?: ExpertAgent | null;
  insight_candidate?: KnowledgePreview | KnowledgeItem | null;
  insight_saved?: boolean;
  insight_item?: KnowledgeItem | null;
};

export type ChatStreamResult = Pick<
  ChatAnswerResult,
  "question" | "answer" | "sources" | "session_id" | "agent"
>;

export type ChatStreamEvent =
  | { event: "status"; data: { phase: "answering" } }
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { data: ChatStreamResult } }
  | { event: "error"; data: { error: string } };

export type KnowledgeFilters = {
  query?: string;
  status?: string;
  category?: string;
  tag?: string;
  onlyAvailable?: boolean;
};
