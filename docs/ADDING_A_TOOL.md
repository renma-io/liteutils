# Adding a tool

Liteutils is a generated catalog. There is no route file, card list, sitemap
entry or chunk registry to edit by hand: a tool definition in
`packages/tools`, or a recipe in `packages/recipes`, is picked up by the
generator and appears as a page.

This guide is written for someone with no prior context. It covers the three
ways to add something, the real APIs, the commands to run and the checks a new
page must pass.

**Current state (2026-12-09).** `pnpm run catalog` reports:

```text
pages 586 · implementations 273 · legacy 0 · recipes 22
```

That is 564 tool presets and 22 built-in recipes. `pnpm run catalog:coverage
--check` reports 563 inventory pages live and 0 uncovered. The counts move as
pages are added; always trust the command output over this paragraph.

The source of truth for **which pages should exist** is
[`docs/plan/tool-inventory.csv`](./plan/tool-inventory.csv). The source of truth
for **what a page says and does** is `packages/tools`. The generated index is
the source of truth for **what ships**.

---

## 1. Choose the shape: implementation, preset or recipe

| Shape                  | Use it when                                                                                                               | You write                                                                       | Catalog effect                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------- |
| **New implementation** | The behaviour is new, or the field set is materially different from every existing implementation.                        | A new `packages/tools/src/<impl>/` folder with `meta.ts`, `index.ts` and tests. | One implementation, one or more presets.     |
| **New preset**         | The same `compute` or `run` already does the work; the page needs different defaults, locked values, name, slug and copy. | One object in an existing `meta.ts`, plus tests.                                | One more page on an existing implementation. |
| **Built-in recipe**    | The page is a fixed chain of existing presets, with no new computation or file handling.                                  | One `defineRecipe` file in `packages/recipes/src/` and a list entry.            | One `/recipes/<slug>` page.                  |

Decision rules:

- **Preset first.** Most inventory rows are presets. "AVIF to PNG" is Image
  Converter with `format` locked to `png`; "Merge PDF" is its own job only
  because merging is not a form over one field set.
- **Merge implementations when their fields are mostly the same.** Split one
  when its presets would need different fields or different runtime work.
- **A preset must not fork behaviour with a hidden mode field.** If the pages
  need genuinely different logic, that is a new implementation.
- **A recipe is not a tool.** A recipe step names a preset; a recipe cannot
  contain another recipe. Recipes have no fields of their own beyond
  `ask`-on-run selections.

The inventory's `proposed_kind` and `proposed_impl` columns are heuristics.
Decide the kind with this rule:

- pure function of inputs → **compute**
- files in, files out, no continuous interaction → **job**
- the visitor manipulates the content directly (drag, draw, place, crop by
  hand) → **workspace**

If you disagree with the CSV, record the decision in
[`docs/plan/PROGRESS.md`](./plan/PROGRESS.md); do not edit the CSV.

---

## 2. Add a preset to an existing implementation

This is the common case and needs no new host, route or registration.

### 2.1 Find the inventory row and the implementation

```bash
# Full coverage report, grouped by category and implementation.
pnpm run catalog:coverage

# Machine ledger used by CI: must stay balanced.
pnpm run catalog:coverage --check
```

The inventory row gives you the proposed `slug`, `name`, `category`,
`also_in`, `accepts`, `multiple_files` and `proposed_impl`. Read the matching
folder:

```bash
ls packages/tools/src/<impl>
```

A preset lives in `packages/tools/src/<impl>/meta.ts`. Open it and copy the
closest existing preset.

### 2.2 Add the preset object

```ts
{
  slug: "avif-to-png",
  name: "AVIF to PNG",
  description:
    "Convert an AVIF photo to lossless PNG with the original dimensions and any transparency preserved.",
  category: "images",
  keywords: ["avif to png", "convert avif", "avif converter", "lossless image converter"],
  locked: { format: "png" },
  copy: {
    example: "photo.avif → photo.png",
    howTo: [
      "Drop an AVIF image",
      "Convert it without resizing so every pixel is kept",
      "Download the PNG",
    ],
    faq: [
      {
        q: "Why is the PNG larger than the AVIF?",
        a: "AVIF compresses photos very tightly. PNG is lossless, so it usually becomes several times larger while keeping every decoded pixel.",
      },
    ],
  },
}
```

The exact preset type is `Preset<ValuesOf<typeof meta.fields>>`; the editor
completes every key. The generator validates the rest.

| Key            | Rule                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slug`         | Lowercase kebab-case, globally unique across tools and recipes. This is the URL. Never rename it.                                                                                       |
| `name`         | Plain, unique among presets, searchable. The inventory's `name` column is a starting point, not a constraint.                                                                           |
| `description`  | Original copy, 20–120 characters.                                                                                                                                                       |
| `category`     | A `CategoryId` from `@liteutils/domain` (`images`, `pdf`, `media`, `developer`, `data`, `text`, `design`, `utilities`, `business`, `social`, `security`, `files`, `kitchen`, `health`). |
| `alsoIn`       | Optional extra categories; no duplicates and not the primary.                                                                                                                           |
| `keywords`     | At least 3, with no vertical-bar character. Synonyms welcome.                                                                                                                           |
| `icon`         | Optional `IconName` override; defaults to the implementation icon.                                                                                                                      |
| `featured`     | Optional boolean used by home and search ranking.                                                                                                                                       |
| `defaults`     | Optional partial starting values. Merged over the field defaults.                                                                                                                       |
| `locked`       | Optional partial fixed values. The host applies them and hides those fields. Use this for the narrow preset, not for a value the visitor should change.                                 |
| `seo`          | Optional `{ title?, description? }` overrides.                                                                                                                                          |
| `copy.faq`     | At least one original question/answer.                                                                                                                                                  |
| `copy.howTo`   | Optional; if present, 2–5 concrete steps. Job and workspace pages should have them.                                                                                                     |
| `copy.example` | Optional concrete run, not a slogan.                                                                                                                                                    |
| `legacySlugs`  | Optional old slugs that 301 to this preset. Only for a renamed page.                                                                                                                    |

`defaults` and `locked` are raw field values; the generator decodes them
against the fields and fails if they do not decode. `locked` wins over
`defaults` and over a saved value at run time.

The first block must be the answer. Do not echo the inputs as a result block.

### 2.3 Preserve saved links and recipes

Saved recipes and share links store the preset slug plus raw field values, with
the implementation `version` they were saved at. The rules are:

- **Never rename or remove a field id.** Renaming `width` to `w` silently
  breaks every saved value.
- **Never remove a choice option that old recipes can contain.** Add a new
  option instead, or migrate it.
- **Never remove a preset or change its slug.** To move a page, create the new
  preset and list the old slug in `legacySlugs`; the generator writes the 301.
- **Never remove `legacyOptions`** from an implementation that replaced a
  legacy tool. Old recipes still call it on read.
- **Do not change a field's type or meaning in place.** Add a field instead.
- **Do not change a preset's `defaults` or `locked` in a way that changes what
  an existing step means.** New presets are free; existing ones are a contract.

When a field's id, type or meaning really must change, bump the
implementation's `version` and add `migrate`:

```ts
export const meta = defineMeta({
  id: "example",
  kind: "compute",
  version: 2,
  migrate: (old, from) => {
    if (from < 2) return { ...old, width: old["w"], w: undefined }
    return { ...old }
  },
  // ...
})
```

`version` defaults to 1 and is per implementation, not per preset. On read,
`normalizeRecipe` runs `legacyOptions` for a ported legacy step, then
`migrate(values, fromVersion)` when the stored version is older. Both are
tested through normalization fixtures, not in the tool page. Add a test that
normalizes an old step and asserts the new values.

A purely additive field with a safe default does not need a version bump.

### 2.4 Test the preset

For a compute implementation, every preset is exercised by
`runPresetDefaults` in the tests; jobs and workspaces use the equivalent
hand-decoded run (§3.3). `runPresetDefaults` decodes the field defaults, then
preset defaults, then locked values, and throws if a preset does not decode or
if `compute` returns an error notice.

```ts
import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

describe("example", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(meta.presets.length)
    for (const result of results) expect(result.blocks.length).toBeGreaterThan(0)
  })

  it("the calculation still answers with a non-default value", () => {
    const result = computeWith(definition, { rate: 5 }, { now: new Date("2026-01-01") })
    expect(result.blocks[0]?.kind).toBe("metric")
  })
})
```

Run only that file while iterating:

```bash
pnpm exec vitest run packages/tools/src/<impl>/<impl>.test.ts
```

Then run the whole implementation package:

```bash
pnpm --filter @liteutils/tools test
```

Do not use `pnpm --filter @liteutils/tools test -- <name>` as a filter; this
Vitest version treats the extra argument as a separator and runs every file.

### 2.5 Regenerate and verify

```bash
pnpm run catalog          # writes the generated files
pnpm run catalog:check    # proves the committed output is current
pnpm run catalog:coverage --check
pnpm check
```

`pnpm run catalog` should exit 0 and print a summary with one more page than
before. Running it twice must produce no diff. Commit the source change and the
regenerated files together; `catalog:check` fails otherwise.

---

## 3. Add a new implementation

An implementation is one folder. The generator reads every folder that
contains both `meta.ts` and `index.ts`, so there is no registry to update.

```text
packages/tools/src/<impl>/
  meta.ts                 # kind, fields, presets, copy, migration
  index.ts                # default export: defineCompute / defineJob / defineWorkspace
  <impl>.test.ts          # required
  Workspace.ts            # required for a workspace
```

Folders whose names start with `_` are shared helpers and are skipped by the
generator. `packages/tools/src/_shared/` holds the PDF, image, audio, crypto and
fixture helpers used by many implementations.

`meta.ts` is loaded by the generator under Node's TypeScript stripping. It may
import only `@liteutils/toolkit`, `@liteutils/domain`, or relative `./*.ts`
files; `scripts/check-toolkit-boundaries.mjs` fails the lint otherwise. Keep
Node built-ins, DOM globals and heavy libraries out of `meta.ts`; put them in
`index.ts` or in a helper imported by `index.ts`.

### 3.1 `meta.ts`

```ts
import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "compound-interest", // must equal the folder name
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    principal: F.number("Starting amount", 10_000, { min: 0, step: 100, prefix: "$" }),
    rate: F.number("Annual interest rate", 7, { min: -50, max: 100, step: 0.1, unit: "%" }),
    years: F.number("Time", 20, { min: 1, max: 100, step: 1, unit: "years" }),
    compounding: F.choice("Interest compounds", "monthly", [
      ["yearly", "Yearly"],
      ["quarterly", "Quarterly"],
      ["monthly", "Monthly"],
      ["daily", "Daily"],
    ]),
  },
  presets: [
    {
      slug: "compound-interest",
      name: "Compound Interest",
      description:
        "See savings grow year by year with regular deposits and any compounding schedule.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: ["compound interest", "savings", "investment growth", "future value", "apy"],
      featured: true,
      copy: {
        example: "$10,000 at 7% for 20 years with $200 a month → about $144,600",
        faq: [
          {
            q: "Does this account for inflation?",
            a: "No. Enter a real (after-inflation) rate to see growth in today's money.",
          },
        ],
      },
    },
  ],
})
```

`defineMeta` keeps the preset values tied to the fields, so a typo in
`defaults` or `locked` is a type error as well as a generator error.

#### Fields

Use the `F` builders. They infer the value type; `ValuesOf<typeof meta.fields>`
is the typed value object `compute` receives.

| Builder                                | Control and notes                                                                                                                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `F.number(label, def, opts?)`          | Number input by default. Options: `min`, `max`, `step`, `unit`, `prefix`, `control: "slider"`, `hint`, `group`, `advanced`.                        |
| `F.text(label, def?, opts?)`           | Text input. `multiline`, `mono`, `primary`, `placeholder`, `acceptFiles`, `maxLength`, `secret`. `primary` marks the one text field a chain feeds. |
| `F.choice(label, def, options, opts?)` | `options` is an array of `[value, label]` pairs. `control: "segmented" \| "select" \| "chips" \| "auto"`.                                          |
| `F.toggle(label, def?, opts?)`         | Switch.                                                                                                                                            |
| `F.color(label, def, opts?)`           | CSS color picker; `alpha: true` when transparency matters.                                                                                         |
| `F.date(label, def?, opts?)`           | ISO date; default `"today"`; `withTime: true` adds a time.                                                                                         |
| `F.list(label, item, def, opts)`       | Repeatable rows; `item` is another `Fields` object; `opts` needs `itemLabel` and accepts `min` and `max`.                                          |

Every field also accepts `hint`, `group`, `advanced` and `visibleWhen`. Use
`advanced` for rarely changed options and `visibleWhen` only for a genuine
dependency, not to build two tools in one preset.

#### Kind-specific meta

A **job** must declare `accepts`, `primaryAction` and `produces`; `sample` is
optional and adds a **Try a sample** button to the empty state:

```ts
export const meta = defineMeta({
  id: "pdf-merge",
  kind: "job",
  icon: "merge",
  fields: {
    outputName: F.text("Output name", "merged.pdf"),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Merge",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    /* ... */
  ],
})
```

- `accepts.tokens` uses the `AcceptToken` vocabulary (`image`, `pdf`, `video`,
  `audio`, `zip`, `font`, `svg`, `csv`, `json`, `text`, `markdown`, `docx`,
  `pptx`, `any`).
- `sample` is one of `pdf`, `image`, `audio`, `video`, `zip`, `text`, `csv`,
  `json`, `encrypted`, `qr`, from `TOOL_SAMPLE_KINDS` in `@liteutils/domain`.
- `produces` is either `{ type: "files", tokens, arity: "one" | "many" }` or
  `{ type: "text", format }`. The generator derives the chain output port from
  it.
- A job page accepts one file per run when `multiple: false`.

A **workspace** loads its own component:

```ts
export const meta = defineMeta({
  id: "pdf-organizer",
  kind: "workspace",
  icon: "layers",
  fields: { order: F.text("Page order", "1-end", { hint: "For example 3,1,2 or 1-end." }) },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    /* ... */
  ],
})
```

`produces` is optional for a workspace. Declare it only when the definition
has a `batch` run; that is what makes the workspace a recipe step or stack
item. A workspace without `batch`, or with `chain: false`, stays out of chains.

A **compute** tool with no primary text field has an input port of `none`. If it
returns text that should chain, set `output` (default is `"text"` when a primary
field exists; without one, omitted `output` means the output port is `none`).
`accepts` on compute declares the text formats a chain can feed into the
primary field. To let a visitor drop a file into that field, set the field's
own `acceptFiles` option (`F.text(..., { acceptFiles: [".txt", ".md"] })`).

#### Chains, ports and `chain: false`

You do not write `io`; the generator derives it in `scripts/catalog/build.ts`:

- compute + primary text field → `in: text` (formats from `accepts`),
  `out: text` (format from `output`, default `text`);
- compute without a primary field → `in: none`, `out: none` unless `output` is
  set;
- job → `in: files` from `accepts`, `out: produces`;
- workspace → only when `produces` is declared.

Set `chain: false` only when chaining would be wrong or unsafe (a recorder that
needs a permission prompt, a private-key generator, a page editor whose state
cannot be expressed as a batch). Put the reason in a comment. A chainable tool
is the default; if a job declares `produces` and a compute tool returns
non-text output, check the generated entry in
`packages/tools-catalog/src/generated/index.json` and try the chain bar on the
page.

#### Migration fields

| Key             | Purpose                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `version`       | Positive integer, default 1. Bump when a field id, type, meaning or choice set changes.                     |
| `migrate`       | `(oldValues, fromVersion) => newValues`. Called when a saved recipe's `v` is older.                         |
| `legacyOptions` | `(oldStringOptions, legacySlug) => partialValues`. Required when the implementation replaces a legacy page. |

`legacyOptions` receives the old form's string options and the old slug because
one implementation can replace several old pages. Map each old id to the new
typed value; do not reuse the old strings as field values.

### 3.2 `index.ts`

A compute implementation is a pure function plus typed result blocks:

```ts
import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (v) => ({
    primaryText: fmt.currency(v.principal, "USD"),
    blocks: [
      B.metric("Principal", fmt.currency(v.principal, "USD")),
      B.stats([
        ["Paid in", fmt.currency(v.principal, "USD")],
        ["Rate", fmt.percent(v.rate / 100)],
      ]),
    ],
  }),
})
```

`compute(values, ctx)` is synchronous. `ctx` has `now`, `random` (crypto-backed
in the browser; use it only with `nondeterministic: true` so the result is not
prerendered), `presetSlug` and `locale`.
Results update on every field change and are prerendered from preset defaults
unless `nondeterministic` is true. Never call `Date.now()`, `Math.random()` or
`navigator` directly; use the context so tests and prerender are deterministic.

Return `Result`:

```ts
interface Result {
  readonly blocks: ReadonlyArray<Block>
  readonly primaryText?: string // what Copy copies and a recipe passes on
}
```

Build blocks with `B.*`:

| Builder                           | Use                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `B.metric(label, value, opts?)`   | The answer. Usually the first block.                                              |
| `B.stats(items, opts?)`           | Short label/value facts; items may be `[label, value]` tuples.                    |
| `B.table(columns, rows, opts?)`   | Rows of strings; `csvName` adds Download CSV.                                     |
| `B.chart(spec)`                   | `type: bar \| stacked-bar \| line \| pie`, categories, series and a value format. |
| `B.code(lang, code, opts?)`       | Code pane with copy and optional download.                                        |
| `B.text(text, opts?)`             | Plain read-only text.                                                             |
| `B.diff(lines)`                   | `{ op: "add" \| "del" \| "same", text }` rows.                                    |
| `B.json(value)`                   | Collapsible JSON tree.                                                            |
| `B.swatches(colors)`              | Color tiles.                                                                      |
| `B.list(items)`                   | Rows of `{ primary, secondary?, copy? }` or strings.                              |
| `B.svg(svg, alt, opts?)`          | Inline SVG with SVG/PNG download.                                                 |
| `B.html(html, opts?)`             | Sandboxed preview; scripts are off unless the tool generates the whole document.  |
| `B.file(name, mime, blob, opts?)` | One downloadable file.                                                            |
| `B.notice(tone, title, body?)`    | `info`, `warn` or `error` callout. Use it for expected bad input.                 |

`fmt` provides `number`, `currency`, `percent`, `bytes` and `duration`. Import
formatting from the toolkit rather than reimplementing it.

A job implementation provides `run` and `runsIn`:

```ts
import { B, defineJob } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineJob(meta, {
  runsIn: "worker",
  run: async ({ files, values }, ctx) => {
    ctx.progress(10, "Reading")
    // ...
    ctx.signal.throwIfAborted()
    const blob = new Blob(
      [
        /* merged bytes */
      ],
      { type: "application/pdf" },
    )
    return { blocks: [B.file(values.outputName, "application/pdf", blob)] }
  },
  inspect: async (file) => [{ label: "Size", value: `${file.size} bytes` }],
})
```

- `runsIn` is required. Use `"worker"` for heavy jobs; a worker job must stay
  DOM-free: no `document`, no `window`, no `HTMLVideoElement`. `"main"` is for
  jobs that genuinely need the DOM or a media element.
- `ctx.progress(pct, stage)` updates the progress card. `ctx.signal` is an
  `AbortSignal`; check it between chunks or call `throwIfAborted()`.
- `inspect(file)` runs on the main thread and supplies the facts on each file
  card. It is optional.
- Return file blocks for downloadable output. The JobHost also handles Download
  all, Save to Desk and Start over.
- `live: true` in meta re-runs on field changes when the staged input is at
  most 25 MB.

You do not write the host. `JobHost`, the worker pool and the
`toolPipelineMachine` are shared. A job page is run as a one-step flow through
`runFlow`, so it uses the same cancellation, result conversion and step-runner
path as recipes and stacks.

A workspace implementation provides a lazy component and, optionally, a batch:

```ts
import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "worker",
    run: async ({ files, values }, ctx) => {
      // Same signature as a job's run; must be DOM-free for a worker.
      return {
        blocks: [
          /* ... */
        ],
      }
    },
  },
})
```

The component is an `effect/ui` component. Its props and events are declared in
`packages/toolkit/src/workspace.ts`: `WorkspaceComponentProps` (`presetSlug`,
raw `values`, `staged` files, `invoke`) and `WorkspaceComponentEvents`
(`ActionsChanged`, `StatusChanged`, `OutputsReady`). The `WorkspaceHost` owns
the header, dropzone, status line and downloads; the component owns only the
editing surface. A workspace without `batch` cannot be a recipe step or stack
item.

`defineCompute` declares an optional `view` hook in the toolkit, but no host
loads it yet: `ComputeHost` renders the result blocks, so a `View.ts` would not
appear. Build the result from `B.*` blocks and `actions` instead. Keep DOM code
out of `meta.ts` and the shared compute path.

### 3.3 Tests

Every implementation test file should cover:

1. `runPresetDefaults(definition)` for every preset (or the equivalent
   hand-decoded run for jobs and workspaces).
2. At least two known-value cases with exact expected strings or numbers.
3. One edge case: empty, zero, a huge value, a malformed file, or a cancel.
4. For a worker job whose libraries run under Node (pdf-lib, fflate, plain
   text), a `run` test in Vitest with a real `File` fixture.
5. For a ported legacy tool, a normalization fixture: an old v1 step with the
   default options and one non-default option normalizes to the expected
   values.

Use `computeWith` from `@liteutils/toolkit/testing` for compute cases and the
existing job/workspace tests as templates:

- `packages/tools/src/pdf-merge/pdf-merge.test.ts`
- `packages/tools/src/pdf-organizer/pdf-organizer.test.ts`
- `packages/tools/src/image-resize/image-resize.test.ts`

---

## 4. Add a built-in recipe

A built-in recipe is a fixed chain of existing presets. It has no new
computation and no per-run code.

Create `packages/recipes/src/<slug>.ts`:

```ts
import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "web-ready-images",
  name: "Make Images Web-Ready",
  description: "Resize photos to a sensible width and convert them to WebP for a faster page load.",
  category: "images",
  keywords: ["optimize images for web", "resize and convert webp", "batch webp images"],
  steps: [
    {
      tool: "image-resize",
      mode: "all",
      values: { mode: "pixels", width: 1600, height: 900, lockAspect: true },
      ask: ["width"],
    },
    { tool: "image-convert", values: { format: "webp", quality: 82 } },
  ],
  output: { naming: "{name}.webp" },
  copy: {
    howTo: [
      "Drop one photo or a folder",
      "Pick the long-edge width",
      "Run, then download the WebP files",
    ],
    faq: [
      {
        q: "Will it keep the folder layout?",
        a: "Yes. Folder picks keep relative paths when the results are delivered as a ZIP.",
      },
    ],
  },
})
```

Then add it to `BUILTIN_RECIPES` in `packages/recipes/src/index.ts`:

```ts
import webReadyImages from "./web-ready-images.ts"

export const BUILTIN_RECIPES = [
  // ...
  webReadyImages,
]
```

Recipe rules enforced by the generator:

- `slug` is kebab-case, unique across tools and recipes, and not `new`, `edit`
  or `mine`.
- `name` is unique among recipes, and `description` is 20–120 characters.
  Neither has to be unique against tool pages.
- `steps` uses preset slugs, never another recipe.
- `values` names real fields of that preset and must decode. A locked field
  cannot be set in `values`.
- `ask` names field ids that are shown before every run; it cannot name a
  locked field or the primary text field, because that value comes from the
  flow.
- `mode: "each"` runs once per item; `"all"` runs once with every item.
- The whole chain must plan: every connection must fit, and the first step's
  input determines what the recipe page asks for.
- `output.naming` placeholders are `{name}`, `{ext}`, `{index}` and `{date}`.
  `output.deliver` is `auto`, `zip`, `files`, `desk` or `folder`.
- `copy.howTo` is required on a public recipe (2–5 steps) and `copy.faq` needs
  at least one entry.
- A recipe page gets the first step's icon, accepts and chain ports
  automatically. There is no route or page component to write.

Tests live in `packages/recipes/test/builtins.test.ts`. That test currently
asserts the exact recipe count and the step list of several recipes; update it
when you add a recipe, and run:

```bash
pnpm --filter @liteutils/recipes test
pnpm --filter @liteutils/recipes typecheck
```

Built-ins appear at `/recipes/<slug>`, in the sitemap, in search and in the
library after `pnpm run catalog`.

---

## 5. Generated files: never hand-edit

These files are written by `pnpm run catalog` and checked by
`pnpm run catalog:check`:

| File                                                | Contents                                                   |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `packages/tools-catalog/src/generated/index.json`   | The eager positional index: one row per preset and recipe. |
| `packages/tools-catalog/src/generated/search.json`  | Lazy keyword rows.                                         |
| `packages/tools-catalog/src/generated/details.json` | Lazy FAQ and field-type rows for the details panel.        |
| `packages/tools-catalog/src/generated/registry.ts`  | One dynamic `meta` and `load` thunk per implementation.    |
| `apps/web/public/_redirects`                        | Category aliases and `legacySlugs` 301s.                   |
| `apps/web/public/sitemap.xml`                       | Every public page.                                         |
| `apps/web/public/robots.txt`                        | Robots policy and sitemap link.                            |

Do not edit them, and do not add a new generated file by hand. Edit `meta.ts`,
`index.ts` or `packages/recipes`, run the generator, and commit both the source
and the generated output.

`apps/web/public/sitemap.xml` and `apps/web/public/robots.txt` are gitignored:
the generator writes them for local previews and `catalog:check` compares them,
but `pnpm build` regenerates them and `git status` will not show them. Commit
the tracked generated files (`index.json`, `search.json`, `details.json`,
`registry.ts` and `_redirects`); never try to commit those two.

The generator validates:

- every implementation folder has both `meta.ts` and `index.ts`, and `id`
  equals the folder name;
- `kind`, `icon`, category and preset defaults decode;
- every preset slug and name is unique among presets; recipe slugs are unique
  across tools and recipes, and recipe names are unique among recipes;
- descriptions are 20–120 characters; keywords are at least 3 (and, for a
  preset, contain no vertical bar); FAQ is non-empty; preset how-to is 2–5
  steps when present, and recipe how-to is required and 2–5 steps;
- `accepts` and `produces` are valid for jobs; workspaces with `produces` also
  have `accepts`;
- every preset, recipe step and `ask` field exists; every built-in recipe
  plans against the real catalog;
- no placeholder copy (`coming soon`, `todo`, `stub`, `lorem`) outside the
  deliberately named lorem tool.

Commands:

```bash
pnpm run catalog                    # write generated + static files
pnpm run catalog:check              # fail if committed files are stale
pnpm run catalog:coverage           # inventory coverage report
pnpm run catalog:coverage --check   # CI ledger check
```

`pnpm run catalog:check` regenerates into a temporary directory and byte-compares
the four generated files plus the static files. If it fails, run
`pnpm run catalog` and commit the result. If another session changed `HEAD`
while you worked, regenerate again after rebasing or merging; never hand-merge
`index.json`.

---

## 6. Definition of Done

Use this as the checklist for one implementation or one preset. The commands
are run from the repository root.

- [ ] The inventory row is accounted for: its slug is this preset, or the row
      is deliberately served by a renamed page through `legacySlugs`. Record any
      deviation in `docs/plan/PROGRESS.md`; do not edit the CSV unless the
      inventory itself changed.
- [ ] The implementation folder has `meta.ts`, `index.ts` and a test (new
      implementation), or the preset is in the existing `meta.ts` with tests.
- [ ] Every preset has original copy: a 20–120 character description, at least
      3 keywords, at least 1 FAQ, and how-to steps for job and workspace kinds.
- [ ] A slug that existed before keeps its slug. A renamed page keeps the old
      slug in `legacySlugs` (or uses the old slug as the preset slug).
- [ ] The first block is the answer. No echoed inputs. Expected bad input
      returns a `B.notice`; it does not throw.
- [ ] `locked` hides every field that makes no sense on the narrow preset.
- [ ] Tests cover `runPresetDefaults` for every preset, at least 2 known-value
      cases, one edge case, and a Node `run` test for a job whose libraries run
      under Node.
- [ ] `pnpm run catalog` runs clean and a second run produces no diff.
- [ ] `pnpm run catalog:check` passes.
- [ ] `pnpm run catalog:coverage --check` passes, with the new inventory slugs
      live and the ledger balanced.
- [ ] The scoped test passes:
      `pnpm exec vitest run packages/tools/src/<impl>/<impl>.test.ts`.
- [ ] `pnpm check` passes (typecheck, lint, unit tests, catalog tests).
- [ ] `pnpm build` passes, including `scripts/audit-build.mjs`; the build log
      shows the entry, catalog, page and chunk budgets. The implementation
      chunk should be ≤ 60 KB gzip excluding shared vendor chunks; check the
      emitted `dist/assets/` chunk for the implementation if it is large.
- [ ] The page passes UI_SPEC §6 (see §7); `e2e/catalog.spec.ts` covers every
      page's contract, and the kind suite is run when the implementation's host
      or run path changed.
- [ ] The tool is chainable unless there is a reason: `chain: false` with a
      comment. A job declares `produces`; a compute tool with a primary field
      declares `output` when it is not plain text. The generated `io` in
      `index.json` looks right and the chain bar suggests sensible next tools.
- [ ] A port of a legacy tool has `legacyOptions` and a normalization fixture.
      Any change to field ids, types or meaning bumps `version` and adds
      `migrate`, with a test.
- [ ] `docs/plan/PROGRESS.md` lists the implementation, its presets and
      anything deferred.

---

## 7. UI_SPEC §6 and the e2e suites

[`UI_SPEC.md` §6](./plan/UI_SPEC.md) is the acceptance checklist for a page.
Most of it is automated in `e2e/shell.spec.ts`:

- At 1440×900, the top of the workspace is ≤ 120 px from the viewport top.
- At 390×844, a compute tool's first block (or output pane) is fully visible
  without scrolling; a job's **Choose files** button is visible without
  scrolling.
- The page contains "nothing uploaded" exactly once above the fold, and none
  of `LOCAL · 0 REQUESTS`, the engine id, or "Press Run".
- The sidebar lists every category with its count and no label is clipped at
  1440 px.
- Keyboard only: ⌘K opens search, Enter opens the first result, and the first
  control is reachable within 3 Tabs after the H1.

The axe/Lighthouse accessibility baseline is a recorded check, not part of the
shell suite; Lighthouse is not a repository dependency. See
[`AUDITS.md`](./AUDITS.md) and the baseline note in
[`PROGRESS.md`](./plan/PROGRESS.md) when a page changes structure.

The other suites:

| Suite                   | Covers                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `e2e/shell.spec.ts`     | UI_SPEC §6 across representative tool pages, the sidebar, mobile and keyboard paths.   |
| `e2e/catalog.spec.ts`   | Every generated tool page: full page contract, status line, canonical and description. |
| `e2e/pages.spec.ts`     | Every generated page: H1 equals the index name, canonical URL, description meta.       |
| `e2e/compute.spec.ts`   | Compute first-block prerender, local recompute with no network, issues, 390 px blocks. |
| `e2e/jobs.spec.ts`      | Empty → sample → run → download, cancel, failure/retry, ZIP contents, long tasks.      |
| `e2e/workspace.spec.ts` | One scripted interaction flow per workspace.                                           |
| `e2e/recipes.spec.ts`   | Built-in and user recipe pages, editor, run, share links.                              |
| `e2e/stacks.spec.ts`    | Tray, inbox, reload/interruption, retry, delivery.                                     |

`e2e/catalog.spec.ts` opens every generated tool page. The shell suite uses
representative pages, so check a new page yourself at 1440×900 and 390×844 as
well; add it to the shell fixtures when its layout stands for a new kind.

Run a focused suite while iterating:

```bash
pnpm exec playwright test e2e/shell.spec.ts
pnpm exec playwright test e2e/compute.spec.ts
pnpm exec playwright test e2e/jobs.spec.ts
```

A full `pnpm e2e` builds and serves the e2e-mode output on
`http://127.0.0.1:4173` (plus a dev renderer server on `:4174`); it is the
phase-level gate, not a per-preset requirement. If you changed only docs, you
do not need it.

---

## 8. Where the pieces live

| Path                          | Role                                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `packages/tools/src/<impl>/`  | One co-located implementation: `meta.ts`, `index.ts`, tests and optional workspace component.  |
| `packages/toolkit/src/`       | `F.*` field builders, `B.*` blocks, `define*`, `fmt`, `toText`, ports and testing helpers.     |
| `packages/tools-catalog/src/` | Generated index/registry plus lookup, search and details APIs.                                 |
| `scripts/catalog/build.ts`    | The generator. Loads metas and recipes, validates, derives ports, writes generated files.      |
| `scripts/catalog/coverage.ts` | Joins `docs/plan/tool-inventory.csv` to the generated index.                                   |
| `packages/flow/src/`          | `Item`, `plan`, `runFlow`, `StepRunner`, recipe v2, normalization and share codec.             |
| `packages/recipes/src/`       | Built-in recipes, one `defineRecipe` file each; `index.ts` is the registry list.               |
| `packages/machines/src/`      | `toolPipelineMachine`, `workerSlotMachine`, `stackQueueMachine` and the PWA lifecycle machine. |
| `packages/domain/src/`        | Category taxonomy, sample kinds, errors and shared schemas.                                    |
| `apps/web/src/hosts/`         | `ComputeHost`, `JobHost`, `WorkspaceHost` and their lazy loaders.                              |
| `apps/web/src/flow/`          | The web `StepRunner`, chain bar, chain session and flow runner.                                |
| `apps/web/src/stacks/`        | Stack store (IndexedDB + OPFS), queue host, delivery and stack views.                          |
| `apps/web/src/pages/`         | Home, category, all tools, tool page, Desk, stacks, recipes, favorites, recent and privacy.    |

### The inventory CSV

`docs/plan/tool-inventory.csv` is the plan of record for page coverage. The
columns that matter when adding a page:

| Column           | Meaning                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `slug`           | The page slug to ship.                                                                        |
| `name`           | A generic name; use it as a starting point for the plain name.                                |
| `category`       | Primary `CategoryId`.                                                                         |
| `also_in`        | Extra categories.                                                                             |
| `proposed_kind`  | Heuristic: compute / job / workspace. Re-check it with the rule in §1.                        |
| `proposed_impl`  | Heuristic implementation id. Entries sharing it usually become presets of one implementation. |
| `accepts`        | File kinds the page takes.                                                                    |
| `multiple_files` | `yes` when the page takes several files.                                                      |
| `liteutils_slug` | The existing Liteutils slug, if any.                                                          |
| `status`         | `exists`, `exists-renamed`, `new` or `liteutils-only`.                                        |

`pnpm run catalog:coverage` classifies every row as `preset`,
`compatibility`, `host`, `new` or `missing`; `--check` fails if the ledger does
not balance. Use it before and after your change.
