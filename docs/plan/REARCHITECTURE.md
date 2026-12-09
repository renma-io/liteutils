# Re-architecture and catalog expansion: tech design and execution plan

**Goal.** Grow Liteutils from 144 tool pages to about 560 (every tool in
[`tool-inventory.csv`](./tool-inventory.csv)) and fix the tool UX on the way.
To get there, replace the single generic workbench with three tool kinds,
typed results, one definition per implementation, and an app shell where the
tool owns the viewport. Rebuild **Recipes** and **Stacks**, the features that
set Liteutils apart, on the same contracts: recipes become typed chains run by
one engine, and stacks become persistent background runs that start from any
tool, recipe or Desk selection (§3.1, Phase 6).

**Decisions** are recorded as ADRs in [`docs/adr/`](../adr/):

| ADR                                                               | Decision                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [0001](../adr/0001-presets-of-shared-implementations.md)          | Tool pages are presets of shared implementations                       |
| [0002](../adr/0002-three-tool-kinds.md)                           | Three kinds: compute, job, workspace; the pipeline is for jobs only    |
| [0003](../adr/0003-typed-result-blocks.md)                        | Typed result blocks; text is derived                                   |
| [0004](../adr/0004-one-definition-per-implementation.md)          | One co-located definition per implementation; the catalog is generated |
| [0005](../adr/0005-plain-names-and-data-driven-taxonomy.md)       | Plain names, data-driven categories                                    |
| [0006](../adr/0006-split-per-implementation-small-eager-index.md) | Chunk per implementation; small eager index                            |
| [0007](../adr/0007-jobs-run-in-a-worker-host.md)                  | Jobs run in a generic worker host                                      |
| [0008](../adr/0008-the-tool-owns-the-viewport.md)                 | App shell; the tool owns the viewport                                  |
| [0009](../adr/0009-strangler-migration.md)                        | Migrate through a legacy adapter, never a big-bang rewrite             |
| [0010](../adr/0010-recipes-are-typed-chains-on-one-engine.md)     | Recipes are typed chains of tool pages, run by one engine              |
| [0011](../adr/0011-stacks-are-background-runs.md)                 | Stacks are persistent background runs, not a page                      |

**Reference, read on demand:**

- [`CONTRACTS.md`](./CONTRACTS.md): types, folder layout, generator rules,
  worked examples. Read in full before Phase 1 and before your first port.
- [`UI_SPEC.md`](./UI_SPEC.md): shell, pages, hosts, controls, renderers,
  recipes and stacks UX, acceptance checks. Read before Phases 3 to 7.
- [`GLOSSARY.md`](../../GLOSSARY.md): use its terms in code, commits and copy.
- [`docs/TOOL_UX_RESEARCH.md`](../TOOL_UX_RESEARCH.md): the competitor analysis
  and the per-tool UX recommendations for the original 144.

---

## 1. How to work this plan

1. **Gate 0, before any code**: confirm with the owner that ADRs 0001-0011
   are accepted, and get answers to §9 (open questions). If an answer changes a
   decision, update the ADR status and text first.
2. Phases run in order. Inside a phase, steps run in order unless marked
   _parallel_. A phase is done only when every step's **Done when** holds.
3. One step or one implementation per commit, with conventional messages as in
   `git log` (`feat(tools): …`, `refactor(web): …`, `test: …`, `docs: …`).
4. Before every commit: `pnpm check` (typecheck, lint, unit tests). Before
   every phase sign-off, also run `pnpm build` (includes the bundle audit) and
   `pnpm e2e`, which builds and serves on :4173 itself.
5. Log progress in `docs/plan/PROGRESS.md` (create it in Phase 0). Per step:
   date, commit, what was verified (commands and results), and anything
   deferred. This is how the next agent picks up.
6. If a step's Done-when cannot be met, stop and write down why in
   `PROGRESS.md`. Do not weaken a check to make it pass.

### Rules that hold in every phase

- **Local-only stays true.** No third-party requests at runtime. Keep the CSP
  at `connect-src 'self'` (the one same-origin PDF-engine wasm allowance,
  Phase 8.2) and the offline tests green. New libraries must be bundled,
  never loaded from a CDN.
- **UI on `effect/ui/kit` first**, per `.opencode/skills/effect-ui-components/SKILL.md`.
- **XState rules** in `docs/ARCHITECTURE.md` and
  `scripts/check-xstate-patterns.mjs` still apply to every machine you touch.
- **Generated files are never hand-edited.** These are
  `packages/tools-catalog/src/generated/*`, `apps/web/public/sitemap.xml`
  and `apps/web/public/_redirects`. Change the source and run `pnpm catalog`.
- **Original copy.** Names may be generic ("Merge PDF"). Every description,
  how-to, example and FAQ is written fresh. Never paste text from another
  site.
- **Legacy code is frozen** (ADR 0009). Leave `ToolPageFrame.ts`,
  `toolResult.ts`, `toolUi.ts`, `toolIcons.ts`, `scripts/generate-catalog.mjs`,
  `scripts/catalog-data/` and `packages/tools-catalog/src/impl/` alone except
  for a blocking bug. They are deleted in Phase 9. `commands/Recipe.ts`,
  `commands/Stack.ts`, `recipeStore.ts`, `RecipePage.ts` and `StackPage.ts`
  are **not** frozen. Phase 4.4 rewrites the commands on the flow engine, and
  Phase 6 replaces the pages.

> **Status (2026-12-09, Phase 9.1).** The legacy path named in the bullet above
> no longer exists. Phase 9.1 deleted the frozen modules and the legacy step
> runner, and `pnpm run catalog` reports `legacy 0`. The rest of this plan is
> kept as the history of how the system was built; the finished system is
> described in [`../ARCHITECTURE.md`](../ARCHITECTURE.md) and
> [`../ADDING_A_TOOL.md`](../ADDING_A_TOOL.md), with the execution record in
> [`PROGRESS.md`](./PROGRESS.md).

- **Saved recipes and share links never break.** Any change to a field id,
  type or meaning bumps the implementation's `version` and adds a `migrate`
  step. Every port of a legacy tool adds `legacyOptions` (CONTRACTS §11.5).
- **New runtime dependencies** need a line in `PROGRESS.md`: name, gzip size,
  why the kit or the platform is not enough. Prefer the platform
  (`CompressionStream`, `OffscreenCanvas`, `crypto.subtle`, `Intl`).

---

## 2. Current state (verified 2026-12-05)

| Fact                                                                                                                                                           | Where                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 144 tools, 12 drawers × 12, asserted in the generator, `Catalog.test.ts` and UI copy                                                                           | `scripts/generate-catalog.mjs`, `apps/web/src/Catalog.test.ts`, `apps/web/src/App.ts` |
| Name, description, example and FAQ parsed by regex from Markdown                                                                                               | `docs/NORTHSTAR.md` §6, `parseNorthstar`                                              |
| Fields as untyped JS                                                                                                                                           | `scripts/catalog-data/*.mjs`                                                          |
| Per-slug UI hints and icons, hand-kept                                                                                                                         | `apps/web/src/toolUi.ts`, `apps/web/src/toolIcons.ts`                                 |
| One contract: `run(input) → Stream<PROGRESS \| OUTPUTS{text, outputs}>`                                                                                        | `packages/tools-catalog/src/index.ts`, `impl/core.ts`                                 |
| Text receipts parsed back into stats, tables and colors                                                                                                        | `apps/web/src/toolResult.ts`                                                          |
| One generic page for every tool (1,024 lines)                                                                                                                  | `apps/web/src/ToolPageFrame.ts`                                                       |
| Shell, home, category, tool page and palette in one file (1,027 lines)                                                                                         | `apps/web/src/App.ts`                                                                 |
| Code chunks per drawer                                                                                                                                         | `packages/tools-catalog/src/loaders.ts`                                               |
| Catalog chunk 36 KB gzip, eager; home HTML 182 KB                                                                                                              | `apps/web/dist`                                                                       |
| No workers in use; engine packages are stubs                                                                                                                   | `packages/services/src/WorkerPool.ts`, `packages/engines/*`                           |
| `MagicSniffer` and `ToolMatcher` exist; the web app never uses them                                                                                            | `packages/services/src/`, `apps/web/src/layers/WebLive.ts`                            |
| Entry chunk budget 20 KB gzip                                                                                                                                  | `scripts/audit-build.mjs`                                                             |
| E2E builds and serves on :4173; CI runs only the PWA/network/offline subset                                                                                    | `playwright.config.ts`, `.github/workflows/ci.yml`                                    |
| Kit-based field controls and block-like renderers from the first UX slice (commit `56a42e4`)                                                                   | `apps/web/src/ToolFields.ts`, `apps/web/src/ToolResultView.ts`                        |
| Recipe steps are `{ toolSlug, options: Record<string, string> }`, unversioned, plus "transform" and "output" pseudo-steps; 7 starters seeded into localStorage | `apps/web/src/recipeStore.ts`, `recipeTransforms.ts`                                  |
| Three chain runners with different rules: whole-chain recipe runs drop files, stacks pass them, the tool page runs text only; nothing checks that steps fit    | `commands/Recipe.ts`, `commands/Stack.ts`, `ToolPageFrame.ts`                         |
| A stack is page-scoped: one file at a time on the main thread, lost on navigation or reload; the ZIP re-fetches object URLs                                    | `pages/StackPage.ts`, `commands/Stack.ts`                                             |
| Recipe page is 2,829 px tall at 1440 px; the stack page re-enters tool options in raw controls                                                                 | `pages/RecipePage.ts`, `pages/StackPage.ts`                                           |
| `workspaceOrchestratorMachine` has an unused `chain`                                                                                                           | `packages/machines/src/workspaceOrchestratorMachine.ts`                               |

## 3. Target in one page

```
packages/toolkit        field builders · blocks · define* · toText · format · testing helpers
packages/tools/src/<impl>/{meta.ts,index.ts,*.test.ts}   ~260 implementations, ~560 presets
packages/domain         + categories.ts (the category list, data) + LegacyDrawerId (legacy decoding only)
packages/tools-catalog  generated/{index.json,registry.ts} + lookup/search API + getLegacyManifest (until Phase 9)
packages/flow           ports · items · planner · runFlow · StepRunner tag · recipe v2 model, normalization, share codec
packages/recipes        built-in recipes, one defineRecipe file each
packages/machines       + stackQueueMachine
apps/web
  shell/       Sidebar · ToolHeader (+ chain breadcrumb) · StatusLine (+ StackTray) · MobileDrawer
  pages/       HomePage · CategoryPage · AllToolsPage · ToolPage · Favorites · Recent · Privacy · Desk
               StacksInbox · StackDetail · RecipesLibrary · RecipeEditor · RecipeRunPage
  hosts/       ComputeHost · JobHost · WorkspaceHost · LegacyHost (wraps ToolPageFrame until Phase 9)
  flow/        StepRunner layer (compute · worker pool · main · legacy) · ChainBar · chain session
  stacks/      stackStore (IndexedDB + OPFS) · deliver (streaming ZIP, files, Desk, folder)
  blocks/      one renderer per block kind
  ui/          Button · IconButton · Badge · Card · Field wrappers (the repeated class strings, once)
  workers/     jobHost.worker.ts (pooled)
scripts/catalog/build.ts   generator (meta + recipes → generated files) + coverage
```

- **Compute**: `values → Result` runs in the view and during prerender.
- **Job**: staged files → `ToolExecutor` → worker host (or main) →
  `PROGRESS` / `OUTPUTS{result}` → `toolPipelineMachine` → JobHost.
- **Workspace**: the component is lazy-loaded into the shell; header actions
  and status come back through `$.emit`.
- **Any chain** (recipe, stack item, a tool page's "Then →"): `plan()` checks
  it, then `runFlow` → `StepRunner` → the same compute call or worker job as
  the tool page.

Inventory scale (`tool-inventory.csv`, heuristic): 563 pages, 419 new, 117
existing or renamed, 27 Liteutils-only; about 262 implementations (178
compute, 75 job, 9 workspace), of which 96 serve more than one preset.

### 3.1 Stacks and Recipes

Recipes and Stacks are the moat: competitors have hundreds of single tools,
but none lets you chain them and run the chain over a folder, locally. The
re-architecture must make them better, not just keep them working.

**Gaps in the earlier version of this plan.** Without the changes below, these
would have broken Recipes and Stacks during the migration:

1. **Saved recipes would break silently.** Steps store `options` as strings,
   keyed by legacy field ids. Porting a tool changes ids and types, so every
   saved recipe and shared link using it would run with wrong or missing
   values. Fix: versioned values, `legacyOptions` and `migrate` in `meta.ts`,
   and normalization on read (CONTRACTS §11.5).
2. **No contract for what flows between kinds.** The old runners pass
   `{ text, options: { text, … } }` to everything. Compute tools take a typed
   primary field, and jobs take files. Nothing declared what a tool takes or
   gives, so chains could not be checked or adapted. Fix: ports (`io`) derived
   into the index, and the planner (§11.1-§11.3).
3. **One run per tool page, and one worker slot.** ADR 0007 planned one
   worker slot, and stacks lived in a page component. Batch would have stayed
   one-file-at-a-time and been lost on navigation. Fix: a worker pool and a
   global stack queue with persistence (ADR 0011, §11.7).

**The new model, and what is different:**

| Today                                           | New                                                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Recipes are built in a form on `/recipes`       | Recorded by doing: **Then →** under every result chains to a fitting tool; **Save as recipe** keeps the chain          |
| Steps are untyped; failures show at run time    | Typed ports; the planner checks every connection while you edit and offers one-click bridging tools                    |
| "Transform" and "output" pseudo-steps           | Real tools as steps; naming and delivery are recipe settings                                                           |
| A recipe is a list you run                      | A recipe is a tool: its own page, dropzone, "ask on run" options, favorites and search; built-ins are public SEO pages |
| Three chain runners                             | One engine (`runFlow`) for the tool page, recipes and stacks                                                           |
| Text-only, single-input chains                  | Each/all per step: split → convert each → merge works                                                                  |
| Stacks are a page with a tool dropdown          | A stack is a mode of any tool or recipe: drop many files, pick Desk files, or choose a folder                          |
| One file at a time, main thread, lost on reload | Worker pool, OPFS-backed, survives navigation and reload, per-item retry, tray on every page                           |
| Receipt list                                    | Inbox and detail with before/after totals, filters, previews, streaming ZIP that keeps folders                         |

The earlier ADRs hold: compute steps are pure, so editor previews are live
(ADR 0002); typed blocks give each step a real preview, and `primaryText` is
what flows on (ADR 0003); the generated index carries `io`, so the planner
never loads tool code (ADR 0004, 0006); jobs run in the worker pool (ADR 0007);
and the legacy adapter is also a step runner, so old and new tools chain
together throughout the migration (ADR 0009).

---

## 4. Phases

### Phase 0: Baseline and spikes

0.1 Check `git status`. If the tree has uncommitted changes, **stop and ask
the owner** to commit or stash them. Do not discard anyone's work.
**Done when:** the tree is clean and `pnpm check` passes.

0.2 Create `docs/plan/PROGRESS.md`. Record the baseline: `pnpm build` audit
output (entry gzip, largest chunk, HTML count), the gzip size of the eager
catalog chunk, the home `index.html` size, `pnpm e2e` pass count and duration,
and Lighthouse scores from `lighthouse/*.json`.
**Done when:** every number is in `PROGRESS.md` with the command that
produced it.

0.3 Spike the generator: create `scripts/catalog/spike.ts` that imports one
`.ts` file from a new workspace package (`@liteutils/toolkit` placeholder)
and prints a value, run with plain `node`.
**Done when:** it prints under Node from `mise.toml`/`engines` without a
loader. If type stripping cannot load workspace `.ts`, record the error and
switch the generator to run through `vite-node` (add it as a dev dependency).
Delete the spike afterwards.

0.4 Spike the worker host: a module worker at
`apps/web/src/workers/jobHost.worker.ts`, created with
`new Worker(new URL(...), { type: "module" })`, that dynamically imports a
module by id from a static map and posts back a `Blob`.
**Done when:** it works under `vite dev` and under the production build with
the CSP active (check with `pnpm --filter @liteutils/web build &&
pnpm --filter @liteutils/web exec vite preview`). Record the result. Delete the
spike or keep it behind a dev-only route.

0.5 Spike stack storage: from a dev-only page, write 50 files of 4 MB to OPFS
`stacks/spike/`, once from the main thread with `createWritable` (as
`deskStore.ts` does) and once from a worker with `createSyncAccessHandle`.
Read them back, then delete the folder.
**Done when:** `PROGRESS.md` records the time for each path in Chromium and
Firefox (Playwright), plus Safari if one is available (otherwise mark it
unknown), and which path `stackStore` will use. Delete the spike.

### Phase 1: `@liteutils/toolkit`

1.1 Create `packages/toolkit` (package.json, tsconfig extending
`tsconfig.base.json`, `src/index.ts`) with `fields.ts`, `blocks.ts`,
`define.ts`, `format.ts`, `toText.ts` and `testing.ts`, exactly as in
CONTRACTS §3-§6. Move the format helpers from
`packages/tools-catalog/src/impl/core.ts` by copying (legacy code is frozen).
**Done when:** `pnpm typecheck` passes with the package in the workspace.

1.2 Unit tests in `packages/toolkit/test/`:

- every field type's decoding, including issues for empty, NaN, out of range,
  unknown choice and bad color
- `ValuesOf` inference (`expectTypeOf`)
- `toText` for every block kind
- `B.*` constructors
- `testing.ts`: `runPresetDefaults(def)` (decode each preset's defaults with
  locked values applied, call `compute`, return results; fail on an error
  notice) and `computeWith(def, partialValues)`

**Done when:** `pnpm --filter @liteutils/toolkit test` passes with at least
one test per field type and per block kind.

1.3 Boundary check: add `scripts/check-toolkit-boundaries.mjs`. It fails if
anything under `packages/toolkit/src` imports `effect/ui` or names
`document`/`window`, or if any `packages/tools/src/*/meta.ts` imports anything
other than `@liteutils/toolkit`, `@liteutils/domain` or relative `./*.ts`
files. Add it to `pnpm lint`.
**Done when:** `pnpm lint` runs it and passes, and a deliberate violation
makes it fail (try it, then revert).

### Phase 2: Generated catalog (single source of truth)

2.1 Rewrite `packages/domain/src/categories.ts` with the categories from ADR
0005, each with id, name, tagline, description, accent, icon, order and
`legacyIds` (old drawer ids that redirect here), plus `CATEGORY_IDS` /
`CategoryId` for the new ids. Rename the old twelve ids to
`LEGACY_DRAWER_IDS` / `LegacyDrawerId`, and use them **only** to decode the
legacy `catalog.json` (its `ToolManifest` schema switches to
`LegacyDrawerId`). Replace `LEGACY_CATEGORY_MAP` with a map from legacy
drawer id to new category id. Keep the current drawer accents and taglines
where they map. Use the owner's answer from §9 if it differs. Categories live
in `domain`, not `tools-catalog`, to avoid a package cycle (CONTRACTS §5).
**Done when:** the file exports a typed, ordered array; every old drawer id
appears in exactly one `legacyIds`; and `pnpm typecheck` passes. Code still
referring to drawer ids gets the legacy type or a mapping call.

2.2 Create `packages/tools` (exports per CONTRACTS §1) with **one** real
implementation to prove the path: `compound-interest` from CONTRACTS §8,
including its test.
**Done when:** `pnpm --filter @liteutils/tools test` passes.

2.3 Write `scripts/catalog/build.ts` and `scripts/catalog/legacy-names.ts`
per CONTRACTS §7. Wire `"catalog": "node scripts/catalog/build.ts"` and
`"catalog:check"` in the root `package.json`. `legacy-names.ts` maps each old
slug to its plain name (ADR 0005), using the `name` column of
`tool-inventory.csv` where `liteutils_slug` matches.
**Done when:** `pnpm catalog` writes the generated files, prints
`pages 144 · implementations 1 · legacy 143`, and running it twice produces
no diff.

2.4 Re-point `@liteutils/tools-catalog` at the generated index: keep the
public names that `apps/web` uses (`getTool`, `toolsByCategory`,
`searchTools`, `relatedTools`, `toolHref`, `categoryHref`, `CATEGORIES`,
`ALL_TOOL_SLUGS` and so on), now returning `IndexEntry`-backed data plus
`kind` and `impl`. Legacy tools still load through the old `loaders.ts`, and
`LegacyHost` gets the full old `ToolManifest` (fields, input mode, sample)
from a new `getLegacyManifest(slug)` that reads the old `catalog.json`. New
implementations load through `generated/registry.ts`. Change `CategoryParam`
in `apps/web/src/routes.ts` to the generated `CategoryId` list. Point
`scripts/generate-static.mjs` (sitemap) at the generated index, or fold it
into the new generator.
**Done when:** `pnpm check`, `pnpm build` and the full `pnpm e2e` pass, with
category URLs updated in the e2e specs that hard-code old drawer ids, and old
category URLs answered by `_redirects` with 301s.

2.5 Replace the count assertions in `Catalog.test.ts` with property
invariants: unique slugs; every entry's category exists; every non-legacy
entry's `impl` is in the registry; every registry entry loads and has a
default export of the declared kind; no placeholder copy. Remove "144" from UI
copy; show the live count from the index.
**Done when:** `grep -rn "144" apps/web/src packages --include=*.ts` finds no
count assertions or copy, and the tests pass.

2.6 CI: add `pnpm catalog:check` before typecheck in `.github/workflows/ci.yml`.
**Done when:** the workflow file has the step, and running it locally after a
manual edit to `generated/index.json` fails.

### Phase 3: Shell, pages and search (_parallel with Phase 4 after 3.2_)

3.1 Create `apps/web/src/ui/` primitives (Button variants, IconButton, Badge,
Card, PageHeader, EmptyState) that hold the class strings now repeated across
`App.ts` and `ToolPageFrame.ts`.
**Done when:** new code imports them, and no class string longer than 80
characters appears more than twice in files you touch.

3.2 Split `App.ts`: `shell/Sidebar.ts`, `shell/ToolHeader.ts`,
`shell/StatusLine.ts`, `shell/MobileNav.ts`, `pages/HomePage.ts`,
`pages/CategoryPage.ts`, `pages/ToolPage.ts`, `pages/AllToolsPage.ts`,
`pages/PrivacyPage.ts`, `search/` (palette and ranking). `App.ts` keeps
routing, the model and the layout composition. Build the shell per UI_SPEC §1.
`ToolPage` renders ToolHeader, then a host chosen by `kind` (only
`LegacyHost`, which mounts `ToolPageFrame`, at this point), then the status
line, then the below-the-fold content.
**Done when:** UI_SPEC §6 checks pass for legacy tool pages (implement
`e2e/shell.spec.ts`), and the existing e2e still passes after updating
selectors that moved. Save 1440 px and 390 px screenshots of home, a category
page and three tool pages to `docs/plan/screens/phase-3/`.

3.3 Favorites, Recent, `/favorites`, `/recent` and `/privacy`, per UI_SPEC §2.
Add the routes to `routes.ts` and the prerender list.
**Done when:** starring a tool shows it in the sidebar and on `/favorites`
after a reload, and the e2e covers both.

3.4 Search ranking and synonyms per UI_SPEC §2, as a pure module with unit
tests: exact beats prefix beats keyword, typo tolerance, and synonym
expansion.
**Done when:** the tests pass and a benchmark test shows a query over 700
synthetic entries under 5 ms.

3.5 Home page per UI_SPEC §2, including universal drop: wire `MagicSniffer` +
`ToolMatcher` (match on `IndexEntry.accepts`, falling back to MIME patterns
for legacy tools) and stage the dropped file into the chosen tool through
`StageFiles`.
**Done when:** an e2e test drops a PDF on the home page, sees Merge PDF among
the suggestions, opens it, and finds the file staged; and home HTML is ≤ 120 KB.

### Phase 4: Compute host and the compute ports

4.1 Block renderers in `apps/web/src/blocks/`, one file per block kind per
UI_SPEC §3, evolved from `ToolResultView.ts` (copy what you reuse, legacy is
frozen). The chart is hand-rolled SVG with a hidden data table.
**Done when:** a dev-only route `/dev/blocks` (excluded from prerender and
the sitemap) shows every block kind, and an e2e test checks that it renders
with no console errors.

4.2 Field controls for the new `FieldSpec` (UI_SPEC §3 table), built from
`ToolFields.ts` plus the kit (`DateField`, `SortableList`, `Select`,
`ToggleGroup`, `Slider`, `Switch`, `NumberField`).
**Done when:** `/dev/fields` shows every field type, including issue states,
and keyboard-only operation works (e2e).

4.3 `ComputeHost` with the `form`, `split-text` and `hero` layouts:
synchronous compute on every change, inline issues with a stale last result,
server rendering of the result from defaults (skipped when `nondeterministic`),
URL state for safe field types, the Copy / actions / Save to Desk row, and
locked fields hidden.
**Done when:** `/tools/compound-interest` is prerendered with the metric
already in the HTML (check `dist/tools/compound-interest/index.html` contains
the balance text); changing a field updates the result with no network
activity and no pipeline actor (assert in a unit or e2e test); and UI_SPEC §6
passes for it.

4.4 Flow core, **before any port**, so recipes and stacks keep working while
tools move (CONTRACTS §11):

- In the generator: derive `io` for every index entry, including legacy ones
  from their old manifest, and validate `produces` on jobs.
- In `packages/flow`: `Item`, `plan`, `runFlow`, the `StepRunner` tag, the
  recipe v2 model, `normalizeRecipe` (all seven rules), the share codec (`r2.`
  plus the v1 decoders), and `legacyTransforms.ts`.
- In `apps/web/src/flow/`: the `StepRunner` layer with the compute and legacy
  runners, plus a frozen copy of `applyTransform` for not-yet-mapped
  transform steps.
- Rewrite `commands/Recipe.ts` and `commands/Stack.ts` as thin adapters that
  normalize, plan and call `runFlow`. Keep their command names and result
  schemas, so `RecipePage.ts`, `StackPage.ts` and the recipe panel in
  `ToolPageFrame.ts` work unchanged. Switch `recipeStore.ts` to the v2 key with
  a v1 read path.

**Done when:**

- the existing `e2e/recipes.spec.ts` and `e2e/stacks.spec.ts` pass unchanged
- planner unit tests cover every port pair in the §11.3 rules, including
  mode selection, `too-few` and fixes
- a property test plans random 1-5 step chains over the real index without
  throwing
- normalization fixtures: every v1 starter, a v1 `gz.` link, a v1 plain
  base64 link, a transform step and an output step normalize with no issues
  and give the same text output as the v1 runner; an unknown slug gives
  `unknown-tool`
- normalizing twice equals normalizing once

List the fixtures in `PROGRESS.md`.

4.5 Port the five text tools that replace recipe transforms first
(`case-converter`, `remove-duplicate-lines`, `sort-lines`, `find-replace`,
`text-cleaner`, or the nearest inventory presets). Then the v1 transform
steps map to real presets.
**Done when:** the transform fixtures from 4.4 normalize to presets with no
`applyTransform` fallback, and give the same output.

4.6 Port every legacy tool whose inventory row has `status` in
(`exists`, `exists-renamed`, `liteutils-only`) and `proposed_kind = compute`.
Group by `proposed_impl` and port one implementation per commit, following §5
(Definition of Done) and §6 (porting checklist). Port the highest-traffic
first: the `featured` ones, then by category order. Each port adds
`legacyOptions` and a normalization fixture for its old slug.
**Done when:** `pnpm catalog` reports zero legacy entries of compute kind,
`e2e/tools.spec.ts` has been replaced by `e2e/compute.spec.ts` (§7), and the
v1 starter fixtures still give the same output.

### Phase 5: Job host and workers

5.1 Worker host (`apps/web/src/workers/jobHost.worker.ts`) plus executor
routing in `apps/web/src/layers/WebLive.ts`. Kind `job` with `runsIn:
"worker"` posts `{ implId, files, values, presetSlug }`. The worker
imports through `generated/registry.ts`, runs, and streams `progress` and the
final `Result`. Cancel terminates or aborts the run. Kind `job` with
`runsIn: "main"` runs on the main thread with the same events. Extend the
pipeline's `OUTPUTS` event with `result: Result` and keep `text: toText(result)`
for History. Run the host as a **pool**: up to
`max(1, min(4, hardwareConcurrency − 1))` slots, each a `workerSlotMachine`
(lazy start, evict after 60 s idle, crash isolation). One slot is reserved
for the tool page, and the stack queue (Phase 6) uses the rest. With a single
slot they share it, and a tool-page run goes before the next stack item.
**Done when:** unit tests cover progress, success, failure, cancel, a worker
crash (only that slot restarts) and slot reuse; and an e2e test merges two
sample PDFs with
`performance.getEntriesByType("longtask")` totalling < 200 ms on the main
thread during the run.

5.2 `JobHost` per UI_SPEC §4: empty dropzone with sample and Desk, file cards
with `inspect` facts, reorder, options panel or bottom sheet, header primary
action, progress with cancel, result blocks, Download all (ZIP via `fflate`,
already a dependency), Save to Desk, Start over, and live re-runs for `live`
jobs.
**Done when:** UI_SPEC §6 passes for a job page, and e2e covers empty →
sample → run → download → start over, cancel, and a failure with Retry.

5.3 Job step runner: the `StepRunner` layer routes job steps to the pool (or
the main thread for `runsIn: "main"`), applies the `text-to-file` and
`file-to-text` adapters, and turns the `Result` into items (CONTRACTS §11.2).
The JobHost's own run also goes through `runFlow`, as a one-step flow.
**Done when:** `e2e/stacks.spec.ts` and `e2e/recipes.spec.ts` pass with a
ported job (`image-resize`) and a legacy job in the same recipe, and a flow
test covers split → each → merge with a fake runner.

5.4 Port every legacy job tool (same rule as 4.6 with `proposed_kind = job`),
including `legacyOptions`.
**Done when:** zero legacy entries of job kind, and `e2e/file-tools.spec.ts`
is replaced by `e2e/jobs.spec.ts` (§7).

### Phase 6: Recipes and Stacks

Read UI*SPEC §7-§8 and CONTRACTS §11 first. 6.1-6.4 (stacks) and 6.5-6.8
(recipes) are \_parallel* tracks once 6.1 is done.

6.1 Stack store and queue: `apps/web/src/stacks/stackStore.ts` (IndexedDB
plus OPFS, using the path chosen in spike 0.5, with the lifecycle rules) and
`stackQueueMachine` in `packages/machines` (scheduling, the concurrency cap,
the memory guard, and the commands in CONTRACTS §11.7). Host the actor once in
`entry-client.ts`. Running items found on start become `interrupted`.
**Done when:** unit tests with a fake `StepRunner` and a fake clock cover FIFO
across stacks, the cap, the memory guard, pause/resume, cancel, retry, a
blocked fan-in with both choices, interrupt on restart, and retention cleanup;
and `pnpm lint` (including the XState checks) passes.

6.2 Tray, `/stacks` inbox and `/stacks/:id` detail per UI_SPEC §8.1 and §8.3,
with the routes added to `routes.ts`. They are client-only pages, so
prerender only their shells.
**Done when:** the UI_SPEC §8.4 checks on navigation, reload, interruption,
retry and long tasks pass in `e2e/stacks.spec.ts`.

6.3 Stack entry points per UI_SPEC §8.2: one-file jobs with several files,
"Run on many files…", Desk multi-select, home universal drop with several
files, and folder pick with relative paths.
**Done when:** each entry point has an e2e test (folder pick may use
`setInputFiles` with `webkitRelativePath`-bearing files, or a unit test of the
path handling if Playwright cannot set it).

6.4 Delivery per CONTRACTS §11.7: streaming ZIP that keeps folders, separate
files, Save to Desk, and folder (Chromium, with the ZIP as fallback). Use
naming templates and collision suffixes.
**Done when:** a unit test zips 200 small synthetic outputs in 3 folders, and
the archive lists the expected paths; an e2e test downloads a stack ZIP and
checks its entries.

6.5 Chain bar and chain session per UI_SPEC §7.1, on the compute, job and
legacy hosts (legacy: suggestions from `io`, staging through `StageFiles` or
the text field). Add the breadcrumb in the tool header and Save as recipe.
**Done when:** the JSON Formatter → JSON to CSV → Save as recipe check in
UI_SPEC §8.4 passes, and the session survives a reload but not a new tab.

6.6 Recipe editor per UI_SPEC §7.2: step cards with the shared field
controls, the planner verdict on every connection with fixes, live compute
previews, "Run to here", mode chips, ask-on-run, reorder, output settings,
Share (text values left out by default), Save.
**Done when:** the editor checks in UI_SPEC §8.4 pass (incompatible step and
fix, v1 recipe opens clean, share round-trip), and a keyboard-only test builds
a 2-step recipe.

6.7 Recipe run page and library per UI_SPEC §7.3-§7.4. Recipes appear in ⌘K
search, and tool pages list "Recipes using this tool".
**Done when:** a saved recipe runs from `/recipes/mine/:id` on one input
(result inline) and on several (a stack), and search finds it by name.

6.8 Built-in recipes: create `packages/recipes` and `defineRecipe`, add
generator validation and index entries (CONTRACTS §11.6), and prerender
`/recipes/<slug>` pages with copy. Replace the seven v1 starters with
built-ins of the same intent, and add about five more chosen from the
inventory's most chainable pairs (for example web-ready images, scanned PDF to
searchable text, CSV clean-up to JSON, podcast clean-up, social image set).
Stop seeding starters into `localStorage`.
**Done when:** `pnpm catalog` validates them (a fixture with a broken
built-in fails the build), `pages.spec.ts` covers recipe pages, and they are
in the sitemap.

6.9 Remove the old pages: delete `pages/RecipePage.ts`, `pages/StackPage.ts`
and their messages, and replace the old e2e specs with the new
`recipes.spec.ts` and `stacks.spec.ts`. Delete `recipeTransforms.ts` and the
`applyTransform` copy once every transform maps to a preset (4.5). Retire
`chain` in `workspaceOrchestratorMachine` (the chain session replaces it).
**Done when:** `pnpm check`, `pnpm build` and the full `pnpm e2e` pass, and
`grep -rn "RecipePage\|StackPage\|applyTransform" apps packages` finds
nothing.

### Phase 7: Workspace host and studios

7.1 `WorkspaceHost` per CONTRACTS §6 and UI_SPEC §5, with a minimal reference
workspace (`pdf-organizer`: page thumbnail grid with drag reorder and delete,
header action **Export**).
**Done when:** the reference passes UI_SPEC §6 and an e2e reorder-and-export
test.

7.2 Build the workspace implementations in the inventory, in descending
preset count. Current heuristic list: the `proposed_kind = workspace` rows.
Expect `photo-editor`, `pdf-studio`/`pdf-editor` (sign, redact, annotate,
crop, reorder as presets), `screenshot-studio`, the recorders, `meme-generator`
and `video-trim`/`audio-trimmer`. Re-check each one's kind before starting
(§8). Add a `batch` run wherever the workspace's job can be described by
fields alone (redact by search terms, trim by times, crop by a fixed box), so
it can be a recipe step and stacked.
**Done when:** each covers every preset the inventory assigns to it, with e2e
per workspace, and each `batch` has a flow test.

### Phase 8: Catalog expansion (the ~420 new pages)

8.1 Add `scripts/catalog/coverage.ts` (`pnpm catalog:coverage`). It reads
`tool-inventory.csv` and the generated index and prints, per category: pages
in the inventory, pages live, and the missing slugs grouped by
`proposed_impl`, sorted by preset count descending.
**Done when:** it runs and its totals match the CSV.

8.2 Work in batches of about 10 implementations per branch, taking the top of
the coverage output. Within a batch, finish one implementation (all its
presets) before the next. Each implementation meets §5. Before starting one,
re-check its `proposed_kind` and `proposed_impl` (§8).
**Done when (per batch):** coverage shows the batch's slugs as live,
`pnpm check`, `pnpm build` and the kind e2e suites pass, and `PROGRESS.md`
lists the batch.

8.3 After every 100 new pages, re-run the bundle audit and the UI_SPEC §6
checks, and record the numbers against the budgets in §7. Add a built-in
recipe whenever a batch completes a useful chain.
**Done when:** all budgets hold, or the regression is fixed before the next
batch.

### Phase 9: Remove the legacy path

9.1 With `pnpm catalog` reporting `legacy 0`, delete `ToolPageFrame.ts`,
`LegacyHost`, `toolResult.ts` (+ test), `toolUi.ts`, `toolIcons.ts`,
`ToolResultView.ts` (if fully replaced), `scripts/generate-catalog.mjs`,
`scripts/catalog-data/`, `packages/tools-catalog/src/impl/`,
`packages/tools-catalog/src/loaders.ts`, the old `catalog.json`, the legacy
branch of the generator, the legacy `StepRunner` route and `unknown` port
handling, and the catalog section of `docs/NORTHSTAR.md` (replace it with a
pointer to `packages/tools`). **Keep** the v1 recipe decoders and
`legacyOptions`: old share links and saved recipes must keep opening. Decide
with the owner whether the stub engine packages (`packages/engines/*`) are
removed.
**Done when:** `pnpm check`, `pnpm build` and the full `pnpm e2e` pass, and
none of the deleted module names appear under `apps/` or `packages/`.

9.2 Rewrite `docs/ADDING_A_TOOL.md` (new implementation vs new preset vs
built-in recipe, with the §5 checklist) and update `docs/ARCHITECTURE.md`
(kinds, hosts, worker pool, flow engine, stack queue, generator). Update
`docs/NORTHSTAR.md` §B-§C (Recipes and Stacks) to the new model. Mark ADRs
0001-0011 `accepted`.
**Done when:** a fresh agent following only `ADDING_A_TOOL.md` can add a
preset. Test it by adding one and listing the steps it took in `PROGRESS.md`.

---

## 5. Definition of Done: one implementation

- [ ] Folder `packages/tools/src/<impl>/` with `meta.ts`, `index.ts` and a
      test, per CONTRACTS §2.
- [ ] Every inventory slug assigned to this implementation is a preset. Its
      `name` is plain (the inventory `name` column is a starting point). Its
      copy is original: a description of 20-120 chars, at least 3 keywords,
      at least 1 FAQ, and how-to steps for job and workspace kinds.
- [ ] A slug that existed before keeps its slug. A renamed legacy page
      (`status = exists-renamed`) keeps the old slug as the preset slug or
      lists it in `legacySlugs`.
- [ ] The first block is the answer. No echoed inputs. Expected bad input
      returns a `notice`, never a throw.
- [ ] Locked values hide fields that make no sense on a narrow preset.
- [ ] Tests: `runPresetDefaults` passes for every preset, plus at least 2
      known-value cases, one edge case (empty, zero or huge input) and, for
      jobs whose libraries run in Node (pdf-lib, fflate, text), a `run` test
      in Vitest.
- [ ] `pnpm catalog` runs clean (no validation errors, no diff on a second
      run).
- [ ] The implementation chunk is ≤ 60 KB gzip, excluding shared vendor chunks
      (check the build output).
- [ ] The page passes UI_SPEC §6 (the kind e2e suite covers it through the
      first preset).
- [ ] Chainable unless there is a reason (`chain: false`, with the reason in
      a comment). A job declares `produces`, and a compute tool with a primary
      field declares `output` when it is not plain text. The generated `io`
      looks right in `index.json`, and the chain bar on its page suggests
      sensible next tools.
- [ ] A port of a legacy tool has `legacyOptions` and a normalization fixture.
      Any later change to field ids, types or meaning bumps `version` and adds
      `migrate`, with a test.
- [ ] `PROGRESS.md` lists the implementation, its presets and anything
      deferred.

## 6. Porting checklist: legacy tool to new implementation

1. Find the old pieces: `NORTHSTAR.md` entry (copy), `scripts/catalog-data/<drawer>.mjs`
   (fields), `packages/tools-catalog/src/impl/<drawer>.ts` (logic),
   `toolUi.ts` (intended outputs), and the tool's row in
   `docs/TOOL_UX_RESEARCH.md` §6 (**Recommended** column: the target UX).
2. Re-express the fields with `F.*`. Strings become typed values; booleans
   become `toggle`; selects with 2-4 options get segmented controls
   automatically.
3. Move the logic into `compute`/`run`. Keep the math, replace string
   building with blocks. Where the old tool joined lines into a receipt, build
   `metric` / `stats` / `table` instead.
4. Keep the slug. Replace the brand name with the plain name (ADR 0005).
   Rewrite the description if it was brand-flavoured.
5. Check the old example from `NORTHSTAR.md` as a known-value test.
6. Write `legacyOptions`: map each old string option (ids from
   `scripts/catalog-data/<drawer>.mjs`) to the new typed value. Add a
   normalization fixture: a v1 recipe step with the old tool's default
   options, plus one non-default option, normalizes to the expected values.
7. Run `pnpm catalog`. The slug moves from legacy to the new kind
   automatically, because a new definition always wins.

## 7. Testing, CI and budgets

- **Unit (Vitest)**: toolkit, search ranking, every implementation (§5),
  generator validation (a fixture with one bad meta per rule), worker host
  events, and `packages/flow`: the planner table, a property test over random
  chains, normalization fixtures, the share codec, and `runFlow` with a fake
  runner (each/all, isolation, fan-in, cancel). Also `stackQueueMachine` with
  a fake clock, and `stackStore` with `fake-indexeddb` plus an in-memory OPFS
  stub.
- **E2E (Playwright)**, organised by kind, not by tool:
  - `compute.spec.ts`: for each compute implementation, open its first preset
    and assert the first block is visible without interaction, then change one
    field and assert the result changes.
  - `jobs.spec.ts`: for each job implementation with a `sample`: sample →
    primary action → a result block with a download.
  - `workspaces.spec.ts`: one scripted flow per workspace.
  - `shell.spec.ts`: UI_SPEC §6.
  - `pages.spec.ts`: no browser needed. Read every
    `dist/tools/*/index.html` and `dist/recipes/*/index.html`, and assert the
    H1 equals the index name, the canonical URL is right, and the description
    meta exists.
  - `stacks.spec.ts` and `recipes.spec.ts`: rewritten in Phase 6 to the
    UI_SPEC §8.4 checks. Until then the old ones must keep passing.
  - Keep the `pwa`, `workspace`, `desk` and `offline` specs.
- Per-implementation e2e grows to about 260 tests. Add Playwright sharding in
  CI (`--shard=i/4`) and set `workers` from `CI` so it stays under 20 minutes.
- **CI** (`.github/workflows/ci.yml`): format, `catalog:check`, typecheck,
  lint (including boundary checks), unit tests, build + audit, then the
  sharded e2e (all suites, not just PWA).
- **Budgets**, enforced in `scripts/audit-build.mjs`:

| Budget                                                | Limit                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Entry chunk                                           | ≤ 20 KB gzip (existing)                                    |
| Search index (eager)                                  | ≤ 45 KB gzip at 700 entries                                |
| Home `index.html`                                     | ≤ 120 KB                                                   |
| Any tool `index.html`                                 | ≤ 60 KB                                                    |
| Implementation chunk (excluding shared vendor chunks) | ≤ 60 KB gzip                                               |
| Compute: first block on a prerendered page            | present in the HTML (unless nondeterministic)              |
| Flow engine + tray (eager on every page)              | ≤ 8 KB gzip; the editor, stack pages and ZIP code are lazy |
| Main-thread long tasks during a 20-image stack        | < 200 ms total (e2e)                                       |

## 8. Using `tool-inventory.csv`

Regenerate it with `python3 -I scripts/research/build-tool-inventory.py`
(needs the mirrors from `scripts/mirror-research-sites.sh`). Columns:

| Column           | Meaning                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------ |
| `slug`           | The page slug to ship. Keep it unless it collides.                                         |
| `name`           | A generic name from the competitor registries. Use it as the plain name or improve it.     |
| `category`       | Proposed primary category (ADR 0005 ids).                                                  |
| `also_in`        | Extra categories.                                                                          |
| `sources`        | `bb` Backbencher, `jk` Jellykit, `liteutils` our own.                                      |
| `proposed_kind`  | **Heuristic.** compute / job / workspace.                                                  |
| `proposed_impl`  | **Heuristic.** Implementation id; entries sharing it become presets of one implementation. |
| `jk_preset`      | Jellykit's preset options, a hint for what the preset locks.                               |
| `accepts`        | File kinds the page takes (for jobs and universal drop).                                   |
| `multiple_files` | `yes` if the page takes several files.                                                     |
| `liteutils_slug` | The existing Liteutils slug for this page, if any.                                         |
| `status`         | `exists`, `exists-renamed` (we have it under another slug), `new`, `liteutils-only`.       |

The heuristics are wrong sometimes. Before building an implementation, decide
its kind with this rule: pure function of inputs → compute; files in, files
out without continuous interaction → job; the visitor manipulates the
content directly (drag, draw, place, crop by hand) → workspace. Merge two
proposed implementations when their fields are mostly the same. Split one
when its presets need different fields. Record the change in `PROGRESS.md`;
you don't need to edit the CSV.

The **name** column is the only text taken from the competitor registries. No
descriptions were collected. Write your own copy (§1 rules).

## 9. Open questions for the owner (Gate 0)

Each has a default. Proceed with it if the owner agrees or says "default".

1. **Tool names**: plain names everywhere (ADR 0005)? _Default: yes; no brand
   names._
2. **Categories**: the 14 in ADR 0005 (images, pdf, media, developer, data,
   text, design, utilities, business, social, security, files, kitchen,
   health)? _Default: yes._
3. **Category URLs**: keep `/category/<id>`? _Default: yes._
4. **Scope of the 563**: ship every inventory row, or skip some (for example
   the ~16 one-size-per-platform social image pages)? _Default: ship all; they
   are cheap presets._
5. **Languages**: English only for now? _Default: yes. Keep all copy in
   `meta.ts` so translation can be added later._
6. **Stub engine packages** (`packages/engines/*`): delete in Phase 9?
   _Default: yes, if nothing imports them._
7. **Design**: keep the current visual tokens (Tailwind design system from
   `b759f3a`) and change only layout and components? _Default: yes._
8. **Stack retention**: keep stack outputs on the device for 7 days, and
   delete inputs as soon as every item settles? _Default: yes. The privacy
   page says so._
9. **Built-in recipes as public pages** (`/recipes/<slug>`, in the sitemap)?
   _Default: yes, starting with about 12._
10. **Recipe URLs for visitors' own recipes**: `/recipes/mine/<id>` (works
    only on the visitor's own device) plus `#recipe=` share links? _Default:
    yes. There is no account and no server._

## 10. Risks

| Risk                                                    | Mitigation                                                                                                                                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node type stripping cannot load workspace `.ts`         | Spike 0.3; fall back to `vite-node`                                                                                                                                                     |
| pdf.js inside the job worker (it wants its own worker)  | Render PDF thumbnails on the main thread in `inspect` / the host; use pdf.js in the job worker only with `disableWorker`, or mark that job `runsIn: "main"`                             |
| Media tools need `HTMLVideoElement` / `MediaRecorder`   | `runsIn: "main"`, chunked with progress and cancel checks                                                                                                                               |
| SSR of compute results leaks randomness or a stale date | `nondeterministic` flag; e2e asserts that the password and UUID pages have no generated value in their HTML                                                                             |
| Prerender time with ~560 pages                          | Measure in 8.3; the effect/ui prerender budget is per page (250 ms); parallelism is bounded already                                                                                     |
| E2E duration                                            | Per-implementation tests (not per preset), sharding, a static HTML check for all pages                                                                                                  |
| Two hosts coexisting confuses contributors              | ADR 0009; `LegacyHost` and frozen files are named in §1 rules; Phase 9 removes them                                                                                                     |
| Chart rendering accessibility                           | Hidden data table, focusable points, `+`/`−` markers in diffs, never color alone                                                                                                        |
| A port silently changes what a saved recipe does        | `legacyOptions` plus a fixture per port (§6), and the v1 starter fixtures re-run in every phase                                                                                         |
| OPFS quota or eviction during a large stack             | `storage.estimate()` before creating; offer an in-memory stack; call `navigator.storage.persist()` when the first stack is created; a failed write marks the item failed, not the stack |
| Safari OPFS write support differs                       | Spike 0.5 picks the write path; fall back to IndexedDB Blobs for stack files if neither OPFS path works                                                                                 |
| Memory blow-up on fan-in (merging 200 outputs)          | Fan-in steps read their items from OPFS lazily; the memory guard applies to fan-in inputs too; the job declares `accepts.max`                                                           |
| Worker pool contention between the tool page and stacks | One slot reserved for the tool page; with a one-slot pool, a tool-page run goes before the next stack item                                                                              |
| Chain suggestions are noisy at 560 tools                | Rank by co-occurrence in built-in recipes, then `featured`; cap at 3 chips plus More                                                                                                    |
