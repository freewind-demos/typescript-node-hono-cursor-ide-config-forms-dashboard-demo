import { homedir } from "node:os";
import { join } from "node:path";

/** Cursor 用户级 settings.json（与 Cursor 内置设置 UI 读写同一文件） */
export function cursorUserSettingsJsonPath(): string {
  if (process.platform === "darwin") {
    return join(
      homedir(),
      "Library",
      "Application Support",
      "Cursor",
      "User",
      "settings.json",
    );
  }
  if (process.platform === "win32") {
    const base = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
    return join(base, "Cursor", "User", "settings.json");
  }
  return join(homedir(), ".config", "Cursor", "User", "settings.json");
}

export function cursorGlobalDir(): string {
  return join(homedir(), ".cursor");
}
