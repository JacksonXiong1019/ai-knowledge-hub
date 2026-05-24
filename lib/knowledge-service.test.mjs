import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";

let service;
let temporaryDirectory;
let originalCwd;

test.before(async () => {
  temporaryDirectory = await mkdtemp(
    path.join(os.tmpdir(), "ai-knowledge-hub-")
  );
  originalCwd = process.cwd();
  process.chdir(temporaryDirectory);
  service = await import(`./knowledge-service.js?stamp=${Date.now()}`);
});

test.after(async () => {
  process.chdir(originalCwd);
  await rm(temporaryDirectory, { recursive: true, force: true });
});

test("extractKnowledgeFields returns structured preview", () => {
  const preview = service.extractKnowledgeFields(
    "审批制度需要包含生效时间、责任人、变更记录和 FAQ 说明。",
    "policy.txt"
  );
  assert.ok(preview.title);
  assert.equal(preview.source_type, "document");
  assert.match(preview.content, /审批/);
});

test("importKnowledgePreview supports PDF extraction metadata", async () => {
  process.env.AI_KB_MULTIMODAL_STUB_JSON = JSON.stringify({
    pdf: {
      text: "采购制度 PDF 正文\n包含审批节点与归档要求。",
      strategy: "pdf-text",
      ocr_used: false,
      page_count: 2
    }
  });

  const preview = await service.importKnowledgePreview(
    "policy.pdf",
    Buffer.from("fake-pdf").toString("base64")
  );
  assert.equal(preview.source_type, "document");
  assert.equal(preview.media_type, "text");
  assert.equal(preview.ingest_meta.extraction_strategy, "pdf-text");
  assert.equal(preview.ingest_meta.page_count, 2);
  assert.match(preview.content, /采购制度/);

  delete process.env.AI_KB_MULTIMODAL_STUB_JSON;
});

test("importKnowledgePreview supports image OCR metadata", async () => {
  process.env.AI_KB_MULTIMODAL_STUB_JSON = JSON.stringify({
    image: {
      text: "审批单截图\n状态：已通过",
      strategy: "image-ocr",
      ocr_used: true,
      page_count: 1
    }
  });

  const preview = await service.importKnowledgePreview(
    "approval.png",
    Buffer.from("fake-image").toString("base64")
  );
  assert.equal(preview.source_type, "document");
  assert.equal(preview.media_type, "image");
  assert.equal(preview.ingest_meta.extraction_strategy, "image-ocr");
  assert.equal(preview.ingest_meta.ocr_used, true);
  assert.ok(preview.tags.includes("OCR"));
  assert.match(preview.content, /已通过/);

  delete process.env.AI_KB_MULTIMODAL_STUB_JSON;
});

test("createKnowledge and listKnowledge support retrieval", async () => {
  const item = await service.createKnowledge({
    title: "采购流程 FAQ",
    category: "业务流程",
    tags: ["采购", "FAQ"],
    status: "available",
    review_status: "pending",
    summary: "回答采购流程的高频问题。",
    content: "采购流程需要先发起申请，再进行预算校验和审批流转。"
  });

  assert.equal(item.review_status, "approved");

  const result = await service.listKnowledge({
    query: "采购流程",
    onlyAvailable: true
  });
  assert.ok(result.length >= 1);
  assert.equal(result[0].id, item.id);
});

test("answerQuestion returns grounded sources", async () => {
  await service.createKnowledge({
    title: "知识治理规则",
    category: "知识治理",
    tags: ["知识库", "标签"],
    status: "available",
    summary: "知识需要具备标签和摘要。",
    content: "知识治理要求条目具备标签、摘要、状态和引用来源。"
  });

  const result = await service.answerQuestion("知识治理应该关注什么？");
  assert.ok(result.answer);
  assert.ok(result.sources.length >= 1);
});

test("review workflow updates queue and version history", async () => {
  const item = await service.createKnowledge({
    title: "合同归档流程",
    category: "业务流程",
    tags: ["法务", "归档"],
    status: "draft",
    review_status: "rejected",
    owner: "王敏",
    summary: "合同归档需要走审核后发布。",
    content:
      "合同归档流程需要先补齐附件清单，再由法务审核，审核通过后才能发布给业务团队使用。"
  });

  const submitted = await service.reviewKnowledge(item.id, {
    decision: "submit",
    owner: "王敏",
    review_note: "内容已补全，申请进入审核"
  });
  assert.equal(submitted.status, "draft");
  assert.equal(submitted.review_status, "pending");
  assert.equal(submitted.owner, "王敏");

  const dashboard = await service.buildDashboardData();
  assert.ok(dashboard.review_queue.some((entry) => entry.id === item.id));

  const approved = await service.reviewKnowledge(item.id, {
    decision: "approve",
    reviewer: "李婷",
    review_note: "字段完整，可以发布"
  });
  assert.equal(approved.status, "available");
  assert.equal(approved.review_status, "approved");
  assert.equal(approved.reviewer, "李婷");

  const versions = await service.listKnowledgeVersions(item.id);
  assert.ok(versions.length >= 3);
  assert.ok(versions.some((entry) => entry.action_type === "create"));
  assert.ok(versions.some((entry) => entry.action_type === "submit_review"));
  assert.ok(versions.some((entry) => entry.action_type === "approve"));
});

test("generateExpertAgent creates an agent and auto-persists insight during chat", async () => {
  await service.createKnowledge({
    title: "知识问答执行规范",
    category: "AI 应用",
    tags: ["Agent", "问答", "知识库"],
    status: "available",
    summary: "专家 Agent 需要基于知识库引用作答。",
    content:
      "专家 Agent 应先检索知识，再整理证据，最后输出引用明确的回答，并在会话后自动沉淀新的草稿知识。"
  });

  const agent = await service.generateExpertAgent({});
  assert.ok(agent.id);
  assert.ok(agent.source_count >= 1);
  assert.match(agent.name, /专家 Agent/u);

  const result = await service.answerQuestion("专家 Agent 应该如何回答？", {
    agent_id: agent.id
  });
  assert.ok(result.answer);
  assert.equal(result.agent.id, agent.id);
  assert.ok(result.session_id);
  assert.ok(result.sources.length >= 1);
  assert.equal(result.insight_saved, true);
  assert.ok(result.insight_item?.id);

  const insights = await service.listAgentInsights(agent.id);
  assert.ok(insights.some((item) => item.id === result.insight_item.id));

  const sessions = await service.listAgentSessions(agent.id);
  assert.ok(
    sessions.some((item) => Number(item.id) === Number(result.session_id))
  );
});
