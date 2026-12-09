---
status: accepted
date: 2026-12-09
---

# Recipes are typed chains of tool pages, run by one engine

Recipes today are lists of `{ toolSlug, options: Record<string, string> }`
steps, plus two special step kinds: "transform" (a mini text toolkit that
duplicates real tools) and "output file" (a delivery setting dressed as a
step). Steps hand each other `text`, and files flow implicitly as the
previous step's artifacts. Three chain runners exist with different rules:
`commands/Recipe.ts` (whole-chain mode drops files; single-step mode only
reads staged ids), `commands/Stack.ts` (passes files between steps) and the
recipe panel in `ToolPageFrame.ts`. A fourth `chain` sits unused in
`workspaceOrchestratorMachine`. Nothing checks that steps fit together, so
`image-resize → word-count` only fails at run time. Saved values are
unversioned strings, so renaming a field breaks saved recipes and share links
without any error.

We make a recipe a **typed chain**: an ordered list of tool pages (presets)
with their values and a recipe-level output setting. Every chainable
implementation declares what it takes and what it gives (a text format, or
file kinds plus one-or-many). A pure planner checks every connection before
anything runs. It inserts the obvious conversions (text to a file, a text file
to text) and decides per step whether it runs once per value ("each") or once
on all values ("all"). One engine (`packages/flow`) executes a plan for the
tool-page chain bar, the recipe page and stacks alike. Values are stored raw
with the implementation's version, and each implementation migrates its own
old values.

## Considered options

- _A node-graph canvas (DAG editor)._ Rejected. Almost every real chain is
  linear. A graph editor is hostile to phones and to keyboard users, and
  "each/all" over a list of values already covers fan-out (split a PDF, then
  convert every page) and fan-in (merge everything at the end).
- _Keep untyped steps and add better error messages._ Rejected. The editor
  could still not offer only the tools that fit, and it could not show
  intermediate results before a run.
- _Branching and conditions._ Deferred until linear recipes are proven.

## Consequences

- "Transform" and "output file" steps disappear. Transforms become ordinary
  compute presets (`case-converter`, `remove-duplicate-lines`, `sort-lines`,
  `find-replace`, `text-cleaner`). Output naming and delivery become recipe
  settings. A migration converts old recipes and old share links.
- A workspace implementation is chainable only if it ships a non-interactive
  `batch` run, as Redact PDF by search terms or Trim Audio by start and end
  times would.
- Compute steps are pure and synchronous (ADR 0002), so the editor shows live
  intermediate results for text chains while you edit.
- Built-in recipes ship from the repo, are validated by the catalog
  generator, and get public, prerendered, searchable pages at
  `/recipes/<slug>`. Visitors' own recipes stay in their browser.
- A recipe can mark step fields as **recipe options**, which it asks for on
  each run. A saved recipe then behaves like a tool of its own.
