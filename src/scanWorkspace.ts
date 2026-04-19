import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { cursorGlobalDir } from "./cursorPaths.js";
import { splitFrontmatterMarkdown } from "./frontmatterMd.js";

export type RuleSummary = {
  file: string;
  description: string;
  globs: string;
  alwaysApply: boolean;
};

export type SkillSummary = {
  id: string;
  /** 相对 `.cursor/skills` 的目录名，或含子路径 */
  relDir: string;
  skillPath: string;
  name: string;
  description: string;
};

function rulesDir(root: string): string {
  return join(root, ".cursor", "rules");
}

function skillsDir(root: string): string {
  return join(root, ".cursor", "skills");
}

export function listRules(root: string): RuleSummary[] {
  const dir = rulesDir(root);
  if (!existsSync(dir)) return [];
  const out: RuleSummary[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".mdc")) continue;
    const fp = join(dir, name);
    if (!statSync(fp).isFile()) continue;
    const raw = readFileSync(fp, "utf8");
    const { front } = splitFrontmatterMarkdown(raw);
    const description =
      typeof front.description === "string" ? front.description : "";
    const globs = typeof front.globs === "string" ? front.globs : "";
    const alwaysApply =
      front.alwaysApply === true ||
      front.alwaysApply === "true" ||
      front.alwaysApply === 1;
    out.push({ file: name, description, globs, alwaysApply });
  }
  return out.sort((a, b) => a.file.localeCompare(b.file));
}

function findSkillRelDirs(skillsRoot: string, rel = ""): string[] {
  if (!existsSync(skillsRoot)) return [];
  const out: string[] = [];
  for (const ent of readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!ent.isDirectory() || ent.name.startsWith(".")) continue;
    const relDir = rel ? `${rel}/${ent.name}` : ent.name;
    const sub = join(skillsRoot, ent.name);
    if (existsSync(join(sub, "SKILL.md"))) out.push(relDir);
    out.push(...findSkillRelDirs(sub, relDir));
  }
  return out;
}

function summarizeSkills(base: string, relDirs: string[]): SkillSummary[] {
  const out: SkillSummary[] = [];
  for (const relDir of relDirs) {
    const skillPath = join(base, relDir, "SKILL.md");
    const raw = readFileSync(skillPath, "utf8");
    const { front } = splitFrontmatterMarkdown(raw);
    const name = typeof front.name === "string" ? front.name : relDir;
    const description =
      typeof front.description === "string" ? front.description : "";
    out.push({
      id: encodeURIComponent(relDir),
      relDir,
      skillPath,
      name,
      description,
    });
  }
  return out;
}

export function listProjectSkills(root: string): SkillSummary[] {
  const base = skillsDir(root);
  const relDirs = [...new Set(findSkillRelDirs(base))].sort();
  return summarizeSkills(base, relDirs);
}

export function listGlobalSkills(): SkillSummary[] {
  const base = join(cursorGlobalDir(), "skills");
  const relDirs = [...new Set(findSkillRelDirs(base))].sort();
  return summarizeSkills(base, relDirs);
}

export function readRuleFile(root: string, file: string): string {
  if (file.includes("/") || file.includes("..") || !file.endsWith(".mdc")) {
    throw new Error("invalid_rule_name");
  }
  const fp = join(rulesDir(root), file);
  if (!existsSync(fp)) throw new Error("not_found");
  return readFileSync(fp, "utf8");
}

export function readProjectSkill(root: string, relDir: string): string {
  if (
    relDir.includes("..") ||
    relDir.startsWith("/") ||
    relDir.includes("\\")
  ) {
    throw new Error("invalid_skill");
  }
  const fp = join(root, ".cursor", "skills", relDir, "SKILL.md");
  if (!existsSync(fp)) throw new Error("not_found");
  return readFileSync(fp, "utf8");
}

export function readGlobalSkill(relDir: string): string {
  if (
    relDir.includes("..") ||
    relDir.startsWith("/") ||
    relDir.includes("\\")
  ) {
    throw new Error("invalid_skill");
  }
  const fp = join(cursorGlobalDir(), "skills", relDir, "SKILL.md");
  if (!existsSync(fp)) throw new Error("not_found");
  return readFileSync(fp, "utf8");
}

export function writeRuleFile(root: string, file: string, content: string): void {
  if (file.includes("/") || file.includes("..") || !file.endsWith(".mdc")) {
    throw new Error("invalid_rule_name");
  }
  const dir = rulesDir(root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), content, "utf8");
}

export function writeProjectSkill(
  root: string,
  relDir: string,
  content: string,
): void {
  if (
    relDir.includes("..") ||
    relDir.startsWith("/") ||
    relDir.includes("\\")
  ) {
    throw new Error("invalid_skill");
  }
  const dir = join(root, ".cursor", "skills", relDir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), content, "utf8");
}

export function writeGlobalSkill(relDir: string, content: string): void {
  if (
    relDir.includes("..") ||
    relDir.startsWith("/") ||
    relDir.includes("\\")
  ) {
    throw new Error("invalid_skill");
  }
  const dir = join(cursorGlobalDir(), "skills", relDir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), content, "utf8");
}

export function projectMcpPath(root: string): string {
  return join(root, ".cursor", "mcp.json");
}

export function readTextIfExists(p: string): string | null {
  if (!existsSync(p)) return null;
  return readFileSync(p, "utf8");
}
