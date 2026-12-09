# Architecture

Liteutils is a static, local-first site of 564 tool pages and 22 built-in
recipe pages, generated from co-located TypeScript definitions. There is no
server and no runtime third-party request: every tool runs in the tab, and the
build enforces it.

The system has three tool kinds (compute, job, workspace), three page hosts,
one flow engine for chains, and one background queue for batch runs. The
catalog is generated; the generated files are never edited by hand.

```text
packages/tools/src/<impl>/meta.ts       packages/recipes/src/<slug>.ts
packages/tools/src/<impl>/index.ts                 │
                 │                                 │
                 └─────────────┬───────────────────┘
                               ▼
                 scripts/catalog/build.ts (Node)
                 validate · derive ports · plan recipes
                               │
                               ▼
   packages/tools-catalog/src/generated/
     index.json · search.json · details.json · registry.ts
                               │
                               ▼
   ToolPage → ComputeHost | JobHost | WorkspaceHost
                               │
                 chain / recipe / stack input
                               ▼
          packages/flow: plan() → runFlow() → StepRunner
                               │
               compute in the view  |  JobPool worker  |  main thread
```

---

## 1. The three kinds

| Kind          | Contract                                                                      | Runtime                                                                                                  | Prerender                                                     |
| ------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Compute**   | `compute(values, ctx) → Result`, synchronous and pure.                        | In the view on every field change. No pipeline actor.                                                    | The default result is in the HTML unless `nondeterministic`.  |
| **Job**       | `run({ files, values, presetSlug }, { signal, progress }) → Promise<Result>`. | `toolPipelineMachine`; the worker pool unless `runsIn: "main"`.                                          | The page shell and dropzone; no file is run during prerender. |
| **Workspace** | A lazy `effect/ui` component plus an optional non-interactive `batch`.        | The component loads into the shell; the shell gives it staged files, header actions and the status line. | The shell.                                                    |

A workspace is chainable only through `batch`. A tool can opt out of chains
with `chain: false` (for example a microphone recorder or a private-key
generator). Compute is the default for pure math and text; jobs are for files
in, files out; workspaces are for direct manipulation.

Every definition declares its fields in `meta.ts` and its implementation in
`index.ts`. One implementation can serve many presets: a preset changes the
name, slug, copy, defaults and locked values, not the code. `JSON Schema
Generator` and `JSON Validator` are presets of JSON Studio; `AVIF to PNG` is
Image Converter with the output format locked.

---

## 2. Catalog and generator

### Definitions

- `packages/toolkit` is UI-free. It holds the field builders (`F.*`), typed
  result blocks (`B.*`), `Result`, `defineMeta`, `defineCompute`,
  `defineJob`, `defineWorkspace`, `defineRecipe`, the chain port vocabulary,
  formatting helpers, plain-text rendering and the test helpers.
- `packages/tools/src/<impl>/meta.ts` exports `meta = defineMeta({ … })`.
  It may import only `@liteutils/toolkit`, `@liteutils/domain` and relative
  `./*.ts` files, so the generator can load it cheaply under Node's built-in
  TypeScript stripping. `scripts/check-toolkit-boundaries.mjs` enforces that.
- `packages/tools/src/<impl>/index.ts` default-exports the definition.
- `packages/recipes/src/<slug>.ts` default-exports `defineRecipe({ … })`;
  `packages/recipes/src/index.ts` lists them in library order.

### Generator

`scripts/catalog/build.ts` runs as `pnpm run catalog`:

1. Reads every non-underscore folder in `packages/tools/src` and imports its
   `meta.ts`.
2. Validates ids, kinds, icons, fields, presets, copy lengths, defaults,
   `locked`, accepts/produces shapes and uniqueness.
3. Derives each entry's chain ports from the kind, `accepts`, `output` and
   `produces`. A tool cannot hand-write `io` that disagrees with its meta.
4. Loads `BUILTIN_RECIPES`, validates every step against the live presets and
   plans each chain with `packages/flow`.
5. Writes the four generated files and the static files.

| Output                                              | Role                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `packages/tools-catalog/src/generated/index.json`   | Eager positional index: slug, name, description, category, kind, icon, impl, accepts, ports, primary action, redirects, steps. |
| `packages/tools-catalog/src/generated/search.json`  | Lazy keyword rows for ⌘K search.                                                                                               |
| `packages/tools-catalog/src/generated/details.json` | Lazy FAQ and field-type rows for the details panel.                                                                            |
| `packages/tools-catalog/src/generated/registry.ts`  | Per-implementation `meta` and `load` thunks for the browser and workers.                                                       |
| `apps/web/public/_redirects`                        | Category aliases and legacy-slug 301s.                                                                                         |
| `apps/web/public/sitemap.xml`, `robots.txt`         | Public routes and crawl policy.                                                                                                |

`pnpm run catalog:check` regenerates into a temporary directory and byte-compares
the committed files, including the static files. Generated files are never
hand-edited; change the source and regenerate.

`pnpm run catalog:coverage` joins `docs/plan/tool-inventory.csv` to the
generated index. It reports each inventory row as `preset`, `compatibility`,
`host`, `new` or `missing`, and `--check` validates the ledger used by CI.
Current totals: 586 pages = 564 tool presets + 22 recipes; 273
implementations; 0 legacy; 563 inventory pages live, 0 uncovered.

The eager entry carries the generated index; search and details are separate
lazy chunks. Each implementation is its own lazily imported chunk through the
registry, so opening a Base64 tool never downloads the PDF code.

---

## 3. Compute host

`apps/web/src/hosts/ComputeHostLoader.ts` resolves the definition through the
registry and builds a synchronous host. Because the host is synchronous, the
server renders its default result into the prerendered HTML.

- Layouts come from `meta.layout`: `form` (inputs beside results), `split-text`
  (primary text pane and output side by side) and `hero` (large generated
  output). On mobile the result comes first.
- There is no Run button. Every field change decodes the raw values and calls
  `compute`; issues render inline and keep the last valid result dimmed.
- Preset defaults apply first, then locked values. Locked fields are hidden.
- Safe, non-default field values go into the query string so a result can be
  shared. Secret fields (`secret: true`) never enter the URL.
- `nondeterministic: true` (passwords, keys, dice) skips the prerendered result
  and computes after hydration.
- Declared `actions` return a file block (used for downloads that need the
  full result). The toolkit's optional `view` hook is not loaded by any host
  yet; result rendering uses blocks.
- Blocks render in order through `apps/web/src/blocks/`. The first block is the
  answer. `primaryText` is what Copy copies and what a chain passes on.

Compute never builds `toolPipelineMachine`; there is no actor, stream or
artifact store in the compute path.

---

## 4. Job host and worker pool

`apps/web/src/hosts/JobHost.ts` owns the four job states: empty, staged,
running and done. Empty is one dropzone with **Choose files**, paste, **Try a
sample** and Desk files. Staged shows reorderable file cards with `inspect`
facts and the field panel. Running shows progress and Cancel. Done shows result
blocks, Download all, Save to Desk and Start over.

A job page is a one-step flow through `runFlow`, not a direct call to the
worker. That keeps the page, a recipe step and a stack item on the same
`StepRunner`, cancellation and result-to-item path.

### Pipeline

`toolPipelineMachine` owns the single-run lifecycle: load, execute, stream
progress, cancel, timeout and retry. The host dispatches typed events through a
`Command.Service`; the component's model holds only draft values and the
projected snapshot.

### Pool

`apps/web/src/workers/JobPool.ts` runs up to
`max(1, min(4, hardwareConcurrency − 1))` module workers. Slot 0 is reserved
for a foreground page run; background (stack) runs use the remaining slots. If
there is one slot, both lanes share it and a foreground run is scheduled before
the next background item. Each slot is a `workerSlotMachine`: lazy start, crash
isolation, and eviction after 60 seconds idle.

`apps/web/src/workers/jobHost.worker.ts` receives
`{ implId, files, values, presetSlug }`, imports the implementation through
`generated/registry.ts`, runs it and posts progress, the final `Result`, or a
failure. Cancel terminates or aborts the run. The build uses
`worker: { format: "es" }` so per-implementation dynamic imports stay split.

`runsIn: "worker"` is the default choice for heavy work and must be DOM-free:
no `document`, no `window`, no media elements. It may use `OffscreenCanvas`,
`createImageBitmap`, `crypto.subtle`, same-origin fetches and WASM.
`runsIn: "main"` exists for jobs that genuinely need the DOM or a media
element. `live: true` re-runs on field changes for inputs up to 25 MB.

---

## 5. Workspace host

`apps/web/src/hosts/WorkspaceHost.ts` loads the implementation, then the
definition's lazy component. The host owns the header, dropzone, status line
and download surface. It passes the component:

- `presetSlug` and the resolved raw `values`;
- staged files (`WorkspaceStagedFile`: id, name, size, mime and `File`);
- the latest header-action invocation (an action id plus a nonce).

The component emits `ActionsChanged`, `StatusChanged` and `OutputsReady` with
result blocks. It never renders its own page chrome.

If the definition has `batch`, the workspace can also run non-interactively as
a recipe step or stack item. The batch has the same signature as a job's `run`
and the same `runsIn` choice. `pdf-organizer` is the reference: the editor
gives a page grid, and the batch applies a page-order string.

---

## 6. Flow engine

`packages/flow` is the one engine behind the tool-page chain bar, the recipe
editor/run pages and stacks.

- **Items** are text (`{ type: "text", text, format, path }`) or files
  (`{ type: "file", file, path }`); both carry an id and a source lineage.
- **Ports** describe what a step takes and gives: none, text with formats, or
  files with tokens and `one`/`many` arity. The generator writes them into the
  index, so planning never loads tool code.
- **`plan(steps, lookup, input)`** checks every connection. It chooses `each`
  (one run per item) or `all` (one run with every item), inserts the
  `text-to-file` and `file-to-text` adapters, and reports `incompatible`,
  `needs-input`, `first-only`, `unknown-tool`, `not-chainable` and `too-few`
  issues with suggested fixes.
- **`runFlow(plan, values, inputs)`** emits `StepStarted`, `StepProgress`,
  `StepDone`, `StepFailed` and `FlowDone`. It isolates failures per item, stops
  or continues at a blocked fan-in, and honours cancellation.
- **`StepRunner`** is an Effect service. The web implementation
  (`apps/web/src/flow/stepRunner.ts`) runs compute synchronously, routes jobs to
  the pool or main thread, applies item adapters and converts a `Result` into
  items.
- **Recipe v2** stores raw typed values with the implementation version,
  optional `mode` (`each`/`all`), `ask` field ids and `off`. `normalizeRecipe`
  reads v1 recipes and share links: it retargets `legacySlugs`, converts old
  string options with `legacyOptions`, applies `migrate` when the stored
  version is older, maps old transform steps to real presets and turns an old
  output step into `output.naming`/`deliver`. Normalization is idempotent and
  is written back on the next save.
- **Share links** are `#recipe=r2.<base64url(gzip(JSON))>`. The payload omits
  the recipe id and timestamps, and by default leaves out text/list field
  values. The v1 `gz.` and plain-base64 links still decode through the same
  normalization.

The chain bar under a result suggests fitting presets, stages the result into
the next tool and records a chain session in `sessionStorage` (steps and values,
never file bytes). **Save as recipe** turns the session into a user recipe.

---

## 7. Recipes

A recipe is an ordered list of preset steps plus output naming and delivery. It
is a page in its own right:

- `/recipes` is the library: user recipes, built-ins by category, import.
- `/recipes/new` and `/recipes/edit/:id` edit user recipes; built-ins open
  read-only with **Customize**.
- `/recipes/<slug>` is a prerendered built-in page; `/recipes/mine/<id>` is a
  user recipe on this device.
- The run page uses the first step's input port for its dropzone or text pane,
  shows only the `ask`-on-run fields, runs one input inline and several inputs
  as a stack.

User recipes live in `localStorage` under `liteutils-recipes-v2`. Built-ins are
not copied into storage: they come from the generated index and appear in
search, the library and "Recipes using this tool". There is no account and no
server, so a share link is the only way to move a user recipe to another device.

---

## 8. Stacks

A stack is a tool or recipe applied to many inputs, tracked per input. It is a
mode of the page, not a separate form.

- `stackQueueMachine` in `packages/machines` is the global scheduler. It owns
  FIFO across stacks, the concurrency cap, the memory guard, pause/resume,
  cancel, retry, blocked fan-in and retention cleanup.
- `apps/web/src/stacks/stackQueueHost.ts` hosts the actor once in
  `entry-client.ts`, beside the shared `WebLive` layer that hosts the PWA
  actor. Opening a page does not create a queue; navigating away does not stop
  one.
- `stackStore` keeps the stack record in IndexedDB and input/output bytes in
  OPFS, with the worker `createSyncAccessHandle` path chosen in the Phase 0.5
  spike and fallbacks for browsers without OPFS.
- Background concurrency is `min(3, poolSize − 1)`, or 1 when the pool has a
  single slot; with more than one slot, one is kept for the page. A foreground
  run still goes first. Compute steps run on the main thread. A memory guard
  pauses new items above the device budget.
- Items that were running when the tab closed come back as `interrupted` with
  Retry. Inputs are pruned when every item settles; finished stacks are kept
  for 7 days or until cleared.
- Delivery is a streaming ZIP that keeps relative folders, separate files,
  Save to Desk, or a folder pick (Chromium, with the ZIP as the fallback).
  Naming templates use `{name}`, `{ext}`, `{index}` and `{date}` with collision
  suffixes.
- A tray in the shell shows progress everywhere; `/stacks` is the inbox and
  `/stacks/:id` the detail page.

---

## 9. Shell, actors and prerender

The shell and pages are `effect/ui` components. Lifecycles are XState actors
on the same Effect runtime, bridged by `packages/ui-bridge`. The split is:

| Behaviour                                             | Home                  |
| ----------------------------------------------------- | --------------------- |
| Palette, hover, form values, result projection        | `effect/ui` model     |
| Job load, run, stream, cancel, timeout, retry         | `toolPipelineMachine` |
| Worker spawn, idle eviction, crash isolation          | `workerSlotMachine`   |
| Stack scheduling, cap, memory guard, retention        | `stackQueueMachine`   |
| Online/offline, update prompt                         | `pwaLifecycleMachine` |
| Worker pool, OPFS, clipboard, crypto, browser storage | Effect services       |

The stack queue is hosted once in `entry-client.ts`; the job pool and the PWA
actor are provided by the shared `WebLive` layer; a job page hosts its own
`toolPipelineMachine`. The compute and workspace hosts do not. Commands are the
only write path from a component into an actor.

`PrerenderStatic` and `BrowserLive` provide the same capability keys, so no
component branches on "am I on the server?". Prerender is synchronous and
in-memory. The client hydrates the same model shape. Every tool and recipe page
is prerendered; the shell pages (Desk, stacks, recipes library, favorites,
recent, privacy) render their shells and hydrate local state.

XState v6 rules that still apply:

- transition targets are config objects (`onDone: { target: "processing" }`);
- guarded arrays are replaced by one transition function using named guards;
- context updates are shallow patches; there is no exported `assign`;
- Effect logic must be declared in `setupEffect` and is rejected inline by
  `scripts/check-xstate-patterns.mjs`.

---

## 10. Local-only and the CSP

The production policy is identical in every exported page's meta tag and in
`apps/web/public/_headers`:

```text
default-src 'self';
connect-src 'self';
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
media-src 'self' blob:;
font-src 'self' data:;
worker-src 'self' blob:;
frame-src 'self' blob:;
object-src 'none';
base-uri 'self';
form-action 'none'
```

- `connect-src 'self'` is the one approved relaxation from `'none'`: the PDF
  security tool fetches its own QPDF WebAssembly asset from the same origin.
  QPDF 12.4.3 is compiled by `@wasm-zoo/qpdf` and bundled into the build; no
  other origin is allowed.
- `'wasm-unsafe-eval'` is required to compile that wasm. `'unsafe-eval'`
  remains absent and is rejected by the audit.
- `worker-src 'self' blob:` allows the module workers; their code is same-origin
  and bundled.
- `_headers` repeats the policy with COOP/COEP for static hosts.

`scripts/audit-build.mjs` fails if any exported page has a different policy, if
a forbidden source appears, or if `_headers` disagrees. It also rejects
third-party URLs and accidental `node:` imports in client chunks.

The offline story follows: Workbox precaches the shell, fonts and chunks;
`index.html` is the navigation fallback; a visited tool page reloads and runs
offline. Playwright probes a cross-origin `fetch()`, inspects resource entries
for third-party origins and runs a tool with the browser offline.

---

## 11. Packages and tests

| Path                     | Role                                                                          |
| ------------------------ | ----------------------------------------------------------------------------- |
| `packages/domain`        | Categories, sample kinds, errors, shared schemas and compatibility types.     |
| `packages/toolkit`       | Fields, blocks, definitions, ports, formatting, text rendering, test helpers. |
| `packages/tools`         | Implementations, one folder each.                                             |
| `packages/tools-catalog` | Generated index/registry and the lookup, search and details APIs.             |
| `packages/flow`          | Items, planner, flow engine, recipe model, normalization and share codec.     |
| `packages/recipes`       | Built-in recipe definitions.                                                  |
| `packages/machines`      | XState machines, including the stack queue and worker slot.                   |
| `packages/services`      | Worker host protocol and browser capability services.                         |
| `apps/web`               | Shell, hosts, blocks, fields, flow runner, stacks and pages.                  |

Tests are organised by layer and by kind:

- **Unit (Vitest)**: toolkit contracts, every implementation, generator
  validation, coverage ledger, planner/normalization/share/engine, the stack
  queue with a fake runner and clock, and the stack store with
  `fake-indexeddb`.
- **E2E (Playwright)**: `shell.spec.ts` (UI_SPEC §6), `compute.spec.ts`,
  `jobs.spec.ts`, `workspace.spec.ts`, `pages.spec.ts` (every prerendered
  page), `recipes.spec.ts`, `stacks.spec.ts`, plus Desk, PWA, offline and
  security specs.

Build budgets enforced by `scripts/audit-build.mjs` include the entry chunk
(20 KB gzip), the eager catalog (45 KB gzip, projected to 700 entries), the
home page (120 KB), every tool page (60 KB) and no third-party resources. The
build output also reports the largest JS chunk; keep an implementation chunk at
or below 60 KB gzip excluding shared vendor chunks.

CI runs format check, `catalog:check`, the coverage ledger, typecheck, lint
(including the toolkit boundary and XState guards), unit tests and build +
audit, then the PWA, network and offline Playwright subset.
