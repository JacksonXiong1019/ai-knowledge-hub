"use client";

import type { ComponentProps, Dispatch, SetStateAction } from "react";
import { useEffect, useMemo, useState } from "react";
import { Button, Empty, Input, Tabs } from "@douyinfe/semi-ui";
import {
  IconCloudUploadStroked,
  IconFilter,
  IconPlus,
  IconSearch
} from "@douyinfe/semi-icons";
import type {
  KnowledgeItem,
  KnowledgeStatus,
  ReviewStatus
} from "../../lib/knowledge-types";
import { ImportFormContent } from "./import-section";

const TAB_KEYS = {
  all: "all",
  review: "review",
  enabled: "enabled"
};

function formatItemDate(value) {
  if (!value) return "暂无";
  return String(value).replace("T", " ").slice(0, 16);
}

function sourceLabel(sourceType) {
  if (sourceType === "manual") return "手动";
  if (sourceType === "document") return "文档";
  if (sourceType === "ai_extract") return "AI 提炼";
  return sourceType || "未设置";
}

type KnowledgeSectionFilters = {
  query: string;
  status: string;
  category: string;
  tag: string;
};

type KnowledgeSectionProps = {
  sectionId: string;
  isActive: boolean;
  setPanelRef: (node: HTMLElement | null) => void;
  filteredPendingCount: number;
  filters: KnowledgeSectionFilters;
  setFilters: Dispatch<SetStateAction<KnowledgeSectionFilters>>;
  applyFilters: (nextFilters?: KnowledgeSectionFilters) => Promise<unknown>;
  resetFilters: () => Promise<unknown>;
  categoryOptions: string[];
  hasActiveQuery: boolean;
  knowledge: KnowledgeItem[];
  statusLabel: (status: KnowledgeStatus | string) => string;
  reviewStatusLabel: (status: ReviewStatus | string) => string;
  handleKnowledgeAction: (
    action: string,
    item: KnowledgeItem
  ) => Promise<unknown>;
  handleReviewAction: (
    item: KnowledgeItem,
    decision: string
  ) => Promise<unknown>;
  showToast: (message: string) => void;
  startNewKnowledge: () => void;
  openImportCenter: () => void;
  useImportModal?: boolean;
  importFormProps?: ComponentProps<typeof ImportFormContent>;
};

export default function KnowledgeSection({
  sectionId,
  isActive,
  setPanelRef,
  filteredPendingCount,
  filters,
  setFilters,
  applyFilters,
  resetFilters,
  categoryOptions,
  hasActiveQuery,
  knowledge,
  statusLabel,
  reviewStatusLabel,
  handleKnowledgeAction,
  handleReviewAction,
  showToast,
  startNewKnowledge,
  openImportCenter,
  useImportModal,
  importFormProps
}: KnowledgeSectionProps) {
  const [activeTab, setActiveTab] = useState(TAB_KEYS.all);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const relationCounts = useMemo(
    () => ({
      [TAB_KEYS.all]: knowledge.length,
      [TAB_KEYS.review]: knowledge.filter(
        (item) =>
          item.review_status === "pending" ||
          item.review_status === "rejected" ||
          item.status === "draft"
      ).length,
      [TAB_KEYS.enabled]: knowledge.filter(
        (item) => item.status === "available"
      ).length
    }),
    [knowledge]
  );

  const displayedKnowledge = useMemo(() => {
    if (activeTab === TAB_KEYS.review) {
      return knowledge.filter(
        (item) =>
          item.review_status === "pending" ||
          item.review_status === "rejected" ||
          item.status === "draft"
      );
    }
    if (activeTab === TAB_KEYS.enabled) {
      return knowledge.filter((item) => item.status === "available");
    }
    return knowledge;
  }, [activeTab, knowledge]);

  const libraryItems = useMemo(
    () => [
      {
        label: "全部知识库",
        value: "",
        count: knowledge.length
      },
      ...categoryOptions.map((category) => ({
        label: category,
        value: category,
        count: knowledge.filter((item) => item.category === category).length
      }))
    ],
    [categoryOptions, knowledge]
  );

  async function activateCategory(category = "") {
    const nextFilters = {
      ...filters,
      category
    };
    setFilters(nextFilters);
    await applyFilters(nextFilters);
  }

  useEffect(() => {
    if (!importModalOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setImportModalOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [importModalOpen]);

  function handleOpenImport() {
    if (useImportModal) {
      setImportModalOpen(true);
      return;
    }
    openImportCenter();
  }

  function closeImportModal() {
    setImportModalOpen(false);
  }

  async function handleImportFile() {
    const succeeded = await importFormProps.parseSelectedFile();
    if (succeeded) {
      closeImportModal();
    }
  }

  async function handleImportText() {
    const succeeded = await importFormProps.extractFromPastedText();
    if (succeeded) {
      closeImportModal();
    }
  }

  return (
    <section
      id={sectionId}
      ref={setPanelRef}
      className={`panel ${isActive ? "active" : ""}`}
    >
      <div className="docs-page-shell">
        <aside className="docs-page-sidebar">
          <div className="docs-page-sidebar-head">
            <span className="docs-page-sidebar-title">全部知识库</span>
            <span className="docs-page-sidebar-meta">{knowledge.length}</span>
          </div>

          <div className="docs-page-sidebar-list">
            {libraryItems.map((item) => (
              <button
                key={item.label}
                type="button"
                className={`docs-page-sidebar-item ${
                  filters.category === item.value ? "active" : ""
                }`}
                onClick={() =>
                  activateCategory(item.value).catch((error) =>
                    showToast(error.message)
                  )
                }
              >
                <span>{item.label}</span>
                <strong>{item.count}</strong>
              </button>
            ))}
          </div>

          <div className="docs-page-sidebar-foot">
            <Button
              theme="borderless"
              type="tertiary"
              size="small"
              icon={<IconFilter />}
              onClick={() =>
                setActiveTab((current) =>
                  current === TAB_KEYS.review ? TAB_KEYS.all : TAB_KEYS.review
                )
              }
            >
              {filteredPendingCount
                ? `待审核 ${filteredPendingCount}`
                : "切换待审核"}
            </Button>
          </div>
        </aside>

        <article className="docs-page-main">
          <div className="docs-page-head">
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              type="line"
              size="small"
              tabBarClassName="docs-tabs-bar"
              contentStyle={{ padding: 0 }}
              tabBarExtraContent={
                <div className="docs-head-actions">
                  <Button
                    size="small"
                    theme="borderless"
                    type="tertiary"
                    icon={<IconCloudUploadStroked />}
                    onClick={handleOpenImport}
                  >
                    导入文档
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    icon={<IconPlus />}
                    onClick={startNewKnowledge}
                  >
                    新建知识
                  </Button>
                </div>
              }
            >
              <Tabs.TabPane
                itemKey={TAB_KEYS.all}
                tab={`归我所有 ${relationCounts[TAB_KEYS.all]}`}
              />
              <Tabs.TabPane
                itemKey={TAB_KEYS.review}
                tab={`我参与的 ${relationCounts[TAB_KEYS.review]}`}
              />
              <Tabs.TabPane
                itemKey={TAB_KEYS.enabled}
                tab={`Agent 可用 ${relationCounts[TAB_KEYS.enabled]}`}
              />
            </Tabs>
          </div>

          <div className="docs-filter-row">
            <Input
              size="small"
              showClear
              className="docs-filter-search"
              prefix={<IconSearch />}
              value={filters.query}
              placeholder="搜索标题、摘要、标签或 FAQ"
              onChange={(value) =>
                setFilters((current) => ({
                  ...current,
                  query: value
                }))
              }
              onEnterPress={() =>
                applyFilters().catch((error) => showToast(error.message))
              }
            />
            <Input
              size="small"
              showClear
              className="docs-filter-tag"
              value={filters.tag}
              placeholder="标签筛选"
              onChange={(value) =>
                setFilters((current) => ({
                  ...current,
                  tag: value
                }))
              }
            />
            <div className="docs-filter-select">
              <select
                value={filters.status}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    status: event.target.value
                  }))
                }
              >
                <option value="">全部状态</option>
                <option value="available">可用</option>
                <option value="draft">草稿</option>
                <option value="unavailable">不可用</option>
              </select>
            </div>
            <Button
              size="small"
              type="primary"
              onClick={() =>
                applyFilters().catch((error) => showToast(error.message))
              }
            >
              搜索
            </Button>
            <Button
              size="small"
              theme="borderless"
              type="tertiary"
              onClick={() =>
                resetFilters().catch((error) => showToast(error.message))
              }
            >
              重置
            </Button>
          </div>

          <div className="docs-list-shell">
            <div className="docs-list-header">
              <span className="docs-col-title">标题</span>
              <span>标签</span>
              <span>来源</span>
              <span>状态</span>
              <span>热度</span>
              <span>修改时间</span>
              <span>操作</span>
            </div>

            {displayedKnowledge.length ? (
              <div className="docs-list-body">
                {displayedKnowledge.map((item) => {
                  const canSubmit =
                    item.status !== "available" &&
                    item.review_status !== "pending";
                  const canApproveReject = item.review_status === "pending";

                  return (
                    <article className="docs-list-row" key={item.id}>
                      <div className="docs-col-title docs-entry-copy">
                        <strong>{item.title}</strong>
                        <p>{item.summary || "暂无摘要，建议补充知识概要。"}</p>
                        <span>
                          {item.category || "未分类"}
                          {item.owner ? ` · ${item.owner}` : ""}
                        </span>
                      </div>

                      <div className="docs-chip-list">
                        {(item.tags || []).length ? (
                          (item.tags || []).slice(0, 3).map((tag) => (
                            <span
                              className="docs-chip"
                              key={`${item.id}-${tag}`}
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="docs-chip muted">未打标签</span>
                        )}
                      </div>

                      <span className="docs-muted-cell">
                        {sourceLabel(item.source_type)}
                      </span>

                      <div className="docs-status-stack">
                        <span className={`status-badge status-${item.status}`}>
                          {statusLabel(item.status)}
                        </span>
                        <span
                          className={`status-badge review-badge review-${item.review_status || "none"}`}
                        >
                          {reviewStatusLabel(item.review_status)}
                        </span>
                      </div>

                      <strong className="docs-heat-cell">
                        {item.usage_count || 0}
                      </strong>

                      <span className="docs-muted-cell">
                        {formatItemDate(item.updated_at)}
                      </span>

                      <div className="docs-row-actions">
                        <Button
                          size="small"
                          theme="borderless"
                          type="tertiary"
                          onClick={() =>
                            handleKnowledgeAction("edit", item).catch((error) =>
                              showToast(error.message)
                            )
                          }
                        >
                          编辑
                        </Button>
                        <Button
                          size="small"
                          theme="borderless"
                          type="tertiary"
                          onClick={() =>
                            handleKnowledgeAction("use", item).catch((error) =>
                              showToast(error.message)
                            )
                          }
                        >
                          问答
                        </Button>
                        {canSubmit ? (
                          <Button
                            size="small"
                            theme="borderless"
                            type="tertiary"
                            onClick={() =>
                              handleReviewAction(item, "submit").catch(
                                (error) => showToast(error.message)
                              )
                            }
                          >
                            提审
                          </Button>
                        ) : null}
                        {canApproveReject ? (
                          <Button
                            size="small"
                            theme="borderless"
                            type="tertiary"
                            onClick={() =>
                              handleReviewAction(item, "approve").catch(
                                (error) => showToast(error.message)
                              )
                            }
                          >
                            启用
                          </Button>
                        ) : null}
                        {canApproveReject ? (
                          <Button
                            size="small"
                            theme="borderless"
                            type="tertiary"
                            onClick={() =>
                              handleReviewAction(item, "reject").catch(
                                (error) => showToast(error.message)
                              )
                            }
                          >
                            禁用
                          </Button>
                        ) : null}
                        <Button
                          size="small"
                          theme="borderless"
                          type="danger"
                          onClick={() =>
                            handleKnowledgeAction("delete", item).catch(
                              (error) => showToast(error.message)
                            )
                          }
                        >
                          删除
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="docs-empty-wrap">
                <Empty
                  imageStyle={{ width: 132, height: 132 }}
                  title="当前暂无匹配知识"
                  description={
                    hasActiveQuery
                      ? "没有找到符合当前搜索条件的知识，可以放宽筛选或直接新建。"
                      : "知识列表还没有内容，可以从导入文档或新建知识开始。"
                  }
                >
                  <div className="docs-empty-actions">
                    <Button
                      size="small"
                      type="primary"
                      onClick={startNewKnowledge}
                    >
                      新建知识
                    </Button>
                    <Button
                      size="small"
                      theme="borderless"
                      type="tertiary"
                      onClick={handleOpenImport}
                    >
                      导入文档
                    </Button>
                  </div>
                </Empty>
              </div>
            )}
          </div>
        </article>
      </div>

      {useImportModal && importModalOpen ? (
        <div className="agent-builder-overlay" onClick={closeImportModal}>
          <article
            className="surface-card agent-builder-modal import-entry-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-entry-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="card-head">
              <div>
                <p className="card-label">Knowledge Import</p>
                <h4 id="import-entry-title">导入文档</h4>
                <p className="recent-meta import-card-copy">
                  把文件或原文直接导入到当前知识库。
                </p>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={closeImportModal}
              >
                关闭
              </button>
            </div>

            <ImportFormContent
              {...importFormProps}
              parseSelectedFile={handleImportFile}
              extractFromPastedText={handleImportText}
            />
          </article>
        </div>
      ) : null}
    </section>
  );
}
