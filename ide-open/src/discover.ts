import { readdirSync, readFileSync, statSync, type Dirent } from "node:fs";
import { basename, join, resolve } from "node:path";

export interface DiscoveredWorktree {
  repo: string;
  worktree: string;
  label: string;
  path: string;
  updatedAt: string;
}

export interface DiscoveredProject {
  name: string;
  label: string;
  path: string;
  updatedAt: string;
}

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "target",
  "dist",
  "build",
  "coverage",
  "vendor",
  "__pycache__",
  "venv",
]);

// Local git mutations only (commits, checkouts, staging). Intentionally omits
// FETCH_HEAD and the .git dir itself so background `git fetch` / `git gc` do
// not register as user activity.
const GIT_ACTIVITY_FILES = ["index", "HEAD", join("logs", "HEAD")] as const;

const MAX_WALK_DEPTH = 8;
const MAX_ENTRIES_PER_WORKSPACE = 5000;

function statMtimeMs(path: string): number {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function resolveGitDir(repoDir: string): string | null {
  const dotGitPath = join(repoDir, ".git");
  let stats;
  try {
    stats = statSync(dotGitPath);
  } catch {
    return null;
  }

  if (stats.isDirectory()) return dotGitPath;
  if (!stats.isFile()) return null;

  try {
    const content = readFileSync(dotGitPath, "utf8");
    const match = /^gitdir:\s*(.+)$/m.exec(content);
    if (!match?.[1]) return null;
    const rawGitDir = match[1].trim();
    return resolve(repoDir, rawGitDir);
  } catch {
    return null;
  }
}

function getGitMetadataMtimeMs(repoDir: string): number {
  const gitDir = resolveGitDir(repoDir);
  if (!gitDir) return 0;

  let latest = 0;
  for (const relFile of GIT_ACTIVITY_FILES) {
    const mtime = statMtimeMs(join(gitDir, relFile));
    if (mtime > latest) latest = mtime;
  }
  return latest;
}

function getRecentTreeMtimeMs(dir: string, depth: number, budget: { remaining: number }): number {
  if (budget.remaining <= 0) return 0;

  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }

  let latest = 0;
  for (const entry of entries) {
    if (budget.remaining <= 0) break;
    const name = entry.name;
    if (name.startsWith(".")) continue;
    if (IGNORED_DIRS.has(name)) continue;
    if (entry.isSymbolicLink()) continue;

    budget.remaining -= 1;
    const fullPath = join(dir, name);

    if (entry.isDirectory()) {
      const dirMtime = statMtimeMs(fullPath);
      if (dirMtime > latest) latest = dirMtime;

      if (depth > 0) {
        const childLatest = getRecentTreeMtimeMs(fullPath, depth - 1, budget);
        if (childLatest > latest) latest = childLatest;
      }
      continue;
    }

    if (entry.isFile()) {
      const fileMtime = statMtimeMs(fullPath);
      if (fileMtime > latest) latest = fileMtime;
    }
  }

  return latest;
}

export function getLastUpdatedMs(dirPath: string): number {
  const rootMtime = statMtimeMs(dirPath);
  const gitMtime = getGitMetadataMtimeMs(dirPath);
  const treeMtime = getRecentTreeMtimeMs(dirPath, MAX_WALK_DEPTH, {
    remaining: MAX_ENTRIES_PER_WORKSPACE,
  });
  return Math.max(rootMtime, gitMtime, treeMtime);
}

function listSubdirectories(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }

  const subdirs: string[] = [];
  for (const name of names) {
    if (name.startsWith(".")) continue;
    const fullPath = join(dir, name);
    if (isDirectory(fullPath)) {
      subdirs.push(name);
    }
  }
  return subdirs;
}

function compareByUpdatedDesc(
  a: { updatedAtMs: number; label: string },
  b: { updatedAtMs: number; label: string },
): number {
  const diff = b.updatedAtMs - a.updatedAtMs;
  if (diff !== 0) return diff;
  return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
}

export function discoverWorktrees(worktreesDirs: readonly string[]): DiscoveredWorktree[] {
  const items: Array<DiscoveredWorktree & { updatedAtMs: number }> = [];
  const seenPaths = new Set<string>();

  for (const worktreesDir of worktreesDirs) {
    const repos = listSubdirectories(worktreesDir);
    for (const repo of repos) {
      const repoPath = join(worktreesDir, repo);
      const worktrees = listSubdirectories(repoPath);
      for (const worktree of worktrees) {
        const fullPath = join(repoPath, worktree);
        if (seenPaths.has(fullPath)) continue;
        seenPaths.add(fullPath);
        const updatedAtMs = getLastUpdatedMs(fullPath);
        items.push({
          repo,
          worktree,
          label: `${repo}/${worktree}`,
          path: fullPath,
          updatedAt: new Date(updatedAtMs).toISOString(),
          updatedAtMs,
        });
      }
    }
  }

  items.sort(compareByUpdatedDesc);
  return items.map(({ updatedAtMs: _unused, ...item }) => item);
}

export function discoverProjects(
  projectsDir: string,
  extraProjectPaths: readonly string[] = [],
): DiscoveredProject[] {
  const names = listSubdirectories(projectsDir);
  const items: Array<DiscoveredProject & { updatedAtMs: number }> = [];
  const seenPaths = new Set<string>();

  for (const name of names) {
    const fullPath = join(projectsDir, name);
    const updatedAtMs = getLastUpdatedMs(fullPath);
    seenPaths.add(fullPath);
    items.push({
      name,
      label: name,
      path: fullPath,
      updatedAt: new Date(updatedAtMs).toISOString(),
      updatedAtMs,
    });
  }

  for (const rawPath of extraProjectPaths) {
    const normalized = rawPath.replace(/\/+$/, "") || "/";
    if (seenPaths.has(normalized)) continue;
    if (!isDirectory(normalized)) continue;

    const name = basename(normalized) || normalized;
    const updatedAtMs = getLastUpdatedMs(normalized);
    seenPaths.add(normalized);
    items.push({
      name,
      label: name,
      path: normalized,
      updatedAt: new Date(updatedAtMs).toISOString(),
      updatedAtMs,
    });
  }

  items.sort(compareByUpdatedDesc);
  return items.map(({ updatedAtMs: _unused, ...item }) => item);
}
