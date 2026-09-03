// @ts-nocheck
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  lazy,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState
} from "react";
import {
  buildFaqCandidates,
  buildKnowledgeSlices,
  defaultChatLog,
  emptyAgentBuilder,
  emptyForm,
  formatDate,
  formatFileSize,
  requestJson,
  reviewStatusLabel,
  scoreKnowledgeSimilarity,
  statusLabel,
  toBase64,
  versionActionLabel,
  wait
} from "../lib/knowledge-hub-client";
import {
  buildViewUrl,
  DEFAULT_KNOWLEDGE_CATEGORIES,
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  SECTION_IDS,
  SIDEBAR_STORAGE_KEY,
  SIDEBAR_WIDTH_STORAGE_KEY
} from "../lib/knowledge-hub-routing";
import {
  buildKnowledgeHubModuleCards,
  buildKnowledgeHubRouteHeaders,
  knowledgeHubNavGroups
} from "../lib/knowledge-hub-view-config";
import EmptyState from "./knowledge-hub-sections/empty-state";
import KnowledgeHubShell from "./knowledge-hub-shell";

const KnowledgeSection = lazy(
  () => import("./knowledge-hub-sections/knowledge-section")
);
const KnowledgeEditorSection = lazy(
  () => import("./knowledge-hub-sections/knowledge-editor-section")
);
const ImportSection = lazy(
  () => import("./knowledge-hub-sections/import-section")
);
const AgentManagementSection = lazy(
  () => import("./knowledge-hub-sections/agent-management-section")
);
const ChatWorkbenchSection = lazy(
  () => import("./knowledge-hub-sections/chat-workbench-section")
);
const SkillManagementSection = lazy(
  () => import("./knowledge-hub-sections/skill-management-section")
);
const AnalyticsSection = lazy(
  () => import("./knowledge-hub-sections/analytics-section")
);
const SettingsSection = lazy(
  () => import("./knowledge-hub-sections/settings-section")
);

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
  const [globalSearch, setGlobalSearch] = useState("");
  const [filters, setFilters] = useState({
    query: "",
    status: "",
    category: "",
    tag: ""
  });
  const [form, setForm] = useState(emptyForm);
  const [agentBuilder, setAgentBuilder] = useState(emptyAgentBuilder);
  const [editorFaqs, setEditorFaqs] = useState([]);
  const [editorSlices, setEditorSlices] = useState([]);
  const [editorSimilarItems, setEditorSimilarItems] = useState([]);
  const [importText, setImportText] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [importJob, setImportJob] = useState(null);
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [sidebarResizing, setSidebarResizing] = useState(false);
  const panelRefs = useRef({});
  const pendingScrollView = useRef("");
  const handledEditId = useRef("");
  const handledAutoQuestion = useRef("");
  const handledAgentId = useRef("");
  const sidebarResizeState = useRef({
    startX: 0,
    startWidth: DEFAULT_SIDEBAR_WIDTH
  });
  const dragUiStateRef = useRef({
    cursor: "",
    userSelect: ""
  });
  const fileInputRef = useRef(null);
  const titleInputRef = useRef(null);
  const chatInputRef = useRef(null);
  const agentNameInputRef = useRef(null);

  function clampSidebarWidth(nextWidth) {
    const viewportMax =
      typeof window === "undefined"
        ? MAX_SIDEBAR_WIDTH
        : Math.min(
            MAX_SIDEBAR_WIDTH,
            Math.max(MIN_SIDEBAR_WIDTH, window.innerWidth - 360)
          );
    return Math.min(
      viewportMax,
      Math.max(MIN_SIDEBAR_WIDTH, Math.round(nextWidth))
    );
  }

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    try {
      const storedValue = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (storedValue === "true") {
        setSidebarCollapsed(true);
      }
      const storedWidth = Number(
        window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)
      );
      if (Number.isFinite(storedWidth) && storedWidth > 0) {
        setSidebarWidth(clampSidebarWidth(storedWidth));
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_STORAGE_KEY,
        String(sidebarCollapsed)
      );
    } catch {}
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_WIDTH_STORAGE_KEY,
        String(sidebarWidth)
      );
    } catch {}
  }, [sidebarWidth]);

  useEffect(() => {
    function handleResize() {
      setSidebarWidth((current) => clampSidebarWidth(current));
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!sidebarResizing) {
      return undefined;
    }

    dragUiStateRef.current = {
      cursor: document.body.style.cursor,
      userSelect: document.body.style.userSelect
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    function stopResize() {
      setSidebarResizing(false);
    }

    function handlePointerMove(event) {
      const delta = event.clientX - sidebarResizeState.current.startX;
      setSidebarWidth(
        clampSidebarWidth(sidebarResizeState.current.startWidth + delta)
      );
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
      document.body.style.cursor = dragUiStateRef.current.cursor;
      document.body.style.userSelect = dragUiStateRef.current.userSelect;
    };
  }, [sidebarResizing]);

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
    setAgentBuilder((current) =>
      current.model_name
        ? current
        : {
            ...current,
            model_name: initialConfig?.model || config?.model || "gpt-4.1-mini"
          }
    );
  }, [config?.model, initialConfig?.model]);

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

  function focusAgentBuilder() {
    window.setTimeout(() => {
      agentNameInputRef.current?.focus();
    }, 40);
  }

  function triggerFilePicker() {
    fileInputRef.current?.click();
  }

  function toggleSidebar() {
    setSidebarCollapsed((current) => !current);
  }

  function startSidebarResize(event) {
    if (event.button !== 0 || sidebarCollapsed) {
      return;
    }
    sidebarResizeState.current = {
      startX: event.clientX,
      startWidth: sidebarWidth
    };
    setSidebarResizing(true);
  }

  function nudgeSidebarWidth(delta) {
    if (sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
    setSidebarWidth((current) => clampSidebarWidth(current + delta));
  }

  function handleSidebarResizeKeyDown(event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      nudgeSidebarWidth(-16);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      nudgeSidebarWidth(16);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setSidebarWidth(MIN_SIDEBAR_WIDTH);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      setSidebarWidth(clampSidebarWidth(MAX_SIDEBAR_WIDTH));
    }
  }

  function focusSidebarSearch() {
    if (sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
    window.setTimeout(() => {
      document.querySelector(".sidebar-search .semi-input")?.focus();
    }, 80);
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

    let cancelled = false;
    const nextFilters = {
      query: searchParams.get("query") || "",
      status: searchParams.get("status") || "",
      category: searchParams.get("category") || "",
      tag: searchParams.get("tag") || ""
    };

    setFilters((current) => {
      if (
        current.query === nextFilters.query &&
        current.status === nextFilters.status &&
        current.category === nextFilters.category &&
        current.tag === nextFilters.tag
      ) {
        return current;
      }
      return nextFilters;
    });

    async function hydrateKnowledgeView() {
      try {
        const params = new URLSearchParams();
        if (nextFilters.query) params.set("query", nextFilters.query);
        if (nextFilters.status) params.set("status", nextFilters.status);
        if (nextFilters.category) params.set("category", nextFilters.category);
        if (nextFilters.tag) params.set("tag", nextFilters.tag);
        const response = await requestJson(
          `/api/knowledge?${params.toString()}`
        );
        if (!cancelled) {
          setKnowledge(response.items);
        }
      } catch (error) {
        if (!cancelled) {
          showToast(error.message);
        }
      }
    }

    hydrateKnowledgeView();
    return () => {
      cancelled = true;
    };
  }, [routeMode, searchParams, searchParamsKey, view]);

  useEffect(() => {
    if (!routeMode || view !== "editor") {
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
    if (!routeMode || view !== "chat") {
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
    if (!routeMode || view !== "chat") {
      return undefined;
    }

    const agentId = searchParams.get("agent_id") || "";
    if (!agentId) {
      handledAgentId.current = "";
      return undefined;
    }
    if (handledAgentId.current === agentId) {
      return undefined;
    }

    handledAgentId.current = agentId;
    bootstrapAgentWorkspace(agentId);
    return undefined;
  }, [routeMode, searchParams, searchParamsKey, view]);

  useEffect(() => {
    if (view !== "agents" && view !== "chat") {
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

  useEffect(() => {
    if (routeMode) {
      if (view === "knowledge") {
        setGlobalSearch(searchParams.get("query") || "");
        return;
      }
      if (view === "chat") {
        setGlobalSearch(searchParams.get("question") || "");
        return;
      }
    }

    if (view !== "chat") {
      setGlobalSearch(filters.query || "");
    }
  }, [filters.query, routeMode, searchParams, searchParamsKey, view]);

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
      openView("chat", { scroll: true });
    }
    setChatLog((current) => [
      ...current,
      {
        id: `user-${Date.now()}-${Math.random()}`,
        role: "user",
        content: question,
        sources: []
      }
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
      await streamAssistantAnswer(data.answer, data.sources || []);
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
          id: `assistant-error-${Date.now()}-${Math.random()}`,
          role: "assistant",
          content: `回答失败：${error.message}`,
          sources: [],
          streaming: false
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

  function refreshEditorDerivedPanels(nextForm = form) {
    const nextFaqs = buildFaqCandidates(nextForm.title, nextForm.content);
    const nextSlices = buildKnowledgeSlices(nextForm.content);
    const nextTags = String(nextForm.tags || "")
      .split(/[，,、;/\s]+/u)
      .map((item) => item.trim())
      .filter(Boolean);
    const similarItems = knowledge
      .filter((item) => String(item.id) !== String(nextForm.id || ""))
      .map((item) => ({
        ...item,
        similarity_score: scoreKnowledgeSimilarity(
          item,
          nextForm.title,
          nextForm.category,
          nextTags,
          nextForm.content
        )
      }))
      .filter((item) => item.similarity_score > 0)
      .sort(
        (left, right) =>
          right.similarity_score - left.similarity_score ||
          Number(right.usage_count || 0) - Number(left.usage_count || 0)
      )
      .slice(0, 5);

    setEditorFaqs(nextFaqs);
    setEditorSlices(nextSlices);
    setEditorSimilarItems(similarItems);
  }

  function optimizeEditorContent() {
    if (!form.content.trim()) {
      showToast("先输入正文，再优化表达");
      return;
    }
    const optimizedContent = String(form.content)
      .replaceAll("\r\n", "\n")
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join("\n");
    const nextForm = {
      ...form,
      content: optimizedContent
    };
    setForm(nextForm);
    refreshEditorDerivedPanels(nextForm);
    showToast("已完成正文表达优化");
  }

  function generateEditorFaqs(insertIntoContent = false) {
    if (!form.content.trim()) {
      showToast("先输入正文，再提炼 FAQ");
      return;
    }
    const nextFaqs = buildFaqCandidates(form.title, form.content);
    setEditorFaqs(nextFaqs);
    if (insertIntoContent && nextFaqs.length) {
      const faqBlock = [
        "## FAQ",
        ...nextFaqs.map(
          (item, index) =>
            `Q${index + 1}：${item.question}\nA${index + 1}：${item.answer}`
        )
      ].join("\n\n");
      const nextForm = {
        ...form,
        content: `${form.content.trim()}\n\n${faqBlock}`.trim()
      };
      setForm(nextForm);
      refreshEditorDerivedPanels(nextForm);
      showToast("已提炼 FAQ 并追加到正文");
      return;
    }
    showToast(`已提炼 ${nextFaqs.length} 条 FAQ`);
  }

  function generateEditorSlices() {
    if (!form.content.trim()) {
      showToast("先输入正文，再生成知识切片");
      return;
    }
    const nextSlices = buildKnowledgeSlices(form.content);
    setEditorSlices(nextSlices);
    showToast(`已生成 ${nextSlices.length} 个知识切片`);
  }

  function detectSimilarKnowledge() {
    const nextTags = String(form.tags || "")
      .split(/[，,、;/\s]+/u)
      .map((item) => item.trim())
      .filter(Boolean);
    const similarItems = knowledge
      .filter((item) => String(item.id) !== String(form.id || ""))
      .map((item) => ({
        ...item,
        similarity_score: scoreKnowledgeSimilarity(
          item,
          form.title,
          form.category,
          nextTags,
          form.content
        )
      }))
      .filter((item) => item.similarity_score > 0)
      .sort(
        (left, right) =>
          right.similarity_score - left.similarity_score ||
          Number(right.usage_count || 0) - Number(left.usage_count || 0)
      )
      .slice(0, 5);
    setEditorSimilarItems(similarItems);
    if (!similarItems.length) {
      showToast("当前未发现明显相似的知识条目");
      return;
    }
    showToast(`发现 ${similarItems.length} 条相似知识，可在右侧面板查看`);
  }

  function publishForQa() {
    const nextForm = {
      ...form,
      status: "available",
      review_status: "approved"
    };
    setForm(nextForm);
    showToast("当前知识已标记为可问答知识");
  }

  async function copySkillSnippet(agent) {
    const snippet = `POST /api/skill/query\n{\n  "question": "请回答当前业务问题",\n  "agent_id": ${agent.id}\n}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
      }
      showToast("Skill 调用示例已复制");
    } catch {
      showToast("当前环境不支持自动复制，但 Skill 接口已经可用");
    }
  }

  async function streamAssistantAnswer(answer, sources = []) {
    const messageId = `assistant-${Date.now()}-${Math.random()}`;
    const fullText = String(answer || "");
    setChatLog((current) => [
      ...current,
      {
        id: messageId,
        role: "assistant",
        content: "",
        sources: [],
        streaming: true
      }
    ]);

    const step = Math.max(8, Math.ceil(fullText.length / 32));
    for (let cursor = 0; cursor < fullText.length; cursor += step) {
      const partial = fullText.slice(0, cursor + step);
      setChatLog((current) =>
        current.map((item) =>
          item.id === messageId ? { ...item, content: partial } : item
        )
      );
      await new Promise((resolve) => window.setTimeout(resolve, 24));
    }

    setChatLog((current) =>
      current.map((item) =>
        item.id === messageId
          ? { ...item, content: fullText, sources, streaming: false }
          : item
      )
    );
  }

  function voteMessage(index, feedback) {
    setChatLog((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              feedback: item.feedback === feedback ? "" : feedback
            }
          : item
      )
    );
    showToast(feedback === "up" ? "已记录正向反馈" : "已记录改进反馈");
  }

  function updateAgentBuilder(field, value) {
    setAgentBuilder((current) => ({ ...current, [field]: value }));
  }

  function resetAgentBuilder() {
    setAgentBuilder({
      ...emptyAgentBuilder,
      model_name: config?.model || initialConfig?.model || "gpt-4.1-mini"
    });
  }

  function startNewAgent() {
    resetAgentBuilder();
    if (routeMode && view !== "agents") {
      openView("agents");
    }
    focusAgentBuilder();
  }

  function editAgent(agent) {
    setAgentBuilder({
      id: String(agent.id || ""),
      name: agent.name || "",
      description: agent.description || "",
      category: agent.scope_category || "",
      model_name: agent.model_name || config?.model || "gpt-4.1-mini",
      temperature: String(
        Number.isFinite(Number(agent.temperature))
          ? Number(agent.temperature)
          : 0.2
      ),
      citations_enabled: Boolean(agent.citations_enabled),
      auto_extract_enabled: Boolean(agent.auto_extract_enabled),
      system_prompt: agent.system_prompt || ""
    });
    setActiveAgentId(String(agent.id || ""));
    if (routeMode && view !== "agents") {
      openView("agents");
      return;
    }
    focusAgentBuilder();
  }

  async function saveAgentBuilder(event) {
    event.preventDefault();
    if (!agentBuilder.name.trim()) {
      showToast("先填写 Agent 名称");
      return;
    }

    const response = await requestJson("/api/agents", {
      method: "POST",
      body: JSON.stringify({
        id: agentBuilder.id || undefined,
        name: agentBuilder.name.trim(),
        description: agentBuilder.description.trim(),
        category: agentBuilder.category.trim(),
        model_name: agentBuilder.model_name.trim(),
        temperature: Number(agentBuilder.temperature || 0.2),
        citations_enabled: Boolean(agentBuilder.citations_enabled),
        auto_extract_enabled: Boolean(agentBuilder.auto_extract_enabled),
        system_prompt: agentBuilder.system_prompt.trim()
      })
    });

    const agent = response.agent;
    setActiveAgentId(String(agent.id));
    await loadAgentWorkspace(agent.id);
    setAgentBuilder({
      id: String(agent.id || ""),
      name: agent.name || "",
      description: agent.description || "",
      category: agent.scope_category || "",
      model_name: agent.model_name || config?.model || "gpt-4.1-mini",
      temperature: String(
        Number.isFinite(Number(agent.temperature))
          ? Number(agent.temperature)
          : 0.2
      ),
      citations_enabled: Boolean(agent.citations_enabled),
      auto_extract_enabled: Boolean(agent.auto_extract_enabled),
      system_prompt: agent.system_prompt || ""
    });
    showToast(agentBuilder.id ? "Agent 配置已更新" : "专家 Agent 已创建");
  }

  function launchAgentChat(agent) {
    if (agent?.id) {
      setActiveAgentId(String(agent.id));
      setAgentSessionId("");
      if (routeMode) {
        openView("chat", { params: { agent_id: agent.id } });
        return;
      }
    }
    if (!routeMode) {
      openView("chat", { scroll: true });
    }
  }

  function resumeAgentSession(session) {
    const restoredMessages = Array.isArray(session.messages)
      ? session.messages.map((message, index) => ({
          id: `session-${session.id}-${index}`,
          role: message.role,
          content: message.content,
          sources:
            message.role === "assistant" &&
            index === session.messages.length - 1
              ? session.last_sources || []
              : [],
          streaming: false,
          feedback: ""
        }))
      : [];
    setActiveAgentId(String(session.agent_id));
    setAgentSessionId(String(session.id));
    setChatLog(restoredMessages.length ? restoredMessages : defaultChatLog);
    setLatestInsightSaved(Boolean(session.auto_insight_id));
    const matchedInsight =
      agentInsights.find(
        (item) => Number(item.id) === Number(session.auto_insight_id)
      ) || null;
    setLatestInsight(matchedInsight);
  }

  function submitGlobalSearch(event) {
    event.preventDefault();
    const normalized = globalSearch.trim();

    if (view === "chat") {
      if (!normalized) {
        showToast("先输入一个问题");
        return;
      }
      if (routeMode) {
        openView("chat", {
          params: {
            question: normalized,
            agent_id: activeAgentId || undefined
          }
        });
        return;
      }
      askQuestion(normalized).catch((error) => showToast(error.message));
      return;
    }

    const nextFilters = {
      query: normalized,
      status: "",
      category: "",
      tag: ""
    };

    if (routeMode) {
      openView("knowledge", {
        params: normalized ? { query: normalized } : {}
      });
      return;
    }

    setFilters(nextFilters);
    loadKnowledge(nextFilters).catch((error) => showToast(error.message));
    openView("knowledge", { scroll: true });
  }

  function updateForm(field, value) {
    setForm((current) => {
      const nextForm = { ...current, [field]: value };
      refreshEditorDerivedPanels(nextForm);
      return nextForm;
    });
  }

  function resetEditor() {
    setForm(emptyForm);
    setVersionHistory([]);
    setEditorFaqs([]);
    setEditorSlices([]);
    setEditorSimilarItems([]);
  }

  function startNewKnowledge() {
    resetEditor();
    if (routeMode) {
      router.push(buildViewUrl("editor"));
    } else {
      openView("editor", { scroll: true });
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
    const nextForm = {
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
    };
    setForm(nextForm);
    refreshEditorDerivedPanels(nextForm);
    loadVersions(item.id).catch((error) => showToast(error.message));
  }

  function populateEditor(item) {
    if (routeMode && view !== "editor") {
      openView("editor", { params: { edit: item.id } });
      return;
    }
    fillEditor(item);
    if (!routeMode) {
      openView("editor", { scroll: true });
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
    setForm((current) => {
      const nextForm = {
        ...current,
        title: current.title || nextPreview.title || "",
        category: current.category || nextPreview.category || "",
        summary: nextPreview.summary || current.summary,
        tags: (nextPreview.tags || []).join(", "),
        source_name: current.source_name || nextPreview.source_name || ""
      };
      refreshEditorDerivedPanels(nextForm);
      return nextForm;
    });
    showToast("已根据正文提炼出摘要、标签和分类建议");
  }

  async function applyFilters(nextFilters = filters) {
    await loadKnowledge(nextFilters);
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
        openView("chat", { params: { question } });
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
      return false;
    }

    const encodedContent = await toBase64(selectedFile);
    const response = await requestJson("/api/knowledge/import", {
      method: "POST",
      body: JSON.stringify({
        file_name: selectedFile.name,
        encoded_content: encodedContent,
        commit: true,
        async: true
      })
    });

    if (response.async && response.job?.id) {
      setImportJob(response.job);
      showToast("文件已提交解析，正在后台导入");

      for (let attempt = 0; attempt < 120; attempt += 1) {
        await wait(500);
        const jobResponse = await requestJson(`/api/jobs/${response.job.id}`);
        setImportJob(jobResponse.job || null);

        if (jobResponse.job?.status === "completed") {
          setImportJob(null);
          setSelectedFile(null);
          showToast("文件已导入知识库");
          await refreshOverview();
          return true;
        }

        if (jobResponse.job?.status === "failed") {
          setImportJob(null);
          throw new Error(jobResponse.job.error || "文件导入失败");
        }
      }

      throw new Error("导入任务超时，请稍后查看任务状态");
    }

    setSelectedFile(null);
    showToast("文件已导入知识库");
    await refreshOverview();
    return true;
  }

  async function extractFromPastedText() {
    if (!importText.trim()) {
      showToast("先粘贴文本内容");
      return false;
    }

    const response = await requestJson("/api/knowledge/extract", {
      method: "POST",
      body: JSON.stringify({
        content: importText,
        file_name: ""
      })
    });

    await requestJson("/api/knowledge", {
      method: "POST",
      body: JSON.stringify({
        ...response.preview,
        source_type: "manual",
        source_name: "pasted-text.txt"
      })
    });

    setImportText("");
    setSelectedFile(null);
    showToast("文本已导入知识库");
    await refreshOverview();
    return true;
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
  const hotItems = useMemo(
    () => dashboard?.hot_items || [],
    [dashboard?.hot_items]
  );
  const recentItems = dashboard?.recent_items || [];
  const pendingReviewItems = dashboard?.review_queue || [];
  const missQuestions = dashboard?.miss_questions || [];
  const categoryDistribution = useMemo(
    () => dashboard?.category_distribution || [],
    [dashboard?.category_distribution]
  );
  const sourceDistribution = useMemo(
    () => dashboard?.source_distribution || [],
    [dashboard?.source_distribution]
  );
  const topTags = useMemo(
    () => dashboard?.top_tags || [],
    [dashboard?.top_tags]
  );
  const usageTrend = useMemo(
    () => dashboard?.usage_trend || [],
    [dashboard?.usage_trend]
  );
  const hotItemsSummary = useMemo(() => {
    const leader = hotItems[0] || null;
    const totalUsage = hotItems.reduce(
      (sum, item) => sum + Number(item.usage_count || 0),
      0
    );

    return {
      leaderUsage: Number(leader?.usage_count || 0),
      totalUsage
    };
  }, [hotItems]);
  const usageTrendSummary = useMemo(() => {
    const total = usageTrend.reduce(
      (sum, item) => sum + Number(item.count || 0),
      0
    );
    const peakEntry = usageTrend.reduce(
      (currentPeak, item) =>
        Number(item.count || 0) > Number(currentPeak?.count || 0)
          ? item
          : currentPeak,
      null
    );

    return {
      total,
      average: usageTrend.length ? Math.round(total / usageTrend.length) : 0,
      peakDay: peakEntry?.day ? peakEntry.day.slice(5) : "--",
      peakValue: Number(peakEntry?.count || 0)
    };
  }, [usageTrend]);
  const distributionPanels = useMemo(() => {
    const groups = [
      {
        key: "category",
        eyebrow: "Category Mix",
        title: "分类分布",
        subtitle: "看哪些主题正在承接更多知识沉淀",
        items: categoryDistribution,
        hint: "Categories are distributed from current knowledge coverage"
      },
      {
        key: "source",
        eyebrow: "Source Footprint",
        title: "来源分布",
        subtitle: "观察知识来自人工录入、导入还是对话沉淀",
        items: sourceDistribution,
        hint: "Source types will grow as production pipelines expand"
      },
      {
        key: "tag",
        eyebrow: "Tag Signal",
        title: "热门标签",
        subtitle: "识别最常被复用和关联的主题关键词",
        items: topTags,
        hint: "Tag strength will emerge after more governance and usage"
      }
    ];

    return groups.map((group) => {
      const total = group.items.reduce(
        (sum, item) => sum + Number(item.count || 0),
        0
      );
      const max = Math.max(
        ...group.items.map((item) => Number(item.count || 0)),
        1
      );
      const rankedItems = group.items.slice(0, 5).map((item, index) => {
        const count = Number(item.count || 0);
        return {
          ...item,
          count,
          rank: index + 1,
          share: total ? Math.round((count / total) * 100) : 0,
          width: Math.max((count / max) * 100, count ? 14 : 0)
        };
      });
      const lead = rankedItems[0] || null;

      return {
        ...group,
        total,
        lead,
        items: rankedItems
      };
    });
  }, [categoryDistribution, sourceDistribution, topTags]);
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

    [
      ...DEFAULT_KNOWLEDGE_CATEGORIES,
      ...categoryDistribution.map((item) => item.label),
      ...knowledge.map((item) => item.category)
    ].forEach((category) => {
      if (!category || seenCategories.has(category)) return;
      seenCategories.add(category);
      nextCategoryOptions.push(category);
    });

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
    [
      agentInsights.length,
      chatLog,
      expertAgents.length,
      latestAnswerSources.length
    ]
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
  const importedItems = useMemo(
    () =>
      knowledge.filter((item) => item.source_type === "document").slice(0, 5),
    [knowledge]
  );
  const staleKnowledgeCount = useMemo(() => {
    const now = Date.now();
    return knowledge.filter((item) => {
      const updatedAt = Date.parse(String(item.updated_at || ""));
      if (!Number.isFinite(updatedAt)) return false;
      return now - updatedAt > 1000 * 60 * 60 * 24 * 30;
    }).length;
  }, [knowledge]);
  const availableAgentCategories = useMemo(
    () =>
      categoryOptions.filter(
        (value, index, items) => items.indexOf(value) === index
      ),
    [categoryOptions]
  );
  const agentSummaryById = useMemo(() => {
    return expertAgents.reduce((collection, agent) => {
      const sessions = agentSessions.filter(
        (item) => String(item.agent_id) === String(agent.id)
      );
      collection[String(agent.id)] = {
        sessionCount: sessions.length,
        questionCount: sessions.reduce(
          (sum, item) => sum + Number(item.question_count || 0),
          0
        )
      };
      return collection;
    }, {});
  }, [agentSessions, expertAgents]);
  const moduleCards = buildKnowledgeHubModuleCards({
    stats,
    form,
    selectedFile,
    importText,
    expertAgentsCount: expertAgents.length,
    activeAgent,
    latestAnswerSourcesCount: latestAnswerSources.length,
    usageTrendTotal: usageTrendSummary.total,
    staleKnowledgeCount
  });
  const routeHeaders = buildKnowledgeHubRouteHeaders({
    stats,
    heroMetrics,
    knowledgeCount: knowledge.length,
    filteredPendingCount,
    filteredRiskCount,
    form,
    statusLabel,
    reviewStatusLabel,
    selectedFile,
    importText,
    expertAgentsCount: expertAgents.length,
    activeAgent,
    activeAgentId,
    currentAgentInsightsCount: currentAgentInsights.length,
    config,
    usageTrendSummary,
    staleKnowledgeCount,
    startNewKnowledge,
    focusEditorTitle,
    triggerFilePicker,
    startNewAgent,
    focusChatComposer,
    generateAgentNow,
    showToast,
    resetAgentSession
  });
  const currentRouteHeader = routeHeaders[view];
  const useDocsChrome = routeMode;
  const showOverviewIntro = !routeMode;
  const shouldRenderSection = (section) => !routeMode || view === section;
  const navGroups = knowledgeHubNavGroups;
  const knowledgeSectionProps = {
    mode: "catalog",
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
    formatDate,
    startNewKnowledge,
    openImportCenter: () => openView("import"),
    useImportModal: routeMode,
    importFormProps: {
      fileInputRef,
      selectedFile,
      setSelectedFile,
      formatFileSize,
      parseSelectedFile,
      showToast,
      importText,
      setImportText,
      extractFromPastedText,
      importJob
    }
  };
  const editorSectionProps = {
    sectionId: SECTION_IDS.editor,
    isActive: view === "editor",
    setPanelRef: (node) => {
      panelRefs.current.editor = node;
    },
    form,
    titleInputRef,
    updateForm,
    saveKnowledge,
    showToast,
    extractEditorFields,
    resetEditor,
    duplicateCurrentAsDraft,
    currentGovernanceTips,
    canSubmitCurrent,
    canApproveCurrent,
    handleReviewAction,
    versionLoading,
    versionHistory,
    versionActionLabel,
    statusLabel,
    reviewStatusLabel,
    formatDate,
    knowledge,
    populateEditor,
    editorFaqs,
    editorSlices,
    editorSimilarItems,
    optimizeEditorContent,
    generateEditorFaqs,
    generateEditorSlices,
    detectSimilarKnowledge,
    publishForQa
  };
  const importSectionProps = {
    sectionId: SECTION_IDS.import,
    isActive: view === "import",
    setPanelRef: (node) => {
      panelRefs.current.import = node;
    },
    fileInputRef,
    selectedFile,
    setSelectedFile,
    formatFileSize,
    parseSelectedFile,
    showToast,
    importText,
    setImportText,
    extractFromPastedText
  };
  const agentManagementSectionProps = {
    sectionId: SECTION_IDS.agents,
    isActive: view === "agents",
    setPanelRef: (node) => {
      panelRefs.current.agents = node;
    },
    agentNameInputRef,
    expertAgents,
    activeAgentId,
    activeAgent,
    startNewAgent,
    editAgent,
    saveAgentBuilder,
    resetAgentBuilder,
    launchAgentChat,
    activateAgent,
    showToast,
    agentBuilder,
    updateAgentBuilder,
    availableAgentCategories,
    config,
    agentSummaryById,
    formatDate,
    copySkillSnippet
  };
  const chatWorkbenchSectionProps = {
    sectionId: SECTION_IDS.chat,
    isActive: view === "chat",
    setPanelRef: (node) => {
      panelRefs.current.chat = node;
    },
    routeMode,
    activeAgent,
    chatLog,
    chatQuestion,
    setChatQuestion,
    sendQuestion,
    agentBusy,
    chatInputRef,
    populateEditor,
    showToast,
    voteMessage
  };
  const skillManagementSectionProps = {
    sectionId: SECTION_IDS.skills,
    isActive: view === "skills",
    setPanelRef: (node) => {
      panelRefs.current.skills = node;
    },
    expertAgents,
    activeAgentId,
    agentSummaryById,
    config,
    copySkillSnippet,
    launchAgentChat,
    showToast,
    formatDate
  };
  const analyticsSectionProps = {
    sectionId: SECTION_IDS.analytics,
    isActive: view === "analytics",
    setPanelRef: (node) => {
      panelRefs.current.analytics = node;
    },
    stats,
    usageTrend,
    usageTrendSummary,
    hotItems,
    distributionPanels,
    pendingReviewItems,
    importedItems,
    expertAgents,
    agentSummaryById,
    statusLabel,
    formatDate,
    openKnowledgeItem: populateEditor,
    missQuestions
  };
  const settingsSectionProps = {
    sectionId: SECTION_IDS.settings,
    isActive: view === "settings",
    setPanelRef: (node) => {
      panelRefs.current.settings = node;
    },
    config,
    stats,
    expertAgents
  };

  return (
    <KnowledgeHubShell
      view={view}
      routeMode={routeMode}
      sidebarCollapsed={sidebarCollapsed}
      sidebarResizing={sidebarResizing}
      sidebarWidth={sidebarWidth}
      toggleSidebar={toggleSidebar}
      globalSearch={globalSearch}
      setGlobalSearch={setGlobalSearch}
      submitGlobalSearch={submitGlobalSearch}
      navGroups={navGroups}
      focusSidebarSearch={focusSidebarSearch}
      openView={openView}
      currentRouteHeader={currentRouteHeader}
      useDocsChrome={useDocsChrome}
      showOverviewIntro={showOverviewIntro}
      heroMetrics={heroMetrics}
      moduleCards={moduleCards}
      startSidebarResize={startSidebarResize}
      handleSidebarResizeKeyDown={handleSidebarResizeKeyDown}
      toast={toast}
    >
      {shouldRenderSection("dashboard") ? (
        <section
          id={SECTION_IDS.dashboard}
          ref={(node) => {
            panelRefs.current.dashboard = node;
          }}
          className={`panel ${view === "dashboard" ? "active" : ""}`}
        >
          {/* <div className="section-heading">
              <div>
                <p className="eyebrow">Dashboard</p>
                <h3>平台总览</h3>
              </div>
            </div> */}

          <div className="dashboard-summary-grid">
            {[
              ["知识总数", stats?.total ?? 0],
              ["可用知识", stats?.available ?? 0],
              ["Agent 数量", stats?.agent_count ?? expertAgents.length],
              ["今日问答数", stats?.today_chat ?? 0]
            ].map(([label, value, caption]) => (
              <article key={label} className="surface-card dashboard-kpi-card">
                <p className="card-label">{label}</p>
                <strong>{value}</strong>
                <p className="recent-meta">{caption}</p>
              </article>
            ))}
          </div>

          <div className="two-column">
            <article className="surface-card">
              <div className="card-head">
                <div>
                  {/* <p className="card-label">Recent Knowledge</p> */}
                  <h4>最近更新知识</h4>
                </div>
              </div>
              <div className="recent-list">
                {recentItems.length ? (
                  recentItems.slice(0, 5).map((item) => (
                    <div className="recent-item" key={item.id}>
                      <p>
                        <strong>{item.title}</strong>
                      </p>
                      <p className="recent-meta">
                        {item.summary || "暂无摘要"}
                      </p>
                      <p className="recent-meta">
                        {item.category || "未分类"} · {statusLabel(item.status)}{" "}
                        · 更新于 {formatDate(item.updated_at)}
                      </p>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    eyebrow="Recent Knowledge"
                    title="最近还没有更新记录"
                    copy="新建知识、文档入库或对话沉淀后，这里会优先出现最近更新的内容。"
                    hint="Recent knowledge will appear here"
                  />
                )}
              </div>
            </article>

            <article className="surface-card">
              <div className="card-head">
                <div>
                  {/* <p className="card-label">Top Knowledge</p> */}
                  <h4>热门知识 Top 5</h4>
                </div>
                <span className="score-pill">
                  累计 {hotItemsSummary.totalUsage}
                </span>
              </div>
              <div className="bar-list enhanced">
                {hotItems.length ? (
                  hotItems.slice(0, 5).map((item, index) => {
                    const maxValue = Math.max(
                      ...hotItems.map((entry) =>
                        Number(entry.usage_count || 0)
                      ),
                      1
                    );
                    const width = Math.max(
                      (Number(item.usage_count || 0) / maxValue) * 100,
                      10
                    );
                    return (
                      <div className="bar-row" key={item.id}>
                        <span className="bar-rank">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="bar-copy">
                          <span className="bar-title">{item.title}</span>
                          <span className="bar-subtext">
                            {item.category || "未分类"} ·{" "}
                            {statusLabel(item.status)}
                          </span>
                        </div>
                        <div className="bar-data">
                          <div className="bar-meta">
                            <span className="bar-count-label">heat</span>
                            <strong>{item.usage_count || 0}</strong>
                          </div>
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{ "--bar-width": `${width}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <EmptyState
                    eyebrow="Top Knowledge"
                    title="还没有形成热点"
                    copy="当 Agent 使用和知识浏览逐步增加后，这里会自动形成热门知识排行。"
                    hint="Heat ranking will appear here"
                  />
                )}
              </div>
            </article>
          </div>

          <div className="two-column">
            <article className="surface-card">
              <div className="card-head">
                <div>
                  {/* <p className="card-label">Review Queue</p> */}
                  <h4>待审核知识</h4>
                </div>
                <span className="score-pill">
                  {pendingReviewItems.length} 条
                </span>
              </div>
              <div className="queue-list">
                {pendingReviewItems.length ? (
                  pendingReviewItems.slice(0, 5).map((item) => (
                    <div className="queue-item" key={item.id}>
                      <div>
                        <p>
                          <strong>{item.title}</strong>
                        </p>
                        <p className="recent-meta">
                          {item.category || "未分类"} · 负责人{" "}
                          {item.owner || "待补充"} ·{" "}
                          {formatDate(item.updated_at)}
                        </p>
                      </div>
                      <div className="queue-actions">
                        <span className="status-badge review-badge review-pending">
                          待审核
                        </span>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => populateEditor(item)}
                        >
                          去处理
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    eyebrow="Review Queue"
                    title="当前没有待审核知识"
                    copy="新的草稿提交审核后会自动进入这里，方便统一处理。"
                    hint="No pending review knowledge"
                  />
                )}
              </div>
            </article>

            <article className="surface-card">
              <div className="card-head">
                <div>
                  {/* <p className="card-label">Miss Questions</p> */}
                  <h4>无命中问题</h4>
                </div>
                <span className="score-pill">{missQuestions.length} 条</span>
              </div>
              <div className="dashboard-question-list">
                {missQuestions.length ? (
                  missQuestions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="dashboard-question-item"
                      onClick={() =>
                        askQuestion(question).catch((error) =>
                          showToast(error.message)
                        )
                      }
                    >
                      {question}
                    </button>
                  ))
                ) : (
                  <EmptyState
                    eyebrow="Miss Questions"
                    title="当前没有无命中问题"
                    copy="当用户提出知识库暂时覆盖不到的问题时，这里会自动记录下来，方便补库。"
                    hint="No missed questions at the moment"
                  />
                )}
              </div>
            </article>
          </div>

          <div className="two-column">
            <article className="surface-card">
              <div className="card-head">
                <div>
                  {/* <p className="card-label">AI Suggestion</p> */}
                  <h4>AI 建议</h4>
                </div>
              </div>
              <div className="bullet-list">
                {staleKnowledgeCount ? (
                  <p>
                    发现 {staleKnowledgeCount} 条知识超过 30
                    天未更新，建议优先回看摘要、标签和负责人字段。
                  </p>
                ) : (
                  <p>当前没有长期未更新知识，治理状态较稳定。</p>
                )}
                {Number(stats?.insight_drafts ?? 0) ? (
                  <p>
                    发现 {stats?.insight_drafts ?? 0}
                    条对话洞察已沉淀为草稿，建议转入正式知识治理流程。
                  </p>
                ) : (
                  <p>当前没有新的对话草稿待接管，知识闭环状态正常。</p>
                )}
                {missQuestions.length ? (
                  <p>
                    发现 {missQuestions.length}
                    条无命中问题，建议优先补充 FAQ 或制度切片。
                  </p>
                ) : (
                  <p>问答命中表现正常，暂未发现明显的知识盲区。</p>
                )}
              </div>
            </article>

            <div className="stack-column">
              <article className="surface-card">
                <div className="card-head">
                  <div>
                    {/* <p className="card-label">Recent Imports</p> */}
                    <h4>最近导入文档</h4>
                  </div>
                </div>
                <div className="recent-list">
                  {importedItems.length ? (
                    importedItems.slice(0, 3).map((item) => (
                      <div className="recent-item" key={item.id}>
                        <p>
                          <strong>{item.title}</strong>
                        </p>
                        <p className="recent-meta">
                          {item.source_name || "文档导入"} ·{" "}
                          {formatDate(item.updated_at)}
                        </p>
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      eyebrow="Recent Imports"
                      title="最近没有新的导入文档"
                      copy="去文档导入页上传一份 PDF、Word 或图片后，这里会立即展示最近导入记录。"
                      hint="Import records will appear here"
                    />
                  )}
                </div>
              </article>

              <article className="surface-card">
                <div className="card-head">
                  <div>
                    {/* <p className="card-label">Recent Agents</p> */}
                    <h4>最近创建的 Agent</h4>
                  </div>
                </div>
                <div className="recent-list">
                  {expertAgents.length ? (
                    expertAgents.slice(0, 3).map((agent) => (
                      <div className="recent-item" key={agent.id}>
                        <p>
                          <strong>{agent.name}</strong>
                        </p>
                        <p className="recent-meta">
                          {agent.scope_category || "全局知识库"} · 覆盖{" "}
                          {agent.source_count} 条知识
                        </p>
                        <p className="recent-meta">
                          更新于 {formatDate(agent.updated_at)}
                        </p>
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      eyebrow="Recent Agents"
                      title="还没有创建 Agent"
                      copy="创建专家 Agent 后，这里会优先展示最近新增的问答角色。"
                      hint="Recent expert agents will appear here"
                    />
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

      {shouldRenderSection("editor") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Knowledge Studio"
              copy="正在加载独立知识编辑页，准备好基础信息、正文内容和 AI 辅助面板。"
            />
          }
        >
          <KnowledgeEditorSection {...editorSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("import") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Import Workspace"
              copy="正在加载导入工作台，准备好文件上传、文本提炼和预览面板。"
            />
          }
        >
          <ImportSection {...importSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("agents") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Agent Center"
              copy="正在加载专家 Agent 管理页，准备配置表单和 Agent 列表。"
            />
          }
        >
          <AgentManagementSection {...agentManagementSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("chat") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Chat Workbench"
              copy="正在加载对话测试台，把会话、聊天和引用来源拆成独立工作区。"
            />
          }
        >
          <ChatWorkbenchSection {...chatWorkbenchSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("skills") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Skill Management"
              copy="正在加载 Skill 管理页，准备展示 Agent 复用方式和调用示例。"
            />
          }
        >
          <SkillManagementSection {...skillManagementSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("analytics") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="Analytics"
              copy="正在加载数据分析页，准备热度趋势、分布统计和治理待办。"
            />
          }
        >
          <AnalyticsSection {...analyticsSectionProps} />
        </Suspense>
      ) : null}

      {shouldRenderSection("settings") ? (
        <Suspense
          fallback={
            <SectionFallback
              title="System Settings"
              copy="正在加载系统设置与运行信息，准备展示导入格式和接口能力。"
            />
          }
        >
          <SettingsSection {...settingsSectionProps} />
        </Suspense>
      ) : null}
    </KnowledgeHubShell>
  );
}
