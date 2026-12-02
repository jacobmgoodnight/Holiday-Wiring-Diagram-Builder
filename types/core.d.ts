// What the core may use beyond ES2023 (every runtime it runs in has it: browsers, Workers).
declare function structuredClone<T>(value: T): T;
/** A file's bytes (photos in a backup); only passed along by the core. */
interface Blob {
  readonly size: number;
  readonly type: string;
}
