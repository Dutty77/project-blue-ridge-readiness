declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): {
      get(...args: Array<string | number | null>): unknown;
      all(...args: Array<string | number | null>): unknown[];
      run(...args: Array<string | number | null>): unknown;
    };
  }
}
