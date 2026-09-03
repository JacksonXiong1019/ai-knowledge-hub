import {
  repositoryQueryOne,
  repositoryQueryRows,
  sqlLiteral
} from "./knowledge-repository";

export async function listAgentInsightRows(agentId: number | null = null) {
  const clauses = [`source_type = 'insight'`, `source_name LIKE 'agent:%'`];
  if (agentId) {
    clauses.push(`source_name = ${sqlLiteral(`agent:${Number(agentId)}`)}`);
  }
  return repositoryQueryRows(
    `SELECT * FROM knowledge WHERE ${clauses.join(" AND ")} ORDER BY updated_at DESC, id DESC LIMIT 12;`
  );
}

export async function findAgentInsightRow(agentId: number, title: string) {
  return repositoryQueryOne(
    `SELECT * FROM knowledge WHERE source_type = 'insight' AND source_name = ${sqlLiteral(`agent:${Number(agentId)}`)} AND title = ${sqlLiteral(title)} ORDER BY updated_at DESC LIMIT 1;`
  );
}
