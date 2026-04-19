# Cursor / Cloud Code 周边配置 — 表单化 Dashboard

## 简介

本 Demo 在本地起一个 **Web Dashboard**，把 Cursor 在磁盘上公开的那几类配置，按官方/社区约定拆成 **可浏览、可编辑的表单或分区编辑器**。目标不是替代 Cursor 自带设置 UI，而是让你 **一眼看到文件落在哪、字段叫什么、互相之间什么关系**，并支持批量改完保存（保存前会对已有文件做时间戳备份）。

覆盖范围（与 Cursor 应用内「Rules / MCP / Skills / 用户设置 / 权限」等概念对齐）：

- 仓库内 **`.cursor/rules/*.mdc`**（frontmatter：`description`、`globs`、`alwaysApply` + Markdown 正文）
- 仓库内 **`.cursor/mcp.json`** 与用户目录 **`~/.cursor/mcp.json`**
- 仓库内 **`.cursor/skills/*/SKILL.md`** 与 **`~/.cursor/skills/*/SKILL.md`**
- **Cursor 用户 `settings.json`**（macOS 默认在 `~/Library/Application Support/Cursor/User/settings.json`；其它系统见启动后 `/api/meta` 返回路径）
- **`~/.cursor/permissions.json`**
- 仓库根 **`AGENTS.md`**
- 只读罗列 **`~/.cursor/skills-cursor/`**（Cursor 内置技能目录，官方不建议在此新建内容，仅供对照）

## 快速开始

环境：Node 20+，pnpm。

```bash
cd typescript-node-hono-cursor-ide-config-forms-dashboard-demo
pnpm install
pnpm run dev
```

浏览器打开终端里打印的地址（默认端口 **51873**，可用 `PORT`、`HOST` 覆盖）。在页面顶部填写 **工作区绝对路径**（含 `.cursor` 的那个 Git 仓库根），点 **加载**。

## 规范摘要（与 Cursor 文档对应）

**Rules（`.mdc`）**：文件顶部为 YAML frontmatter，常用键为 `description`（字符串）、`globs`（匹配打开文件时注入）、`alwaysApply`（布尔，为 true 时全局注入）。正文为 Markdown，描述具体规则语句。

**MCP（`mcp.json`）**：根对象含 `mcpServers` 字段，其下每个 key 为展示名。本地 **stdio** 形态常用 `command`、`args` 数组、可选 `env` 对象、可选 `envFile`。**远端**形态使用 `url`，可选 `headers`、`auth`（静态 OAuth 等）。占位符支持 `${env:NAME}`、`${workspaceFolder}` 等（以 Cursor 当前文档为准）。

**Skills（`SKILL.md`）**：目录内必有 `SKILL.md`，frontmatter 至少包含 `name`（短横线命名）与 `description`（触发说明）。项目级放在 `.cursor/skills/`，个人级放在 `~/.cursor/skills/`。**不要**在 `~/.cursor/skills-cursor/` 下自建技能。

**用户 `settings.json`**：VS Code 兼容 JSON，其中大量 `cursor.*` 键控制 Cloud / Agent / Composer 等行为。Dashboard 提供少量常用键的快捷勾选，其余可在完整 JSON 文本框中编辑。

**`permissions.json`**：Cursor 用于预配置 MCP 自动运行等权限的 JSON（结构以官方 permissions 文档为准），本 Demo 以原始 JSON 文本编辑。

## HTTP API（便于脚本或二次开发）

- `GET /api/meta`：本机推断的 `settings.json` 路径、全局 `.cursor` 目录等。
- `GET /api/overview?root=`：汇总项目 rules、skills、是否存在项目 `mcp.json` 等。
- `GET/PUT /api/rules/:file?root=`：读写单个 rule。
- `POST /api/rules?root=`：新建 rule 文件。
- `GET/PUT /api/mcp/project?root=`、`GET/PUT /api/mcp/global`：`mcp.json` 原文。
- `GET/PUT /api/skills/project?root=&relDir=`、`GET/PUT /api/skills/global?relDir=`：读写 `SKILL.md`（服务端重组 frontmatter）。
- `GET/PUT /api/cursor-user-settings`：用户级 `settings.json` 对象。
- `GET/PUT /api/permissions`：`permissions.json` 原文。
- `GET/PUT /api/agents?root=`：仓库根 `AGENTS.md`。
- `GET /api/builtin-skills`：只读内置技能目录列表。

## 注意事项

本工具会直接 **读写你本机文件**。若路径填错可能改到错误仓库。`settings.json` 与 `mcp.json` 语法错误会导致 Cursor 启动或加载 MCP 失败，请谨慎保存。修改 MCP 与部分设置后通常需要 **完全退出并重启 Cursor** 才生效。

Linux 下 `settings.json` 路径因发行版与安装方式可能不同；若 `GET /api/meta` 所示路径不存在，请用手动方式定位 Cursor 用户目录后再考虑扩展本 Demo 的路径探测逻辑。

## 完整讲解（中文）

Cursor 把「给模型看的长期说明」主要拆成三类文件：项目规则、MCP 工具声明、以及 Skill 工作流说明。再加上编辑器传统的 `settings.json` 与 Cursor 自有的 `permissions.json`，就构成了你在 UI 里看到的大部分「可配置面」。这些文件全部是 **明文 JSON 或 Markdown**，因此完全可以用一个本地小服务把它们读出来、用表单改几个稳定字段、再用文本区处理长尾键，最后写回磁盘。

本 Demo 的「表单」分两层：一层是把 **结构稳定** 的东西做成控件，例如 Rule 的 `description` / `globs` / `alwaysApply`，MCP 每个 server 的 stdio 与 remote 字段；另一层是对 **高度动态** 的内容保留 JSON 或 Markdown 全文编辑，避免假装穷举所有 Cursor 未来会加的键。这样你既能可视化操作，又不会在规格变更时把整个工具写死。

Cloud Code 或 Cursor Cloud 相关选项，凡最终落进用户 `settings.json` 或团队仓库的 `AGENTS.md` / `.cursor` 目录的，都可以在这里一并查看与编辑；真正只存在于 Cursor 账号云端、且未导出到本地文件的那部分，本 Demo **无法**读取，这是架构边界，而不是实现偷懒。
