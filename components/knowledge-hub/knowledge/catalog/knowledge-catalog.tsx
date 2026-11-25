"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  requestJson,
  reviewStatusLabel,
  statusLabel
} from "../../shared/client";
import {
  buildViewUrl,
  DEFAULT_KNOWLEDGE_CATEGORIES
} from "../../shared/routes";
import type { KnowledgeItem } from "../../../../lib/knowledge-types";
import { useHubToast } from "../../shell/knowledge-hub";
import KnowledgeSection, {
  type KnowledgeSectionFilters
} from "./knowledge-section";
import { reviewKnowledge, type ReviewDecision } from "../knowledge-review";
import { useKnowledgeImport } from "../import/use-knowledge-import";

const emptyFilters = { query: "", status: "", category: "", tag: "" };

export default function KnowledgeCatalog({
  initialItems,
  initialFilters
}: {
  initialItems: KnowledgeItem[];
  initialFilters: KnowledgeSectionFilters;
}) {
  const router = useRouter();
  const showToast = useHubToast();
  const [knowledge, setKnowledge] = useState(initialItems);
  const [filters, setFilters] = useState(initialFilters);
  const appliedFilters = useRef(initialFilters);
  const requestId = useRef(0);
  const importForm = useKnowledgeImport(refreshResults);

  const categoryOptions = [
    ...new Set([
      ...DEFAULT_KNOWLEDGE_CATEGORIES,
      ...initialItems.map((item) => item.category).filter(Boolean),
      ...knowledge.map((item) => item.category).filter(Boolean)
    ])
  ];

  /**
   * 仅最新一轮查询可以更新结果。导入等操作完成后，按上次成功应用的条件刷新，
   * 以保留筛选框里尚未提交的输入。
   */
  async function applyFilters(next = filters) {
    const id = ++requestId.current;
    const url = new URLSearchParams(next);
    try {
      const { items } = await requestJson<{ items: KnowledgeItem[] }>(
        `/api/knowledge?${url}`
      );
      if (id === requestId.current) {
        appliedFilters.current = next;
        setKnowledge(items);
      }
    } catch (error) {
      if (id === requestId.current) throw error;
    }
  }

  async function refreshResults() {
    await applyFilters(appliedFilters.current);
  }

  async function resetFilters() {
    setFilters(emptyFilters);
    await applyFilters(emptyFilters);
  }

  function track(item: KnowledgeItem, eventType: "view" | "search") {
    return requestJson(`/api/knowledge/${item.id}/track`, {
      method: "POST",
      body: JSON.stringify({
        event_type: eventType,
        query: eventType === "search" ? item.title : undefined
      })
    }).catch(() => {});
  }

  async function handleKnowledgeAction(action: string, item: KnowledgeItem) {
    if (action === "edit") {
      router.push(buildViewUrl("editor", { edit: item.id }));
      await track(item, "view");
      return;
    }
    if (action === "use") {
      await track(item, "search");
      const question = `请基于《${item.title}》总结核心要点，并给出落地建议。`;
      router.push(buildViewUrl("chat", { question }));
      return;
    }
    if (
      action === "delete" &&
      window.confirm(`确认删除《${item.title}》吗？`)
    ) {
      await requestJson(`/api/knowledge/${item.id}`, { method: "DELETE" });
      showToast("知识条目已删除");
      await refreshResults();
    }
  }

  async function handleReviewAction(
    item: KnowledgeItem,
    decision: ReviewDecision
  ) {
    const reviewed = await reviewKnowledge(item, decision, showToast, true);
    if (reviewed) {
      await refreshResults();
      router.push(buildViewUrl("editor", { edit: reviewed.id }));
    }
  }

  return (
    <KnowledgeSection
      knowledge={knowledge}
      filteredPendingCount={
        knowledge.filter((item) => item.review_status === "pending").length
      }
      filters={filters}
      setFilters={setFilters}
      applyFilters={applyFilters}
      resetFilters={resetFilters}
      categoryOptions={categoryOptions}
      hasActiveQuery={Boolean(filters.query.trim())}
      statusLabel={statusLabel}
      reviewStatusLabel={reviewStatusLabel}
      handleKnowledgeAction={handleKnowledgeAction}
      handleReviewAction={handleReviewAction}
      showToast={showToast}
      startNewKnowledge={() => router.push(buildViewUrl("editor"))}
      importFormProps={importForm}
    />
  );
}
