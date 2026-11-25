import type { Database, SqlJsStatic } from "sql.js";

type KnowledgeRuntime = {
  sqlite?: Promise<SqlJsStatic>;
  databases: Map<string, Promise<Database>>;
  persistence: Map<string, Promise<void>>;
  initializations: Map<string, Promise<void>>;
  writes: Map<string, Promise<unknown>>;
};

const scope = globalThis as typeof globalThis & {
  __aiKnowledgeHubRuntime?: KnowledgeRuntime;
};

/**
 * 同一 Node 进程中的 Next.js 页面和 API 共用这份状态。两者可能由不同的模块包加载。
 * 除 SQL.js 加载器外，各项状态按数据库路径隔离。每个 Node 进程各自持有一份。
 */
export const knowledgeRuntime: KnowledgeRuntime =
  (scope.__aiKnowledgeHubRuntime ??= {
    databases: new Map(),
    persistence: new Map(),
    initializations: new Map(),
    writes: new Map()
  });
