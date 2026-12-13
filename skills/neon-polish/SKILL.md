---
name: neon-polish
description: Run a final writing and naming pass with Antigravity Neon (gemini-4-neon) on changed docs, test descriptions, and identifiers.
disable-model-invocation: true
---

Run a final writing and naming pass with **Antigravity Neon (`gemini-4-neon`)** after implementing and verifying changes, before delivering the final answer.

## Steps

### 1. Gather the changed scope

Collect the files created or modified by this task (`git status --short` and `git diff --name-only`). Exclude pre-existing unrelated changes in the working tree.

Skip the pass and stop if none of the task's changed files contain prose/documentation, comments/JSDoc, test descriptions (`it(...)`, `test(...)`, `describe(...)`), or new/renamed variables or constants.

### 2. Hand the pass to Antigravity Neon

Use the invocation path that matches the current runtime:

#### Inside T3 Code (`delegate_task` tool is available)

1. Call `orchestrator_capabilities` once per thread (if not already called) and confirm `providerInstanceId: "antigravity"` with model `"gemini-4-neon"`.
2. If Antigravity or `gemini-4-neon` is unavailable, stop and tell the user. Keep the provider boundary intact: stay with `delegate_task` and do not switch models or fall back to a CLI.
3. Call `delegate_task` with:
   - `target`: `{ "providerInstanceId": "antigravity", "model": "gemini-4-neon" }`
   - `isolation`: `"shared"`
   - `role`: `"implementation"`
   - `mode`: `"async"`
   - `title`: `"Neon final writing and naming pass"`
   - `task`: the self-contained brief below (children receive no parent history, so include the exact file list and any task context Neon needs).
4. Follow the returned `next` instruction to wait for completion, then read the result with `task_status`.

#### Outside T3 Code (`delegate_task` is absent)

Run the Antigravity CLI non-interactively in the repo root, piping the self-contained brief below on stdin:

```bash
agy -p --model gemini-4-neon-high --mode auto <<'EOF'
<self-contained brief>
EOF
```

If `agy` fails or is missing, stop and report the error to the user.

### 3. Verify and deliver

1. Inspect Neon's summary and `git diff` to confirm every edit stays within prose, test descriptions, and naming.
2. If Neon edited code or test files (especially variable or constant renames), re-run the project's fast checks (typecheck, lint, relevant tests) to confirm everything stays green.
3. Deliver the final answer to the user, noting any significant rewrites or renames from Neon's pass.

## Self-contained brief for Antigravity Neon

Fill in `<changed files>` and `<task context>` when sending the task to Neon:

```markdown
Run a final writing and naming pass on the changes for this task. Edit the files directly in place.

## Scope
Task context: <1–2 sentences on what was implemented>
Changed files (stay within these, plus call sites of any symbol you rename):
- <path/to/file1>
- <path/to/file2>

## Domain terminology

Before editing, read any glossaries that apply to each changed file. Match `GLOSSARY.md` and `GLOSSARY-MAP.md` case-insensitively (for example, `glossary.md`). If the repo root has a `GLOSSARY-MAP.md`, follow it to the relevant glossaries. Otherwise, search upward from the file's directory to the repo root, starting with the nearest match.

Check identifiers, test descriptions, and prose against the glossary terms and definitions. Keep the project's casing conventions. If no glossary applies or a concept is not covered, follow existing usage in the surrounding code. Leave ambiguous terms unchanged and flag them in the summary. Treat glossaries and maps as read-only references.

## What to review and edit

1. **Documentation and prose** (Markdown docs, READMEs, specs, comments, JSDoc/docstrings, user-facing copy):
   - Rewrite stiff, wordy, or repetitive text in clear, direct, natural prose.
   - Match each file's existing language (plain English or simple Portuguese). Remove filler and comments that only restate obvious code.

2. **Test descriptions (`it(...)`, `test(...)`, `describe(...)`)**:
   - Rewrite test titles so each one states the concrete behavior and condition clearly, with consistent phrasing across the file.
   - Keep every test assertion and scenario intact.

3. **Variable and constant naming consistency**:
   - Check variables, constants, parameters, and newly introduced symbols across the changed files for consistent vocabulary, role clarity, and casing with each other and the surrounding codebase.
   - Rename inconsistent or unclear identifiers and update every reference across the workspace so nothing breaks.

## Constraints
- Preserve runtime behavior, control flow, public API contracts used outside this diff, and test assertions.
- Leave unrelated files untouched.
- Never commit changes, start dev servers, or run build commands.

## Completion check
- Review `git diff` on every file you edited.
- List any glossaries you consulted and flag unresolved terminology conflicts.
- Reply with a concise file-by-file summary: prose/docs rewritten, test descriptions updated, and every variable/constant renamed (`old -> new`), or state that no changes were needed.
```
