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
let knowledgeRoute;
let chatRoute;
let importRoute;
let jobsRoute;

test.before(async () => {
  temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "ai-kb-routes-"));
  dbPath = path.join(temporaryDirectory, "routes.db");
  process.env.AI_KB_DB_PATH = dbPath;

  knowledgeRoute = await importFresh("app/api/knowledge/route.ts");
  chatRoute = await importFresh("app/api/chat/route.ts");
  importRoute = await importFresh("app/api/knowledge/import/route.ts");
  jobsRoute = await importFresh("app/api/jobs/[id]/route.ts");
});

test.after(async () => {
  delete process.env.AI_KB_DB_PATH;
  await rm(temporaryDirectory, { recursive: true, force: true });
});

test("knowledge route validates and creates entries", async () => {
  const request = new Request("http://localhost/api/knowledge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "审批流程说明",
      category: "运营部门",
      tags: ["审批", "SOP"],
      status: "available",
      content: "审批流程包括提交、复核、归档三个步骤。",
      summary: "用于说明审批流程。"
    })
  });

  const response = await knowledgeRoute.POST(request);
  const payload = await response.json();

  assert.equal(response.status, 201);
  assert.equal(payload.ok, true);
  assert.equal(payload.item.title, "审批流程说明");
});

test("chat route returns grounded answers", async () => {
  const request = new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: "审批流程包括哪些步骤？"
    })
  });

  const response = await chatRoute.POST(request);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.ok(payload.data.answer);
  assert.ok(payload.data.sources.length >= 1);
});

test("async import route exposes job polling", async () => {
  const request = new Request("http://localhost/api/knowledge/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      file_name: "faq.txt",
      encoded_content: Buffer.from(
        "报销 FAQ\n实习生可以报销，但需要先提交申请。"
      ).toString("base64"),
      commit: true,
      async: true
    })
  });

  const response = await importRoute.POST(request);
  const payload = await response.json();

  assert.equal(response.status, 202);
  assert.equal(payload.ok, true);
  assert.equal(payload.async, true);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const jobResponse = await jobsRoute.GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: payload.job.id })
    });
    const jobPayload = await jobResponse.json();
    if (jobPayload.job.status === "completed") {
      assert.ok(jobPayload.job.result.item.id);
      return;
    }
    if (jobPayload.job.status === "failed") {
      assert.fail(jobPayload.job.error || "job failed");
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  assert.fail("import job did not complete in time");
});
