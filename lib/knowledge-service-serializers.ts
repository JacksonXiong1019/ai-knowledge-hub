import type {
  AgentSession,
  ExpertAgent,
  KnowledgeItem
} from "./knowledge-types";

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export function serializeKnowledgeRow(
  row: Record<string, unknown> | null | undefined
) {
  if (!row) return null;
  return {
    ...row,
    tags: JSON.parse(String(row.tags || "[]")),
    embedding: JSON.parse(String(row.embedding || "[]"))
  } as KnowledgeItem;
}

export function serializeKnowledgeVersionRow(
  row: Record<string, unknown> | null | undefined
) {
  if (!row) return null;
  return {
    ...row,
    tags: JSON.parse(String(row.tags || "[]"))
  };
}

export function serializeExpertAgentRow(
  row: Record<string, unknown> | null | undefined
) {
  if (!row) return null;
  return {
    ...row,
    scope_tags: JSON.parse(String(row.scope_tags || "[]")),
    source_ids: JSON.parse(String(row.source_ids || "[]")),
    key_topics: JSON.parse(String(row.key_topics || "[]")),
    temperature: Number(row.temperature ?? 0.2),
    citations_enabled: Boolean(Number(row.citations_enabled ?? 1)),
    auto_extract_enabled: Boolean(Number(row.auto_extract_enabled ?? 1))
  } as ExpertAgent;
}

export function serializeAgentSessionRow(
  row: Record<string, unknown> | null | undefined
) {
  if (!row) return null;
  return {
    ...row,
    messages: JSON.parse(String(row.messages || "[]")),
    last_sources: JSON.parse(String(row.last_sources || "[]"))
  } as AgentSession;
}

export function presentKnowledgeItem(
  item: KnowledgeItem | null
): KnowledgeItem | null {
  if (!item) return null;
  const { embedding, ...rest } = item;
  return clone(rest);
}

export function presentAgentItem(item: ExpertAgent | null) {
  if (!item) return null;
  return clone(item);
}
