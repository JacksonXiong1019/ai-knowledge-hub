const state = {
  currentView: "dashboard",
  dashboard: null,
  knowledge: [],
  preview: null,
  importMeta: {
    fileName: "",
    sourceType: "manual",
  },
  latestInsight: null,
  config: null,
};

const elements = {
  navLinks: () => Array.from(document.querySelectorAll(".nav-link")),
  panels: () => Array.from(document.querySelectorAll(".panel")),
  statsGrid: document.querySelector("#stats-grid"),
  hotItems: document.querySelector("#hot-items"),
  usageTrend: document.querySelector("#usage-trend"),
  categoryDistribution: document.querySelector("#category-distribution"),
  sourceDistribution: document.querySelector("#source-distribution"),
  topTags: document.querySelector("#top-tags"),
  recentItems: document.querySelector("#recent-items"),
  aiModeChip: document.querySelector("#ai-mode-chip"),
  knowledgeList: document.querySelector("#knowledge-list"),
  filterQuery: document.querySelector("#filter-query"),
  filterStatus: document.querySelector("#filter-status"),
  filterCategory: document.querySelector("#filter-category"),
  filterTag: document.querySelector("#filter-tag"),
  knowledgeForm: document.querySelector("#knowledge-form"),
  editorTitle: document.querySelector("#editor-title"),
  formId: document.querySelector("#knowledge-id"),
  formTitle: document.querySelector("#form-title"),
  formCategory: document.querySelector("#form-category"),
  formStatus: document.querySelector("#form-status"),
  formTags: document.querySelector("#form-tags"),
  formSourceType: document.querySelector("#form-source-type"),
  formSummary: document.querySelector("#form-summary"),
  formContent: document.querySelector("#form-content"),
  formSourceName: document.querySelector("#form-source-name"),
  formAttachmentUrl: document.querySelector("#form-attachment-url"),
  importFile: document.querySelector("#import-file"),
  importText: document.querySelector("#import-text"),
  importPreview: document.querySelector("#import-preview"),
  importPreviewForm: document.querySelector("#import-preview-form"),
  previewTitle: document.querySelector("#preview-title"),
  previewCategory: document.querySelector("#preview-category"),
  previewStatus: document.querySelector("#preview-status"),
  previewTags: document.querySelector("#preview-tags"),
  previewSummary: document.querySelector("#preview-summary"),
  previewContent: document.querySelector("#preview-content"),
  chatLog: document.querySelector("#chat-log"),
  chatQuestion: document.querySelector("#chat-question"),
  insightCard: document.querySelector("#insight-card"),
  saveInsightBtn: document.querySelector("#save-insight-btn"),
};

function escapeHtml(value = "") {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatText(value = "") {
  return escapeHtml(value).replaceAll("\n", "<br />");
}

async function fetchJSON(url, options = {}) {
  const config = {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  };

  const response = await fetch(url, config);
  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "请求失败，请稍后再试");
  }

  return data;
}

function showToast(message) {
  const previous = document.querySelector(".toast");
  if (previous) {
    previous.remove();
  }
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  window.setTimeout(() => toast.remove(), 2600);
}

function switchView(view) {
  state.currentView = view;
  elements.navLinks().forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  elements.panels().forEach((panel) => {
    panel.classList.toggle("active", panel.id === `${view}-panel`);
  });
}

function statusLabel(status) {
  if (status === "available") return "可用";
  if (status === "draft") return "草稿";
  return "不可用";
}

function renderStats() {
  const stats = state.dashboard?.stats;
  if (!stats) return;

  const cards = [
    { label: "总知识量", value: stats.total, caption: "当前沉淀条目数" },
    { label: "可用知识", value: stats.available, caption: "可直接参与问答消费" },
    { label: "草稿知识", value: stats.draft, caption: "等待进一步完善或审核" },
    { label: "导入条目", value: stats.imported, caption: "来自文档导入的知识" },
    { label: "知识分类", value: stats.categories, caption: "当前分类覆盖数量" },
    { label: "累计使用", value: stats.total_usage, caption: "问答、查看等累计次数" },
  ];

  elements.statsGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="stat-card">
          <p class="card-label">${card.label}</p>
          <p class="stat-value">${card.value}</p>
          <p class="stat-caption">${card.caption}</p>
        </article>
      `,
    )
    .join("");
}

function renderBarList(items) {
  if (!items.length) {
    elements.hotItems.innerHTML = `<div class="preview-empty">还没有热度数据，先去浏览条目或发起问答吧。</div>`;
    return;
  }

  const maxValue = Math.max(...items.map((item) => item.usage_count || 0), 1);
  elements.hotItems.innerHTML = items
    .map((item) => {
      const width = Math.max(((item.usage_count || 0) / maxValue) * 100, 10);
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span>${escapeHtml(item.title)}</span>
            <strong>${item.usage_count || 0}</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${width}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderTrend(trend) {
  if (!trend.length) {
    elements.usageTrend.innerHTML = `<div class="preview-empty">暂无趋势数据。</div>`;
    return;
  }

  const maxValue = Math.max(...trend.map((item) => item.count || 0), 1);
  elements.usageTrend.innerHTML = trend
    .map((item) => {
      const height = Math.max(((item.count || 0) / maxValue) * 100, 8);
      return `
        <div class="trend-bar">
          <span class="trend-value">${item.count || 0}</span>
          <div class="trend-column" style="height: ${height}%"></div>
          <span class="trend-label">${item.day.slice(5)}</span>
        </div>
      `;
    })
    .join("");
}

function renderChipCloud(container, items) {
  if (!items.length) {
    container.innerHTML = `<div class="preview-empty">暂无数据。</div>`;
    return;
  }

  container.innerHTML = items
    .map(
      (item) => `
        <span class="chip">
          <span>${escapeHtml(item.label)}</span>
          <strong>${item.count}</strong>
        </span>
      `,
    )
    .join("");
}

function renderRecent(items) {
  if (!items.length) {
    elements.recentItems.innerHTML = `<div class="preview-empty">还没有最新条目。</div>`;
    return;
  }

  elements.recentItems.innerHTML = items
    .map(
      (item) => `
        <div class="recent-item">
          <p><strong>${escapeHtml(item.title)}</strong></p>
          <p class="recent-meta">${escapeHtml(item.summary || "暂无摘要")}</p>
          <p class="recent-meta">${escapeHtml(item.category)} · ${statusLabel(item.status)} · 更新于 ${escapeHtml(item.updated_at.slice(0, 16).replace("T", " "))}</p>
        </div>
      `,
    )
    .join("");
}

function renderDashboard() {
  renderStats();
  renderBarList(state.dashboard?.hot_items || []);
  renderTrend(state.dashboard?.usage_trend || []);
  renderChipCloud(elements.categoryDistribution, state.dashboard?.category_distribution || []);
  renderChipCloud(elements.sourceDistribution, state.dashboard?.source_distribution || []);
  renderChipCloud(elements.topTags, state.dashboard?.top_tags || []);
  renderRecent(state.dashboard?.recent_items || []);
}

function buildCategoryOptions() {
  const categories = new Set();
  (state.dashboard?.category_distribution || []).forEach((item) => categories.add(item.label));
  state.knowledge.forEach((item) => categories.add(item.category));

  const options = [`<option value="">全部分类</option>`]
    .concat(
      Array.from(categories)
        .sort((a, b) => a.localeCompare(b, "zh-CN"))
        .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`),
    )
    .join("");

  const current = elements.filterCategory.value;
  elements.filterCategory.innerHTML = options;
  elements.filterCategory.value = current;
}

function renderKnowledgeList() {
  if (!state.knowledge.length) {
    elements.knowledgeList.innerHTML = `<div class="preview-empty">没有符合条件的知识条目，试试调整筛选条件或新建一条知识。</div>`;
    buildCategoryOptions();
    return;
  }

  elements.knowledgeList.innerHTML = state.knowledge
    .map(
      (item) => `
        <article class="knowledge-card" data-id="${item.id}">
          <div class="knowledge-card-head">
            <div>
              <h5>${escapeHtml(item.title)}</h5>
              <p class="knowledge-meta">${escapeHtml(item.summary || "暂无摘要")}</p>
            </div>
            <span class="status-badge status-${escapeHtml(item.status)}">${statusLabel(item.status)}</span>
          </div>

          <div class="meta-line">
            <span class="meta-pill">分类：${escapeHtml(item.category)}</span>
            <span class="meta-pill">来源：${escapeHtml(item.source_type)}</span>
            <span class="meta-pill">热度：${item.usage_count}</span>
            <span class="meta-pill">质量分：${item.quality_score}</span>
          </div>

          <div class="chip-cloud">
            ${item.tags.map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}
          </div>

          <div class="knowledge-actions">
            <button class="mini-btn" data-action="edit" data-id="${item.id}">编辑</button>
            <button class="mini-btn" data-action="use" data-id="${item.id}">用于问答</button>
            <button class="mini-btn danger-btn" data-action="delete" data-id="${item.id}">删除</button>
          </div>
        </article>
      `,
    )
    .join("");

  buildCategoryOptions();
}

function collectKnowledgeForm() {
  return {
    title: elements.formTitle.value.trim(),
    category: elements.formCategory.value.trim(),
    status: elements.formStatus.value,
    tags: elements.formTags.value.trim(),
    source_type: elements.formSourceType.value,
    summary: elements.formSummary.value.trim(),
    content: elements.formContent.value.trim(),
    source_name: elements.formSourceName.value.trim(),
    attachment_url: elements.formAttachmentUrl.value.trim(),
  };
}

function populateKnowledgeForm(item) {
  elements.formId.value = item.id || "";
  elements.editorTitle.textContent = item.id ? `编辑：${item.title}` : "新建知识条目";
  elements.formTitle.value = item.title || "";
  elements.formCategory.value = item.category || "";
  elements.formStatus.value = item.status || "available";
  elements.formTags.value = (item.tags || []).join(", ");
  elements.formSourceType.value = item.source_type || "manual";
  elements.formSummary.value = item.summary || "";
  elements.formContent.value = item.content || "";
  elements.formSourceName.value = item.source_name || "";
  elements.formAttachmentUrl.value = item.attachment_url || "";
}

function resetKnowledgeForm() {
  elements.knowledgeForm.reset();
  elements.formId.value = "";
  elements.formStatus.value = "available";
  elements.formSourceType.value = "manual";
  elements.editorTitle.textContent = "新建知识条目";
}

function renderImportPreview(preview) {
  state.preview = preview;
  elements.importPreview.innerHTML = `
    <p><strong>${escapeHtml(preview.title)}</strong></p>
    <p class="recent-meta">${escapeHtml(preview.summary || "暂无摘要")}</p>
    <div class="meta-line">
      <span class="meta-pill">分类：${escapeHtml(preview.category)}</span>
      <span class="meta-pill">状态：${statusLabel(preview.status)}</span>
      <span class="meta-pill">来源：${escapeHtml(state.importMeta.fileName || "粘贴文本")}</span>
    </div>
  `;
  elements.importPreviewForm.classList.remove("hidden");
  elements.previewTitle.value = preview.title || "";
  elements.previewCategory.value = preview.category || "";
  elements.previewStatus.value = preview.status || "available";
  elements.previewTags.value = (preview.tags || []).join(", ");
  elements.previewSummary.value = preview.summary || "";
  elements.previewContent.value = preview.content || "";
}

function collectPreviewForm() {
  return {
    title: elements.previewTitle.value.trim(),
    category: elements.previewCategory.value.trim(),
    status: elements.previewStatus.value,
    tags: elements.previewTags.value.trim(),
    summary: elements.previewSummary.value.trim(),
    content: elements.previewContent.value.trim(),
    source_type: state.importMeta.sourceType,
    source_name: state.importMeta.fileName,
  };
}

function createMessageElement(role, content, sources = []) {
  const wrapper = document.createElement("div");
  wrapper.className = `chat-message ${role}`;
  const title = role === "user" ? "User" : "Expert Agent";
  wrapper.innerHTML = `
    <strong>${title}</strong>
    <p>${formatText(content)}</p>
    ${
      sources.length
        ? `<div class="chat-sources">${sources
            .map((item) => `<span class="chip">${escapeHtml(item.title)}</span>`)
            .join("")}</div>`
        : ""
    }
  `;
  return wrapper;
}

function appendChatMessage(role, content, sources = []) {
  const message = createMessageElement(role, content, sources);
  elements.chatLog.appendChild(message);
  elements.chatLog.scrollTop = elements.chatLog.scrollHeight;
  return message;
}

function renderInsightCard() {
  if (!state.latestInsight) {
    elements.insightCard.className = "preview-empty";
    elements.insightCard.innerHTML = "当前还没有可沉淀的对话知识。完成一次问答后，可将回答一键保存为草稿知识。";
    elements.saveInsightBtn.disabled = true;
    return;
  }

  elements.insightCard.className = "";
  elements.insightCard.innerHTML = `
    <div class="knowledge-card">
      <div class="knowledge-card-head">
        <div>
          <h5>${escapeHtml(state.latestInsight.title)}</h5>
          <p class="knowledge-meta">${escapeHtml(state.latestInsight.summary || "暂无摘要")}</p>
        </div>
        <span class="status-badge status-draft">草稿</span>
      </div>
      <div class="chip-cloud">
        ${state.latestInsight.tags.map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}
      </div>
    </div>
  `;
  elements.saveInsightBtn.disabled = false;
}

async function loadConfig() {
  const response = await fetchJSON("/api/config");
  state.config = response.config;
  elements.aiModeChip.textContent = state.config.enabled
    ? `已接入 LLM · ${state.config.model}`
    : "本地检索模板回答";
}

async function loadDashboard() {
  const response = await fetchJSON("/api/dashboard");
  state.dashboard = response.data;
  renderDashboard();
}

async function loadKnowledge() {
  const params = new URLSearchParams();
  if (elements.filterQuery.value.trim()) params.set("query", elements.filterQuery.value.trim());
  if (elements.filterStatus.value) params.set("status", elements.filterStatus.value);
  if (elements.filterCategory.value) params.set("category", elements.filterCategory.value);
  if (elements.filterTag.value.trim()) params.set("tag", elements.filterTag.value.trim());

  const response = await fetchJSON(`/api/knowledge?${params.toString()}`);
  state.knowledge = response.items;
  renderKnowledgeList();
}

async function refreshOverview() {
  await Promise.all([loadDashboard(), loadKnowledge()]);
}

async function saveKnowledge(event) {
  event.preventDefault();
  const payload = collectKnowledgeForm();
  const id = elements.formId.value;

  if (!payload.title || !payload.content) {
    showToast("标题和正文不能为空");
    return;
  }

  if (id) {
    await fetchJSON(`/api/knowledge/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    showToast("知识条目已更新");
  } else {
    await fetchJSON("/api/knowledge", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("知识条目已创建");
  }

  resetKnowledgeForm();
  await refreshOverview();
}

async function extractEditorFields() {
  const payload = collectKnowledgeForm();
  if (!payload.content) {
    showToast("先输入正文，再进行 AI 提炼");
    return;
  }

  const response = await fetchJSON("/api/knowledge/extract", {
    method: "POST",
    body: JSON.stringify({
      content: payload.content,
      title: payload.title,
      file_name: payload.source_name,
    }),
  });

  const preview = response.preview;
  if (!elements.formTitle.value.trim()) elements.formTitle.value = preview.title || "";
  if (!elements.formCategory.value.trim()) elements.formCategory.value = preview.category || "";
  elements.formSummary.value = preview.summary || "";
  elements.formTags.value = (preview.tags || []).join(", ");
  if (!elements.formSourceName.value.trim()) elements.formSourceName.value = preview.source_name || "";
  showToast("已根据正文提炼出摘要、标签和分类建议");
}

async function handleKnowledgeCardClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = Number(button.dataset.id);
  const item = state.knowledge.find((entry) => Number(entry.id) === id);
  if (!item) return;

  if (button.dataset.action === "edit") {
    populateKnowledgeForm(item);
    await fetchJSON(`/api/knowledge/${id}/track`, {
      method: "POST",
      body: JSON.stringify({ event_type: "view" }),
    }).catch(() => {});
    showToast("已载入编辑器");
    return;
  }

  if (button.dataset.action === "use") {
    switchView("agent");
    elements.chatQuestion.value = `请基于《${item.title}》总结核心要点，并给出落地建议。`;
    await fetchJSON(`/api/knowledge/${id}/track`, {
      method: "POST",
      body: JSON.stringify({ event_type: "search", query: item.title }),
    }).catch(() => {});
    showToast("已把条目带到问答端");
    return;
  }

  if (button.dataset.action === "delete") {
    const confirmed = window.confirm(`确认删除《${item.title}》吗？`);
    if (!confirmed) return;
    await fetchJSON(`/api/knowledge/${id}`, { method: "DELETE" });
    showToast("知识条目已删除");
    await refreshOverview();
    if (elements.formId.value === String(id)) resetKnowledgeForm();
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function parseSelectedFile() {
  const file = elements.importFile.files?.[0];
  if (!file) {
    showToast("先选择一个文件");
    return;
  }

  const encodedContent = arrayBufferToBase64(await file.arrayBuffer());
  const response = await fetchJSON("/api/knowledge/import", {
    method: "POST",
    body: JSON.stringify({
      file_name: file.name,
      encoded_content: encodedContent,
      commit: false,
    }),
  });

  state.importMeta = {
    fileName: file.name,
    sourceType: "document",
  };
  renderImportPreview(response.preview);
  showToast("文件解析完成");
}

async function extractFromPastedText() {
  const content = elements.importText.value.trim();
  if (!content) {
    showToast("先粘贴文本内容");
    return;
  }

  const response = await fetchJSON("/api/knowledge/extract", {
    method: "POST",
    body: JSON.stringify({
      content,
      file_name: "pasted-text.txt",
    }),
  });

  state.importMeta = {
    fileName: "pasted-text.txt",
    sourceType: "manual",
  };
  renderImportPreview(response.preview);
  showToast("文本提炼完成");
}

async function saveImportPreview(event) {
  event.preventDefault();
  const payload = collectPreviewForm();
  if (!payload.title || !payload.content) {
    showToast("预览标题和正文不能为空");
    return;
  }

  await fetchJSON("/api/knowledge", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  showToast("导入知识已保存");

  state.preview = null;
  state.importMeta = { fileName: "", sourceType: "manual" };
  elements.importPreviewForm.classList.add("hidden");
  elements.importPreview.className = "preview-empty";
  elements.importPreview.textContent = "解析完成后，这里会展示 AI 生成的标题、摘要、分类和标签建议。";
  elements.importText.value = "";
  elements.importFile.value = "";

  await refreshOverview();
}

async function sendQuestion() {
  const question = elements.chatQuestion.value.trim();
  if (!question) {
    showToast("先输入一个问题");
    return;
  }

  appendChatMessage("user", question);
  elements.chatQuestion.value = "";

  const loadingMessage = appendChatMessage("assistant", "正在检索知识库并组织回答...");
  try {
    const response = await fetchJSON("/api/chat", {
      method: "POST",
      body: JSON.stringify({ question }),
    });
    const data = response.data;
    loadingMessage.replaceWith(createMessageElement("assistant", data.answer, data.sources || []));
    state.latestInsight = data.insight_candidate;
    renderInsightCard();
    await refreshOverview();
  } catch (error) {
    loadingMessage.replaceWith(createMessageElement("assistant", `回答失败：${error.message}`));
  }
}

async function saveInsight() {
  if (!state.latestInsight) return;
  await fetchJSON("/api/insights", {
    method: "POST",
    body: JSON.stringify(state.latestInsight),
  });
  showToast("对话沉淀已保存为草稿知识");
  state.latestInsight = null;
  renderInsightCard();
  await refreshOverview();
}

function bindEvents() {
  elements.navLinks().forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  document.querySelectorAll("[data-jump]").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.jump));
  });

  document.querySelector("#search-btn").addEventListener("click", () => loadKnowledge().catch((error) => showToast(error.message)));
  document.querySelector("#reset-filter-btn").addEventListener("click", async () => {
    elements.filterQuery.value = "";
    elements.filterStatus.value = "";
    elements.filterCategory.value = "";
    elements.filterTag.value = "";
    await loadKnowledge().catch((error) => showToast(error.message));
  });

  elements.knowledgeForm.addEventListener("submit", (event) => {
    saveKnowledge(event).catch((error) => showToast(error.message));
  });
  elements.knowledgeList.addEventListener("click", (event) => {
    handleKnowledgeCardClick(event).catch((error) => showToast(error.message));
  });
  document.querySelector("#reset-editor-btn").addEventListener("click", resetKnowledgeForm);
  document.querySelector("#extract-btn").addEventListener("click", () => {
    extractEditorFields().catch((error) => showToast(error.message));
  });

  document.querySelector("#parse-file-btn").addEventListener("click", () => {
    parseSelectedFile().catch((error) => showToast(error.message));
  });
  document.querySelector("#extract-text-btn").addEventListener("click", () => {
    extractFromPastedText().catch((error) => showToast(error.message));
  });
  elements.importPreviewForm.addEventListener("submit", (event) => {
    saveImportPreview(event).catch((error) => showToast(error.message));
  });

  document.querySelector("#chat-send-btn").addEventListener("click", () => {
    sendQuestion().catch((error) => showToast(error.message));
  });
  elements.saveInsightBtn.addEventListener("click", () => {
    saveInsight().catch((error) => showToast(error.message));
  });
}

async function init() {
  bindEvents();
  renderInsightCard();

  try {
    await loadConfig();
    await refreshOverview();
  } catch (error) {
    showToast(error.message);
  }
}

init();
