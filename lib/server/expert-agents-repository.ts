import {
  repositoryQueryOne,
  repositoryQueryRows,
  sqlLiteral
} from "./knowledge-repository";

export async function listExpertAgentRows() {
  return repositoryQueryRows(
    "SELECT * FROM expert_agents ORDER BY updated_at DESC, id DESC;"
  );
}

export async function getExpertAgentRow(id: number) {
  return repositoryQueryOne(
    `SELECT * FROM expert_agents WHERE id = ${Number(id)} LIMIT 1;`
  );
}

export async function findExpertAgentRowByNameAndCategory(
  name: string,
  scopeCategory: string
) {
  return repositoryQueryOne(
    `SELECT * FROM expert_agents WHERE name = ${sqlLiteral(name)} AND scope_category = ${sqlLiteral(scopeCategory)} LIMIT 1;`
  );
}

export async function updateExpertAgentRow(
  id: number,
  record: {
    description: string;
    system_prompt: string;
    model_name: string;
    temperature: number;
    scope_category: string;
    scope_tags: string[];
    source_ids: number[];
    source_count: number;
    key_topics: string[];
    coverage_summary: string;
    citations_enabled: boolean;
    auto_extract_enabled: boolean;
    updated_at: string;
  }
) {
  const rows = await repositoryQueryRows(
    `
      UPDATE expert_agents
      SET
        description = ${sqlLiteral(record.description)},
        system_prompt = ${sqlLiteral(record.system_prompt)},
        model_name = ${sqlLiteral(record.model_name)},
        temperature = ${Number(record.temperature)},
        scope_category = ${sqlLiteral(record.scope_category)},
        scope_tags = ${sqlLiteral(JSON.stringify(record.scope_tags))},
        source_ids = ${sqlLiteral(JSON.stringify(record.source_ids))},
        source_count = ${Number(record.source_count)},
        key_topics = ${sqlLiteral(JSON.stringify(record.key_topics))},
        coverage_summary = ${sqlLiteral(record.coverage_summary)},
        citations_enabled = ${record.citations_enabled ? 1 : 0},
        auto_extract_enabled = ${record.auto_extract_enabled ? 1 : 0},
        updated_at = ${sqlLiteral(record.updated_at)}
      WHERE id = ${Number(id)};
      SELECT * FROM expert_agents WHERE id = ${Number(id)} LIMIT 1;
    `
  );
  return rows[0] ?? null;
}

export async function insertExpertAgentRow(record: {
  name: string;
  description: string;
  system_prompt: string;
  model_name: string;
  temperature: number;
  scope_category: string;
  scope_tags: string[];
  source_ids: number[];
  source_count: number;
  key_topics: string[];
  coverage_summary: string;
  citations_enabled: boolean;
  auto_extract_enabled: boolean;
  created_at: string;
  updated_at: string;
}) {
  const rows = await repositoryQueryRows(
    `
      INSERT INTO expert_agents (
        name, description, system_prompt, model_name, temperature, scope_category, scope_tags, source_ids,
        source_count, key_topics, coverage_summary, citations_enabled, auto_extract_enabled, created_at, updated_at
      ) VALUES (
        ${sqlLiteral(record.name)},
        ${sqlLiteral(record.description)},
        ${sqlLiteral(record.system_prompt)},
        ${sqlLiteral(record.model_name)},
        ${Number(record.temperature)},
        ${sqlLiteral(record.scope_category)},
        ${sqlLiteral(JSON.stringify(record.scope_tags))},
        ${sqlLiteral(JSON.stringify(record.source_ids))},
        ${Number(record.source_count)},
        ${sqlLiteral(JSON.stringify(record.key_topics))},
        ${sqlLiteral(record.coverage_summary)},
        ${record.citations_enabled ? 1 : 0},
        ${record.auto_extract_enabled ? 1 : 0},
        ${sqlLiteral(record.created_at)},
        ${sqlLiteral(record.updated_at)}
      );
      SELECT * FROM expert_agents WHERE id = last_insert_rowid();
    `
  );
  return rows[0] ?? null;
}

export async function listExpertAgentActivityRows() {
  return repositoryQueryRows("SELECT id, name, created_at FROM expert_agents;");
}
