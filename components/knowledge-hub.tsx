// @ts-nocheck
"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, lazy, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

const emptyForm = {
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

const defaultPreviewMeta = {
  fileName: "",
  sourceType: "manual"
};

const defaultChatLog = [
  {
    role: "assistant",
    content:
      "欢迎使用专家 Agent。你可以直接询问制度、流程、SOP、导入策略或平台设计问题。",
    sources: []
  }
];

const SECTION_IDS = {
  dashboard: "dashboard-panel",
  knowledge: "knowledge-panel",
  import: "import-panel",
  agent: "agent-panel"
};

const VIEW_PATHS = {
  dashboard: "/dashboard",
  knowledge: "/knowledge",
  import: "/import",
  agent: "/agent"
};

function buildViewUrl(view, params = {}) {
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

function statusLabel(status) {
  if (status === "available") return "可用";
  if (status === "draft") return "草稿";
  return "不可用";
}

function reviewStatusLabel(status) {
  if (status === "approved") return "已通过";
  if (status === "rejected") return "已驳回";
  if (status === "pending") return "待审核";
  return "未设置";
}

function versionActionLabel(action) {
  if (action === "create") return "创建条目";
  if (action === "update") return "更新内容";
  if (action === "submit_review") return "提交审核";
  if (action === "approve") return "审核通过";
  if (action === "reject") return "驳回退回";
  if (action === "seed") return "初始化导入";
  return "变更记录";
}

function formatDate(value) {
  if (!value) return "暂无";
  return String(value).replace("T", " ").slice(0, 16);
}

function formatFileSize(bytes) {
  const value = Number(bytes || 0);
  if (!value) return "暂无";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function qualityLabel(score) {
  const value = Number(score || 0);
  if (value >= 60) return "高质量";
  if (value >= 36) return "可直接补充";
  return "需完善";
}

async function requestJson(url, options = {}) {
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

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsDataURL(file);
  });
}

const KnowledgeSection = lazy(
  () => import("./knowledge-hub-sections/knowledge-section")
);
const ImportSection = lazy(
  () => import("./knowledge-hub-sections/import-section")
);
const AgentSection = lazy(() => import("./knowledge-hub-sections/agent-section"));

function SectionFallback({ title, copy }) {
  return (
    <section className="panel active">
      <article className="surface-card section-skeleton">
        <div className="section-skeleton-bar wide" />
        <div className="section-skeleton-bar medium" />
        <div className="section-skeleton-grid">
          <div className="section-skeleton-block" />
          <div className="section-skeleton-block" />
        </div>
        <div>
          <p className="eyebrow">{title}</p>
          <p className="inline-note">{copy}</p>
        </div>
      </article>
    </section>
  );
}

export default function KnowledgeHub({
  initialDashboard = null,
  initialKnowledge = [],
  initialConfig = null,
  initialAgents = [],
  initialAgentSessions = [],
  initialAgentInsights = [],
  bootstrapped = false,
  initialView = "dashboard",
  routeMode = false
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const [view, setView] = useState(initialView);
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [knowledge, setKnowledge] = useState(initialKnowledge);
  const [config, setConfig] = useState(initialConfig);
  const [filters, setFilters] = useState({
    query: "",
    status: "",
    category: "",
    tag: ""
  });
  const [form, setForm] = useState(emptyForm);
  const [importText, setImportText] = useState("");
  const [preview, setPreview] = useState(null);
  const [importMeta, setImportMeta] = useState(defaultPreviewMeta);
  const [selectedFile, setSelectedFile] = useState(null);
  const [chatLog, setChatLog] = useState(defaultChatLog);
  const [chatQuestion, setChatQuestion] = useState("");
  const [questionHistory, setQuestionHistory] = useState([]);
  const [latestInsight, setLatestInsight] = useState(null);
  const [latestInsightSaved, setLatestInsightSaved] = useState(false);
  const [expertAgents, setExpertAgents] = useState(initialAgents);
  const [agentSessions, setAgentSessions] = useState(initialAgentSessions);
  const [agentInsights, setAgentInsights] = useState(initialAgentInsights);
  const [activeAgentId, setActiveAgentId] = useState(
    initialAgents[0]?.id ? String(initialAgents[0].id) : ""
  );
  const [agentSessionId, setAgentSessionId] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [versionHistory, setVersionHistory] = useState([]);
  const [versionLoading, setVersionLoading] = useState(false);
  const [toast, setToast] = useState("");
  const panelRefs = useRef({});
  const pendingScrollView = useRef("");
  const handledEditId = useRef("");
  const handledAutoQuestion = useRef("");
  const fileInputRef = useRef(null);
  const titleInputRef = useRef(null);
  const chatInputRef = useRef(null);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    setExpertAgents(initialAgents);
    setAgentSessions(initialAgentSessions);
    setAgentInsights(initialAgentInsights);
    setActiveAgentId(
      (current) =>
        current || (initialAgents[0]?.id ? String(initialAgents[0].id) : "")
    );
  }, [initialAgents, initialAgentInsights, initialAgentSessions]);

  useEffect(() => {
    if (bootstrapped) {
      return undefined;
    }

    let cancelled = false;

    async function init() {
      try {
        const [configResponse, dashboardResponse, knowledgeResponse] =
          await Promise.all([
            requestJson("/api/config"),
            requestJson("/api/dashboard"),
            requestJson("/api/knowledge")
          ]);

        if (cancelled) return;
        setConfig(configResponse.config);
        setDashboard(dashboardResponse.data);
        setKnowledge(knowledgeResponse.items);
      } catch (error) {
        if (!cancelled) {
          showToast(error.message);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [bootstrapped]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!pendingScrollView.current || pendingScrollView.current !== view) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      const target = panelRefs.current[view];
      if (target) {
        const reducedMotion = window.matchMedia?.(
          "(prefers-reduced-motion: reduce)"
        )?.matches;
        target.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "start"
        });
      }
      pendingScrollView.current = "";
    }, 40);

    return () => window.clearTimeout(timer);
  }, [view]);

  function showToast(message) {
    setToast(message);
  }

  const hydrateEditorSelection = useEffectEvent((item) => {
    fillEditor(item);
  });

  const queueAutoQuestion = useEffectEvent((question) => {
    askQuestion(question).catch((error) => showToast(error.message));
  });

  const bootstrapAgentWorkspace = useEffectEvent((agentId) => {
    loadAgentWorkspace(agentId).catch((error) => showToast(error.message));
  });

  function focusEditorTitle() {
    window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 40);
  }

  function focusChatComposer() {
    window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 40);
  }

  function triggerFilePicker() {
    fileInputRef.current?.click();
  }

  function openView(nextView, options = {}) {
    const { scroll = false, params = {} } = options;
    if (routeMode) {
      const targetUrl = buildViewUrl(nextView, params);
      const currentUrl = searchParamsKey
        ? `${pathname}?${searchParamsKey}`
        : pathname;
      if (targetUrl !== currentUrl) {
        router.push(targetUrl);
      }
      return;
    }
    pendingScrollView.current = scroll ? nextView : "";
    setView(nextView);
  }

  useEffect(() => {
    if (!routeMode || view !== "knowledge") {
      return undefined;
    }

    const editId = searchParams.get("edit") || "";
    if (!editId) {
      handledEditId.current = "";
      resetEditor();
      return undefined;
    }
    if (handledEditId.current === editId) {
      return undefined;
    }

    handledEditId.current = editId;
    let cancelled = false;

    async function hydrateEditor() {
      try {
        const response = await requestJson(`/api/knowledge/${editId}`);
        if (!cancelled) {
          hydrateEditorSelection(response.item);
        }
      } catch (error) {
        if (!cancelled) {
          showToast(error.message);
        }
      }
    }

    hydrateEditor();
    return () => {
      cancelled = true;
    };
  }, [routeMode, view, searchParams, searchParamsKey]);

  useEffect(() => {
    if (!routeMode || view !== "agent") {
      return undefined;
    }

    const question = searchParams.get("question") || "";
    if (!question) {
      handledAutoQuestion.current = "";
      return undefined;
    }
    if (handledAutoQuestion.current === question) {
      return undefined;
    }

    handledAutoQuestion.current = question;
    queueAutoQuestion(question);
    return undefined;
  }, [routeMode, view, searchParams, searchParamsKey]);

  useEffect(() => {
    if (view !== "agent") {
      return undefined;
    }
    if (
      bootstrapped &&
      (expertAgents.length || agentInsights.length || agentSessions.length)
    ) {
      return undefined;
    }

    bootstrapAgentWorkspace(activeAgentId);
    return undefined;
  }, [
    activeAgentId,
    agentInsights.length,
    agentSessions.length,
    bootstrapped,
    expertAgents.length,
    view
  ]);

  async function loadAgentWorkspace(agentId = "") {
    const query = agentId ? `?agent_id=${encodeURIComponent(agentId)}` : "";
    const response = await requestJson(`/api/agents${query}`);
    setExpertAgents(response.agents || []);
    setAgentSessions(response.sessions || []);
    setAgentInsights(response.insights || []);

    if (agentId) {
      setActiveAgentId(String(agentId));
      const matchingSession = (response.sessions || []).find(
        (item) => String(item.agent_id) === String(agentId)
      );
      if (matchingSession) {
        setAgentSessionId(String(matchingSession.id));
      }
    } else {
      setActiveAgentId(
        (current) =>
          current ||
          (response.agents?.[0]?.id ? String(response.agents[0].id) : "")
      );
    }
  }

  async function generateAgentNow() {
    setAgentBusy(true);
    try {
      const response = await requestJson("/api/agents", {
        method: "POST",
        body: JSON.stringify({})
      });
      const agent = response.agent;
      setExpertAgents((current) => [
        agent,
        ...current.filter((item) => Number(item.id) !== Number(agent.id))
      ]);
      setActiveAgentId(String(agent.id));
      setAgentSessionId("");
      await loadAgentWorkspace(agent.id);
      showToast("已根据知识库生成专家 Agent");
      return agent.id;
    } finally {
      setAgentBusy(false);
    }
  }

  async function ensureActiveAgent() {
    if (activeAgentId) return String(activeAgentId);
    if (expertAgents[0]?.id) {
      const fallbackId = String(expertAgents[0].id);
      setActiveAgentId(fallbackId);
      return fallbackId;
    }
    const generatedId = await generateAgentNow();
    return String(generatedId);
  }

  async function activateAgent(nextAgentId) {
    if (!nextAgentId) return;
    setChatLog(defaultChatLog);
    setAgentSessionId("");
    await loadAgentWorkspace(nextAgentId);
    showToast("已切换到新的专家 Agent");
  }

  function resetAgentSession() {
    setChatLog(defaultChatLog);
    setAgentSessionId("");
    setLatestInsight(null);
    setLatestInsightSaved(false);
    focusChatComposer();
  }

  async function askQuestion(questionInput) {
    const question = String(questionInput || "").trim();
    if (!question) {
      showToast("先输入一个问题");
      return;
    }

    const agentId = await ensureActiveAgent();
    if (!routeMode) {
      openView("agent", { scroll: true });
    }
    setChatLog((current) => [
      ...current,
      { role: "user", content: question, sources: [] }
    ]);
    setQuestionHistory((current) =>
      [question, ...current.filter((item) => item !== question)].slice(0, 6)
    );
    setChatQuestion("");
    setAgentBusy(true);

    try {
      const response = await requestJson("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          question,
          agent_id: agentId,
          session_id: agentSessionId
        })
      });
      const data = response.data;
      setChatLog((current) => [
        ...current,
        { role: "assistant", content: data.answer, sources: data.sources || [] }
      ]);
      setLatestInsight(data.insight_candidate);
      setLatestInsightSaved(Boolean(data.insight_saved));
      if (data.agent?.id) {
        setActiveAgentId(String(data.agent.id));
      }
      if (data.session_id) {
        setAgentSessionId(String(data.session_id));
      }
      if (data.session) {
        setAgentSessions((current) => [
          data.session,
          ...current.filter(
            (item) => Number(item.id) !== Number(data.session.id)
          )
        ]);
      }
      if (data.insight_item?.id) {
        setAgentInsights((current) => [
          data.insight_item,
          ...current.filter(
            (item) => Number(item.id) !== Number(data.insight_item.id)
          )
        ]);
      }
      await refreshOverview();
    } catch (error) {
      setChatLog((current) => [
        ...current,
        {
          role: "assistant",
          content: `回答失败：${error.message}`,
          sources: []
        }
      ]);
    } finally {
      setAgentBusy(false);
    }
  }

  async function loadDashboard() {
    const response = await requestJson("/api/dashboard");
    setDashboard(response.data);
  }

  async function loadKnowledge(nextFilters = filters) {
    const params = new URLSearchParams();
    if (nextFilters.query) params.set("query", nextFilters.query);
    if (nextFilters.status) params.set("status", nextFilters.status);
    if (nextFilters.category) params.set("category", nextFilters.category);
    if (nextFilters.tag) params.set("tag", nextFilters.tag);
    const response = await requestJson(`/api/knowledge?${params.toString()}`);
    setKnowledge(response.items);
  }

  async function refreshOverview(nextFilters = filters) {
    await Promise.all([loadDashboard(), loadKnowledge(nextFilters)]);
  }

  async function loadVersions(id) {
    if (!id) {
      setVersionHistory([]);
      return;
    }
    setVersionLoading(true);
    try {
      const response = await requestJson(`/api/knowledge/${id}/versions`);
      setVersionHistory(response.items || []);
    } finally {
      setVersionLoading(false);
    }
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetEditor() {
    setForm(emptyForm);
    setVersionHistory([]);
  }

  function startNewKnowledge() {
    resetEditor();
    if (routeMode) {
      router.replace(buildViewUrl("knowledge"));
    } else {
      openView("knowledge", { scroll: true });
    }
    focusEditorTitle();
  }

  function duplicateCurrentAsDraft() {
    if (!form.id) return;
    setForm((current) => ({
      ...current,
      id: "",
      title: `${current.title || "未命名知识"}（副本）`,
      status: "draft",
      review_status: "pending",
      reviewer: "",
      review_note: ""
    }));
    setVersionHistory([]);
    showToast("已复制为新的草稿模板");
  }

  function fillEditor(item) {
    setForm({
      id: String(item.id),
      title: item.title || "",
      category: item.category || "",
      status: item.status || "available",
      review_status: item.review_status || "pending",
      tags: (item.tags || []).join(", "),
      source_type: item.source_type || "manual",
      summary: item.summary || "",
      content: item.content || "",
      source_name: item.source_name || "",
      attachment_url: item.attachment_url || "",
      owner: item.owner || "",
      reviewer: item.reviewer || "",
      review_note: item.review_note || ""
    });
    loadVersions(item.id).catch((error) => showToast(error.message));
  }

  function populateEditor(item) {
    if (routeMode && view !== "knowledge") {
      openView("knowledge", { params: { edit: item.id } });
      return;
    }
    fillEditor(item);
    if (!routeMode) {
      openView("knowledge", { scroll: true });
    }
  }

  async function saveKnowledge(event) {
    event.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      showToast("标题和正文不能为空");
      return;
    }

    const payload = {
      ...form,
      title: form.title.trim(),
      content: form.content.trim(),
      category: form.category.trim(),
      tags: form.tags.trim(),
      summary: form.summary.trim(),
      source_name: form.source_name.trim(),
      attachment_url: form.attachment_url.trim(),
      owner: form.owner.trim(),
      reviewer: form.reviewer.trim(),
      review_note: form.review_note.trim(),
      review_status: form.review_status
    };

    let savedItem;
    if (form.id) {
      const response = await requestJson(`/api/knowledge/${form.id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      savedItem = response.item;
      showToast("知识条目已更新");
    } else {
      const response = await requestJson("/api/knowledge", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      savedItem = response.item;
      showToast("知识条目已创建");
    }

    await refreshOverview();
    if (savedItem?.id) {
      populateEditor(savedItem);
    } else {
      resetEditor();
    }
  }

  async function extractEditorFields() {
    if (!form.content.trim()) {
      showToast("先输入正文，再进行 AI 提炼");
      return;
    }

    const response = await requestJson("/api/knowledge/extract", {
      method: "POST",
      body: JSON.stringify({
        content: form.content,
        title: form.title,
        file_name: form.source_name
      })
    });

    const nextPreview = response.preview;
    setForm((current) => ({
      ...current,
      title: current.title || nextPreview.title || "",
      category: current.category || nextPreview.category || "",
      summary: nextPreview.summary || current.summary,
      tags: (nextPreview.tags || []).join(", "),
      source_name: current.source_name || nextPreview.source_name || ""
    }));
    showToast("已根据正文提炼出摘要、标签和分类建议");
  }

  async function applyFilters() {
    await loadKnowledge(filters);
  }

  async function resetFilters() {
    const next = {
      query: "",
      status: "",
      category: "",
      tag: ""
    };
    setFilters(next);
    await loadKnowledge(next);
  }

  async function handleKnowledgeAction(action, item) {
    if (action === "edit") {
      populateEditor(item);
      await requestJson(`/api/knowledge/${item.id}/track`, {
        method: "POST",
        body: JSON.stringify({ event_type: "view" })
      }).catch(() => {});
      showToast("已载入编辑器");
      return;
    }

    if (action === "use") {
      const question = `请基于《${item.title}》总结核心要点，并给出落地建议。`;
      await requestJson(`/api/knowledge/${item.id}/track`, {
        method: "POST",
        body: JSON.stringify({ event_type: "search", query: item.title })
      }).catch(() => {});
      if (routeMode) {
        openView("agent", { params: { question } });
      } else {
        await askQuestion(question);
        showToast("已基于该条目发起问答");
      }
      return;
    }

    if (action === "delete") {
      const confirmed = window.confirm(`确认删除《${item.title}》吗？`);
      if (!confirmed) return;
      await requestJson(`/api/knowledge/${item.id}`, { method: "DELETE" });
      showToast("知识条目已删除");
      if (form.id === String(item.id)) {
        resetEditor();
      }
      await refreshOverview();
    }
  }

  async function handleReviewAction(item, decision) {
    const isCurrent = form.id === String(item.id);
    let currentOwner = isCurrent ? form.owner.trim() : item.owner || "";
    let currentReviewer = isCurrent
      ? form.reviewer.trim()
      : item.reviewer || "";
    let currentNote = isCurrent
      ? form.review_note.trim()
      : item.review_note || "";

    if (!isCurrent) {
      const actorLabel = decision === "submit" ? "知识负责人" : "审核人";
      const actorDefault =
        decision === "submit"
          ? currentOwner || "知识负责人"
          : currentReviewer || "审核人";
      const actor = window.prompt(`请输入${actorLabel}`, actorDefault);
      if (actor === null) return;

      const note = window.prompt("请输入审核说明（可选）", currentNote);
      if (note === null) return;

      if (decision === "submit") {
        currentOwner = actor.trim();
      } else {
        currentReviewer = actor.trim();
      }
      currentNote = note.trim();
    }

    if (decision === "submit" && !currentOwner) {
      showToast("提交审核前先填写知识负责人");
      return;
    }
    if ((decision === "approve" || decision === "reject") && !currentReviewer) {
      showToast("审核前先填写审核人");
      return;
    }

    const response = await requestJson(`/api/knowledge/${item.id}/review`, {
      method: "POST",
      body: JSON.stringify({
        decision,
        owner: currentOwner,
        reviewer: currentReviewer,
        review_note: currentNote
      })
    });

    populateEditor(response.item);

    const messages = {
      submit: "知识已提交审核",
      approve: "知识已审核通过并发布",
      reject: "知识已驳回，已退回草稿"
    };
    showToast(messages[decision] || "审核状态已更新");
    await refreshOverview();
  }

  async function parseSelectedFile() {
    if (!selectedFile) {
      showToast("先选择一个文件");
      return;
    }

    const encodedContent = await toBase64(selectedFile);
    const response = await requestJson("/api/knowledge/import", {
      method: "POST",
      body: JSON.stringify({
        file_name: selectedFile.name,
        encoded_content: encodedContent,
        commit: false
      })
    });

    setImportMeta({
      fileName: selectedFile.name,
      sourceType: "document"
    });
    setPreview(response.preview);
    showToast("文件解析完成");
  }

  async function extractFromPastedText() {
    if (!importText.trim()) {
      showToast("先粘贴文本内容");
      return;
    }

    const response = await requestJson("/api/knowledge/extract", {
      method: "POST",
      body: JSON.stringify({
        content: importText,
        file_name: "pasted-text.txt"
      })
    });

    setImportMeta({
      fileName: "pasted-text.txt",
      sourceType: "manual"
    });
    setPreview(response.preview);
    showToast("文本提炼完成");
  }

  function updatePreview(field, value) {
    setPreview((current) => ({ ...current, [field]: value }));
  }

  async function commitPreview(statusOverride = "") {
    if (!preview?.title?.trim() || !preview?.content?.trim()) {
      showToast("预览标题和正文不能为空");
      return;
    }

    await requestJson("/api/knowledge", {
      method: "POST",
      body: JSON.stringify({
        ...preview,
        title: preview.title.trim(),
        category: String(preview.category || "").trim(),
        tags: Array.isArray(preview.tags)
          ? preview.tags
          : String(preview.tags || ""),
        summary: String(preview.summary || "").trim(),
        content: preview.content.trim(),
        status: statusOverride || preview.status || "available",
        source_type: importMeta.sourceType,
        source_name: importMeta.fileName
      })
    });

    setPreview(null);
    setImportText("");
    setImportMeta(defaultPreviewMeta);
    setSelectedFile(null);
    showToast("导入知识已保存");
    await refreshOverview();
  }

  async function savePreview(event) {
    event.preventDefault();
    await commitPreview();
  }

  async function sendQuestion() {
    await askQuestion(chatQuestion);
  }

  async function saveInsight() {
    if (!latestInsight) return;
    if (latestInsightSaved) {
      showToast("该对话洞察已经自动保存为草稿知识");
      return;
    }

    await requestJson("/api/insights", {
      method: "POST",
      body: JSON.stringify(latestInsight)
    });
    setLatestInsightSaved(true);
    showToast("对话沉淀已保存为草稿知识");
    await loadAgentWorkspace(activeAgentId);
    await refreshOverview();
  }

  const stats = dashboard?.stats;
  const hotItems = dashboard?.hot_items || [];
  const recentItems = dashboard?.recent_items || [];
  const pendingReviewItems = dashboard?.review_queue || [];
  const categoryDistribution = useMemo(
    () => dashboard?.category_distribution || [],
    [dashboard?.category_distribution]
  );
  const sourceDistribution = dashboard?.source_distribution || [];
  const topTags = dashboard?.top_tags || [];
  const usageTrend = useMemo(
    () => dashboard?.usage_trend || [],
    [dashboard?.usage_trend]
  );
  const hasActiveQuery = Boolean(filters.query.trim());
  const canSubmitCurrent =
    Boolean(form.id) &&
    form.status !== "available" &&
    form.review_status !== "pending";
  const canApproveCurrent =
    Boolean(form.id) && form.review_status === "pending";
  const {
    filteredDraftCount,
    filteredPendingCount,
    filteredRiskCount,
    categoryOptions
  } = useMemo(() => {
    const nextCategoryOptions = [];
    const seenCategories = new Set();
    let nextDraftCount = 0;
    let nextPendingCount = 0;
    let nextRiskCount = 0;

    [...categoryDistribution.map((item) => item.label), ...knowledge.map((item) => item.category)].forEach(
      (category) => {
        if (!category || seenCategories.has(category)) return;
        seenCategories.add(category);
        nextCategoryOptions.push(category);
      }
    );

    for (const item of knowledge) {
      if (item.status === "draft") nextDraftCount += 1;
      if (item.review_status === "pending") nextPendingCount += 1;
      if (
        !item.owner ||
        !item.summary ||
        !(item.tags || []).length ||
        Number(item.quality_score || 0) < 30
      ) {
        nextRiskCount += 1;
      }
    }

    return {
      filteredDraftCount: nextDraftCount,
      filteredPendingCount: nextPendingCount,
      filteredRiskCount: nextRiskCount,
      categoryOptions: nextCategoryOptions
    };
  }, [categoryDistribution, knowledge]);
  const currentGovernanceTips = useMemo(() => {
    const tips = [];
    if (form.id && !form.owner.trim()) {
      tips.push("负责人未填写，发布前建议补齐责任边界。");
    }
    if (form.id && form.review_status === "pending" && !form.reviewer.trim()) {
      tips.push("当前条目在待审核状态，建议补充审核人。");
    }
    if (form.id && !form.summary.trim()) {
      tips.push("摘要为空，检索命中和理解效率会下降。");
    }
    if (form.id && !form.tags.trim()) {
      tips.push("标签为空，跨场景复用和筛选体验会变差。");
    }
    return tips;
  }, [
    form.id,
    form.owner,
    form.review_status,
    form.reviewer,
    form.summary,
    form.tags
  ]);
  const importStage = preview ? 3 : selectedFile || importText.trim() ? 2 : 1;
  const importSteps = [
    ["1", "选择来源"],
    ["2", "内容解析"],
    ["3", "人工校对"],
    ["4", "确认入库"]
  ];
  const previewQualityScore = Number(preview?.quality_score || 0);
  const previewIngestMeta = preview?.ingest_meta || null;
  const {
    activeAgent,
    latestAnswerSources,
    activeAgentSessions,
    latestAgentSession,
    currentAgentInsights
  } = useMemo(() => {
    const nextActiveAgent =
      expertAgents.find((item) => String(item.id) === String(activeAgentId)) ||
      null;
    const nextLatestAssistantEntry =
      [...chatLog]
        .reverse()
        .find((entry) => entry.role === "assistant" && entry.sources?.length) ||
      null;
    const nextActiveAgentSessions = activeAgentId
      ? agentSessions.filter(
          (item) => String(item.agent_id) === String(activeAgentId)
        )
      : agentSessions;
    const nextCurrentAgentInsights = nextActiveAgent
      ? agentInsights.filter(
          (item) =>
            String(item.source_name || "") ===
            `agent:${String(nextActiveAgent.id)}`
        )
      : agentInsights;

    return {
      activeAgent: nextActiveAgent,
      latestAnswerSources: nextLatestAssistantEntry?.sources || [],
      activeAgentSessions: nextActiveAgentSessions,
      latestAgentSession: nextActiveAgentSessions[0] || null,
      currentAgentInsights: nextCurrentAgentInsights
    };
  }, [activeAgentId, agentInsights, agentSessions, chatLog, expertAgents]);

  useEffect(() => {
    if (!activeAgentId || agentSessionId || !latestAgentSession?.id) {
      return;
    }
    setAgentSessionId(String(latestAgentSession.id));
  }, [activeAgentId, agentSessionId, latestAgentSession]);
  const suggestedQuestions = [
    "如何制定企业知识库治理规范？",
    "把审批制度文档接入知识库的推荐流程是什么？",
    "如何设计一个可追溯的专家 Agent 问答链路？"
  ];
  const recentAgentQuestions = questionHistory.length
    ? questionHistory
    : suggestedQuestions;
  const agentMetrics = useMemo(
    () => [
      ["已生成 Agent", expertAgents.length],
      [
        "会话轮次",
        Math.max(chatLog.filter((entry) => entry.role === "user").length, 0)
      ],
      ["最近引用", latestAnswerSources.length],
      ["自动沉淀", agentInsights.length]
    ],
    [agentInsights.length, chatLog, expertAgents.length, latestAnswerSources.length]
  );
  const heroMetrics = useMemo(
    () => [
      ["可消费知识", stats?.available ?? 0],
      ["待审核队列", stats?.pending_review ?? 0],
      ["文档导入量", stats?.imported ?? 0],
      [
        "近 7 日交互",
        usageTrend.reduce((sum, item) => sum + Number(item.count || 0), 0)
      ]
    ],
    [stats?.available, stats?.imported, stats?.pending_review, usageTrend]
  );
  const moduleCards = useMemo(
    () => [
      {
        key: "knowledge",
        eyebrow: "Knowledge Ops",
        title: "知识治理工作台",
        stat: `${stats?.total ?? 0} 条知识`,
        hint: `${stats?.pending_review ?? 0} 条待审核 · 支持版本追踪`
      },
      {
        key: "import",
        eyebrow: "Knowledge Intake",
        title: "文档导入流水线",
        stat: preview
          ? "预览已生成"
          : selectedFile
            ? "待解析"
            : `${stats?.imported ?? 0} 条已导入`,
        hint: selectedFile?.name || "支持 docx / txt / md / csv / json"
      },
      {
        key: "agent",
        eyebrow: "Expert Agent",
        title: "Grounded 问答台",
        stat: config?.enabled ? `LLM · ${config.model}` : "Hybrid Retrieval",
        hint: `${stats?.available ?? 0} 条可消费知识 · 引用可追溯`
      }
    ],
    [
      config?.enabled,
      config?.model,
      preview,
      selectedFile,
      stats?.available,
      stats?.imported,
      stats?.pending_review,
      stats?.total
    ]
  );
  const routeHeaders = {
    dashboard: {
      eyebrow: "Workspace / Dashboard",
      title: "平台总览工作区",
      description:
        "集中查看知识规模、治理状态、热度分布和审核队列，适合作为首页驾驶舱和演示入口。",
      chips: [
        `总知识 ${stats?.total ?? 0}`,
        `草稿 ${stats?.draft ?? 0}`,
        `7日交互 ${heroMetrics[3][1]}`
      ],
      primary: {
        kind: "link",
        label: "进入知识管理",
        href: buildViewUrl("knowledge")
      },
      secondary: {
        kind: "link",
        label: "打开文档导入",
        href: buildViewUrl("import")
      }
    },
    knowledge: {
      eyebrow: "Workspace / Knowledge Ops",
      title: "知识治理工作台",
      description:
        "在这里完成知识录入、筛选检索、审核发布和版本追踪，保证知识真正可管理、可复用。",
      chips: [
        `当前结果 ${knowledge.length}`,
        `待审核 ${filteredPendingCount}`,
        `治理风险 ${filteredRiskCount}`
      ],
      primary: {
        kind: "button",
        label: "新建知识条目",
        onClick: startNewKnowledge,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "前往文档导入",
        href: buildViewUrl("import")
      }
    },
    import: {
      eyebrow: "Workspace / Knowledge Intake",
      title: "文档导入流水线",
      description:
        "从文档接入到结构化提炼再到入库确认，把资料接入过程拆成更清晰的生产链路。",
      chips: [
        `累计导入 ${stats?.imported ?? 0}`,
        `当前文件 ${selectedFile?.name || "未选择"}`,
        `预览 ${preview ? "已生成" : "待生成"}`
      ],
      primary: {
        kind: "button",
        label: "选择导入文件",
        onClick: triggerFilePicker,
        tone: "primary"
      },
      secondary: {
        kind: "link",
        label: "查看知识列表",
        href: buildViewUrl("knowledge")
      }
    },
    agent: {
      eyebrow: "Workspace / Expert Agent",
      title: "专家问答工作台",
      description:
        "围绕知识引用、问题推荐和对话沉淀组织问答链路，让 Agent 的消费体验更像正式业务台。",
      chips: [
        `可消费知识 ${stats?.available ?? 0}`,
        `已生成 Agent ${expertAgents.length}`,
        `自动沉淀 ${currentAgentInsights.length}`
      ],
      primary: {
        kind: "button",
        label: activeAgent ? "聚焦提问框" : "一键生成 Agent",
        onClick: activeAgent
          ? focusChatComposer
          : () =>
              generateAgentNow().catch((error) => showToast(error.message)),
        tone: "primary"
      },
      secondary: activeAgent
        ? { kind: "button", label: "开始新会话", onClick: resetAgentSession }
        : {
            kind: "link",
            label: "返回知识管理",
            href: buildViewUrl("knowledge")
          }
    }
  };
  const currentRouteHeader = routeHeaders[view];
  const showOverviewIntro = !routeMode || view === "dashboard";
  const shouldRenderSection = (section) => !routeMode || view === section;
  const knowledgeSectionProps = {
    sectionId: SECTION_IDS.knowledge,
    isActive: view === "knowledge",
    setPanelRef: (node) => {
      panelRefs.current.knowledge = node;
    },
    filteredDraftCount,
    filteredPendingCount,
    filteredRiskCount,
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
    populateEditor,
    form,
    titleInputRef,
    currentGovernanceTips,
    duplicateCurrentAsDraft,
    updateForm,
    saveKnowledge,
    extractEditorFields,
    resetEditor,
    canSubmitCurrent,
    canApproveCurrent,
    versionLoading,
    versionHistory,
    versionActionLabel,
    formatDate
  };
  const importSectionProps = {
    sectionId: SECTION_IDS.import,
    isActive: view === "import",
    setPanelRef: (node) => {
      panelRefs.current.import = node;
    },
    importSteps,
    importStage,
    fileInputRef,
    selectedFile,
    setSelectedFile,
    formatFileSize,
    parseSelectedFile,
    showToast,
    importText,
    setImportText,
    extractFromPastedText,
    preview,
    savePreview,
    statusLabel,
    previewIngestMeta,
    previewQualityScore,
    qualityLabel,
    updatePreview,
    commitPreview
  };
  const agentSectionProps = {
    sectionId: SECTION_IDS.agent,
    isActive: view === "agent",
    setPanelRef: (node) => {
      panelRefs.current.agent = node;
    },
    activeAgent,
    config,
    agentSessionId,
    generateAgentNow,
    resetAgentSession,
    agentBusy,
    showToast,
    agentMetrics,
    chatLog,
    populateEditor,
    chatInputRef,
    chatQuestion,
    setChatQuestion,
    sendQuestion,
    expertAgents,
    activeAgentId,
    activateAgent,
    loadAgentWorkspace,
    latestAgentSession,
    formatDate,
    suggestedQuestions,
    recentAgentQuestions,
    askQuestion,
    latestAnswerSources,
    latestInsight,
    latestInsightSaved,
    saveInsight,
    currentAgentInsights
  };

  return (
    <div className="app-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />

      <aside className="sidebar">
        <div className="brand">
          <div>
            <p className="eyebrow">AI Knowledge Hub</p>
            <h1>知识库管理平台</h1>
          </div>
        </div>

        <nav className="nav">
          {[
            ["dashboard", "总览看板"],
            ["knowledge", "知识管理"],
            ["import", "文档导入"],
            ["agent", "专家 Agent"]
          ].map(([key, label]) => (
            <Link
              key={key}
              href={buildViewUrl(key)}
              className={`nav-link ${view === key ? "active" : ""}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="sidebar-card">
          <p className="card-label">当前能力</p>
          <p className="mode-chip">
            {config?.enabled
              ? `已接入 LLM · ${config.model}`
              : "SQLite + 混合检索"}
          </p>
          <p className="sidebar-copy">
            当前版本已经切换为 Next.js 全栈实现，底层使用 SQLite
            持久化，并通过关键词检索加轻量向量检索做混合召回。
          </p>
        </div>
      </aside>

      <main className="main">
        <section className="product-rail">
          <div>
            <p className="eyebrow">ByteDance Enterprise Console</p>
            <h2 className="rail-title">AI 知识运营台</h2>
            {/* <p className="rail-copy">
              用更接近字节系企业产品的方式组织知识治理、文档生产和 Grounded Agent 消费链路。
            </p> */}
          </div>
          <div className="rail-chip-group">
            <span className="mode-chip light">
              {config?.enabled ? "LLM 增强" : "本地检索问答"}
            </span>
            {/* <span className="mode-chip light">Next.js + SQLite</span> */}
          </div>
        </section>

        {routeMode ? (
          <section className="workspace-header">
            <div className="workspace-copy">
              <p className="workspace-breadcrumb">
                AI 知识运营台 / {currentRouteHeader.title}
              </p>
              <p className="eyebrow">{currentRouteHeader.eyebrow}</p>
              <h2 className="workspace-title">{currentRouteHeader.title}</h2>
              <p className="workspace-description">
                {currentRouteHeader.description}
              </p>
            </div>
            <div className="workspace-side">
              <div className="workspace-chip-group">
                {currentRouteHeader.chips.map((chip) => (
                  <span className="workspace-chip" key={chip}>
                    {chip}
                  </span>
                ))}
              </div>
              <div className="workspace-actions">
                {currentRouteHeader.primary.kind === "link" ? (
                  <Link
                    href={currentRouteHeader.primary.href}
                    className="primary-btn"
                  >
                    {currentRouteHeader.primary.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={currentRouteHeader.primary.onClick}
                  >
                    {currentRouteHeader.primary.label}
                  </button>
                )}
                {currentRouteHeader.secondary.kind === "link" ? (
                  <Link
                    href={currentRouteHeader.secondary.href}
                    className="ghost-btn"
                  >
                    {currentRouteHeader.secondary.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={currentRouteHeader.secondary.onClick}
                  >
                    {currentRouteHeader.secondary.label}
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {showOverviewIntro ? (
          <>
            <header className="hero">
              <div>
                <p className="eyebrow">
                  Knowledge Production / Governance / Consumption
                </p>
                <h2>
                  把知识沉淀、审核发布与专家问答收进一个更像正式企业产品的控制台
                </h2>
                <p className="hero-copy">
                  这版界面聚焦清晰信息层级、快速操作和演示说服力，适合在训练营场景里直接展示“知识如何被生产、治理和消费”。
                </p>
              </div>
              <div className="hero-side">
                <div className="hero-actions">
                  <Link
                    href={buildViewUrl("knowledge")}
                    className="primary-btn"
                  >
                    新建知识
                  </Link>
                  <Link href={buildViewUrl("agent")} className="ghost-btn">
                    打开问答端
                  </Link>
                </div>
                <div className="hero-metrics">
                  {heroMetrics.map(([label, value]) => (
                    <article className="hero-metric-card" key={label}>
                      <p className="card-label">{label}</p>
                      <strong>{value}</strong>
                    </article>
                  ))}
                </div>
              </div>
            </header>

            <section className="module-grid">
              {moduleCards.map((item) => (
                <Link
                  key={item.key}
                  href={buildViewUrl(item.key)}
                  className={`module-card ${view === item.key ? "active" : ""}`}
                >
                  <p className="eyebrow">{item.eyebrow}</p>
                  <h3>{item.title}</h3>
                  <p className="module-stat">{item.stat}</p>
                  <p className="module-hint">{item.hint}</p>
                </Link>
              ))}
            </section>

            <p className="module-grid-note">
              点击上方模块卡片即可进入对应模块页面。
            </p>
          </>
        ) : null}

        {shouldRenderSection("dashboard") ? (
          <section
            id={SECTION_IDS.dashboard}
            ref={(node) => {
              panelRefs.current.dashboard = node;
            }}
            className={`panel ${view === "dashboard" ? "active" : ""}`}
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">Dashboard</p>
                <h3>平台总览</h3>
              </div>
            </div>

            <div className="stats-grid">
              {stats
                ? [
                    ["总知识量", stats.total, "当前沉淀条目数"],
                    ["可用知识", stats.available, "可直接参与问答消费"],
                    ["草稿知识", stats.draft, "等待进一步完善或审核"],
                    ["待审核", stats.pending_review, "进入治理流程的知识"],
                    ["导入条目", stats.imported, "来自文档导入的知识"],
                    ["知识分类", stats.categories, "当前分类覆盖数量"],
                    ["累计使用", stats.total_usage, "问答、查看等累计次数"]
                  ].map(([label, value, caption]) => (
                    <article key={label} className="stat-card">
                      <p className="card-label">{label}</p>
                      <p className="stat-value">{value}</p>
                      <p className="stat-caption">{caption}</p>
                    </article>
                  ))
                : null}
            </div>

            <div className="two-column">
              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">知识热度</p>
                    <h4>高频使用条目</h4>
                  </div>
                </div>
                <div className="bar-list">
                  {hotItems.length ? (
                    hotItems.map((item) => {
                      const maxValue = Math.max(
                        ...hotItems.map((entry) => entry.usage_count || 0),
                        1
                      );
                      const width = Math.max(
                        ((item.usage_count || 0) / maxValue) * 100,
                        10
                      );
                      return (
                        <div className="bar-row" key={item.id}>
                          <div className="bar-meta">
                            <span>{item.title}</span>
                            <strong>{item.usage_count || 0}</strong>
                          </div>
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{ width: `${width}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="preview-empty">
                      还没有热度数据，先去浏览条目或发起问答吧。
                    </div>
                  )}
                </div>
              </article>

              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">使用趋势</p>
                    <h4>最近 7 天交互量</h4>
                  </div>
                </div>
                <div className="trend-grid">
                  {usageTrend.length ? (
                    usageTrend.map((item) => {
                      const maxValue = Math.max(
                        ...usageTrend.map((entry) => entry.count || 0),
                        1
                      );
                      const height = Math.max(
                        ((item.count || 0) / maxValue) * 100,
                        8
                      );
                      return (
                        <div className="trend-bar" key={item.day}>
                          <span className="trend-value">{item.count || 0}</span>
                          <div
                            className="trend-column"
                            style={{ height: `${height}%` }}
                          />
                          <span className="trend-label">
                            {item.day.slice(5)}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="preview-empty">暂无趋势数据。</div>
                  )}
                </div>
              </article>
            </div>

            <div className="two-column">
              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">分布情况</p>
                    <h4>知识分类与来源</h4>
                  </div>
                </div>
                <div className="distribution-wrap">
                  <div>
                    <p className="mini-title">分类分布</p>
                    <div className="chip-cloud">
                      {categoryDistribution.map((item) => (
                        <span className="chip" key={item.label}>
                          <span>{item.label}</span>
                          <strong>{item.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mini-title">来源分布</p>
                    <div className="chip-cloud">
                      {sourceDistribution.map((item) => (
                        <span className="chip" key={item.label}>
                          <span>{item.label}</span>
                          <strong>{item.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mini-title">热门标签</p>
                    <div className="chip-cloud">
                      {topTags.map((item) => (
                        <span className="chip" key={item.label}>
                          <span>{item.label}</span>
                          <strong>{item.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </article>

              <div className="stack-column">
                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">最近更新</p>
                      <h4>最新知识条目</h4>
                    </div>
                  </div>
                  <div className="recent-list">
                    {recentItems.map((item) => (
                      <div className="recent-item" key={item.id}>
                        <p>
                          <strong>{item.title}</strong>
                        </p>
                        <p className="recent-meta">
                          {item.summary || "暂无摘要"}
                        </p>
                        <p className="recent-meta">
                          {item.category} · {statusLabel(item.status)} ·{" "}
                          {reviewStatusLabel(item.review_status)} · 更新于{" "}
                          {formatDate(item.updated_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Review Queue</p>
                      <h4>待审核队列</h4>
                    </div>
                  </div>
                  <div className="queue-list">
                    {pendingReviewItems.length ? (
                      pendingReviewItems.map((item) => (
                        <div className="queue-item" key={item.id}>
                          <div>
                            <p>
                              <strong>{item.title}</strong>
                            </p>
                            <p className="recent-meta">
                              {item.category} · 负责人 {item.owner || "待补充"}{" "}
                              · 更新于 {formatDate(item.updated_at)}
                            </p>
                          </div>
                          <div className="queue-actions">
                            <span className="status-badge review-badge review-pending">
                              待审核
                            </span>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => {
                                populateEditor(item);
                              }}
                            >
                              去处理
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="preview-empty">
                        当前没有待审核条目，治理队列很干净。
                      </div>
                    )}
                  </div>
                </article>
              </div>
            </div>
          </section>
        ) : null}

        {shouldRenderSection("knowledge") ? (
          <Suspense
            fallback={
              <SectionFallback
                title="Knowledge Ops"
                copy="正在按需加载知识治理工作台，先优先保障当前首屏。"
              />
            }
          >
            <KnowledgeSection {...knowledgeSectionProps} />
          </Suspense>
        ) : null}

        {shouldRenderSection("import") ? (
          <Suspense
            fallback={
              <SectionFallback
                title="Knowledge Production"
                copy="正在按需加载导入流水线，避免在非导入场景提前下载 OCR 与预览相关界面。"
              />
            }
          >
            <ImportSection {...importSectionProps} />
          </Suspense>
        ) : null}

        {shouldRenderSection("agent") ? (
          <Suspense
            fallback={
              <SectionFallback
                title="Knowledge Consumption"
                copy="正在按需加载专家 Agent 工作台，把问答与证据面板拆出主包。"
              />
            }
          >
            <AgentSection {...agentSectionProps} />
          </Suspense>
        ) : null}
      </main>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
