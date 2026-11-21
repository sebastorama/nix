import { buildAllIdeUris, buildIdeUri, getIdeInfo, IDES, type IdeId } from "./ide.ts";

export type WorkspaceKind = "ref" | "worktree" | "project";

export interface WorkspaceItem {
  kind: WorkspaceKind;
  id?: string;
  title: string;
  path: string;
  host: string;
  primaryIde: IdeId;
  notes: string;
  updatedAt: string;
  href: string;
  openUrl: string;
  uris: Record<IdeId, string>;
}

export interface OpenerViewData {
  label: string;
  path: string;
  host: string;
  ide: IdeId;
  notes: string;
  openUrl: string;
}

export interface DashboardViewData {
  defaultHost: string;
  items: WorkspaceItem[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

const BASE_STYLES = `
:root {
  color-scheme: light dark;
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-subtle: #f1f5f9;
  --border: #e2e8f0;
  --border-strong: #cbd5e1;
  --text: #0f172a;
  --muted: #475569;
  --accent: #2563eb;
  --accent-hover: #1d4ed8;
  --accent-fg: #ffffff;
  --danger: #dc2626;
  --danger-bg: #fef2f2;
  --success: #15803d;
  --success-bg: #f0fdf4;
  --kind-ref-bg: #eff6ff;
  --kind-ref-fg: #1d4ed8;
  --kind-worktree-bg: #f5f3ff;
  --kind-worktree-fg: #6d28d9;
  --kind-project-bg: #ecfdf5;
  --kind-project-fg: #047857;
  --radius: 10px;
  --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0b0f17;
    --surface: #111827;
    --surface-subtle: #1e293b;
    --border: #1f2937;
    --border-strong: #334155;
    --text: #f1f5f9;
    --muted: #94a3b8;
    --accent: #3b82f6;
    --accent-hover: #60a5fa;
    --accent-fg: #0b0f17;
    --danger: #f87171;
    --danger-bg: #450a0a;
    --success: #4ade80;
    --success-bg: #052e16;
    --kind-ref-bg: #172554;
    --kind-ref-fg: #93c5fd;
    --kind-worktree-bg: #2e1065;
    --kind-worktree-fg: #c4b5fd;
    --kind-project-bg: #064e3b;
    --kind-project-fg: #6ee7b7;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-sans);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

a {
  color: inherit;
  text-decoration: none;
}

.wrap {
  max-width: 980px;
  margin: 0 auto;
  padding: 28px 20px 56px;
}

.wrap-narrow {
  max-width: 560px;
  margin: 56px auto;
  padding: 0 20px;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.brand {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.brand h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--muted);
  font-size: 12px;
  font-family: var(--font-mono);
}

.kind-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: lowercase;
}

.kind-ref {
  background: var(--kind-ref-bg);
  color: var(--kind-ref-fg);
}

.kind-worktree {
  background: var(--kind-worktree-bg);
  color: var(--kind-worktree-fg);
}

.kind-project {
  background: var(--kind-project-bg);
  color: var(--kind-project-fg);
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.btn:hover {
  background: var(--surface-subtle);
}

.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-fg);
}

.btn-primary:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

.btn-lg {
  padding: 10px 16px;
  font-size: 14px;
}

.btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--muted);
}

.btn-ghost:hover {
  background: var(--surface-subtle);
  color: var(--text);
}

.btn-danger {
  border-color: transparent;
  background: transparent;
  color: var(--muted);
}

.btn-danger:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

.toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 18px;
}

.search-input {
  width: 100%;
  padding: 10px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}

.search-input:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.filter-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tab:hover {
  background: var(--surface-subtle);
  color: var(--text);
}

.tab.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-fg);
}

.tab-count {
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.85;
}

.banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  margin-bottom: 18px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--success-bg);
  color: var(--success);
  font-size: 13px;
}

.banner a {
  font-family: var(--font-mono);
  text-decoration: underline;
  word-break: break-all;
}

.banner.error {
  background: var(--danger-bg);
  color: var(--danger);
}

.add-form {
  margin-bottom: 20px;
}

.add-form[hidden] {
  display: none;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field.wide {
  grid-column: 1 / -1;
}

.field label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}

.field input,
.field select {
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 13px;
}

.field input.mono {
  font-family: var(--font-mono);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.item[hidden] {
  display: none;
}

.item-main {
  min-width: 220px;
  flex: 1 1 280px;
}

.item-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.item-title {
  font-weight: 600;
  font-size: 15px;
}

.item-title:hover {
  color: var(--accent);
}

.item-time {
  font-size: 12px;
  color: var(--muted);
}

.item-path {
  margin-top: 2px;
  font-size: 12px;
  font-family: var(--font-mono);
  color: var(--muted);
  word-break: break-all;
}

.item-notes {
  margin-top: 4px;
  font-size: 13px;
  color: var(--muted);
}

.item-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.empty {
  padding: 18px 14px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  color: var(--muted);
  font-size: 13px;
}

.empty[hidden] {
  display: none;
}

.opener-title {
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 700;
}

.opener-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.opener-path {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--muted);
  word-break: break-all;
}

.opener-status {
  margin: 0 0 16px;
  font-size: 14px;
  color: var(--muted);
}

.opener-primary {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.ide-grid {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.opener-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--muted);
}

.opener-footer a:hover {
  color: var(--accent);
}
`;

function renderDocument(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function renderIdeButtons(uris: Record<IdeId, string>, primaryIde: IdeId): string {
  const buttons = IDES.map((ide) => {
    const uri = uris[ide.id];
    const isPrimary = ide.id === primaryIde;
    const cls = isPrimary ? "btn btn-primary" : "btn";
    const targetAttrs = ide.isWeb ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a class="${cls}" href="${escapeHtml(uri)}"${targetAttrs}>${escapeHtml(ide.label)}</a>`;
  });
  return buttons.join("\n          ");
}

function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp) || timestamp <= 0) return "";

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (elapsedSeconds < 60) return "just now";

  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours}h ago`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 30) return `${elapsedDays}d ago`;

  return isoDate.slice(0, 10);
}

function renderTimeBadge(isoDate: string): string {
  const relative = formatRelativeTime(isoDate);
  if (!relative) return "";
  return `<span class="item-time" title="${escapeHtml(isoDate)}">${escapeHtml(relative)}</span>`;
}

export function renderOpenerPage(data: OpenerViewData): string {
  const selectedInfo = getIdeInfo(data.ide);
  const targetUri = buildIdeUri(data.ide, data.host, data.path);
  const uris = buildAllIdeUris(data.host, data.path);

  const ideSwitcher = IDES.map((ide) => {
    const uri = uris[ide.id];
    const isSelected = ide.id === data.ide;
    const cls = isSelected ? "btn btn-primary" : "btn";
    const targetAttrs = ide.isWeb ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a class="${cls}" href="${escapeHtml(uri)}"${targetAttrs}>${escapeHtml(ide.label)}</a>`;
  }).join("\n        ");

  const notesHtml = data.notes
    ? `<p class="item-notes" style="margin: 0 0 14px;">${escapeHtml(data.notes)}</p>`
    : "";

  const body = `
  <main class="wrap-narrow">
    <div class="card">
      <h1 class="opener-title">${escapeHtml(data.label)}</h1>
      <div class="opener-meta">
        <span class="pill">${escapeHtml(data.host)}</span>
        <span class="opener-path">${escapeHtml(data.path)}</span>
      </div>
      ${notesHtml}
      <p class="opener-status">Opening in <strong>${escapeHtml(selectedInfo.label)}</strong>…</p>
      <div class="opener-primary">
        <a id="open-fallback" class="btn btn-primary btn-lg" href="${escapeHtml(targetUri)}">
          Open in ${escapeHtml(selectedInfo.label)}
        </a>
        <button id="copy-link" type="button" class="btn btn-lg" data-copy="${escapeHtml(data.openUrl)}">
          Copy link
        </button>
      </div>
      <div class="ide-grid" aria-label="Switch IDE">
        ${ideSwitcher}
      </div>
      <div class="opener-footer">
        <a href="/">&larr; All workspaces</a>
        <span>If the prompt didn't appear, click the button above.</span>
      </div>
    </div>
  </main>
  <script>
    (function () {
      var targetUri = ${safeJsonForScript(targetUri)};
      window.location.href = targetUri;

      var copyBtn = document.getElementById("copy-link");
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          var url = copyBtn.getAttribute("data-copy") || window.location.href;
          if (!navigator.clipboard) return;
          navigator.clipboard.writeText(url).then(function () {
            copyBtn.textContent = "Copied!";
            setTimeout(function () {
              copyBtn.textContent = "Copy link";
            }, 1500);
          });
        });
      }
    })();
  </script>`;

  return renderDocument(`Open ${data.label} — ide-open`, body);
}

function renderWorkspaceItem(item: WorkspaceItem, defaultHost: string): string {
  const searchTerms = `${item.kind} ${item.title} ${item.path} ${item.host} ${item.notes}`.toLowerCase();
  const hostBadge = item.host !== defaultHost ? `<span class="pill">${escapeHtml(item.host)}</span>` : "";
  const timeBadge = renderTimeBadge(item.updatedAt);
  const notesHtml = item.notes ? `<div class="item-notes">${escapeHtml(item.notes)}</div>` : "";
  const ideButtons = renderIdeButtons(item.uris, item.primaryIde);
  const deleteButton =
    item.kind === "ref" && item.id
      ? `<button type="button" class="btn btn-danger delete-btn" data-id="${escapeHtml(item.id)}" title="Delete reference">Delete</button>`
      : "";

  return `
      <article class="item" data-kind="${escapeHtml(item.kind)}" data-search="${escapeHtml(searchTerms)}">
        <div class="item-main">
          <div class="item-title-row">
            <a class="item-title" href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a>
            <span class="kind-badge kind-${escapeHtml(item.kind)}">${escapeHtml(item.kind)}</span>
            ${hostBadge}
            ${timeBadge}
          </div>
          <div class="item-path">${escapeHtml(item.path)}</div>
          ${notesHtml}
        </div>
        <div class="item-actions">
          ${ideButtons}
          <button type="button" class="btn btn-ghost copy-btn" data-copy="${escapeHtml(item.openUrl)}" title="Copy shareable link">Copy link</button>
          ${deleteButton}
        </div>
      </article>`;
}

export function renderDashboardPage(data: DashboardViewData): string {
  const totalCount = data.items.length;
  const refCount = data.items.filter((item) => item.kind === "ref").length;
  const worktreeCount = data.items.filter((item) => item.kind === "worktree").length;
  const projectCount = data.items.filter((item) => item.kind === "project").length;

  const itemsHtml = data.items.map((item) => renderWorkspaceItem(item, data.defaultHost)).join("\n");

  const ideOptions = IDES.map(
    (ide) => `<option value="${escapeHtml(ide.id)}">${escapeHtml(ide.label)}</option>`,
  ).join("\n            ");

  const emptyHidden = totalCount > 0 ? " hidden" : "";

  const body = `
  <main class="wrap">
    <header class="header">
      <div class="brand">
        <h1>ide-open</h1>
        <span class="pill">${escapeHtml(data.defaultHost)}</span>
      </div>
      <button id="toggle-add" type="button" class="btn btn-primary">+ Add reference</button>
    </header>

    <div id="status-banner" class="banner" hidden></div>

    <form id="add-form" class="card add-form" hidden>
      <div class="form-grid">
        <div class="field wide">
          <label for="ref-path">Path</label>
          <input id="ref-path" name="path" class="mono" type="text" required placeholder="/home/sebastorama/dev/project" autocomplete="off">
        </div>
        <div class="field">
          <label for="ref-label">Label (optional)</label>
          <input id="ref-label" name="label" type="text" placeholder="Auto-filled from folder name" autocomplete="off">
        </div>
        <div class="field">
          <label for="ref-host">SSH host</label>
          <input id="ref-host" name="host" class="mono" type="text" value="${escapeHtml(data.defaultHost)}" autocomplete="off">
        </div>
        <div class="field">
          <label for="ref-ide">Default IDE</label>
          <select id="ref-ide" name="ide">
            ${ideOptions}
          </select>
        </div>
        <div class="field wide">
          <label for="ref-notes">Notes (optional)</label>
          <input id="ref-notes" name="notes" type="text" placeholder="Branch context, PR link, etc." autocomplete="off">
        </div>
      </div>
      <div class="form-actions">
        <button id="cancel-add" type="button" class="btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Save reference</button>
      </div>
    </form>

    <div class="toolbar">
      <input id="search" class="search-input" type="search" placeholder="Search workspaces… (press /)" autocomplete="off">
      <div class="filter-tabs" role="tablist" aria-label="Filter by type">
        <button type="button" class="tab active" data-filter="all">All <span class="tab-count" data-count="all">${totalCount}</span></button>
        <button type="button" class="tab" data-filter="project">Projects <span class="tab-count" data-count="project">${projectCount}</span></button>
        <button type="button" class="tab" data-filter="worktree">Worktrees <span class="tab-count" data-count="worktree">${worktreeCount}</span></button>
        <button type="button" class="tab" data-filter="ref">Saved refs <span class="tab-count" data-count="ref">${refCount}</span></button>
      </div>
    </div>

    <div class="list" id="workspace-list">
      ${itemsHtml}
      <div id="empty-state" class="empty"${emptyHidden}>No matching workspaces found.</div>
    </div>
  </main>

  <script>
    (function () {
      var banner = document.getElementById("status-banner");
      var addForm = document.getElementById("add-form");
      var toggleAdd = document.getElementById("toggle-add");
      var cancelAdd = document.getElementById("cancel-add");
      var pathInput = document.getElementById("ref-path");
      var searchInput = document.getElementById("search");
      var emptyState = document.getElementById("empty-state");
      var activeFilter = "all";

      function escapeClientHtml(value) {
        return String(value)
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;");
      }

      function showBanner(html, isError) {
        if (!banner) return;
        banner.className = isError ? "banner error" : "banner";
        banner.innerHTML = html;
        banner.hidden = false;
      }

      var savedUrl = sessionStorage.getItem("ide-open:lastUrl");
      if (savedUrl) {
        sessionStorage.removeItem("ide-open:lastUrl");
        var safeUrl = escapeClientHtml(savedUrl);
        showBanner(
          '<span>Saved! Shareable link: <a href="' + safeUrl + '">' + safeUrl + '</a></span>' +
          '<button type="button" class="btn copy-btn" data-copy="' + safeUrl + '">Copy link</button>',
          false
        );
      }

      if (toggleAdd && addForm) {
        toggleAdd.addEventListener("click", function () {
          addForm.hidden = !addForm.hidden;
          if (!addForm.hidden && pathInput) pathInput.focus();
        });
      }

      if (cancelAdd && addForm) {
        cancelAdd.addEventListener("click", function () {
          addForm.hidden = true;
        });
      }

      if (addForm) {
        addForm.addEventListener("submit", function (event) {
          event.preventDefault();
          var formData = new FormData(addForm);
          var payload = {
            path: String(formData.get("path") || "").trim(),
            label: String(formData.get("label") || "").trim() || undefined,
            host: String(formData.get("host") || "").trim() || undefined,
            ide: String(formData.get("ide") || "").trim() || undefined,
            notes: String(formData.get("notes") || "").trim() || undefined
          };

          fetch("/api/refs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          })
            .then(function (res) {
              return res.json().then(function (data) {
                return { ok: res.ok, data: data };
              });
            })
            .then(function (result) {
              if (!result.ok) {
                var errorMessage = escapeClientHtml(result.data.error || "Failed to save reference");
                showBanner("<span>" + errorMessage + "</span>", true);
                return;
              }
              if (result.data.openUrl) {
                sessionStorage.setItem("ide-open:lastUrl", result.data.openUrl);
              }
              window.location.reload();
            })
            .catch(function () {
              showBanner("<span>Network error while saving reference.</span>", true);
            });
        });
      }

      function applyFilter() {
        var query = (searchInput ? searchInput.value : "").trim().toLowerCase();
        var items = document.querySelectorAll(".item");
        var counts = { all: 0, project: 0, worktree: 0, ref: 0 };
        var visibleCount = 0;

        items.forEach(function (item) {
          var kind = item.getAttribute("data-kind") || "";
          var haystack = item.getAttribute("data-search") || "";
          var matchesSearch = query === "" || haystack.indexOf(query) !== -1;

          if (matchesSearch) {
            counts.all += 1;
            if (counts[kind] !== undefined) counts[kind] += 1;
          }

          var matchesTab = activeFilter === "all" || kind === activeFilter;
          var visible = matchesSearch && matchesTab;
          item.hidden = !visible;
          if (visible) visibleCount += 1;
        });

        ["all", "project", "worktree", "ref"].forEach(function (key) {
          var badge = document.querySelector('[data-count="' + key + '"]');
          if (badge) badge.textContent = String(counts[key]);
        });

        if (emptyState) {
          emptyState.hidden = visibleCount > 0;
        }
      }

      if (searchInput) {
        searchInput.addEventListener("input", applyFilter);
      }

      document.addEventListener("keydown", function (event) {
        var tag = (event.target && event.target.tagName) || "";
        var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
        if (event.key === "/" && !typing && searchInput) {
          event.preventDefault();
          searchInput.focus();
        } else if (event.key === "Escape" && searchInput && document.activeElement === searchInput) {
          searchInput.value = "";
          applyFilter();
          searchInput.blur();
        }
      });

      document.addEventListener("click", function (event) {
        var tab = event.target.closest ? event.target.closest(".tab") : null;
        if (tab) {
          activeFilter = tab.getAttribute("data-filter") || "all";
          document.querySelectorAll(".tab").forEach(function (el) {
            el.classList.toggle("active", el === tab);
          });
          applyFilter();
          return;
        }

        var copyBtn = event.target.closest ? event.target.closest(".copy-btn") : null;
        if (copyBtn) {
          var text = copyBtn.getAttribute("data-copy");
          if (!text || !navigator.clipboard) return;
          navigator.clipboard.writeText(text).then(function () {
            var prev = copyBtn.textContent;
            copyBtn.textContent = "Copied!";
            setTimeout(function () {
              copyBtn.textContent = prev;
            }, 1400);
          });
          return;
        }

        var deleteBtn = event.target.closest ? event.target.closest(".delete-btn") : null;
        if (deleteBtn) {
          var id = deleteBtn.getAttribute("data-id");
          if (!id) return;
          deleteBtn.disabled = true;
          fetch("/api/refs/" + encodeURIComponent(id), { method: "DELETE" })
            .then(function (res) {
              if (!res.ok) throw new Error("Delete failed");
              window.location.reload();
            })
            .catch(function () {
              deleteBtn.disabled = false;
              showBanner("<span>Failed to delete reference.</span>", true);
            });
        }
      });
    })();
  </script>`;

  return renderDocument("ide-open", body);
}

export function renderErrorPage(title: string, message: string): string {
  const body = `
  <main class="wrap-narrow">
    <div class="card">
      <h1 class="opener-title">${escapeHtml(title)}</h1>
      <p class="opener-status">${escapeHtml(message)}</p>
      <a class="btn btn-primary" href="/">&larr; Back to dashboard</a>
    </div>
  </main>`;

  return renderDocument(`${title} — ide-open`, body);
}
