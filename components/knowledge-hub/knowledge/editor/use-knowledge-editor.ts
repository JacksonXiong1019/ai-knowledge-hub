"use client";

import { useEffect, useRef, useState } from "react";
import { extractKnowledgePreview, requestJson } from "../../shared/client";
import { buildViewUrl } from "../../shared/routes";
import type {
  KnowledgeItem,
  KnowledgeStatus,
  ReviewStatus
} from "../../../../lib/knowledge-types";
import { useHubToast } from "../../shell/knowledge-hub";
import { reviewKnowledge, type ReviewDecision } from "../knowledge-review";

const blankFields = {
  id: "",
  title: "",
  category: "",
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

function summarizeSentences(text: unknown, limit = 4) {
  return String(text || "")
    .split(/\n+|(?<=[。！？!?；;])\s*/u)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function buildFaqCandidates(title: string, content: string) {
  const seeds = summarizeSentences(content, 3);
  return seeds.map((answer, index) => ({
    question: `${title || "当前知识"}的关键点 ${index + 1} 是什么？`,
    answer
  }));
}

export type EditorForm = typeof blankFields & {
  status: KnowledgeStatus;
  review_status: ReviewStatus;
  media_type: string;
};
function blankForm(): EditorForm {
  return {
    ...blankFields,
    status: "draft",
    review_status: "none",
    media_type: "text"
  };
}
function itemToForm(item: KnowledgeItem): EditorForm {
  return {
    ...blankForm(),
    id: String(item.id),
    title: item.title,
    category: item.category,
    status: item.status,
    review_status: item.review_status,
    tags: item.tags.join(", "),
    source_type: item.source_type,
    summary: item.summary,
    content: item.content,
    source_name: item.source_name,
    attachment_url: item.attachment_url,
    media_type: item.media_type,
    owner: item.owner,
    reviewer: item.reviewer,
    review_note: item.review_note
  };
}

/**
 * 管理一篇文档的编辑状态。保存或审核成功后，以服务端返回的条目更新表单和保存基线。
 * 路由切换到另一条知识时，由调用方重新挂载编辑器。
 */
export function useKnowledgeEditor(initialItem?: KnowledgeItem) {
  const showToast = useHubToast();
  const [form, setForm] = useState(() =>
    initialItem ? itemToForm(initialItem) : blankForm()
  );
  const [savedForm, setSavedForm] = useState(form);
  const [updatedAt, setUpdatedAt] = useState(initialItem?.updated_at || "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<EditorForm | null>(null);
  const lock = useRef(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(savedForm);

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function warnBeforeNavigation(event: MouseEvent) {
      const link = (event.target as Element).closest?.(
        "a[href]"
      ) as HTMLAnchorElement | null;
      if (
        !link ||
        link.target === "_blank" ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (
        link.href === window.location.href ||
        link.getAttribute("href")?.startsWith("#")
      )
        return;
      if (!window.confirm("有未保存的修改，确定离开编辑页吗？")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("click", warnBeforeNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", warnBeforeNavigation, true);
    };
  }, [dirty]);

  function updateForm<K extends keyof EditorForm>(
    key: K,
    value: EditorForm[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setUndo(null);
    setError("");
  }
  async function run(label: string, action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  function acceptSavedItem(item: KnowledgeItem) {
    const next = itemToForm(item);
    setForm(next);
    setSavedForm(next);
    setUpdatedAt(item.updated_at);
    setUndo(null);
    // Keep newly created documents reloadable without remounting the editor.
    window.history.replaceState(
      null,
      "",
      buildViewUrl("editor", { edit: item.id })
    );
  }
  async function persist() {
    if (!form.title.trim() || !form.content.trim())
      throw new Error("请填写标题和正文后再保存");
    const { item } = await requestJson<{ item: KnowledgeItem }>(
      form.id ? `/api/knowledge/${form.id}` : "/api/knowledge",
      { method: form.id ? "PUT" : "POST", body: JSON.stringify(form) }
    );
    acceptSavedItem(item);
    return item;
  }
  function save() {
    return run("保存中…", async () => {
      await persist();
      showToast("已保存");
    });
  }
  /** 如有未保存的改动，先写入正文和属性，再让审核接口记录该版本。 */
  function review(decision: ReviewDecision) {
    return run("更新审核状态…", async () => {
      if (decision === "submit" ? !form.owner.trim() : !form.reviewer.trim())
        throw new Error(
          decision === "submit"
            ? "请先在文档属性中填写负责人"
            : "请先在审核信息中填写审核人"
        );
      const fields =
        dirty || !form.id ? await persist() : { ...form, id: Number(form.id) };
      const item = await reviewKnowledge(fields, decision, showToast);
      if (item) acceptSavedItem(item);
    });
  }
  function assist(action: "extract" | "format" | "faq") {
    return run(action === "extract" ? "生成中…" : "整理中…", async () => {
      if (!form.content.trim()) throw new Error("请先填写正文");
      let next = { ...form };
      if (action === "extract") {
        const { preview } = await extractKnowledgePreview(
          form.content,
          form.title,
          form.source_name
        );
        next = {
          ...next,
          title: form.title || preview.title,
          category: form.category || preview.category,
          summary: preview.summary,
          tags: preview.tags.join(", ")
        };
      } else if (action === "format") {
        next.content = form.content
          .replace(/\r\n?/g, "\n")
          .split("\n")
          .map((line) => line.trimEnd())
          .join("\n")
          .replace(/\n{3,}/g, "\n\n");
      } else {
        const faqs = buildFaqCandidates(form.title, form.content);
        next.content = `${form.content.trimEnd()}\n\n## FAQ\n\n${faqs.map((faq) => `### ${faq.question}\n\n${faq.answer}`).join("\n\n")}`;
      }
      setUndo(form);
      setForm(next);
      showToast(
        action === "extract"
          ? "已生成摘要与标签，可在文档属性中修改"
          : action === "faq"
            ? "FAQ 草稿已追加到正文，请核对内容"
            : "已整理空行和行尾空格"
      );
    });
  }
  function duplicate() {
    setForm({
      ...form,
      id: "",
      title: `${form.title || "未命名知识"}（副本）`.slice(0, 120),
      status: "draft",
      review_status: "none",
      reviewer: "",
      review_note: ""
    });
    setSavedForm(blankForm());
    setUpdatedAt("");
    setUndo(null);
    setError("");
    window.history.replaceState(null, "", buildViewUrl("editor"));
    showToast("已复制为新草稿，保存后创建副本");
  }
  function reset() {
    if (dirty && !window.confirm("放弃未保存的修改并新建文档吗？")) return;
    const next = blankForm();
    setForm(next);
    setSavedForm(next);
    setUpdatedAt("");
    setUndo(null);
    setError("");
    window.history.replaceState(null, "", buildViewUrl("editor"));
  }
  return {
    form,
    updateForm,
    dirty,
    busy,
    error,
    updatedAt,
    save,
    review,
    assist,
    duplicate,
    reset,
    canUndo: Boolean(undo),
    undoAssist() {
      if (undo) setForm(undo);
      setUndo(null);
    }
  };
}
