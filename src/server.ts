import { serve } from "@hono/node-server";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { Hono } from "hono";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cursorGlobalDir, cursorUserSettingsJsonPath } from "./cursorPaths.js";
import { joinFrontmatterMarkdown, splitFrontmatterMarkdown } from "./frontmatterMd.js";
import { parseMcpDocument, stringifyMcpDocument } from "./mcpJson.js";
import {
  listGlobalSkills,
  listProjectSkills,
  listRules,
  projectMcpPath,
  readGlobalSkill,
  readProjectSkill,
  readRuleFile,
  readTextIfExists,
  writeGlobalSkill,
  writeProjectSkill,
  writeRuleFile,
} from "./scanWorkspace.js";
import { normalizeWorkspaceRoot } from "./workspaceRoot.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function backupFile(p: string): void {
  if (!existsSync(p)) return;
  const stamp = new Date().toISOString().replaceAll(":", "-");
  copyFileSync(p, `${p}.bak-${stamp}`);
}

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));

app.get("/api/meta", (c) =>
  c.json({
    platform: process.platform,
    cursorUserSettingsJsonPath: cursorUserSettingsJsonPath(),
    cursorGlobalDir: cursorGlobalDir(),
    globalMcpPath: join(cursorGlobalDir(), "mcp.json"),
    permissionsJsonPath: join(cursorGlobalDir(), "permissions.json"),
    builtinSkillsDir: join(cursorGlobalDir(), "skills-cursor"),
  }),
);

app.get("/api/overview", (c) => {
  const root = c.req.query("root");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const pm = projectMcpPath(r);
    return c.json({
      root: r,
      agentsMdExists: existsSync(join(r, "AGENTS.md")),
      projectMcpExists: existsSync(pm),
      projectMcpPath: pm,
      rules: listRules(r),
      projectSkills: listProjectSkills(r),
      globalSkills: listGlobalSkills(),
    });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/agents", (c) => {
  const root = c.req.query("root");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const p = join(r, "AGENTS.md");
    return c.json({ path: p, content: readTextIfExists(p) ?? "" });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/agents", async (c) => {
  const root = c.req.query("root");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const body = (await c.req.json()) as { content?: string };
    const content = typeof body.content === "string" ? body.content : "";
    const p = join(r, "AGENTS.md");
    backupFile(p);
    writeFileSync(p, content, "utf8");
    return c.json({ ok: true });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/rules/:file", (c) => {
  const root = c.req.query("root");
  const file = c.req.param("file");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const raw = readRuleFile(r, file);
    const { front, body } = splitFrontmatterMarkdown(raw);
    return c.json({
      file,
      description: typeof front.description === "string" ? front.description : "",
      globs: typeof front.globs === "string" ? front.globs : "",
      alwaysApply:
        front.alwaysApply === true ||
        front.alwaysApply === "true" ||
        front.alwaysApply === 1,
      body,
      rawFront: front,
    });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/rules/:file", async (c) => {
  const root = c.req.query("root");
  const file = c.req.param("file");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const body = (await c.req.json()) as {
      description?: string;
      globs?: string;
      alwaysApply?: boolean;
      body?: string;
      extraFrontmatter?: Record<string, unknown>;
    };
    const rawOld = readRuleFile(r, file);
    const { front: oldFront } = splitFrontmatterMarkdown(rawOld);
    const nextFront: Record<string, unknown> = {
      ...oldFront,
      ...(body.extraFrontmatter ?? {}),
      description: body.description ?? oldFront.description ?? "",
      globs: body.globs ?? oldFront.globs ?? "",
      alwaysApply: Boolean(body.alwaysApply),
    };
    const md = joinFrontmatterMarkdown(
      nextFront,
      typeof body.body === "string" ? body.body : "",
    );
    mkdirSync(join(r, ".cursor", "rules"), { recursive: true });
    backupFile(join(r, ".cursor", "rules", file));
    writeRuleFile(r, file, md);
    return c.json({ ok: true });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.post("/api/rules", async (c) => {
  const root = c.req.query("root");
  if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
  try {
    const r = normalizeWorkspaceRoot(root);
    const body = (await c.req.json()) as {
      file?: string;
      description?: string;
      globs?: string;
      alwaysApply?: boolean;
      body?: string;
    };
    const file = typeof body.file === "string" ? body.file.trim() : "";
    if (!file.endsWith(".mdc") || file.includes("/") || file.includes("..")) {
      return c.json({ error: "invalid_file_name" }, 400);
    }
    const fp = join(r, ".cursor", "rules", file);
    if (existsSync(fp)) return c.json({ error: "file_exists" }, 409);
    const front: Record<string, unknown> = {
      description: body.description ?? "New rule",
      globs: body.globs ?? "",
      alwaysApply: Boolean(body.alwaysApply),
    };
    const md = joinFrontmatterMarkdown(front, body.body ?? "# Rule\n\n");
    writeRuleFile(r, file, md);
    return c.json({ ok: true });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/mcp/:scope", (c) => {
  const scope = c.req.param("scope");
  try {
    if (scope === "global") {
      const p = join(cursorGlobalDir(), "mcp.json");
      return c.json({
        path: p,
        raw: readTextIfExists(p) ?? "",
        exists: existsSync(p),
      });
    }
    if (scope === "project") {
      const root = c.req.query("root");
      if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
      const r = normalizeWorkspaceRoot(root);
      const p = projectMcpPath(r);
      return c.json({
        path: p,
        raw: readTextIfExists(p) ?? "",
        exists: existsSync(p),
      });
    }
    return c.json({ error: "bad_scope" }, 400);
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/mcp/:scope", async (c) => {
  const scope = c.req.param("scope");
  try {
    const body = (await c.req.json()) as { raw?: string };
    const raw = typeof body.raw === "string" ? body.raw : "";
    parseMcpDocument(raw);
    if (scope === "global") {
      const dir = cursorGlobalDir();
      mkdirSync(dir, { recursive: true });
      const p = join(dir, "mcp.json");
      backupFile(p);
      writeFileSync(p, stringifyMcpDocument(parseMcpDocument(raw)), "utf8");
      return c.json({ ok: true });
    }
    if (scope === "project") {
      const root = c.req.query("root");
      if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
      const r = normalizeWorkspaceRoot(root);
      const p = projectMcpPath(r);
      mkdirSync(join(r, ".cursor"), { recursive: true });
      backupFile(p);
      writeFileSync(p, stringifyMcpDocument(parseMcpDocument(raw)), "utf8");
      return c.json({ ok: true });
    }
    return c.json({ error: "bad_scope" }, 400);
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/skills/:which", (c) => {
  const which = c.req.param("which");
  const relDir = c.req.query("relDir");
  if (!relDir?.trim()) return c.json({ error: "missing_relDir" }, 400);
  const decoded = decodeURIComponent(relDir.trim());
  if (decoded.includes("..")) return c.json({ error: "invalid_relDir" }, 400);
  try {
    if (which === "project") {
      const root = c.req.query("root");
      if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
      const r = normalizeWorkspaceRoot(root);
      const raw = readProjectSkill(r, decoded);
      const { front, body } = splitFrontmatterMarkdown(raw);
      return c.json({
        relDir: decoded,
        name: typeof front.name === "string" ? front.name : "",
        description:
          typeof front.description === "string" ? front.description : "",
        body,
        extraFront: front,
      });
    }
    if (which === "global") {
      const raw = readGlobalSkill(decoded);
      const { front, body } = splitFrontmatterMarkdown(raw);
      return c.json({
        relDir: decoded,
        name: typeof front.name === "string" ? front.name : "",
        description:
          typeof front.description === "string" ? front.description : "",
        body,
        extraFront: front,
      });
    }
    return c.json({ error: "bad_which" }, 400);
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/skills/:which", async (c) => {
  const which = c.req.param("which");
  try {
    const payload = (await c.req.json()) as {
      relDir?: string;
      name?: string;
      description?: string;
      body?: string;
      extraFront?: Record<string, unknown>;
    };
    const relDir = typeof payload.relDir === "string" ? payload.relDir : "";
    if (!relDir.trim()) return c.json({ error: "missing_relDir" }, 400);
    if (relDir.includes("..")) return c.json({ error: "invalid_relDir" }, 400);
    const name = typeof payload.name === "string" ? payload.name : "";
    const description =
      typeof payload.description === "string" ? payload.description : "";
    const bodyMd = typeof payload.body === "string" ? payload.body : "";
    const front: Record<string, unknown> = {
      ...(payload.extraFront ?? {}),
      name,
      description,
    };
    const md = joinFrontmatterMarkdown(front, bodyMd);
    if (which === "project") {
      const root = c.req.query("root");
      if (!root?.trim()) return c.json({ error: "missing_root" }, 400);
      const r = normalizeWorkspaceRoot(root);
      const fp = join(r, ".cursor", "skills", relDir, "SKILL.md");
      backupFile(fp);
      writeProjectSkill(r, relDir, md);
      return c.json({ ok: true });
    }
    if (which === "global") {
      const fp = join(cursorGlobalDir(), "skills", relDir, "SKILL.md");
      backupFile(fp);
      writeGlobalSkill(relDir, md);
      return c.json({ ok: true });
    }
    return c.json({ error: "bad_which" }, 400);
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/cursor-user-settings", (c) => {
  try {
    const p = cursorUserSettingsJsonPath();
    const raw = readTextIfExists(p);
    if (raw === null) return c.json({ path: p, exists: false, json: {} });
    const json = JSON.parse(raw) as Record<string, unknown>;
    return c.json({ path: p, exists: true, json });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/cursor-user-settings", async (c) => {
  try {
    const p = cursorUserSettingsJsonPath();
    const body = (await c.req.json()) as { json?: unknown };
    if (typeof body.json !== "object" || body.json === null || Array.isArray(body.json)) {
      return c.json({ error: "json_must_be_object" }, 400);
    }
    mkdirSync(dirname(p), { recursive: true });
    backupFile(p);
    writeFileSync(p, `${JSON.stringify(body.json, null, 4)}\n`, "utf8");
    return c.json({ ok: true });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/permissions", (c) => {
  try {
    const p = join(cursorGlobalDir(), "permissions.json");
    const raw = readTextIfExists(p);
    if (raw === null) return c.json({ path: p, exists: false, raw: "{}\n" });
    JSON.parse(raw);
    return c.json({ path: p, exists: true, raw });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.put("/api/permissions", async (c) => {
  try {
    const p = join(cursorGlobalDir(), "permissions.json");
    const body = (await c.req.json()) as { raw?: string };
    const raw = typeof body.raw === "string" ? body.raw : "";
    JSON.parse(raw);
    mkdirSync(cursorGlobalDir(), { recursive: true });
    backupFile(p);
    writeFileSync(p, raw.trim() ? `${raw.trim()}\n` : "{}\n", "utf8");
    return c.json({ ok: true });
  } catch (e) {
    return c.json({ error: errMsg(e) }, 400);
  }
});

app.get("/api/builtin-skills", (c) => {
  const base = join(cursorGlobalDir(), "skills-cursor");
  if (!existsSync(base)) return c.json({ path: base, entries: [] });
  const entries: { dir: string; skillMd: string }[] = [];
  for (const name of readdirSync(base)) {
    const p = join(base, name);
    if (!statSync(p).isDirectory()) continue;
    const sm = join(p, "SKILL.md");
    if (existsSync(sm)) entries.push({ dir: name, skillMd: sm });
  }
  entries.sort((a, b) => a.dir.localeCompare(b.dir));
  return c.json({
    path: base,
    hint: "此为 Cursor 内置技能目录，官方不建议在此新建技能；仅做只读罗列便于对照。",
    entries,
  });
});

app.get("/", (c) => {
  const htmlPath = join(__dirname, "..", "public", "index.html");
  return c.html(readFileSync(htmlPath, "utf8"));
});

const port = Number.parseInt(process.env.PORT ?? "51873", 10);
const hostname = process.env.HOST ?? "0.0.0.0";

function firstLanIPv4(): string | undefined {
  for (const infos of Object.values(networkInterfaces())) {
    if (!infos) continue;
    for (const info of infos) {
      if (info.internal) continue;
      const fam = info.family as string | number;
      if (fam !== "IPv4" && fam !== 4) continue;
      return info.address;
    }
  }
  return undefined;
}

console.log("[meta] Cursor 配置表单 Dashboard — 每行一条 URL（终端可点击）");
console.log(`http://127.0.0.1:${port}/`);
if (hostname === "0.0.0.0") {
  const lan = firstLanIPv4();
  if (lan) console.log(`http://${lan}:${port}/`);
} else if (hostname !== "127.0.0.1") {
  console.log(`http://${hostname}:${port}/`);
}

serve({ fetch: app.fetch, port, hostname });
