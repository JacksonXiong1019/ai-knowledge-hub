"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  IconArrowLeft,
  IconChevronDown,
  IconCopy,
  IconMore,
  IconPlus,
  IconSetting,
  IconUndo
} from "@douyinfe/semi-icons";
import {
  formatDate,
  reviewStatusLabel,
  statusLabel
} from "../../shared/client";
import { DEFAULT_KNOWLEDGE_CATEGORIES, SECTION_IDS } from "../../shared/routes";
import type { KnowledgeStatus } from "../../../../lib/knowledge-types";
import type { useKnowledgeEditor } from "./use-knowledge-editor";
import styles from "./knowledge-editor-section.module.css";

type EditorSectionProps = { editor: ReturnType<typeof useKnowledgeEditor> };

export default function KnowledgeEditorSection({ editor }: EditorSectionProps) {
  const { form, updateForm, busy, dirty } = editor;
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [menu, setMenu] = useState<"assist" | "more" | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const ownerRef = useRef<HTMLInputElement>(null);
  const reviewerRef = useRef<HTMLInputElement>(null);
  const canApprove = Boolean(form.id) && form.review_status === "pending";
  const canSubmit =
    form.status !== "available" && form.review_status !== "pending";

  useLayoutEffect(() => {
    function resize() {
      [titleRef.current, contentRef.current].forEach((field) => {
        if (!field) return;
        field.style.height = "auto";
        field.style.height = `${field.scrollHeight}px`;
      });
    }
    resize();
    const observer = new ResizeObserver(resize);
    if (contentRef.current) observer.observe(contentRef.current.parentElement!);
    return () => observer.disconnect();
  }, [form.title, form.content, propertiesOpen]);

  useEffect(() => {
    if (!menu) return;
    function closeOnOutside(event: PointerEvent) {
      if (!toolbarRef.current?.contains(event.target as Node)) setMenu(null);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        toolbarRef.current
          ?.querySelector<HTMLButtonElement>(`[data-menu="${menu}"]`)
          ?.focus();
        setMenu(null);
      }
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);

  function doReview(decision: "submit" | "approve" | "reject") {
    if (decision === "submit" ? !form.owner.trim() : !form.reviewer.trim()) {
      setPropertiesOpen(true);
      if (decision !== "submit") setReviewOpen(true);
      requestAnimationFrame(() =>
        (decision === "submit" ? ownerRef : reviewerRef).current?.focus()
      );
    }
    void editor.review(decision);
  }

  return (
    <section
      id={SECTION_IDS.editor}
      className={`panel active ${styles.root}`}
      aria-label="知识编辑器"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void editor.save();
        }}
      >
        <header className={styles.header}>
          <div className={styles.location}>
            <Link href="/knowledge" className={styles.back}>
              <IconArrowLeft aria-hidden="true" />
              知识库
            </Link>
            <span className={styles.slash}>/</span>
            <span className={styles.documentName}>
              {form.id ? form.title : "新建知识"}
            </span>
            <span className={styles.status} data-status={form.status}>
              {statusLabel(form.status)}
            </span>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.saveState} role="status">
              {busy ||
                (dirty ? "有未保存的修改" : form.id ? "已保存" : "尚未保存")}
            </span>
            <button
              className={styles.primary}
              type="submit"
              disabled={Boolean(busy) || (!dirty && Boolean(form.id))}
            >
              保存
            </button>
            {canSubmit && (
              <button
                type="button"
                className={styles.button}
                disabled={Boolean(busy)}
                onClick={() => doReview("submit")}
              >
                提交审核
              </button>
            )}
            {canApprove && (
              <button
                type="button"
                className={styles.button}
                disabled={Boolean(busy)}
                onClick={() => doReview("approve")}
              >
                审核通过
              </button>
            )}
          </div>
        </header>
        {editor.error && (
          <p className={styles.error} role="alert">
            {editor.error}
          </p>
        )}
        <fieldset className={styles.workspace} disabled={Boolean(busy)}>
          <div ref={toolbarRef} className={styles.toolbar}>
            <div className={styles.tools}>
              <div className={styles.menuAnchor}>
                <button
                  type="button"
                  data-menu="assist"
                  className={styles.tool}
                  aria-expanded={menu === "assist"}
                  aria-controls="editor-assist"
                  onClick={() => setMenu(menu === "assist" ? null : "assist")}
                >
                  辅助编辑
                  <IconChevronDown aria-hidden="true" size="small" />
                </button>
                {menu === "assist" && (
                  <div id="editor-assist" className={styles.menu}>
                    <button
                      type="button"
                      disabled={!form.content.trim()}
                      onClick={() => {
                        setMenu(null);
                        void editor.assist("extract");
                      }}
                    >
                      生成摘要与标签
                    </button>
                    <button
                      type="button"
                      disabled={!form.content.trim()}
                      onClick={() => {
                        setMenu(null);
                        void editor.assist("format");
                      }}
                    >
                      整理空行与空格
                    </button>
                    <button
                      type="button"
                      disabled={!form.content.trim()}
                      onClick={() => {
                        setMenu(null);
                        void editor.assist("faq");
                      }}
                    >
                      追加 FAQ 草稿
                    </button>
                  </div>
                )}
              </div>
              {editor.canUndo && (
                <button
                  type="button"
                  className={styles.tool}
                  onClick={editor.undoAssist}
                >
                  <IconUndo aria-hidden="true" />
                  撤销辅助修改
                </button>
              )}
            </div>
            <div className={styles.tools}>
              <button
                type="button"
                className={styles.tool}
                aria-expanded={propertiesOpen}
                aria-controls="editor-properties"
                onClick={() => setPropertiesOpen(!propertiesOpen)}
              >
                <IconSetting aria-hidden="true" />
                文档属性
              </button>
              <div className={styles.menuAnchor}>
                <button
                  type="button"
                  data-menu="more"
                  aria-label="更多操作"
                  aria-expanded={menu === "more"}
                  aria-controls="editor-more"
                  className={styles.iconButton}
                  onClick={() => setMenu(menu === "more" ? null : "more")}
                >
                  <IconMore aria-hidden="true" />
                </button>
                {menu === "more" && (
                  <div
                    id="editor-more"
                    className={`${styles.menu} ${styles.menuRight}`}
                  >
                    <button
                      type="button"
                      disabled={!form.content.trim()}
                      onClick={() => {
                        setMenu(null);
                        editor.duplicate();
                      }}
                    >
                      <IconCopy aria-hidden="true" />
                      复制为草稿
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        editor.reset();
                        titleRef.current?.focus();
                      }}
                    >
                      <IconPlus aria-hidden="true" />
                      新建空白文档
                    </button>
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenu(null);
                          doReview("reject");
                        }}
                      >
                        驳回并退回草稿
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className={styles.layout} data-properties={propertiesOpen}>
            <article className={styles.document} aria-label="文档内容">
              <textarea
                ref={titleRef}
                aria-label="知识标题"
                className={styles.title}
                rows={1}
                maxLength={120}
                placeholder="无标题文档"
                value={form.title}
                onChange={(event) =>
                  updateForm("title", event.target.value.replace(/\n/g, ""))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    contentRef.current?.focus();
                  }
                }}
              />
              <div className={styles.documentMeta}>
                <span>{form.category || "未分类"}</span>
                <span aria-hidden="true">·</span>
                <span>{form.owner || "未设置负责人"}</span>
              </div>
              <textarea
                ref={contentRef}
                aria-label="知识正文"
                className={styles.content}
                rows={16}
                maxLength={200000}
                placeholder="从这里开始写正文…"
                value={form.content}
                onChange={(event) => updateForm("content", event.target.value)}
              />
              <footer className={styles.documentFoot}>
                <span>
                  {form.content
                    .replace(/\s/g, "")
                    .length.toLocaleString("zh-CN")}{" "}
                  字
                </span>
                <span>
                  {editor.updatedAt
                    ? `更新于 ${formatDate(editor.updatedAt)}`
                    : "新文档"}
                </span>
              </footer>
            </article>
            {propertiesOpen && (
              <aside
                id="editor-properties"
                className={styles.properties}
                aria-label="文档属性"
              >
                <h3>文档属性</h3>
                <label className={styles.field}>
                  <span>所属分类</span>
                  <input
                    list="editor-categories"
                    value={form.category}
                    maxLength={80}
                    placeholder="选择或输入分类"
                    onChange={(event) =>
                      updateForm("category", event.target.value)
                    }
                  />
                  <datalist id="editor-categories">
                    {DEFAULT_KNOWLEDGE_CATEGORIES.map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                </label>
                <label className={styles.field}>
                  <span>标签</span>
                  <input
                    value={form.tags}
                    placeholder="用逗号分隔"
                    onChange={(event) => updateForm("tags", event.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  <span>负责人</span>
                  <input
                    ref={ownerRef}
                    value={form.owner}
                    maxLength={80}
                    placeholder="填写姓名"
                    onChange={(event) =>
                      updateForm("owner", event.target.value)
                    }
                  />
                </label>
                <label className={styles.field}>
                  <span>状态</span>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      updateForm(
                        "status",
                        event.target.value as KnowledgeStatus
                      )
                    }
                  >
                    <option value="draft">草稿</option>
                    <option value="available">可用</option>
                    <option value="unavailable">不可用</option>
                  </select>
                </label>
                <label className={`${styles.field} ${styles.summary}`}>
                  <span>摘要</span>
                  <textarea
                    rows={5}
                    value={form.summary}
                    maxLength={2000}
                    placeholder="简要概括文档内容"
                    onChange={(event) =>
                      updateForm("summary", event.target.value)
                    }
                  />
                </label>
                <details
                  className={styles.details}
                  open={reviewOpen}
                  onToggle={(event) => setReviewOpen(event.currentTarget.open)}
                >
                  <summary>
                    审核信息
                    <span>
                      {form.review_status === "none"
                        ? "未提交"
                        : reviewStatusLabel(form.review_status)}
                    </span>
                  </summary>
                  <div className={styles.detailFields}>
                    <label className={styles.field}>
                      <span>审核人</span>
                      <input
                        ref={reviewerRef}
                        maxLength={80}
                        value={form.reviewer}
                        placeholder="填写姓名"
                        onChange={(event) =>
                          updateForm("reviewer", event.target.value)
                        }
                      />
                    </label>
                    <label className={styles.field}>
                      <span>审核说明</span>
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={form.review_note}
                        placeholder="变更原因或审核意见"
                        onChange={(event) =>
                          updateForm("review_note", event.target.value)
                        }
                      />
                    </label>
                  </div>
                </details>
                <details className={styles.details}>
                  <summary>来源信息</summary>
                  <div className={styles.detailFields}>
                    <label className={styles.field}>
                      <span>来源类型</span>
                      <select
                        value={form.source_type}
                        onChange={(event) =>
                          updateForm("source_type", event.target.value)
                        }
                      >
                        <option value="manual">手动录入</option>
                        <option value="document">文档导入</option>
                        <option value="insight">对话提炼</option>
                        {!["manual", "document", "insight"].includes(
                          form.source_type
                        ) && (
                          <option value={form.source_type}>
                            {form.source_type}
                          </option>
                        )}
                      </select>
                    </label>
                    <p className={styles.sourceName}>
                      {form.source_name || "暂无来源文件"}
                    </p>
                  </div>
                </details>
              </aside>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );
}
