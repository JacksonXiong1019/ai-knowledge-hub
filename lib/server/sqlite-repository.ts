import { Buffer } from "node:buffer";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Database, QueryExecResult, SqlJsStatic } from "sql.js";

type SqlExecutionOptions = {
  json?: boolean;
};

let sqlJsPromise: Promise<SqlJsStatic> | null = null;
const databasePromises = new Map<string, Promise<Database>>();
const persistenceLocks = new Map<string, Promise<void>>();

function toRowObject(result: QueryExecResult): Record<string, unknown>[] {
  return result.values.map((valueRow) =>
    result.columns.reduce<Record<string, unknown>>((row, column, index) => {
      row[column] = valueRow[index] ?? null;
      return row;
    }, {})
  );
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = import("sql.js/dist/sql-asm.js").then((module) =>
      module.default()
    );
  }
  return sqlJsPromise;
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
  if (!databasePromises.has(dbPath)) {
    databasePromises.set(dbPath, openDatabase(dbPath));
  }
  return databasePromises.get(dbPath)!;
}

async function persistDatabase(dbPath: string, db: Database): Promise<void> {
  const previous = persistenceLocks.get(dbPath) || Promise.resolve();
  const next = previous.then(async () => {
    const bytes = db.export();
    await writeFile(dbPath, Buffer.from(bytes));
  });
  persistenceLocks.set(
    dbPath,
    next.catch(() => {})
  );
  await next;
}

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
  const opened = databasePromises.get(dbPath);
  if (!opened) return;
  const db = await opened;
  db.close();
  databasePromises.delete(dbPath);
}
