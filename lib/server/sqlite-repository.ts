import { Buffer } from "node:buffer";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Database, QueryExecResult, SqlJsStatic } from "sql.js";
import { knowledgeRuntime } from "./knowledge-runtime";

type SqlExecutionOptions = {
  json?: boolean;
};

function toRowObject(result: QueryExecResult): Record<string, unknown>[] {
  return result.values.map((valueRow) =>
    result.columns.reduce<Record<string, unknown>>((row, column, index) => {
      row[column] = valueRow[index] ?? null;
      return row;
    }, {})
  );
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!knowledgeRuntime.sqlite) {
    knowledgeRuntime.sqlite = import("sql.js/dist/sql-asm.js").then((module) =>
      module.default()
    );
  }
  return knowledgeRuntime.sqlite;
}

async function openDatabase(dbPath: string): Promise<Database> {
  const SQL = await getSqlJs();
  await mkdir(path.dirname(dbPath), { recursive: true });

  try {
    const file = await readFile(dbPath);
    return new SQL.Database(new Uint8Array(file));
  } catch {
    return new SQL.Database();
  }
}

async function getDatabase(dbPath: string): Promise<Database> {
  if (!knowledgeRuntime.databases.has(dbPath)) {
    knowledgeRuntime.databases.set(dbPath, openDatabase(dbPath));
  }
  return knowledgeRuntime.databases.get(dbPath)!;
}

async function persistDatabase(dbPath: string, db: Database): Promise<void> {
  const previous =
    knowledgeRuntime.persistence.get(dbPath) || Promise.resolve();
  const next = previous.then(async () => {
    const bytes = db.export();
    await writeFile(dbPath, Buffer.from(bytes));
  });
  knowledgeRuntime.persistence.set(
    dbPath,
    next.catch(() => {})
  );
  await next;
}

/**
 * 在进程内共享的 SQL.js 实例上执行 SQL。`json: true` 返回最后一个结果集的行；
 * 写入模式等待数据库快照落盘后返回空字符串。
 */
export async function executeSql<T = Record<string, unknown>>(
  dbPath: string,
  sql: string,
  options: SqlExecutionOptions = {}
): Promise<T[] | string> {
  const db = await getDatabase(dbPath);

  if (!options.json) {
    db.run(sql);
    await persistDatabase(dbPath, db);
    return "";
  }

  const results = db.exec(sql);
  if (!results.length) return [];
  return toRowObject(results[results.length - 1]) as T[];
}

export async function closeSqlDatabase(dbPath: string): Promise<void> {
  const opened = knowledgeRuntime.databases.get(dbPath);
  if (!opened) return;
  const db = await opened;
  db.close();
  knowledgeRuntime.databases.delete(dbPath);
}
