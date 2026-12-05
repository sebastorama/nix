export interface AppConfig {
  host: string;
  port: number;
  dbPath: string;
  publicBaseUrl: string;
  defaultSshHost: string;
  homeDir: string;
  worktreesDirs: string[];
  projectsDir: string;
  extraProjects: string[];
}

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, "");
}

function parsePathList(raw: string | undefined): string[] {
  if (!raw) return [];
  const entries = raw.split(":");
  const cleaned = entries.map((entry) => entry.trim()).filter((entry) => entry !== "");
  return cleaned;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) return fallback;
  if (parsed < 1 || parsed > 65535) return fallback;
  return parsed;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const homeDir = env.HOME || "/home/sebastorama";
  const host = env.HOST || "0.0.0.0";
  const port = parsePort(env.PORT, 8788);
  const dbPath = env.DB_PATH || `${homeDir}/.local/share/ide-open/refs.db`;
  const rawPublicBaseUrl = env.PUBLIC_BASE_URL || "https://open.s77.io";
  const publicBaseUrl = stripTrailingSlashes(rawPublicBaseUrl);
  const defaultSshHost = env.DEFAULT_SSH_HOST || "nixos-dev";
  const rawWorktreesDirs = env.WORKTREES_DIRS ?? env.WORKTREES_DIR;
  const parsedWorktreesDirs = parsePathList(rawWorktreesDirs);
  const defaultWorktreesDirs = [`${homeDir}/.herdr/worktrees`, `${homeDir}/.t3/worktrees`];
  const worktreesDirs = parsedWorktreesDirs.length > 0 ? parsedWorktreesDirs : defaultWorktreesDirs;
  const projectsDir = env.PROJECTS_DIR || `${homeDir}/dev`;
  const extraProjects = parsePathList(env.EXTRA_PROJECTS);

  return {
    host,
    port,
    dbPath,
    publicBaseUrl,
    defaultSshHost,
    homeDir,
    worktreesDirs,
    projectsDir,
    extraProjects,
  };
}
