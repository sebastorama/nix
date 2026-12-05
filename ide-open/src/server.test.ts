import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, type AppConfig } from "./config.ts";
import { discoverWorktrees } from "./discover.ts";
import { buildIdeUri, normalizePath } from "./ide.ts";
import { createApp, type IdeOpenApp } from "./server.ts";

describe("ide URI builders", () => {
  test("builds remote SSH URIs for supported IDEs", () => {
    const path = "/home/sebastorama/dev/beefmaker";
    expect(buildIdeUri("antigravity-ide", "nixos-dev", path)).toBe(
      "antigravity-ide://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/beefmaker",
    );
    expect(buildIdeUri("vscode", "nixos-dev", path)).toBe(
      "vscode://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/beefmaker",
    );
    expect(buildIdeUri("cursor", "nixos-dev", path)).toBe(
      "cursor://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/beefmaker",
    );
    expect(buildIdeUri("codenix", "nixos-dev", path)).toBe(
      "https://codenix.s77.io/?folder=%2Fhome%2Fsebastorama%2Fdev%2Fbeefmaker",
    );
  });

  test("normalizes paths and rejects invalid ones", () => {
    expect(normalizePath("~/dev/homelab/", "/home/sebastorama")).toBe(
      "/home/sebastorama/dev/homelab",
    );
    expect(normalizePath("/home/sebastorama//dev/app/", "/home/sebastorama")).toBe(
      "/home/sebastorama/dev/app",
    );
    expect(normalizePath("relative/path", "/home/sebastorama")).toBeNull();
    expect(normalizePath("", "/home/sebastorama")).toBeNull();
  });
});

describe("ide-open HTTP routes", () => {
  let tempRoot: string;
  let app: IdeOpenApp;

  beforeEach(() => {
    tempRoot = mkdtempSync(join(tmpdir(), "ide-open-test-"));
    const worktreesDir = join(tempRoot, "worktrees");
    const projectsDir = join(tempRoot, "dev");
    const extraNixDir = join(tempRoot, "nix");

    const wtOld = join(worktreesDir, "giacheto_notas", "pr-16-review");
    const wtNew = join(worktreesDir, "giacheto_notas", "pr-17-fresh");
    const projBeefmaker = join(projectsDir, "beefmaker");
    const projHomelab = join(projectsDir, "homelab");

    mkdirSync(wtOld, { recursive: true });
    mkdirSync(wtNew, { recursive: true });
    mkdirSync(projBeefmaker, { recursive: true });
    mkdirSync(projHomelab, { recursive: true });
    mkdirSync(extraNixDir, { recursive: true });

    // Set deterministic timestamps so recency ordering is verified:
    // - homelab: newest via deep source file edit (depth 4)
    // - pr-17-fresh: second newest via git HEAD commit
    // - nix: middle
    // - beefmaker: older, even with a newer FETCH_HEAD (background fetch ignored!)
    // - pr-16-review: oldest
    const tOld = new Date("2026-01-01T00:00:00.000Z");
    const tMid = new Date("2026-06-01T00:00:00.000Z");
    const tWorktree = new Date("2026-10-01T00:00:00.000Z");
    const tNew = new Date("2026-11-01T00:00:00.000Z");
    const tFetchNoise = new Date("2026-11-20T00:00:00.000Z");

    utimesSync(wtOld, tOld, tOld);
    mkdirSync(join(wtNew, ".git"), { recursive: true });
    writeFileSync(join(wtNew, ".git", "HEAD"), "ref: refs/heads/feat\n");
    utimesSync(join(wtNew, ".git", "HEAD"), tWorktree, tWorktree);
    utimesSync(join(wtNew, ".git"), tOld, tOld);
    utimesSync(wtNew, tOld, tOld);

    // Background git fetch should NOT promote beefmaker above newer repos.
    mkdirSync(join(projBeefmaker, ".git"), { recursive: true });
    writeFileSync(join(projBeefmaker, ".git", "FETCH_HEAD"), "deadbeef\n");
    utimesSync(join(projBeefmaker, ".git", "FETCH_HEAD"), tFetchNoise, tFetchNoise);
    utimesSync(join(projBeefmaker, ".git"), tFetchNoise, tFetchNoise);
    utimesSync(projBeefmaker, tOld, tOld);

    utimesSync(extraNixDir, tMid, tMid);

    // Deep nested file change inside homelab (depth 4).
    const deepDir = join(projHomelab, "apps", "web", "src", "components");
    mkdirSync(deepDir, { recursive: true });
    const deepFile = join(deepDir, "Card.tsx");
    writeFileSync(deepFile, "export const Card = () => null;\n");
    utimesSync(deepFile, tNew, tNew);
    utimesSync(deepDir, tOld, tOld);
    utimesSync(join(projHomelab, "apps", "web", "src"), tOld, tOld);
    utimesSync(join(projHomelab, "apps", "web"), tOld, tOld);
    utimesSync(join(projHomelab, "apps"), tOld, tOld);
    utimesSync(projHomelab, tOld, tOld);

    const config: AppConfig = {
      host: "127.0.0.1",
      port: 8788,
      dbPath: join(tempRoot, "data", "refs.db"),
      publicBaseUrl: "https://open.s77.io",
      defaultSshHost: "nixos-dev",
      homeDir: "/home/sebastorama",
      worktreesDirs: [worktreesDir],
      projectsDir,
      extraProjects: [extraNixDir, join(tempRoot, "missing-dir")],
    };

    app = createApp(config);
  });

  afterEach(() => {
    app.close();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  test("GET / renders dashboard with discovered worktrees and projects", async () => {
    const res = await app.fetch(new Request("http://localhost:8788/"));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("giacheto_notas / pr-16-review");
    expect(html).toContain("beefmaker");
    expect(html).toContain("homelab");
    expect(html).toContain("Antigravity IDE");
    expect(html).toContain("VS Code");
    expect(html).toContain("Cursor");
    expect(html).toContain("Codenix");
  });

  test("GET /?path=... renders opener with auto-redirect and fallback selector", async () => {
    const res = await app.fetch(
      new Request("http://localhost:8788/?path=/home/sebastorama/dev/homelab"),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(
      "antigravity-ide://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/homelab",
    );
    expect(html).toContain(
      "vscode://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/homelab",
    );
    expect(html).toContain(
      "cursor://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/homelab",
    );
    expect(html).toContain(
      "https://codenix.s77.io/?folder=%2Fhome%2Fsebastorama%2Fdev%2Fhomelab",
    );
    expect(html).toContain("window.location.href = targetUri");
  });

  test("POST, GET, open by id, upsert, and DELETE /api/refs lifecycle", async () => {
    const createRes = await app.fetch(
      new Request("http://localhost:8788/api/refs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "/home/sebastorama/dev/beefmaker",
          label: "Beefmaker",
          notes: "Main repo",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; openUrl: string };
    expect(created.id).toBeTruthy();
    expect(created.openUrl).toBe(`https://open.s77.io/?id=${created.id}`);

    // Upsert same (host, path) keeps id and updates fields.
    const updateRes = await app.fetch(
      new Request("http://localhost:8788/api/refs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "/home/sebastorama/dev/beefmaker",
          label: "Beefmaker Updated",
          ide: "cursor",
        }),
      }),
    );
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as { id: string; openUrl: string };
    expect(updated.id).toBe(created.id);

    // Open by id uses saved IDE (cursor).
    const openRes = await app.fetch(
      new Request(`http://localhost:8788/?id=${encodeURIComponent(created.id)}`),
    );
    expect(openRes.status).toBe(200);
    const openHtml = await openRes.text();
    expect(openHtml).toContain("Beefmaker Updated");
    expect(openHtml).toContain(
      '"cursor://vscode-remote/ssh-remote+nixos-dev/home/sebastorama/dev/beefmaker"',
    );

    // GET /api/refs returns unified items + refs + worktrees + projects.
    const listRes = await app.fetch(new Request("http://localhost:8788/api/refs"));
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as {
      items: Array<{ kind: string; title: string }>;
      refs: Array<{ id: string }>;
      worktrees: Array<{ label: string }>;
      projects: Array<{ name: string }>;
    };
    expect(listed.refs).toHaveLength(1);
    expect(listed.refs[0]?.id).toBe(created.id);
    expect(listed.worktrees.map((w) => w.label)).toEqual([
      "giacheto_notas/pr-17-fresh",
      "giacheto_notas/pr-16-review",
    ]);
    expect(listed.projects.map((p) => p.name)).toEqual(["homelab", "nix", "beefmaker"]);
    // Unified list sorts by latest activity across refs, worktrees, and projects:
    // newly created ref (now) > homelab (Nov 1) > pr-17-fresh (Oct 1) > nix (Jun 1) > beefmaker & pr-16-review (Jan 1)
    expect(listed.items.slice(0, 4).map((item) => `${item.kind}:${item.title}`)).toEqual([
      "ref:Beefmaker Updated",
      "project:homelab",
      "worktree:giacheto_notas / pr-17-fresh",
      "project:nix",
    ]);

    // DELETE /api/refs/:id removes the reference.
    const deleteRes = await app.fetch(
      new Request(`http://localhost:8788/api/refs/${encodeURIComponent(created.id)}`, {
        method: "DELETE",
      }),
    );
    expect(deleteRes.status).toBe(200);

    const missingOpen = await app.fetch(
      new Request(`http://localhost:8788/?id=${encodeURIComponent(created.id)}`),
    );
    expect(missingOpen.status).toBe(404);
  });

  test("discovers and deduplicates worktrees across multiple roots ordered by recency", () => {
    const herdrRoot = join(tempRoot, "herdr-worktrees");
    const t3Root = join(tempRoot, "t3-worktrees");
    const missingRoot = join(tempRoot, "missing-worktrees");

    const herdrWorktree = join(herdrRoot, "giacheto_notas", "pr-16-review");
    const t3Worktree = join(t3Root, "beefmaker", "t3code-306a89b8");

    mkdirSync(herdrWorktree, { recursive: true });
    mkdirSync(t3Worktree, { recursive: true });

    const olderTime = new Date("2026-05-01T00:00:00.000Z");
    const newerTime = new Date("2026-12-01T00:00:00.000Z");
    utimesSync(herdrWorktree, olderTime, olderTime);
    utimesSync(t3Worktree, newerTime, newerTime);

    const discovered = discoverWorktrees([herdrRoot, t3Root, t3Root, missingRoot]);

    expect(discovered.map((wt) => wt.path)).toEqual([t3Worktree, herdrWorktree]);
    expect(discovered.map((wt) => wt.label)).toEqual([
      "beefmaker/t3code-306a89b8",
      "giacheto_notas/pr-16-review",
    ]);
  });

  test("loadConfig defaults to herdr and t3 worktree roots and parses WORKTREES_DIRS", () => {
    const home = "/home/tester";
    const defaultConfig = loadConfig({ HOME: home });
    expect(defaultConfig.worktreesDirs).toEqual([
      `${home}/.herdr/worktrees`,
      `${home}/.t3/worktrees`,
    ]);

    const customDirs = "/tmp/wt-a:/tmp/wt-b";
    const customConfig = loadConfig({ HOME: home, WORKTREES_DIRS: customDirs });
    expect(customConfig.worktreesDirs).toEqual(["/tmp/wt-a", "/tmp/wt-b"]);

    const legacyConfig = loadConfig({ HOME: home, WORKTREES_DIR: "/tmp/wt-legacy" });
    expect(legacyConfig.worktreesDirs).toEqual(["/tmp/wt-legacy"]);
  });
});
