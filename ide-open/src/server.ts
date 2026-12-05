import type { AppConfig } from "./config.ts";
import { RefStore, type SavedRef } from "./db.ts";
import { discoverProjects, discoverWorktrees, getLastUpdatedMs } from "./discover.ts";
import {
  buildAllIdeUris,
  buildOpenUrlById,
  buildOpenUrlByPath,
  DEFAULT_IDE,
  defaultLabelForPath,
  normalizeHost,
  normalizePath,
  parseIde,
  type IdeId,
} from "./ide.ts";
import {
  renderDashboardPage,
  renderErrorPage,
  renderOpenerPage,
  type WorkspaceItem,
} from "./views.ts";

export interface IdeOpenApp {
  fetch: (req: Request) => Promise<Response>;
  store: RefStore;
  close: () => void;
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function effectiveRefUpdatedAt(ref: SavedRef, defaultHost: string): string {
  const savedMs = Date.parse(ref.updatedAt);
  const baseMs = Number.isNaN(savedMs) ? 0 : savedMs;
  const diskMs = ref.host === defaultHost ? getLastUpdatedMs(ref.path) : 0;
  const latestMs = Math.max(baseMs, diskMs);
  return new Date(latestMs).toISOString();
}

function serializeSavedRef(ref: SavedRef, publicBaseUrl: string, defaultHost: string) {
  return {
    ...ref,
    updatedAt: effectiveRefUpdatedAt(ref, defaultHost),
    openUrl: buildOpenUrlById(publicBaseUrl, ref.id),
    uris: buildAllIdeUris(ref.host, ref.path),
  };
}

function buildUnifiedItems(
  refs: ReturnType<typeof serializeSavedRef>[],
  worktrees: Array<{
    repo: string;
    worktree: string;
    label: string;
    path: string;
    updatedAt: string;
    host: string;
    openUrl: string;
    uris: Record<IdeId, string>;
  }>,
  projects: Array<{
    name: string;
    label: string;
    path: string;
    updatedAt: string;
    host: string;
    openUrl: string;
    uris: Record<IdeId, string>;
  }>,
): WorkspaceItem[] {
  const items: WorkspaceItem[] = [];
  const savedKeys = new Set<string>();

  for (const ref of refs) {
    savedKeys.add(`${ref.host}:${ref.path}`);
    items.push({
      kind: "ref",
      id: ref.id,
      title: ref.label,
      path: ref.path,
      host: ref.host,
      primaryIde: ref.ide,
      notes: ref.notes,
      updatedAt: ref.updatedAt,
      href: `/?id=${encodeURIComponent(ref.id)}`,
      openUrl: ref.openUrl,
      uris: ref.uris,
    });
  }

  for (const wt of worktrees) {
    const key = `${wt.host}:${wt.path}`;
    if (savedKeys.has(key)) continue;
    items.push({
      kind: "worktree",
      title: `${wt.repo} / ${wt.worktree}`,
      path: wt.path,
      host: wt.host,
      primaryIde: DEFAULT_IDE,
      notes: "",
      updatedAt: wt.updatedAt,
      href: `/?path=${encodeURIComponent(wt.path)}`,
      openUrl: wt.openUrl,
      uris: wt.uris,
    });
  }

  for (const project of projects) {
    const key = `${project.host}:${project.path}`;
    if (savedKeys.has(key)) continue;
    items.push({
      kind: "project",
      title: project.name,
      path: project.path,
      host: project.host,
      primaryIde: DEFAULT_IDE,
      notes: "",
      updatedAt: project.updatedAt,
      href: `/?path=${encodeURIComponent(project.path)}`,
      openUrl: project.openUrl,
      uris: project.uris,
    });
  }

  items.sort((a, b) => {
    const aMs = Date.parse(a.updatedAt) || 0;
    const bMs = Date.parse(b.updatedAt) || 0;
    const diff = bMs - aMs;
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  });

  return items;
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value;
}

export function createApp(config: AppConfig): IdeOpenApp {
  const store = new RefStore(config.dbPath);

  function collectWorkspaces() {
    const refs = store
      .list()
      .map((ref) => serializeSavedRef(ref, config.publicBaseUrl, config.defaultSshHost));
    const worktrees = discoverWorktrees(config.worktreesDirs).map((wt) => ({
      ...wt,
      host: config.defaultSshHost,
      openUrl: buildOpenUrlByPath(config.publicBaseUrl, wt.path),
      uris: buildAllIdeUris(config.defaultSshHost, wt.path),
    }));
    const projects = discoverProjects(config.projectsDir, config.extraProjects).map((project) => ({
      ...project,
      host: config.defaultSshHost,
      openUrl: buildOpenUrlByPath(config.publicBaseUrl, project.path),
      uris: buildAllIdeUris(config.defaultSshHost, project.path),
    }));
    const items = buildUnifiedItems(refs, worktrees, projects);
    return { items, refs, worktrees, projects };
  }

  function handleRoot(url: URL): Response {
    const idParam = url.searchParams.get("id");
    const pathParam = url.searchParams.get("path");
    const ideParam = url.searchParams.get("ide");
    const hostParam = url.searchParams.get("host");

    if (idParam !== null && idParam.trim() !== "") {
      const ref = store.getById(idParam.trim());
      if (!ref) {
        const html = renderErrorPage(
          "Reference not found",
          `No saved reference exists with id "${idParam.trim()}".`,
        );
        return htmlResponse(html, 404);
      }

      const ide = ideParam !== null && ideParam.trim() !== "" ? parseIde(ideParam) : ref.ide;
      if (!ide) {
        const html = renderErrorPage("Invalid IDE", `Unsupported IDE "${ideParam}".`);
        return htmlResponse(html, 400);
      }

      const host = normalizeHost(hostParam, ref.host);
      if (!host) {
        const html = renderErrorPage("Invalid SSH host", `Host "${hostParam}" is not valid.`);
        return htmlResponse(html, 400);
      }

      const openUrl = buildOpenUrlById(config.publicBaseUrl, ref.id);
      const html = renderOpenerPage({
        label: ref.label,
        path: ref.path,
        host,
        ide,
        notes: ref.notes,
        openUrl,
      });
      return htmlResponse(html);
    }

    if (pathParam !== null && pathParam.trim() !== "") {
      const normalizedPath = normalizePath(pathParam, config.homeDir);
      if (!normalizedPath) {
        const html = renderErrorPage("Invalid path", "Path must be an absolute path starting with '/'.");
        return htmlResponse(html, 400);
      }

      const ide = parseIde(ideParam);
      if (!ide) {
        const html = renderErrorPage("Invalid IDE", `Unsupported IDE "${ideParam}".`);
        return htmlResponse(html, 400);
      }

      const host = normalizeHost(hostParam, config.defaultSshHost);
      if (!host) {
        const html = renderErrorPage("Invalid SSH host", `Host "${hostParam}" is not valid.`);
        return htmlResponse(html, 400);
      }

      const rawLabel = url.searchParams.get("label")?.trim() || "";
      const label = rawLabel || defaultLabelForPath(normalizedPath);
      const openUrl = buildOpenUrlByPath(config.publicBaseUrl, normalizedPath, ide);

      const html = renderOpenerPage({
        label,
        path: normalizedPath,
        host,
        ide,
        notes: "",
        openUrl,
      });
      return htmlResponse(html);
    }

    const { items } = collectWorkspaces();
    const html = renderDashboardPage({
      defaultHost: config.defaultSshHost,
      items,
    });
    return htmlResponse(html);
  }

  function handleGetRefs(): Response {
    const { items, refs, worktrees, projects } = collectWorkspaces();
    return jsonResponse({ items, refs, worktrees, projects });
  }

  async function handlePostRef(req: Request): Promise<Response> {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return jsonResponse({ error: "Request body must be a JSON object" }, 400);
    }

    const body = rawBody as Record<string, unknown>;
    const normalizedPath = normalizePath(asOptionalString(body.path), config.homeDir);
    if (!normalizedPath) {
      return jsonResponse({ error: "Field 'path' must be a valid absolute path" }, 400);
    }

    const host = normalizeHost(asOptionalString(body.host), config.defaultSshHost);
    if (!host) {
      return jsonResponse({ error: "Field 'host' contains invalid characters" }, 400);
    }

    const ide = parseIde(asOptionalString(body.ide));
    if (!ide) {
      return jsonResponse(
        { error: "Field 'ide' must be one of: antigravity-ide, vscode, cursor, codenix" },
        400,
      );
    }

    const rawLabel = asOptionalString(body.label)?.trim() || "";
    const label = rawLabel || defaultLabelForPath(normalizedPath);
    const notes = asOptionalString(body.notes)?.trim() || "";

    const { ref, created } = store.upsert({
      path: normalizedPath,
      host,
      label,
      ide,
      notes,
    });

    const openUrl = buildOpenUrlById(config.publicBaseUrl, ref.id);
    const uris = buildAllIdeUris(ref.host, ref.path);
    const status = created ? 201 : 200;

    return jsonResponse({ id: ref.id, openUrl, ref, uris }, status);
  }

  function handleDeleteRef(rawId: string): Response {
    let id: string;
    try {
      id = decodeURIComponent(rawId);
    } catch {
      return jsonResponse({ error: "Invalid reference id" }, 400);
    }

    if (id.trim() === "") {
      return jsonResponse({ error: "Missing reference id" }, 400);
    }

    const deleted = store.delete(id);
    if (!deleted) {
      return jsonResponse({ error: "Reference not found" }, 404);
    }

    return jsonResponse({ ok: true, id });
  }

  async function fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const method = req.method.toUpperCase();
    const pathname = url.pathname;

    if (method === "GET" && pathname === "/health") {
      return jsonResponse({ ok: true });
    }

    if (method === "GET" && pathname === "/") {
      return handleRoot(url);
    }

    if (method === "GET" && pathname === "/api/refs") {
      return handleGetRefs();
    }

    if (method === "POST" && pathname === "/api/refs") {
      return handlePostRef(req);
    }

    if (method === "DELETE" && pathname.startsWith("/api/refs/")) {
      const rawId = pathname.slice("/api/refs/".length);
      return handleDeleteRef(rawId);
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse({ error: "Not found" }, 404);
    }

    const html = renderErrorPage("Not found", `No route matches ${pathname}.`);
    return htmlResponse(html, 404);
  }

  return {
    fetch,
    store,
    close: () => store.close(),
  };
}
