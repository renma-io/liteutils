---
status: accepted
date: 2026-12-09
---

# Migrate with a legacy adapter, not a rewrite

ADRs 0001 to 0008 replace the tool contract, the catalog source, the result
format and the page shell. Doing that in one change would leave the site
broken for weeks and invalidate all 323 existing Playwright tests at once.
Instead, the new catalog generator also reads the old `catalog.json` and lists
every slug that has no new definition as a **legacy** tool. A legacy tool
renders through the existing `ToolPageFrame` inside the new shell. A new
definition for the same slug always wins. Implementations are ported one at
a time, and the legacy path is deleted when the generator reports zero
legacy tools.

## Consequences

- For a while two tool hosts coexist. That is deliberate. Do not "simplify"
  it by deleting the legacy path early.
- The legacy files (`ToolPageFrame.ts`, `toolResult.ts`, `toolUi.ts`,
  `toolIcons.ts`, `scripts/generate-catalog.mjs`, `scripts/catalog-data/`,
  `packages/tools-catalog/src/impl/`) are frozen. Fix bugs there only if a
  port is far away.
- The flow engine (ADR 0010) gets a legacy step runner, so a recipe or stack
  can mix ported and legacy tools during the migration. Saved recipes are
  normalized on read. Each port supplies `legacyOptions`, so recipes and
  share links that name the old tool keep working after it moves.

## Completion note

**2026-12-09 (Phases 9.1-9.2).** The migration is finished. `pnpm run catalog`
reports `legacy 0`, and the legacy modules named above and the legacy step
runner are deleted. The v1 recipe and share-link decoders and `legacyOptions`
remain, because old saved work must still open. The current system is recorded
in [`../ARCHITECTURE.md`](../ARCHITECTURE.md) and
[`../ADDING_A_TOOL.md`](../ADDING_A_TOOL.md).
