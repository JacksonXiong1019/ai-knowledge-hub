import path from "node:path";
import { executeSql } from "./sqlite-repository";

const DATA_DIR = path.join(process.cwd(), "data");

export function getKnowledgeDbPath() {
  return process.env.AI_KB_DB_PATH || path.join(DATA_DIR, "knowledge.db");
}

export function sqlLiteral(value: unknown) {
  if (value == null) return "NULL";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "NULL";
  }
  return `'${String(value).replaceAll("'", "''")}'`;
}

export async function repositoryQueryRows<T = Record<string, unknown>>(
  sql: string
) {
  const dbPath = getKnowledgeDbPath();
  return (await executeSql<T>(dbPath, sql, { json: true })) as T[];
}

export async function repositoryQueryOne<T = Record<string, unknown>>(
  sql: string
) {
  const rows = await repositoryQueryRows<T>(sql);
  return rows[0] ?? null;
}

export async function repositoryExecute(sql: string) {
  const dbPath = getKnowledgeDbPath();
  await executeSql(dbPath, sql, { json: false });
}
