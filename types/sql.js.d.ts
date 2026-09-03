declare module "sql.js" {
  export type SqlValue =
    | string
    | number
    | Uint8Array
    | null
    | undefined
    | bigint;

  export type QueryExecResult = {
    columns: string[];
    values: SqlValue[][];
  };

  export interface Database {
    exec(sql: string): QueryExecResult[];
    run(sql: string): Database;
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: Uint8Array | number[]) => Database;
  }

  export type InitSqlJs = (config?: {
    locateFile?: (fileName: string) => string;
  }) => Promise<SqlJsStatic>;

  const initSqlJs: InitSqlJs;
  export default initSqlJs;
}

declare module "sql.js/dist/sql-asm.js" {
  import initSqlJs, { type InitSqlJs } from "sql.js";

  const initSqlJsAsm: InitSqlJs;
  export default initSqlJsAsm;
}
