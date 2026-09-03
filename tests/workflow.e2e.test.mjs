import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const projectRoot = "/Users/xiongyi/ByteDance/ai-knowledge-hub";

async function importFresh(relativePath) {
  const target = pathToFileURL(path.join(projectRoot, relativePath)).href;
  return import(`${target}?stamp=${Date.now()}-${Math.random()}`);
}

let temporaryDirectory;
let dbPath;
let extractRoute;
let knowledgeRoute;
let agentsRoute;
let chatRoute;

test.before(async () => {
  temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "ai-kb-e2e-"));
  dbPath = path.join(temporaryDirectory, "workflow.db");
  process.env.AI_KB_DB_PATH = dbPath;

  extractRoute = await importFresh("app/api/knowledge/extract/route.ts");
  knowledgeRoute = await importFresh("app/api/knowledge/route.ts");
  agentsRoute = await importFresh("app/api/agents/route.ts");
  chatRoute = await importFresh("app/api/chat/route.ts");
});

test.after(async () => {
  delete process.env.AI_KB_DB_PATH;
  await rm(temporaryDirectory, { recursive: true, force: true });
});

test("document-to-agent workflow stays usable end to end", async () => {
  const extractResponse = await extractRoute.POST(
    new Request("http://localhost/api/knowledge/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file_name: "policy.txt",
        content:
          "财务报销制度\n实习生可以报销，但需要先填写申请单，再上传发票，最后等待审批。"
      })
    })
  );
  const extractPayload = await extractResponse.json();
  assert.equal(extractPayload.ok, true);

  const createKnowledgeResponse = await knowledgeRoute.POST(
    new Request("http://localhost/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...extractPayload.preview,
        status: "available"
      })
    })
  );
  const knowledgePayload = await createKnowledgeResponse.json();
  assert.equal(createKnowledgeResponse.status, 201);
  assert.ok(knowledgePayload.item.id);

  const createAgentResponse = await agentsRoute.POST(
    new Request("http://localhost/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "财务报销专家",
        category: knowledgePayload.item.category,
        citations_enabled: true,
        auto_extract_enabled: true,
        system_prompt: "你是一个财务制度专家，请基于知识库回答。"
      })
    })
  );
  const agentPayload = await createAgentResponse.json();
  assert.equal(createAgentResponse.status, 201);
  assert.ok(agentPayload.agent.id);

  const chatResponse = await chatRoute.POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "实习生怎么报销？",
        agent_id: agentPayload.agent.id
      })
    })
  );
  const chatPayload = await chatResponse.json();

  assert.equal(chatResponse.status, 200);
  assert.equal(chatPayload.ok, true);
  assert.ok(chatPayload.data.answer);
  assert.ok(chatPayload.data.sources.length >= 1);
  assert.equal(chatPayload.data.agent.id, agentPayload.agent.id);
  assert.equal(chatPayload.data.insight_saved, true);
});
