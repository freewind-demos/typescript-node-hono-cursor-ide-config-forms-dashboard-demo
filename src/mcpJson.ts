export type McpFileShape = {
  mcpServers: Record<string, unknown>;
};

export function parseMcpDocument(raw: string | null): McpFileShape {
  if (raw === null || !String(raw).trim()) return { mcpServers: {} };
  const parsed: unknown = JSON.parse(String(raw));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("mcp_root_must_be_object");
  }
  const o = parsed as Record<string, unknown>;
  if (!("mcpServers" in o)) return { mcpServers: {} };
  const ms = o.mcpServers;
  if (ms === undefined) return { mcpServers: {} };
  if (typeof ms !== "object" || ms === null || Array.isArray(ms)) {
    throw new Error("mcpServers_must_be_object");
  }
  return { mcpServers: ms as Record<string, unknown> };
}

export function stringifyMcpDocument(doc: McpFileShape): string {
  return `${JSON.stringify({ mcpServers: doc.mcpServers }, null, 2)}\n`;
}
