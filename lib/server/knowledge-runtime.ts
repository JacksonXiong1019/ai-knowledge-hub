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

// Next.js loads separate bundles for page rendering and route handlers.
export const knowledgeRuntime: KnowledgeRuntime =
  (scope.__aiKnowledgeHubRuntime ??= {
    databases: new Map(),
    persistence: new Map(),
    initializations: new Map(),
    writes: new Map()
  });
