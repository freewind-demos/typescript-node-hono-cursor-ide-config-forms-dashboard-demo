import { existsSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";

export function normalizeWorkspaceRoot(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("empty_root");
  const abs = resolve(trimmed);
  if (!existsSync(abs)) throw new Error("root_not_found");
  const st = statSync(abs);
  if (!st.isDirectory()) throw new Error("root_not_directory");
  return realpathSync(abs);
}
