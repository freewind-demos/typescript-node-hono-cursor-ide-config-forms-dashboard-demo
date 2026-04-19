import YAML from "yaml";

export type SplitMd = {
  front: Record<string, unknown>;
  body: string;
  raw: string;
};

/** 解析 `---\n yaml \n---\n body`（用于 `.mdc` 与 `SKILL.md`） */
export function splitFrontmatterMarkdown(raw: string): SplitMd {
  const s = raw.replace(/^\uFEFF/, "");
  const re = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;
  const m = re.exec(s);
  if (!m) return { front: {}, body: s, raw };
  let front: Record<string, unknown> = {};
  try {
    const parsed = YAML.parse(m[1]);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      front = parsed as Record<string, unknown>;
    }
  } catch {
    front = { _parseError: true };
  }
  return { front, body: m[2], raw };
}

export function joinFrontmatterMarkdown(
  front: Record<string, unknown>,
  body: string,
): string {
  const yaml = YAML.stringify(front).trimEnd();
  const b = body.endsWith("\n") ? body : `${body}\n`;
  return `---\n${yaml}\n---\n${b}`;
}
