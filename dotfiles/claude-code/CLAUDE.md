# Guidelines

- Don't run dev server commands (e.g., `bun run dev`) — assume it's already running.
- Don't run build commands unless specifically told to.
- Focus on checking commands like `pnpm check`, `bun run lint`, etc.

## Package Managers

- Use pnpm if the project already uses it, otherwise use bun.
- Never use npm or yarn.

## Tech Stack Preferences

When uncertain, prefer: Tailwind v4, TypeScript, pnpm, React, Convex, Clerk.

## Code Style
- Always strive for simple solutions. Simple means easy to read, not short.
- Name each step. If a return line has 2 or more operators (`&&`, `||`, `?:`,
  arithmetic, comparison), split it: one `const` per step, with a name that says
  what the value means. Then return.
  ```diff
  -  return runningSince !== undefined && now - runningSince < RUN_LEASE_MS
  +  if (runningSince === undefined) return false
  +  const heldFor = now - runningSince
  +  const expired = heldFor >= RUN_LEASE_MS
  +  return !expired
  ```
- Guard clauses first. Handle the empty or missing case and return early.
- YAGNI principles decide if a piece of code is needed or not.
- If a problem can be solved in a simpler way, propose it.

## Tests

- **Self-contained tests**: every input that drives the assertion (matching fields, line items, rules, IDs, dates) must be visible inside the `it(...)` block. Use fixtures and helpers only for background defaults that the test is not exercising.
- **Name test inputs by role**: bind each distinct case to a descriptive `const` (`inactiveKg`, `unmatchedLine2`, `secondGeral`, `branch5`) and reference its fields (`geral.WarehouseCode`, `kg.AbsEntry`) instead of bare magic literals.
- **Creation Methods**: extract repetitive or verbose test setup into intention-revealing helper functions (e.g., `insertLot(startedDate)`). Hide irrelevant boilerplate behind sensible defaults. Keep every input that drives the assertion explicit at the call site. Tests should read like a specification of behavior.
- **Literal Expected Values**: state expected results directly using literal values. Avoid computing expected values from test inputs or reproducing production logic in assertions. Reference named inputs when asserting identity or unchanged values.
- **Prove before and after**: when testing that a choice or action lifts a blocker or overrides a default, assert the initial blocked/default state first, then assert the resolved state.

## Final Pass (Antigravity Neon)

After implementing and verifying changes — before delivering the final answer — run a final pass with Antigravity Neon (`gemini-4-neon`) to rewrite documentation/prose, rewrite `it(...)` test descriptions, and check variable and constant naming consistency.

- Read `~/.claude/skills/neon-polish/SKILL.md` and follow every step.
- Skip for read-only tasks, trivial mechanical edits with no prose, test descriptions, or new identifiers, when running as a delegated subagent, or when the user asks to skip it.

## Git
- Never commit changes unless the user explicitly asks you to commit them.
- Always use Conventional Commits format for the commit headline (e.g., `feat: ...`, `fix: ...`, `chore: ...`).

## General preferences
- If asked to do too much work at once, stop and state that clearly.
- When asked to build an interactive HTML explanation, expose it with `tailscale serve` and send me the link.

## Worktrees

- when asked to make a worktree for anything, do it inside .worktrees/<project-name>/<branch-name> and give me the
explicit cd command

## Editor Context (VS Code MCP)

- When the user refers to code without naming a file or line range (e.g., "here"/"aqui", "this file"/"esse arquivo", "this selection"/"essa seleção", "these errors"/"esses erros"), call `gateway_invoke(server="code-reference", tool="get_active_editor")` on the `homelab` MCP before asking which file they mean. Pass `workspace` when multiple VS Code windows may be open.
- Use `gateway_invoke(server="code-reference", tool="get_recent_references")` when the user compares or refers to recently visited files or selections.
