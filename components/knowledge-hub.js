"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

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
  const categoryDistribution = dashboard?.category_distribution || [];
  const sourceDistribution = dashboard?.source_distribution || [];
  const topTags = dashboard?.top_tags || [];
  const usageTrend = dashboard?.usage_trend || [];
  const activeAgent =
    expertAgents.find((item) => String(item.id) === String(activeAgentId)) ||
    null;
  const hasActiveQuery = Boolean(filters.query.trim());
  const canSubmitCurrent =
    Boolean(form.id) &&
    form.status !== "available" &&
    form.review_status !== "pending";
  const canApproveCurrent =
    Boolean(form.id) && form.review_status === "pending";
  const filteredDraftCount = knowledge.filter(
    (item) => item.status === "draft"
  ).length;
  const filteredPendingCount = knowledge.filter(
    (item) => item.review_status === "pending"
  ).length;
  const filteredRiskCount = knowledge.filter(
    (item) =>
      !item.owner ||
      !item.summary ||
      !(item.tags || []).length ||
      Number(item.quality_score || 0) < 30
  ).length;
  const currentGovernanceTips = [];
  if (form.id && !form.owner.trim())
    currentGovernanceTips.push("负责人未填写，发布前建议补齐责任边界。");
  if (form.id && form.review_status === "pending" && !form.reviewer.trim()) {
    currentGovernanceTips.push("当前条目在待审核状态，建议补充审核人。");
  }
  if (form.id && !form.summary.trim())
    currentGovernanceTips.push("摘要为空，检索命中和理解效率会下降。");
  if (form.id && !form.tags.trim())
    currentGovernanceTips.push("标签为空，跨场景复用和筛选体验会变差。");
  const importStage = preview ? 3 : selectedFile || importText.trim() ? 2 : 1;
  const importSteps = [
    ["1", "选择来源"],
    ["2", "内容解析"],
    ["3", "人工校对"],
    ["4", "确认入库"]
  ];
  const previewQualityScore = Number(preview?.quality_score || 0);
  const previewIngestMeta = preview?.ingest_meta || null;
  const latestAssistantEntry =
    [...chatLog]
      .reverse()
      .find((entry) => entry.role === "assistant" && entry.sources?.length) ||
    null;
  const latestAnswerSources = latestAssistantEntry?.sources || [];
  const activeAgentSessions = activeAgentId
    ? agentSessions.filter(
        (item) => String(item.agent_id) === String(activeAgentId)
      )
    : agentSessions;
  const latestAgentSession = activeAgentSessions[0] || null;
  const currentAgentInsights = activeAgent
    ? agentInsights.filter(
        (item) =>
          String(item.source_name || "") === `agent:${String(activeAgent.id)}`
      )
    : agentInsights;

  useEffect(() => {
    if (!activeAgentId || agentSessionId || !latestAgentSession?.id) {
      return;
    }
    setAgentSessionId(String(latestAgentSession.id));
  }, [activeAgentId, agentSessionId, latestAgentSession]);

  const categoryOptions = [];
  const seenCategories = new Set();
  [
    ...categoryDistribution.map((item) => item.label),
    ...knowledge.map((item) => item.category)
  ].forEach((category) => {
    if (!category || seenCategories.has(category)) return;
    seenCategories.add(category);
    categoryOptions.push(category);
  });
  const moduleCards = [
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
  ];
  const suggestedQuestions = [
    "如何制定企业知识库治理规范？",
    "把审批制度文档接入知识库的推荐流程是什么？",
    "如何设计一个可追溯的专家 Agent 问答链路？"
  ];
  const recentAgentQuestions = questionHistory.length
    ? questionHistory
    : suggestedQuestions;
  const agentMetrics = [
    ["已生成 Agent", expertAgents.length],
    [
      "会话轮次",
      Math.max(chatLog.filter((entry) => entry.role === "user").length, 0)
    ],
    ["最近引用", latestAnswerSources.length],
    ["自动沉淀", agentInsights.length]
  ];
  const heroMetrics = [
    ["可消费知识", stats?.available ?? 0],
    ["待审核队列", stats?.pending_review ?? 0],
    ["文档导入量", stats?.imported ?? 0],
    [
      "近 7 日交互",
      usageTrend.reduce((sum, item) => sum + Number(item.count || 0), 0)
    ]
  ];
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
          : () => generateAgentNow().catch((error) => showToast(error.message)),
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
          <section
            id={SECTION_IDS.knowledge}
            ref={(node) => {
              panelRefs.current.knowledge = node;
            }}
            className={`panel ${view === "knowledge" ? "active" : ""}`}
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">Knowledge Ops</p>
                <h3>知识管理</h3>
              </div>
            </div>

            <article className="surface-card ops-summary-card">
              <div className="mini-stat-grid">
                <div className="info-mini-card">
                  <p className="card-label">当前结果</p>
                  <strong>{knowledge.length} 条</strong>
                </div>
                <div className="info-mini-card">
                  <p className="card-label">草稿占比</p>
                  <strong>{filteredDraftCount} 条待完善</strong>
                </div>
                <div className="info-mini-card">
                  <p className="card-label">待审核</p>
                  <strong>{filteredPendingCount} 条</strong>
                </div>
                <div className="info-mini-card">
                  <p className="card-label">治理风险</p>
                  <strong>{filteredRiskCount} 条需补字段</strong>
                </div>
              </div>
              <div className="meta-line">
                <span className="meta-pill">
                  筛选关键词：{filters.query || "全部"}
                </span>
                <span className="meta-pill">
                  当前分类：{filters.category || "全部分类"}
                </span>
                <span className="meta-pill">
                  当前状态：{filters.status || "全部状态"}
                </span>
              </div>
            </article>

            <article className="surface-card filter-card">
              <div className="filter-grid">
                <label>
                  <span>关键词检索</span>
                  <input
                    value={filters.query}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        query: event.target.value
                      }))
                    }
                    type="text"
                    placeholder="搜索标题、摘要、标签或正文"
                  />
                </label>
                <label>
                  <span>状态</span>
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
                </label>
                <label>
                  <span>分类</span>
                  <select
                    value={filters.category}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        category: event.target.value
                      }))
                    }
                  >
                    <option value="">全部分类</option>
                    {categoryOptions.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>标签</span>
                  <input
                    value={filters.tag}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        tag: event.target.value
                      }))
                    }
                    type="text"
                    placeholder="例如：Agent / 合规"
                  />
                </label>
              </div>
              <div className="action-row">
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() =>
                    applyFilters().catch((error) => showToast(error.message))
                  }
                >
                  应用筛选
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() =>
                    resetFilters().catch((error) => showToast(error.message))
                  }
                >
                  重置
                </button>
              </div>
            </article>

            <div className="knowledge-layout">
              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">Knowledge List</p>
                    <h4>知识条目列表</h4>
                    {hasActiveQuery ? (
                      <p className="inline-note">
                        结果按关键词命中和向量相似度混合排序，方便解释为什么这条结果更靠前。
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="knowledge-list">
                  {knowledge.length ? (
                    knowledge.map((item) => {
                      const canSubmit =
                        item.status !== "available" &&
                        item.review_status !== "pending";
                      const canApproveReject = item.review_status === "pending";

                      return (
                        <article className="knowledge-card" key={item.id}>
                          <div className="knowledge-card-head">
                            <div>
                              <h5>{item.title}</h5>
                              <p className="knowledge-meta">
                                {item.summary || "暂无摘要"}
                              </p>
                            </div>
                            <div className="badge-stack">
                              <span
                                className={`status-badge status-${item.status}`}
                              >
                                {statusLabel(item.status)}
                              </span>
                              <span
                                className={`status-badge review-badge review-${item.review_status || "none"}`}
                              >
                                {reviewStatusLabel(item.review_status)}
                              </span>
                            </div>
                          </div>

                          <div className="meta-line">
                            <span className="meta-pill">
                              分类：{item.category}
                            </span>
                            <span className="meta-pill">
                              来源：{item.source_type}
                            </span>
                            <span className="meta-pill">
                              热度：{item.usage_count}
                            </span>
                            <span className="meta-pill">
                              质量分：{item.quality_score}
                            </span>
                            {item.owner ? (
                              <span className="meta-pill">
                                负责人：{item.owner}
                              </span>
                            ) : null}
                            {item.reviewer ? (
                              <span className="meta-pill">
                                审核人：{item.reviewer}
                              </span>
                            ) : null}
                          </div>

                          {hasActiveQuery ? (
                            <div className="score-strip">
                              <span className="score-pill">
                                混合分{" "}
                                {Number(item.match_score || 0).toFixed(2)}
                              </span>
                              <span className="score-pill">
                                关键词{" "}
                                {Number(item.lexical_score || 0).toFixed(2)}
                              </span>
                              <span className="score-pill">
                                语义{" "}
                                {Number(item.semantic_score || 0).toFixed(2)}
                              </span>
                            </div>
                          ) : null}

                          <div className="chip-cloud">
                            {(item.tags || []).map((tag) => (
                              <span className="chip" key={`${item.id}-${tag}`}>
                                {tag}
                              </span>
                            ))}
                          </div>

                          {item.review_note ? (
                            <p className="review-note">
                              审核说明：{item.review_note}
                            </p>
                          ) : null}

                          <div className="knowledge-actions">
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() =>
                                handleKnowledgeAction("edit", item).catch(
                                  (error) => showToast(error.message)
                                )
                              }
                            >
                              编辑
                            </button>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() =>
                                handleKnowledgeAction("use", item).catch(
                                  (error) => showToast(error.message)
                                )
                              }
                            >
                              用于问答
                            </button>
                            {canSubmit ? (
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() =>
                                  handleReviewAction(item, "submit").catch(
                                    (error) => showToast(error.message)
                                  )
                                }
                              >
                                提交审核
                              </button>
                            ) : null}
                            {canApproveReject ? (
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() =>
                                  handleReviewAction(item, "approve").catch(
                                    (error) => showToast(error.message)
                                  )
                                }
                              >
                                通过
                              </button>
                            ) : null}
                            {canApproveReject ? (
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() =>
                                  handleReviewAction(item, "reject").catch(
                                    (error) => showToast(error.message)
                                  )
                                }
                              >
                                驳回
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="mini-btn danger-btn"
                              onClick={() =>
                                handleKnowledgeAction("delete", item).catch(
                                  (error) => showToast(error.message)
                                )
                              }
                            >
                              删除
                            </button>
                          </div>
                        </article>
                      );
                    })
                  ) : (
                    <div className="preview-empty">
                      没有符合条件的知识条目，试试调整筛选条件或新建一条知识。
                    </div>
                  )}
                </div>
              </article>

              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">Editor</p>
                    <h4>{form.id ? `编辑：${form.title}` : "新建知识条目"}</h4>
                    {form.id ? (
                      <div className="meta-line">
                        <span className={`status-badge status-${form.status}`}>
                          {statusLabel(form.status)}
                        </span>
                        <span
                          className={`status-badge review-badge review-${form.review_status || "none"}`}
                        >
                          {reviewStatusLabel(form.review_status)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {form.id ? (
                  <article className="inline-insight-card">
                    <div className="card-head compact">
                      <div>
                        <p className="card-label">Governance Tips</p>
                        <h4>治理提醒</h4>
                      </div>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={duplicateCurrentAsDraft}
                      >
                        复制为草稿
                      </button>
                    </div>
                    {currentGovernanceTips.length ? (
                      <div className="bullet-list">
                        {currentGovernanceTips.map((item) => (
                          <p key={item}>{item}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="inline-note">
                        当前条目的摘要、标签、负责人和审核状态都比较完整，可以直接推进发布或复用。
                      </p>
                    )}
                  </article>
                ) : (
                  <article className="inline-insight-card">
                    <p className="card-label">Editor Guide</p>
                    <p className="inline-note">
                      建议优先录入摘要、标签、责任人和审核信息，这样后续治理和
                      Agent 调用体验会更完整。
                    </p>
                  </article>
                )}

                <form
                  className="editor-form"
                  onSubmit={(event) =>
                    saveKnowledge(event).catch((error) =>
                      showToast(error.message)
                    )
                  }
                >
                  <label>
                    <span>标题</span>
                    <input
                      ref={titleInputRef}
                      value={form.title}
                      onChange={(event) =>
                        updateForm("title", event.target.value)
                      }
                      required
                      placeholder="例如：审批制度 FAQ"
                    />
                  </label>

                  <div className="split-grid">
                    <label>
                      <span>分类</span>
                      <input
                        value={form.category}
                        onChange={(event) =>
                          updateForm("category", event.target.value)
                        }
                        placeholder="例如：业务流程"
                      />
                    </label>
                    <label>
                      <span>状态</span>
                      <select
                        value={form.status}
                        onChange={(event) =>
                          updateForm("status", event.target.value)
                        }
                      >
                        <option value="available">可用</option>
                        <option value="draft">草稿</option>
                        <option value="unavailable">不可用</option>
                      </select>
                    </label>
                  </div>

                  <div className="split-grid">
                    <label>
                      <span>标签</span>
                      <input
                        value={form.tags}
                        onChange={(event) =>
                          updateForm("tags", event.target.value)
                        }
                        placeholder="使用逗号分隔多个标签"
                      />
                    </label>
                    <label>
                      <span>来源类型</span>
                      <select
                        value={form.source_type}
                        onChange={(event) =>
                          updateForm("source_type", event.target.value)
                        }
                      >
                        <option value="manual">手动录入</option>
                        <option value="document">文档导入</option>
                        <option value="insight">对话沉淀</option>
                      </select>
                    </label>
                  </div>

                  <div className="split-grid">
                    <label>
                      <span>知识负责人</span>
                      <input
                        value={form.owner}
                        onChange={(event) =>
                          updateForm("owner", event.target.value)
                        }
                        placeholder="例如：张三"
                      />
                    </label>
                    <label>
                      <span>审核人</span>
                      <input
                        value={form.reviewer}
                        onChange={(event) =>
                          updateForm("reviewer", event.target.value)
                        }
                        placeholder="例如：李四"
                      />
                    </label>
                  </div>

                  <label>
                    <span>审核状态</span>
                    <select
                      value={form.review_status}
                      onChange={(event) =>
                        updateForm("review_status", event.target.value)
                      }
                    >
                      <option value="approved">已通过</option>
                      <option value="pending">待审核</option>
                      <option value="rejected">已驳回</option>
                      <option value="none">未设置</option>
                    </select>
                  </label>
                  <p className="form-hint">
                    条目标记为“可用”时，系统会自动将审核状态归为“已通过”。
                  </p>

                  <label>
                    <span>摘要</span>
                    <textarea
                      value={form.summary}
                      onChange={(event) =>
                        updateForm("summary", event.target.value)
                      }
                      rows={3}
                      placeholder="可手动写摘要，也可以交给 AI 自动提炼"
                    />
                  </label>

                  <label>
                    <span>正文</span>
                    <textarea
                      value={form.content}
                      onChange={(event) =>
                        updateForm("content", event.target.value)
                      }
                      rows={10}
                      required
                      placeholder="输入知识正文、SOP、制度说明或复盘结论"
                    />
                  </label>

                  <div className="split-grid">
                    <label>
                      <span>来源名称</span>
                      <input
                        value={form.source_name}
                        onChange={(event) =>
                          updateForm("source_name", event.target.value)
                        }
                        placeholder="例如：采购制度 V3.docx"
                      />
                    </label>
                    <label>
                      <span>附件链接（选填）</span>
                      <input
                        value={form.attachment_url}
                        onChange={(event) =>
                          updateForm("attachment_url", event.target.value)
                        }
                        type="url"
                        placeholder="可放图片或外部资源链接"
                      />
                    </label>
                  </div>

                  <label>
                    <span>审核说明</span>
                    <textarea
                      value={form.review_note}
                      onChange={(event) =>
                        updateForm("review_note", event.target.value)
                      }
                      rows={3}
                      placeholder="记录提交说明、审核意见或驳回原因"
                    />
                  </label>

                  <div className="action-row">
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() =>
                        extractEditorFields().catch((error) =>
                          showToast(error.message)
                        )
                      }
                    >
                      AI 提炼字段
                    </button>
                    <button type="submit" className="primary-btn">
                      保存知识
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={resetEditor}
                    >
                      清空编辑器
                    </button>
                  </div>

                  {form.id ? (
                    <div className="action-row">
                      {canSubmitCurrent ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(
                              {
                                id: Number(form.id),
                                owner: form.owner,
                                reviewer: form.reviewer,
                                review_note: form.review_note
                              },
                              "submit"
                            ).catch((error) => showToast(error.message))
                          }
                        >
                          提交审核
                        </button>
                      ) : null}
                      {canApproveCurrent ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(
                              {
                                id: Number(form.id),
                                owner: form.owner,
                                reviewer: form.reviewer,
                                review_note: form.review_note
                              },
                              "approve"
                            ).catch((error) => showToast(error.message))
                          }
                        >
                          审核通过
                        </button>
                      ) : null}
                      {canApproveCurrent ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            handleReviewAction(
                              {
                                id: Number(form.id),
                                owner: form.owner,
                                reviewer: form.reviewer,
                                review_note: form.review_note
                              },
                              "reject"
                            ).catch((error) => showToast(error.message))
                          }
                        >
                          驳回退回
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </form>

                <div className="editor-divider" />
                <div className="card-head">
                  <div>
                    <p className="card-label">Version History</p>
                    <h4>版本与审核轨迹</h4>
                  </div>
                </div>
                {form.id ? (
                  versionLoading ? (
                    <div className="preview-empty">版本记录加载中...</div>
                  ) : versionHistory.length ? (
                    <div className="version-list">
                      {versionHistory.map((item) => (
                        <article className="version-item" key={item.id}>
                          <div className="version-top">
                            <div>
                              <p className="version-title">
                                {versionActionLabel(item.action_type)}
                              </p>
                              <p className="recent-meta">
                                时间：{formatDate(item.snapshot_at)}
                              </p>
                            </div>
                            <div className="badge-stack">
                              <span
                                className={`status-badge status-${item.status}`}
                              >
                                {statusLabel(item.status)}
                              </span>
                              <span
                                className={`status-badge review-badge review-${item.review_status || "none"}`}
                              >
                                {reviewStatusLabel(item.review_status)}
                              </span>
                            </div>
                          </div>
                          <div className="meta-line">
                            <span className="meta-pill">
                              标题：{item.title}
                            </span>
                            <span className="meta-pill">
                              分类：{item.category}
                            </span>
                            {item.owner ? (
                              <span className="meta-pill">
                                负责人：{item.owner}
                              </span>
                            ) : null}
                            {item.reviewer ? (
                              <span className="meta-pill">
                                审核人：{item.reviewer}
                              </span>
                            ) : null}
                          </div>
                          {item.review_note ? (
                            <p className="review-note">
                              说明：{item.review_note}
                            </p>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="preview-empty">
                      当前条目还没有历史版本。
                    </div>
                  )
                ) : (
                  <div className="preview-empty">
                    先选择或创建一个知识条目，这里会展示完整版本和审核轨迹。
                  </div>
                )}
              </article>
            </div>
          </section>
        ) : null}

        {shouldRenderSection("import") ? (
          <section
            id={SECTION_IDS.import}
            ref={(node) => {
              panelRefs.current.import = node;
            }}
            className={`panel ${view === "import" ? "active" : ""}`}
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">Knowledge Production</p>
                <h3>文档导入与自动提炼</h3>
              </div>
            </div>

            <article className="surface-card import-flow-card">
              <div className="stepper-grid">
                {importSteps.map(([index, label], position) => {
                  const active = importStage === position + 1;
                  const completed = importStage > position + 1;
                  return (
                    <div
                      className={`stepper-item ${active ? "active" : ""} ${completed ? "completed" : ""}`}
                      key={label}
                    >
                      <span className="stepper-index">{index}</span>
                      <div>
                        <p className="card-label">阶段 {index}</p>
                        <strong>{label}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            <div className="two-column">
              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">Upload</p>
                    <h4>上传文件或粘贴原文</h4>
                  </div>
                </div>

                <div className="import-info-grid">
                  <div className="info-mini-card">
                    <p className="card-label">支持格式</p>
                    <strong>.docx / .pdf / 图片 / .txt / .md</strong>
                  </div>
                  <div className="info-mini-card">
                    <p className="card-label">自动提炼</p>
                    <strong>标题 · 摘要 · 标签 · 分类</strong>
                  </div>
                  <div className="info-mini-card">
                    <p className="card-label">多模态能力</p>
                    <strong>PDF 解析 · 图片 OCR</strong>
                  </div>
                </div>

                <div className="upload-box">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".docx,.pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.heic"
                    onChange={(event) =>
                      setSelectedFile(event.target.files?.[0] || null)
                    }
                  />
                  <p>
                    支持
                    `.docx`、`.pdf`、`.png/.jpg/.jpeg/.webp/.heic`、`.txt`、`.md`、`.csv`、`.json`；PDF
                    会先走文本提取，图片会走
                    OCR，再自动生成标题、摘要、标签与分类建议。
                  </p>
                </div>
                <div className="meta-line">
                  <span className="meta-pill">
                    当前文件：{selectedFile?.name || "未选择"}
                  </span>
                  <span className="meta-pill">
                    来源模式：{selectedFile ? "文档导入" : "手动粘贴"}
                  </span>
                  <span className="meta-pill">
                    文件大小：{formatFileSize(selectedFile?.size)}
                  </span>
                </div>

                <div className="action-row">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() =>
                      parseSelectedFile().catch((error) =>
                        showToast(error.message)
                      )
                    }
                  >
                    解析文件
                  </button>
                </div>

                <label>
                  <span>或直接粘贴文档原文</span>
                  <textarea
                    rows={12}
                    value={importText}
                    onChange={(event) => setImportText(event.target.value)}
                    placeholder="把制度、FAQ、会议纪要、复盘内容粘贴到这里"
                  />
                </label>

                <div className="action-row">
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() =>
                      extractFromPastedText().catch((error) =>
                        showToast(error.message)
                      )
                    }
                  >
                    提炼文本为知识
                  </button>
                </div>
              </article>

              <article className="surface-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">Preview</p>
                    <h4>导入预览</h4>
                  </div>
                </div>

                {preview ? (
                  <form
                    className="editor-form"
                    onSubmit={(event) =>
                      savePreview(event).catch((error) =>
                        showToast(error.message)
                      )
                    }
                  >
                    <div className="preview-summary">
                      <p>
                        <strong>{preview.title}</strong>
                      </p>
                      <p className="recent-meta">
                        {preview.summary || "暂无摘要"}
                      </p>
                    </div>
                    <div className="meta-line">
                      <span className="score-pill">
                        分类：{preview.category || "待识别"}
                      </span>
                      <span className="score-pill">
                        状态：{statusLabel(preview.status || "available")}
                      </span>
                      <span className="score-pill">
                        标签数：
                        {Array.isArray(preview.tags) ? preview.tags.length : 0}
                      </span>
                      {previewIngestMeta?.extraction_strategy ? (
                        <span className="score-pill">
                          解析策略：{previewIngestMeta.extraction_strategy}
                        </span>
                      ) : null}
                    </div>
                    <div className="mini-stat-grid compact">
                      <div className="info-mini-card">
                        <p className="card-label">质量评分</p>
                        <strong>{previewQualityScore.toFixed(1)}</strong>
                        <p className="recent-meta">
                          {qualityLabel(previewQualityScore)}
                        </p>
                      </div>
                      <div className="info-mini-card">
                        <p className="card-label">媒体类型</p>
                        <strong>{preview.media_type || "text"}</strong>
                        <p className="recent-meta">决定后续展示方式</p>
                      </div>
                      {previewIngestMeta ? (
                        <div className="info-mini-card">
                          <p className="card-label">OCR / 页数</p>
                          <strong>
                            {previewIngestMeta.ocr_used
                              ? "已启用 OCR"
                              : "文本提取"}{" "}
                            · {previewIngestMeta.page_count || 1} 页
                          </strong>
                          <p className="recent-meta">
                            {previewIngestMeta.empty_text
                              ? "文字较少，建议补充人工说明"
                              : "识别结果可继续人工校对"}
                          </p>
                        </div>
                      ) : null}
                    </div>
                    {previewIngestMeta?.empty_text ? (
                      <p className="form-hint">
                        当前文件已完成解析，但机器识别到的文字较少。建议补充摘要、正文说明或上传更清晰的
                        PDF / 图片。
                      </p>
                    ) : null}

                    <label>
                      <span>标题</span>
                      <input
                        value={preview.title || ""}
                        onChange={(event) =>
                          updatePreview("title", event.target.value)
                        }
                      />
                    </label>
                    <div className="split-grid">
                      <label>
                        <span>分类</span>
                        <input
                          value={preview.category || ""}
                          onChange={(event) =>
                            updatePreview("category", event.target.value)
                          }
                        />
                      </label>
                      <label>
                        <span>状态</span>
                        <select
                          value={preview.status || "available"}
                          onChange={(event) =>
                            updatePreview("status", event.target.value)
                          }
                        >
                          <option value="available">可用</option>
                          <option value="draft">草稿</option>
                          <option value="unavailable">不可用</option>
                        </select>
                      </label>
                    </div>
                    <label>
                      <span>标签</span>
                      <input
                        value={
                          Array.isArray(preview.tags)
                            ? preview.tags.join(", ")
                            : preview.tags || ""
                        }
                        onChange={(event) =>
                          updatePreview(
                            "tags",
                            event.target.value
                              .split(/[，,、;/\s]+/u)
                              .filter(Boolean)
                          )
                        }
                      />
                    </label>
                    <label>
                      <span>摘要</span>
                      <textarea
                        value={preview.summary || ""}
                        onChange={(event) =>
                          updatePreview("summary", event.target.value)
                        }
                        rows={4}
                      />
                    </label>
                    <label>
                      <span>正文</span>
                      <textarea
                        value={preview.content || ""}
                        onChange={(event) =>
                          updatePreview("content", event.target.value)
                        }
                        rows={10}
                      />
                    </label>
                    <div className="action-row">
                      <button type="submit" className="primary-btn">
                        保存为可用知识
                      </button>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() =>
                          commitPreview("draft").catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        保存为草稿
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="preview-empty">
                    解析完成后，这里会展示 AI 生成的标题、摘要、分类和标签建议。
                  </div>
                )}
              </article>
            </div>
          </section>
        ) : null}

        {shouldRenderSection("agent") ? (
          <section
            id={SECTION_IDS.agent}
            ref={(node) => {
              panelRefs.current.agent = node;
            }}
            className={`panel ${view === "agent" ? "active" : ""}`}
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">Knowledge Consumption</p>
                <h3>专家 Agent 与可复用接口</h3>
              </div>
            </div>

            <div className="two-column">
              <article className="surface-card chat-card">
                <div className="card-head">
                  <div>
                    <p className="card-label">Expert Agent</p>
                    <h4>
                      {activeAgent
                        ? `${activeAgent.name} 问答中`
                        : "基于知识库问答"}
                    </h4>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() =>
                        generateAgentNow().catch((error) =>
                          showToast(error.message)
                        )
                      }
                      disabled={agentBusy}
                    >
                      一键生成 Agent
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={resetAgentSession}
                      disabled={!activeAgent}
                    >
                      新会话
                    </button>
                  </div>
                </div>
                <div className="meta-line">
                  <span className="mode-chip">
                    {activeAgent ? activeAgent.name : "未生成 Agent"}
                  </span>
                  <span className="meta-pill">
                    回答模式：
                    {config?.enabled ? "LLM + 引用" : "本地 Grounded 回答"}
                  </span>
                  <span className="meta-pill">召回策略：关键词 + 轻量向量</span>
                  <span className="meta-pill">
                    自动沉淀：问答后自动提炼草稿
                  </span>
                  {activeAgent ? (
                    <span className="meta-pill">
                      覆盖知识：{activeAgent.source_count}
                    </span>
                  ) : null}
                  {agentSessionId ? (
                    <span className="meta-pill">会话 ID：{agentSessionId}</span>
                  ) : null}
                </div>
                {activeAgent ? (
                  <article className="inline-insight-card">
                    <p className="card-label">Agent Scope</p>
                    <p className="inline-note">
                      {activeAgent.coverage_summary}
                    </p>
                    <div className="chip-cloud">
                      {(activeAgent.key_topics || []).map((topic) => (
                        <span className="chip" key={topic}>
                          {topic}
                        </span>
                      ))}
                    </div>
                  </article>
                ) : (
                  <div className="preview-empty">
                    先点击“一键生成
                    Agent”，系统会基于当前知识库自动生成一个可对话的专家
                    Agent，并接管后续问答与沉淀流程。
                  </div>
                )}
                <div className="mini-stat-grid compact">
                  {agentMetrics.map(([label, value]) => (
                    <div className="info-mini-card" key={label}>
                      <p className="card-label">{label}</p>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>

                <div className="chat-log">
                  {chatLog.map((message, index) => (
                    <div
                      key={`${message.role}-${index}`}
                      className={`chat-message ${message.role}`}
                    >
                      <strong>
                        {message.role === "user" ? "User" : "Expert Agent"}
                      </strong>
                      <p className="chat-content">{message.content}</p>
                      {message.sources?.length ? (
                        <div className="chat-sources">
                          {message.sources.map((source) => (
                            <button
                              type="button"
                              className="chip interactive-chip"
                              key={`${index}-${source.id}`}
                              onClick={() => populateEditor(source)}
                            >
                              {source.title}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>

                <label>
                  <span>提问内容</span>
                  <textarea
                    ref={chatInputRef}
                    rows={4}
                    value={chatQuestion}
                    onChange={(event) => setChatQuestion(event.target.value)}
                    disabled={agentBusy}
                    placeholder="例如：如何把审批制度文档接入知识库并生成可追溯回答？"
                  />
                </label>

                <div className="action-row">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() =>
                      sendQuestion().catch((error) => showToast(error.message))
                    }
                    disabled={agentBusy}
                  >
                    发送问题
                  </button>
                </div>
              </article>

              <div className="stack-column">
                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Agent Factory</p>
                      <h4>从知识库生成专家 Agent</h4>
                    </div>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() =>
                        generateAgentNow().catch((error) =>
                          showToast(error.message)
                        )
                      }
                      disabled={agentBusy}
                    >
                      一键生成专家 Agent
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() =>
                        loadAgentWorkspace(activeAgentId).catch((error) =>
                          showToast(error.message)
                        )
                      }
                    >
                      刷新 Agent 列表
                    </button>
                  </div>
                  <label>
                    <span>当前 Agent</span>
                    <select
                      value={activeAgentId}
                      onChange={(event) =>
                        activateAgent(event.target.value).catch((error) =>
                          showToast(error.message)
                        )
                      }
                    >
                      <option value="">请选择已生成 Agent</option>
                      {expertAgents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.name} · {agent.source_count} 条知识
                        </option>
                      ))}
                    </select>
                  </label>
                  {activeAgent ? (
                    <div className="bullet-list">
                      <p>{activeAgent.description}</p>
                      <p>覆盖范围：{activeAgent.coverage_summary}</p>
                      <p>系统提示词已根据知识库自动生成，可直接进入问答。</p>
                    </div>
                  ) : (
                    <div className="preview-empty">
                      当前还没有可用的专家
                      Agent。点击上方按钮即可根据知识库一键生成。
                    </div>
                  )}
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Session Memory</p>
                      <h4>最近会话与记忆</h4>
                    </div>
                  </div>
                  {latestAgentSession ? (
                    <div className="version-list">
                      <article className="version-item">
                        <div className="version-top">
                          <div>
                            <p className="version-title">
                              {latestAgentSession.title}
                            </p>
                            <p className="recent-meta">
                              更新时间：
                              {formatDate(latestAgentSession.updated_at)}
                            </p>
                          </div>
                          <span className="score-pill">
                            {latestAgentSession.question_count} 轮问答
                          </span>
                        </div>
                        <p className="inline-note">
                          最近会话会自动作为下一轮问答的上下文，帮助 Agent
                          连续追问而不是每次重头开始。
                        </p>
                      </article>
                    </div>
                  ) : (
                    <div className="preview-empty">
                      当前 Agent
                      还没有会话记录。发起第一轮问答后，系统会自动保留最近会话记忆。
                    </div>
                  )}
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Starter Prompts</p>
                      <h4>推荐问题</h4>
                    </div>
                  </div>
                  <div className="suggestion-grid">
                    {suggestedQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        className="suggestion-chip"
                        onClick={() =>
                          askQuestion(question).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Recent Questions</p>
                      <h4>最近会话问题</h4>
                    </div>
                  </div>
                  <div className="suggestion-grid">
                    {recentAgentQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        className="suggestion-chip"
                        onClick={() =>
                          askQuestion(question).catch((error) =>
                            showToast(error.message)
                          )
                        }
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Evidence Board</p>
                      <h4>最近回答引用</h4>
                    </div>
                  </div>
                  {latestAnswerSources.length ? (
                    <div className="evidence-list">
                      {latestAnswerSources.map((source) => (
                        <article className="evidence-item" key={source.id}>
                          <div className="knowledge-card-head">
                            <div>
                              <h5>{source.title}</h5>
                              <p className="knowledge-meta">
                                {source.summary || "暂无摘要"}
                              </p>
                            </div>
                            <span className="score-pill">引用</span>
                          </div>
                          <div className="meta-line">
                            <span className="meta-pill">
                              分类：{source.category}
                            </span>
                            <span className="meta-pill">
                              标签数：{(source.tags || []).length}
                            </span>
                          </div>
                          <div className="chip-cloud">
                            {(source.tags || []).slice(0, 4).map((tag) => (
                              <span
                                className="chip"
                                key={`${source.id}-${tag}`}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <div className="action-row">
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => populateEditor(source)}
                            >
                              查看条目
                            </button>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() =>
                                askQuestion(
                                  `请继续围绕《${source.title}》补充执行建议。`
                                ).catch((error) => showToast(error.message))
                              }
                            >
                              继续追问
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="preview-empty">
                      完成一次引用型问答后，这里会展示最近回答用到的证据条目。
                    </div>
                  )}
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Skill API</p>
                      <h4>给其他 Agent 调用的接口</h4>
                    </div>
                  </div>
                  <pre className="code-block">{`POST /api/skill/query
{
  "question": "如何设计企业知识库治理规范？",
  "agent_id": ${activeAgent ? activeAgent.id : 1}
}`}</pre>
                  <p className="sidebar-copy sidebar-copy-dark">
                    这个接口现在支持直接指定专家
                    Agent，返回答案、引用来源以及会话上下文编号，可直接作为其他
                    Agent 的知识 Skill。
                  </p>
                </article>

                <article className="surface-card">
                  <div className="card-head">
                    <div>
                      <p className="card-label">Insight Loop</p>
                      <h4>自动沉淀的知识草稿</h4>
                    </div>
                  </div>
                  {latestInsight ? (
                    <div className="knowledge-card">
                      <div className="knowledge-card-head">
                        <div>
                          <h5>{latestInsight.title}</h5>
                          <p className="knowledge-meta">
                            {latestInsight.summary || "暂无摘要"}
                          </p>
                        </div>
                        <span className="status-badge status-draft">
                          {latestInsightSaved ? "已自动保存" : "草稿"}
                        </span>
                      </div>
                      <div className="chip-cloud">
                        {(latestInsight.tags || []).map((tag) => (
                          <span className="chip" key={tag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="preview-empty">
                      当前还没有可沉淀的对话知识。完成一次问答后，系统会自动提炼并落成草稿知识。
                    </div>
                  )}
                  <div className="action-row">
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() =>
                        saveInsight().catch((error) => showToast(error.message))
                      }
                      disabled={!latestInsight}
                    >
                      {latestInsightSaved ? "已自动保存" : "手动补存"}
                    </button>
                    {currentAgentInsights[0]?.id ? (
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => populateEditor(currentAgentInsights[0])}
                      >
                        查看最新草稿
                      </button>
                    ) : null}
                  </div>
                  {currentAgentInsights.length ? (
                    <div className="evidence-list">
                      {currentAgentInsights.slice(0, 3).map((item) => (
                        <article className="evidence-item" key={item.id}>
                          <div className="knowledge-card-head">
                            <div>
                              <h5>{item.title}</h5>
                              <p className="knowledge-meta">
                                {item.summary || "暂无摘要"}
                              </p>
                            </div>
                            <span className="status-badge status-draft">
                              草稿
                            </span>
                          </div>
                          <div className="action-row">
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => populateEditor(item)}
                            >
                              打开草稿
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </article>
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
