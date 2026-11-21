---
name: humanrev
description: Gera um guia de leitura em português das mudanças unstaged no Git (tratando o staged como já revisado), em ordem de entendimento e com links clicáveis para o VS Code.
disable-model-invocation: true
---

Build a reading-order guide for a human reviewing unstaged Git changes. Write the entire response in **Brazilian Portuguese (`pt-BR`)**.

**Mental model:**
- **Staged (`git diff --cached`)** = already reviewed by the human. Use it only as background context to understand the whole change and explain how unstaged pieces fit in.
- **Unstaged (`git diff`) + untracked (`git ls-files --others --exclude-standard`)** = remaining work to review. Every single one of these files must be accounted for in the guide.

## Steps

### 1. Inspect repo state and environment

Run one shell command to gather repo root, OS/host, status, staged summary, unstaged summary, and untracked files:

```bash
printf 'ROOT: %s\nOS: %s\nHOST: %s\n' "$(git rev-parse --show-toplevel)" "$(uname -s)" "$(hostname -s)"
printf '\n--- STATUS ---\n'; git status --short
printf '\n--- STAGED (ALREADY REVIEWED) ---\n'; git diff --cached --stat
printf '\n--- UNSTAGED (TO REVIEW) ---\n'; git diff --stat
printf '\n--- UNTRACKED (TO REVIEW) ---\n'; git ls-files --others --exclude-standard
```

If there are **no unstaged changes and no untracked files**, report in Portuguese that nothing remains unstaged to review (mentioning if staged changes are ready to commit, or if the working tree is clean) and stop.

### 2. Read the diffs

- Read the full unstaged diff (`git diff -U3`) and any untracked files. For very large diffs, inspect per file so nothing is truncated or missed.
- When staged changes exist, inspect `git diff --cached --stat` (and relevant staged hunks if needed) so your overview connects the remaining unstaged code to what the user already reviewed.
- For **partially staged files** (appearing in both staged and unstaged), cover only the unstaged hunks from `git diff` and tag the entry as `(parcialmente staged)`.

### 3. Plan the reading order

Order unstaged files and hunks for **human comprehension**, never alphabetically:

1. **Contracts, types, schemas, and config** — data shapes, interfaces, migrations, and options that define the vocabulary of the change.
2. **Core logic and main flow** — entry points, domain logic, services, or components where the behavior changes. Pick top-down (caller → helper) or bottom-up (building block → consumer) depending on which builds the mental model faster, and say why.
3. **Wiring, integrations, and callers** — routes, UI bindings, registration, and call-site updates.
4. **Tests** — confirm expected behavior and edge cases after the implementation is clear (move earlier only if a test is the clearest way to understand a bug fix).
5. **Passada rápida** — group mechanical, generated, formatting-only, rename-only, or lockfile edits at the end so they stay out of the main path.

**Splitting by hunk:** When one file contains two or more distinct logical changes far apart (roughly 40+ lines between hunks), list separate sub-links or separate steps so each click lands directly on the relevant code.

### 4. Build VS Code links

Choose the URI prefix from step 1 (unless the user explicitly requested local or remote):

- **`Darwin` (macOS):** `vscode://file<abs-path>:<line>:1`
- **`Linux` (remote host):** `vscode://vscode-remote/ssh-remote+<hostname><abs-path>:<line>:1`

Rules for every link:
- `<abs-path>` is `<repo-root>/<relative-path>` (starts with `/`). URL-encode spaces or special characters inside path segments while keeping `/` intact.
- Always include `:1` as the column (`:<line>:1`); VS Code remote SSH URIs require both line and column to open a file reliably.
- Compute `<line>` from the new-file side of the diff hunk header (`@@ -a,b +c,d @@`): advance past leading context lines to the first added/changed line (or its enclosing declaration immediately above). For new untracked/intent-to-add files, link to `:1:1` or the main symbol's line.
- For **deleted files**, omit the VS Code link and mark `(removido)`.

### 5. Write the guide in Portuguese

Keep detail at a **medium** level: clear enough to review confidently without walls of text — the user will ask follow-up questions if they want deeper analysis.

Use this structure:

```markdown
## Visão geral

<2–4 sentences: what the change achieves as a whole, how many files are staged (já revisados) vs unstaged (restantes), and how the remaining unstaged part connects to what was already staged.>

## Ordem de leitura

1. **[`<path>:<line>`](<vscode-uri>)** — <short title>
   <2–4 concise lines: why read this here and what changed. Tag inline as `(novo)` or `(parcialmente staged)` when applicable.>
   - **Observar:** <1–3 short bullets on key behavior, invariants, or edge cases to check>
   - **Outros trechos:** [`<path>:<line2>`](<vscode-uri-2>) (<brief label>)
```

- Omit **Outros trechos** unless the file has additional distant hunks.
- Add a `## Passada rápida` section at the end (bullet list of `[`<path>:<line>`](<vscode-uri>) — <one-line note>`) only when mechanical, generated, or lockfile edits exist.
- Group the numbered list under short phase subheadings (`### 1. Contratos e tipos`, `### 2. Fluxo principal`, etc.) only when there are 5 or more steps.

**Completion check before answering:**
- Every unstaged modified, deleted, intent-to-add, and untracked file appears in `Ordem de leitura` or `Passada rápida`.
- Staged-only files appear only in `Visão geral` as context.
- Every `<line>` matches the actual diff/file and every URI ends with `:<line>:1`.
- If the user passed extra instructions or focus areas with `/humanrev`, honor them.
