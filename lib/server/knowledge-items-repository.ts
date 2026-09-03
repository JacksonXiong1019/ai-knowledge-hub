import {
  repositoryExecute,
  repositoryQueryOne,
  repositoryQueryRows,
  sqlLiteral
} from "./knowledge-repository";

export async function listKnowledgeRowsOrdered() {
  return repositoryQueryRows(
    "SELECT * FROM knowledge ORDER BY updated_at DESC;"
  );
}

export async function listKnowledgeRows() {
  return repositoryQueryRows("SELECT * FROM knowledge;");
}

export async function listAvailableKnowledgeRows() {
  return repositoryQueryRows(
    "SELECT * FROM knowledge WHERE status = 'available' ORDER BY updated_at DESC;"
  );
}

export async function getKnowledgeRowById(id: number) {
  return repositoryQueryOne(
    `SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;`
  );
}

export async function listKnowledgeVersionRows(knowledgeId: number) {
  return repositoryQueryRows(
    `SELECT * FROM knowledge_versions WHERE knowledge_id = ${Number(knowledgeId)} ORDER BY snapshot_at DESC, id DESC;`
  );
}

export async function insertKnowledgeRow(record: {
  title: string;
  category: string;
  tags: string[];
  status: string;
  content: string;
  summary: string;
  source_type: string;
  source_name: string;
  media_type: string;
  attachment_url: string;
  owner: string;
  reviewer: string;
  review_note: string;
  review_status: string;
  created_at: string;
  updated_at: string;
  last_used_at: string;
  usage_count: number;
  search_hits: number;
  chat_hits: number;
  quality_score: number;
  embedding: number[];
}) {
  const rows = await repositoryQueryRows(
    `
      INSERT INTO knowledge (
        title, category, tags, status, content, summary, source_type, source_name,
        media_type, attachment_url, owner, reviewer, review_note, review_status, created_at, updated_at, last_used_at,
        usage_count, search_hits, chat_hits, quality_score, embedding
      ) VALUES (
        ${sqlLiteral(record.title)},
        ${sqlLiteral(record.category)},
        ${sqlLiteral(JSON.stringify(record.tags))},
        ${sqlLiteral(record.status)},
        ${sqlLiteral(record.content)},
        ${sqlLiteral(record.summary)},
        ${sqlLiteral(record.source_type)},
        ${sqlLiteral(record.source_name)},
        ${sqlLiteral(record.media_type)},
        ${sqlLiteral(record.attachment_url)},
        ${sqlLiteral(record.owner)},
        ${sqlLiteral(record.reviewer)},
        ${sqlLiteral(record.review_note)},
        ${sqlLiteral(record.review_status)},
        ${sqlLiteral(record.created_at)},
        ${sqlLiteral(record.updated_at)},
        ${sqlLiteral(record.last_used_at)},
        ${Number(record.usage_count)},
        ${Number(record.search_hits)},
        ${Number(record.chat_hits)},
        ${Number(record.quality_score)},
        ${sqlLiteral(JSON.stringify(record.embedding))}
      );
      SELECT * FROM knowledge WHERE id = last_insert_rowid();
    `
  );

  return rows[0] ?? null;
}

export async function updateKnowledgeRow(
  id: number,
  record: {
    title: string;
    category: string;
    tags: string[];
    status: string;
    content: string;
    summary: string;
    source_type: string;
    source_name: string;
    media_type: string;
    attachment_url: string;
    owner: string;
    reviewer: string;
    review_note: string;
    review_status: string;
    created_at: string;
    updated_at: string;
    last_used_at: string;
    usage_count: number;
    search_hits: number;
    chat_hits: number;
    quality_score: number;
    embedding: number[];
  }
) {
  const rows = await repositoryQueryRows(
    `
      UPDATE knowledge
      SET
        title = ${sqlLiteral(record.title)},
        category = ${sqlLiteral(record.category)},
        tags = ${sqlLiteral(JSON.stringify(record.tags))},
        status = ${sqlLiteral(record.status)},
        content = ${sqlLiteral(record.content)},
        summary = ${sqlLiteral(record.summary)},
        source_type = ${sqlLiteral(record.source_type)},
        source_name = ${sqlLiteral(record.source_name)},
        media_type = ${sqlLiteral(record.media_type)},
        attachment_url = ${sqlLiteral(record.attachment_url)},
        owner = ${sqlLiteral(record.owner)},
        reviewer = ${sqlLiteral(record.reviewer)},
        review_note = ${sqlLiteral(record.review_note)},
        review_status = ${sqlLiteral(record.review_status)},
        created_at = ${sqlLiteral(record.created_at)},
        updated_at = ${sqlLiteral(record.updated_at)},
        last_used_at = ${sqlLiteral(record.last_used_at)},
        usage_count = ${Number(record.usage_count)},
        search_hits = ${Number(record.search_hits)},
        chat_hits = ${Number(record.chat_hits)},
        quality_score = ${Number(record.quality_score)},
        embedding = ${sqlLiteral(JSON.stringify(record.embedding))}
      WHERE id = ${Number(id)};
      SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;
    `
  );

  return rows[0] ?? null;
}

export async function deleteKnowledgeCascade(id: number) {
  await repositoryExecute(
    `
      DELETE FROM knowledge_versions WHERE knowledge_id = ${Number(id)};
      DELETE FROM usage_events WHERE knowledge_id = ${Number(id)};
      DELETE FROM knowledge WHERE id = ${Number(id)};
    `
  );
}

export async function updateKnowledgeReviewRow(
  id: number,
  fields: {
    status: string;
    owner: string;
    reviewer: string;
    review_note: string;
    review_status: string;
    updated_at: string;
  }
) {
  const rows = await repositoryQueryRows(
    `
      UPDATE knowledge
      SET
        status = ${sqlLiteral(fields.status)},
        owner = ${sqlLiteral(fields.owner)},
        reviewer = ${sqlLiteral(fields.reviewer)},
        review_note = ${sqlLiteral(fields.review_note)},
        review_status = ${sqlLiteral(fields.review_status)},
        updated_at = ${sqlLiteral(fields.updated_at)}
      WHERE id = ${Number(id)};
      SELECT * FROM knowledge WHERE id = ${Number(id)} LIMIT 1;
    `
  );

  return rows[0] ?? null;
}

export async function appendKnowledgeVersionRow(
  item: {
    id: number;
    title: string;
    category: string;
    tags: string[];
    status: string;
    content: string;
    summary: string;
    source_type: string;
    source_name: string;
    media_type: string;
    attachment_url: string;
    owner?: string;
    reviewer?: string;
    review_note?: string;
    review_status?: string;
    created_at: string;
  },
  actionType: string,
  snapshotAt: string
) {
  await repositoryExecute(
    `
      INSERT INTO knowledge_versions (
        knowledge_id, action_type, title, category, tags, status, content, summary,
        source_type, source_name, media_type, attachment_url, owner, reviewer,
        review_note, review_status, created_at, snapshot_at
      ) VALUES (
        ${Number(item.id)},
        ${sqlLiteral(actionType)},
        ${sqlLiteral(item.title)},
        ${sqlLiteral(item.category)},
        ${sqlLiteral(JSON.stringify(item.tags))},
        ${sqlLiteral(item.status)},
        ${sqlLiteral(item.content)},
        ${sqlLiteral(item.summary)},
        ${sqlLiteral(item.source_type)},
        ${sqlLiteral(item.source_name)},
        ${sqlLiteral(item.media_type)},
        ${sqlLiteral(item.attachment_url)},
        ${sqlLiteral(item.owner || "")},
        ${sqlLiteral(item.reviewer || "")},
        ${sqlLiteral(item.review_note || "")},
        ${sqlLiteral(item.review_status || "pending")},
        ${sqlLiteral(item.created_at)},
        ${sqlLiteral(snapshotAt)}
      );
    `
  );
}

export async function listUsageEventRows() {
  return repositoryQueryRows(
    "SELECT knowledge_id, event_type, query, created_at FROM usage_events ORDER BY created_at DESC;"
  );
}

export async function recordUsageForKnowledgeIds(
  ids: number[],
  eventType: string,
  query: string,
  timestamp: string
) {
  const statements: string[] = [];
  for (const knowledgeId of ids) {
    statements.push(
      `
        INSERT INTO usage_events (knowledge_id, event_type, query, created_at)
        VALUES (${knowledgeId}, ${sqlLiteral(eventType)}, ${sqlLiteral(query)}, ${sqlLiteral(timestamp)});
      `
    );

    if (eventType === "chat") {
      statements.push(
        `
          UPDATE knowledge
          SET usage_count = usage_count + 1,
              chat_hits = chat_hits + 1,
              last_used_at = ${sqlLiteral(timestamp)}
          WHERE id = ${knowledgeId};
        `
      );
    } else if (eventType === "search") {
      statements.push(
        `
          UPDATE knowledge
          SET usage_count = usage_count + 1,
              search_hits = search_hits + 1,
              last_used_at = ${sqlLiteral(timestamp)}
          WHERE id = ${knowledgeId};
        `
      );
    } else {
      statements.push(
        `
          UPDATE knowledge
          SET usage_count = usage_count + 1,
              last_used_at = ${sqlLiteral(timestamp)}
          WHERE id = ${knowledgeId};
        `
      );
    }
  }

  if (statements.length) {
    await repositoryExecute(statements.join("\n"));
  }
}

export async function insertMissQuestion(query: string, timestamp: string) {
  await repositoryExecute(
    `
      INSERT INTO usage_events (knowledge_id, event_type, query, created_at)
      VALUES (0, 'miss', ${sqlLiteral(query)}, ${sqlLiteral(timestamp)});
    `
  );
}
