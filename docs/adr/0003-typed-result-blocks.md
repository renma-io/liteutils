---
status: accepted
date: 2026-12-09
---

# Tools return typed result blocks; text is derived

Tools return `{ text, files }`, and `apps/web/src/toolResult.ts` recovers
metrics, stats, tables, diffs and colors from the text with regular
expressions. It already fails in production: Color Pick shows stats labelled
`-color`, `-color-rgb` and `-color-hsl` with trailing semicolons, parsed from
its own CSS custom-property lines. Every new receipt format adds parser edge
cases, and charts cannot be recovered from text at all. We make the result a
list of typed **blocks** (metric, stats, table, chart, code, text, diff, json,
swatches, list, svg, html, file, notice) that the tool builds explicitly. Plain
text for Copy, Recipes and the Desk is generated from the blocks (`toText`), or
taken from the result's explicit `primaryText`.

## Consequences

- `toolResult.ts` and its heuristics are deleted once no legacy tools remain.
- Blocks are plain structured-cloneable data, so a worker can return them.
- The renderers in `ToolResultView.ts` are kept, but consume blocks instead of
  parsed text.
