import {
  repositoryQueryOne,
  repositoryQueryRows,
  sqlLiteral
} from "./knowledge-repository";

export async function listAgentSessionRows(agentId: number | null = null) {
  const clause = agentId ? `WHERE agent_id = ${Number(agentId)}` : "";
  return repositoryQueryRows(
    `SELECT * FROM agent_sessions ${clause} ORDER BY updated_at DESC, id DESC LIMIT 12;`
  );
}

export async function getAgentSessionRow(id: number) {
  return repositoryQueryOne(
    `SELECT * FROM agent_sessions WHERE id = ${Number(id)} LIMIT 1;`
  );
}

export async function updateAgentSessionRow(
  id: number,
  fields: {
    messages: unknown[];
    last_sources: unknown[];
    auto_insight_id: number | null;
    question_count: number;
    updated_at: string;
  }
) {
  const rows = await repositoryQueryRows(
    `
      UPDATE agent_sessions
      SET
        messages = ${sqlLiteral(JSON.stringify(fields.messages))},
        last_sources = ${sqlLiteral(JSON.stringify(fields.last_sources))},
        auto_insight_id = ${fields.auto_insight_id ? Number(fields.auto_insight_id) : "NULL"},
        question_count = ${Number(fields.question_count)},
        updated_at = ${sqlLiteral(fields.updated_at)}
      WHERE id = ${Number(id)};
      SELECT * FROM agent_sessions WHERE id = ${Number(id)} LIMIT 1;
    `
  );
  return rows[0] ?? null;
}

export async function insertAgentSessionRow(fields: {
  agent_id: number;
  title: string;
  messages: unknown[];
  last_sources: unknown[];
  auto_insight_id: number | null;
  question_count: number;
  created_at: string;
  updated_at: string;
}) {
  const rows = await repositoryQueryRows(
    `
      INSERT INTO agent_sessions (
        agent_id, title, messages, last_sources, auto_insight_id, question_count, created_at, updated_at
      ) VALUES (
        ${Number(fields.agent_id)},
        ${sqlLiteral(fields.title)},
        ${sqlLiteral(JSON.stringify(fields.messages))},
        ${sqlLiteral(JSON.stringify(fields.last_sources))},
        ${fields.auto_insight_id ? Number(fields.auto_insight_id) : "NULL"},
        ${Number(fields.question_count)},
        ${sqlLiteral(fields.created_at)},
        ${sqlLiteral(fields.updated_at)}
      );
      SELECT * FROM agent_sessions WHERE id = last_insert_rowid();
    `
  );
  return rows[0] ?? null;
}
