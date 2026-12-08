# Contracts: toolkit, definitions, catalog

Reference for [REARCHITECTURE.md](./REARCHITECTURE.md). Read it in full before
Phase 1, and again before porting your first implementation. Code here is a
specification sketch. Names may change during Phase 1 if a better one appears,
but the **shapes** and the **rules** are the contract. If you change a shape,
update this file in the same commit.

Vocabulary follows [`GLOSSARY.md`](../../GLOSSARY.md).

## 1. Packages and boundaries

| Package                    | Path                          | Contains                                                                                                                                                                 | May import                                                                                                                            |
| -------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `@liteutils/toolkit` (new) | `packages/toolkit/src/`       | field builders, block types and constructors, `toText`, `defineMeta` / `defineCompute` / `defineJob` / `defineWorkspace` / `defineRecipe`, ports (§11.1), format helpers | `effect` (non-UI modules) and `@liteutils/domain` only                                                                                |
| `@liteutils/tools` (new)   | `packages/tools/src/<impl>/`  | one folder per implementation                                                                                                                                            | `@liteutils/toolkit`, `@liteutils/domain`, libraries the implementation needs; `View.ts` / `Workspace.ts` may also import `effect/ui` |
| `@liteutils/domain`        | `packages/domain/src/`        | errors, artifacts, the pipeline schemas, and the **category list** (`categories.ts`)                                                                                     | `effect`                                                                                                                              |
| `@liteutils/tools-catalog` | `packages/tools-catalog/src/` | **generated** `generated/*`, the public lookup/search API, the legacy manifest reader                                                                                    | `@liteutils/domain`, `@liteutils/toolkit` (types), `@liteutils/tools` (lazily, through `generated/registry.ts`)                       |
| `@liteutils/flow` (new)    | `packages/flow/src/`          | items, the planner, `runFlow`, the `StepRunner` service tag, the recipe v2 model, normalization and share codec (§11)                                                    | `effect` (non-UI), `@liteutils/toolkit`, `@liteutils/domain`, `fflate`                                                                |
| `@liteutils/recipes` (new) | `packages/recipes/src/`       | built-in recipes, one `defineRecipe` file each (§11.6)                                                                                                                   | `@liteutils/toolkit` only                                                                                                             |
| `apps/web`                 | `apps/web/src/`               | shell, hosts (compute, job, workspace, legacy), block renderers, worker host, the `StepRunner` layer, the stack queue, store and tray                                    | everything                                                                                                                            |

Rules:

- `packages/toolkit` and every `meta.ts`, `compute.ts` and `job.ts` use
  **erasable TypeScript only** (no `enum`, no `namespace`, no parameter
  properties). The catalog generator loads `meta.ts` with Node's built-in type
  stripping.
- `meta.ts` imports only `@liteutils/toolkit` and `@liteutils/domain`. It is
  loaded at build time for all implementations, so it must stay cheap.
- A job implementation's `index.ts` must be **worker-safe**: no `document`,
  `window`, `effect/ui` or DOM types at module scope or in `run`. The only
  exception is `runsIn: "main"`.

Package exports for `@liteutils/tools`:

```jsonc
// packages/tools/package.json (excerpt)
{
  "name": "@liteutils/tools",
  "type": "module",
  "exports": {
    "./*/meta": "./src/*/meta.ts",
    "./*": "./src/*/index.ts",
  },
}
```

## 2. Folder layout of one implementation

```
packages/tools/src/compound-interest/
  meta.ts                    # id, kind, icon, fields, presets (with copy). Eager at build time.
  index.ts                   # export default defineCompute(meta, { compute, actions?, view? })
  compute.ts                 # optional: pure functions when index.ts would grow
  View.ts                    # optional: custom result view (effect/ui), lazily imported
  compound-interest.test.ts  # golden tests (required)
```

Job implementations use `job.ts` and workspace implementations use
`Workspace.ts` in the same pattern.

## 3. Fields

The model stores every field's **raw input** (a string for typed inputs, a
boolean for toggles, an array for lists), so a half-typed `1.` survives.
`decodeValues` turns raw input into typed values right before `compute`.

```ts
// packages/toolkit/src/fields.ts
export interface VisibleWhen {
  readonly field: string
  readonly is: ReadonlyArray<string | boolean>
}

interface FieldBase<T> {
  readonly label: string
  readonly hint?: string // rendered smaller than the label, below the control
  readonly group?: string // fields with the same group render under one heading
  readonly advanced?: boolean // collapsed under "More options"
  readonly visibleWhen?: VisibleWhen
  readonly default: T
  readonly "~value"?: T // phantom, for ValuesOf
}

export interface NumberField extends FieldBase<number> {
  readonly type: "number"
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly unit?: string // suffix, e.g. "%", "years", "px"
  readonly prefix?: string // e.g. "$"
  readonly control?: "input" | "slider" // slider shows the live value and unit
}

export interface TextField extends FieldBase<string> {
  readonly type: "text"
  readonly placeholder?: string
  readonly multiline?: boolean
  readonly mono?: boolean
  readonly primary?: boolean // the main input of a text tool: big pane, accepts a dropped text file
  readonly acceptFiles?: ReadonlyArray<string> // extensions whose text content may be dropped in
  readonly maxLength?: number
}

export interface ChoiceField<V extends string = string> extends FieldBase<V> {
  readonly type: "choice"
  readonly options: ReadonlyArray<{ readonly value: V; readonly label: string }>
  readonly control?: "auto" | "segmented" | "select" | "chips" // auto: segmented for 2-4 options, else select
}

export interface ToggleField extends FieldBase<boolean> {
  readonly type: "toggle"
}
export interface ColorField extends FieldBase<string> {
  readonly type: "color"
  readonly alpha?: boolean
}
export interface DateField extends FieldBase<string> {
  // ISO date, or "today" resolved with ctx.now
  readonly type: "date"
  readonly withTime?: boolean
}

export interface ListField<Item extends Fields = Fields>
  extends FieldBase<ReadonlyArray<ValuesOf<Item>>> {
  readonly type: "list" // repeatable rows, e.g. invoice line items
  readonly item: Item
  readonly itemLabel: string
  readonly min?: number
  readonly max?: number
}

export type FieldSpec =
  | NumberField
  | TextField
  | ChoiceField
  | ToggleField
  | ColorField
  | DateField
  | ListField
export type Fields = Readonly<Record<string, FieldSpec>>
export type ValuesOf<F extends Fields> = {
  readonly [K in keyof F]: F[K] extends { readonly "~value"?: infer T } ? T : never
}

export interface FieldIssue {
  readonly field: string
  readonly message: string
}
export declare const decodeValues: <F extends Fields>(
  fields: F,
  raw: Readonly<Record<string, unknown>>,
) => { readonly values: ValuesOf<F>; readonly issues: ReadonlyArray<FieldIssue> }
```

Builders infer value types. `choice` infers the union of option values:

```ts
export declare const F: {
  number: (
    label: string,
    def: number,
    opts?: Omit<NumberField, "type" | "label" | "default">,
  ) => NumberField
  text: (
    label: string,
    def?: string,
    opts?: Omit<TextField, "type" | "label" | "default">,
  ) => TextField
  choice: <const V extends string>(
    label: string,
    def: NoInfer<V>,
    options: ReadonlyArray<readonly [value: V, label: string]>,
    opts?: Omit<ChoiceField<V>, "type" | "label" | "default" | "options">,
  ) => ChoiceField<V>
  toggle: (
    label: string,
    def?: boolean,
    opts?: Omit<ToggleField, "type" | "label" | "default">,
  ) => ToggleField
  color: (
    label: string,
    def: string,
    opts?: Omit<ColorField, "type" | "label" | "default">,
  ) => ColorField
  date: (
    label: string,
    def?: string,
    opts?: Omit<DateField, "type" | "label" | "default">,
  ) => DateField
  list: <const Item extends Fields>(
    label: string,
    item: Item,
    def: ReadonlyArray<ValuesOf<Item>>,
    opts: Omit<ListField<Item>, "type" | "label" | "default" | "item">,
  ) => ListField<Item>
}
```

Decoding rules:

- Empty or unparsable number, number out of `[min, max]`, choice not in
  options, or color not a CSS color → an issue for that field. The host shows
  issues inline under the field and **keeps the last valid result, marked
  stale**. `compute` is not called while any issue exists.
- `date: "today"` resolves to `ctx.now` in the visitor's time zone.

URL state: on compute tools, the host writes non-default values of `number`,
`choice`, `toggle`, `color` and `date` fields to the query string
(`?rate=7&years=20`) and reads them on load. **`text` and `list` values never
go in the URL**: they may be private, and links get shared.

## 4. Results and blocks

```ts
// packages/toolkit/src/blocks.ts
export type Tone = "neutral" | "good" | "warn" | "bad"
export type CodeLanguage =
  | "text"
  | "json"
  | "css"
  | "html"
  | "xml"
  | "svg"
  | "sql"
  | "yaml"
  | "js"
  | "ts"
  | "markdown"
  | "csv"

export type Block =
  | {
      readonly kind: "metric"
      readonly label: string
      readonly value: string
      readonly caption?: string
      readonly tone?: Tone
    }
  | {
      readonly kind: "stats"
      readonly items: ReadonlyArray<{
        readonly label: string
        readonly value: string
        readonly caption?: string
        readonly tone?: Tone
      }>
    }
  | {
      readonly kind: "table"
      readonly title?: string
      readonly columns: ReadonlyArray<{ readonly label: string; readonly align?: "start" | "end" }>
      readonly rows: ReadonlyArray<ReadonlyArray<string>>
      readonly csvName?: string
    }
  | {
      readonly kind: "chart"
      readonly title: string
      readonly type: "bar" | "stacked-bar" | "line" | "pie"
      readonly categories: ReadonlyArray<string>
      readonly series: ReadonlyArray<{
        readonly label: string
        readonly values: ReadonlyArray<number>
      }>
      readonly format: "number" | "currency" | "percent"
      readonly currency?: string
    }
  | {
      readonly kind: "code"
      readonly language: CodeLanguage
      readonly code: string
      readonly fileName?: string
    }
  | {
      readonly kind: "text"
      readonly text: string
      readonly mono?: boolean
      readonly fileName?: string
    }
  | {
      readonly kind: "diff"
      readonly lines: ReadonlyArray<{ readonly op: "add" | "del" | "same"; readonly text: string }>
    }
  | { readonly kind: "json"; readonly value: unknown }
  | {
      readonly kind: "swatches"
      readonly colors: ReadonlyArray<{ readonly value: string; readonly label?: string }>
    }
  | {
      readonly kind: "list"
      readonly items: ReadonlyArray<{
        readonly primary: string
        readonly secondary?: string
        readonly copy?: string
      }>
    }
  | { readonly kind: "svg"; readonly svg: string; readonly alt: string; readonly fileName?: string }
  | { readonly kind: "html"; readonly html: string; readonly sanitized: true } // must already be sanitized by the tool
  | {
      readonly kind: "file"
      readonly name: string
      readonly mime: string
      readonly data: Blob
      readonly caption?: string
    }
  | {
      readonly kind: "notice"
      readonly tone: "info" | "warn" | "error"
      readonly title: string
      readonly body?: string
    }

export interface Result {
  readonly blocks: ReadonlyArray<Block>
  readonly primaryText?: string // what Copy copies and a recipe step passes on
}

/** Plain-text rendering for Copy, Recipes and "Save to Desk" when primaryText is absent. */
export declare const toText: (result: Result) => string
```

Rules:

- Blocks are structured-cloneable data. No functions, no class instances
  except `Blob`.
- **Order is meaning**: the first block is the answer. A calculator starts with
  its `metric`, and a text transform starts with its `text` or `code`.
- **Show results, not inputs**: do not echo field values back as stats
  ("Starting principal: $10,000").
- Invalid but expected input (an unparsable JSON paste) returns a `notice`
  with tone `error` and a useful message. It never throws. A throw in
  `compute` is a bug, and the host shows a generic error plus a console
  report.
- The host converts `file` blocks into `FileArtifact`s (object URLs owned by
  the tool's Scope, as today) before rendering. Renderers choose by MIME:
  image, audio, video and PDF get previews, and anything else gets a
  download card.
- `html` is rendered in a sandboxed container. The tool is responsible for
  sanitizing (Markdown preview, invoice paper).

Constructors keep tool code short: `B.metric(label, value, opts?)`,
`B.stats([[label, value], ...])`, `B.table(columns, rows, opts?)`,
`B.chart(...)`, `B.code(language, code, opts?)`, `B.text(text, opts?)`,
`B.notice(tone, title, body?)`, `B.file(name, mime, data, opts?)` and so on.
Formatting helpers move from `packages/tools-catalog/src/impl/core.ts` into
`toolkit/format.ts`: `fmt.number`, `fmt.currency(value, code)`, `fmt.percent`,
`fmt.bytes` and `fmt.duration`.

## 5. Meta and presets

```ts
// packages/toolkit/src/define.ts
export type Kind = "compute" | "job" | "workspace"
export type AcceptToken =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "zip"
  | "font"
  | "svg"
  | "csv"
  | "json"
  | "text"
  | "markdown"
  | "docx"
  | "pptx"
  | "any"

export interface PresetCopy {
  readonly faq: ReadonlyArray<{ readonly q: string; readonly a: string }> // at least 1, original copy
  readonly howTo?: ReadonlyArray<string> // 2-5 short steps
  readonly example?: string // one concrete run
}

export interface Preset<V> {
  readonly slug: string // stable URL; never rename without legacySlugs
  readonly name: string // plain and searchable: "Merge PDF", "Compound Interest"
  readonly description: string // <= 120 chars, original, no trailing period required
  readonly category: CategoryId
  readonly alsoIn?: ReadonlyArray<CategoryId>
  readonly keywords: ReadonlyArray<string> // what people type; synonyms welcome
  readonly icon?: IconName // defaults to the implementation icon
  readonly featured?: boolean
  readonly defaults?: Partial<V> // starting values
  readonly locked?: Partial<V> // fixed and hidden
  readonly seo?: { readonly title?: string; readonly description?: string }
  readonly copy: PresetCopy
  readonly legacySlugs?: ReadonlyArray<string> // old URLs that 301 here
}

interface MetaBase<F extends Fields> {
  readonly id: string // folder name, kebab-case
  readonly icon: IconName
  readonly fields: F
  readonly presets: readonly [Preset<ValuesOf<F>>, ...ReadonlyArray<Preset<ValuesOf<F>>>]
  // Chaining and saved values (§11). These live in meta.ts, not index.ts, so the
  // recipe editor can migrate and show a step without loading the tool's code.
  readonly version?: number // default 1; bump when a field id, type or meaning changes
  readonly migrate?: (
    old: Readonly<Record<string, unknown>>,
    from: number,
  ) => Record<string, unknown>
  readonly legacyOptions?: (
    options: Readonly<Record<string, string>>, // a v1 recipe step's string options
    legacySlug: string,
  ) => Partial<ValuesOf<F>> // required when the implementation replaces a legacy tool
  readonly chain?: false // opt out of recipes and stacks (rare: e.g. a tool that only makes sense live)
}

export interface ComputeMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "compute"
  readonly layout?: "form" | "split-text" | "hero" // form: inputs | results; split-text: text in | text out; hero: generator
  readonly nondeterministic?: boolean // uses ctx.random or ctx.now: never prerender the result
  readonly accepts?: ReadonlyArray<AcceptToken> // text formats a primary text field takes from a dropped file
  readonly output?: TextFormat // format of primaryText when chained; default "text"
}

export interface FileAccept {
  readonly tokens: ReadonlyArray<AcceptToken>
  readonly mimes: ReadonlyArray<string>
  readonly extensions: ReadonlyArray<string>
  readonly multiple: boolean
  readonly min?: number
  readonly max?: number
}

export interface JobMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "job"
  readonly accepts: FileAccept
  readonly sample?: SampleKind // existing kinds from @liteutils/domain
  readonly primaryAction: string // "Merge", "Compress", "Convert"
  readonly live?: boolean // re-run on field change for small inputs (see job host)
  readonly produces: Produces // what run() returns, for chaining (§11)
}

/** What a job (or a workspace batch run) gives the next step. */
export type Produces =
  | {
      readonly type: "files"
      readonly tokens: ReadonlyArray<AcceptToken>
      readonly arity: "one" | "many"
    }
  | { readonly type: "text"; readonly format: TextFormat } // e.g. PDF to Text

export interface WorkspaceMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "workspace"
  readonly accepts?: FileAccept
  readonly sample?: SampleKind
  readonly produces?: Produces // required when the definition has `batch`
}

export declare const defineMeta: <
  const F extends Fields,
  M extends ComputeMeta<F> | JobMeta<F> | WorkspaceMeta<F>,
>(
  meta: M & { fields: F },
) => M
```

`CategoryId` comes from `@liteutils/domain` (`packages/domain/src/categories.ts`,
a hand-written `as const` list, see REARCHITECTURE 2.1). `IconName` is the union
of icon names. Move the name list (names only) from `apps/web/src/Icon.ts` into
`packages/toolkit/src/icons.ts`. The SVG paths stay in the web app, and
`Icon.ts` is typed against that list. A typo in either is a compile error.
Neither may live in `tools-catalog`: it depends on `tools`, which depends on
`toolkit`, so that would be a cycle.

## 6. Definitions by kind

```ts
export interface ComputeContext {
  readonly now: Date
  readonly random: () => number // crypto-backed in the browser; only when meta.nondeterministic
  readonly presetSlug: string
  readonly locale: string
}

export interface ComputeDefinition<F extends Fields> {
  readonly meta: ComputeMeta<F>
  readonly compute: (values: ValuesOf<F>, ctx: ComputeContext) => Result
  readonly actions?: Readonly<
    Record<
      string,
      {
        readonly label: string // "Download PDF", "Download PNG"
        readonly run: (
          values: ValuesOf<F>,
          ctx: ComputeContext,
        ) => Promise<Extract<Block, { kind: "file" }>>
      }
    >
  >
  readonly view?: () => Promise<{ readonly default: CustomResultView }> // optional; lazy
}

export interface JobContext {
  readonly signal: AbortSignal // check between steps; throw a DOMException "AbortError" when aborted
  readonly progress: (pct: number, stage: string) => void
}

export interface JobDefinition<F extends Fields> {
  readonly meta: JobMeta<F>
  readonly runsIn: "worker" | "main"
  readonly run: (
    input: {
      readonly files: ReadonlyArray<File>
      readonly values: ValuesOf<F>
      readonly presetSlug: string
    },
    ctx: JobContext,
  ) => Promise<Result>
  readonly inspect?: (
    file: File,
  ) => Promise<ReadonlyArray<{ readonly label: string; readonly value: string }>> // main thread, per staged file: "12 pages", "1920 × 1080"
}

export interface WorkspaceBatch<F extends Fields> {
  readonly runsIn: "worker" | "main" // the same lanes as a job
  readonly run: JobDefinition<F>["run"]
}

export interface WorkspaceDefinition<F extends Fields> {
  readonly meta: WorkspaceMeta<F>
  readonly component: () => Promise<{ readonly default: WorkspaceComponent }>
  // Optional non-interactive run with the same signature as a job's run. Only
  // workspaces with `batch` can be recipe steps or stacked (ADR 0010), e.g.
  // Redact PDF by search terms, or Trim Audio by start and end times.
  readonly batch?: WorkspaceBatch<F>
}
```

`defineCompute(meta, impl)`, `defineJob(meta, impl)` and
`defineWorkspace(meta, impl)` return these objects. Each `index.ts` has exactly
one `export default`.

### Workspace component contract

A workspace component is an `effect/ui` `Html.component`. Parent/child
communication uses the framework's own mechanism: the child calls `$.emit(...)`
and the shell handles it with `onEmit`. See the doc comments in
`effect/src/ui/Component.ts`.

```ts
// A workspace is an editor, so it gets the bytes, not only file metadata.
interface StagedFile {
  id: string
  name: string
  size: number
  mime: string
  file: File
}

// Props the shell passes in. `@liteutils/toolkit` exports these as
// `WorkspaceComponentProps`; the component declares the matching Schema.
{
  presetSlug: string
  values: Record<string, unknown>      // preset defaults merged with locked values
  staged: ReadonlyArray<StagedFile>    // files staged through the shell's dropzone or the Desk
  invoke: { readonly action: string; readonly nonce: number } | null  // a header action was clicked
}
// Events the component emits (`WorkspaceComponentEvent`)
ActionsChanged({ actions: ReadonlyArray<{ id: string; label: string; primary?: boolean; disabledReason?: string }> })
StatusChanged({ text: string; tone: "idle" | "busy" | "done" | "error" })
OutputsReady({ blocks: ReadonlyArray<Block> })   // the shell offers Save to Desk / Download
```

`packages/tools` may import `effect` and `effect/ui` in `Workspace.ts` (CONTRACTS
§1). `@liteutils/toolkit` exports the plain props/event types, so the host can
consume the lazily loaded component without `packages/tools` importing
`apps/web` and without the toolkit importing `effect/ui`.

## 7. Catalog generation

`node scripts/catalog/build.ts` (wired as `pnpm catalog`):

1. Import `packages/tools/src/*/meta.ts`.
2. Read the legacy `packages/tools-catalog/src/catalog.json` and add every slug
   with no new preset as kind `legacy`. Map its drawer to the new category
   with the table in `categories.ts`, and take its display name from
   `scripts/catalog/legacy-names.ts` (plain names, ADR 0005) when present.
3. Validate (fail the build with the slug and the reason):
   - slugs are unique across presets and `legacySlugs`
   - `category` and `alsoIn` exist
   - `defaults` and `locked` keys exist in `fields`
   - `description` is between 20 and 120 chars
   - at least 3 keywords
   - at least 1 FAQ
   - no placeholder copy (`/coming soon|not implemented|\btodo\b|\bstub\b|lorem/i`
     outside the lorem tool)
   - no two presets share a name
4. Write:
   - `packages/tools-catalog/src/generated/index.json`: one `IndexEntry` per
     tool page, sorted by slug.
   - `packages/tools-catalog/src/generated/registry.ts`: one entry per
     implementation, `"<impl>": { meta: () => import("@liteutils/tools/<impl>/meta"),
load: () => import("@liteutils/tools/<impl>") }`. The recipe editor and the
     recipe migration load only `meta`.
   - Built-in recipes from `packages/recipes/src/*.ts`, validated per §11.6
     and written into `index.json` as `kind: "recipe"` entries.
   - `apps/web/public/sitemap.xml` and `apps/web/public/_redirects` (category
     legacy ids, `legacySlugs`, and the existing tool redirects).
5. Print a coverage line: `pages N · implementations M · legacy L · recipes R`.

```ts
export interface IndexEntry {
  readonly slug: string
  readonly name: string
  readonly description: string
  readonly category: CategoryId
  readonly alsoIn: ReadonlyArray<CategoryId>
  readonly keywords: ReadonlyArray<string>
  readonly icon: IconName
  readonly kind: Kind | "legacy" | "recipe" // "recipe": a built-in recipe page (§11.6)
  readonly impl: string // "" for recipes
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly featured: boolean
  readonly io: Io | null // derived by the generator (§11.1); null when not chainable
  readonly steps?: ReadonlyArray<string> // recipes only: the step tool slugs, for "Recipes using this tool"
}
```

`pnpm catalog:check` runs the generator into a temp dir and fails if the
committed files differ. CI runs it before typecheck.

## 8. Worked example: compute (Compound Interest)

```ts
// packages/tools/src/compound-interest/meta.ts
import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "compound-interest",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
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
    deposit: F.number("Regular deposit", 200, { min: 0, step: 10, prefix: "$" }),
    depositEvery: F.choice("Deposit every", "month", [
      ["month", "Month"],
      ["year", "Year"],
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
      legacySlugs: [],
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

```ts
// packages/tools/src/compound-interest/index.ts
import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const PERIODS = { yearly: 1, quarterly: 4, monthly: 12, daily: 365 } as const

export default defineCompute(meta, {
  compute: (v) => {
    const n = PERIODS[v.compounding]
    const perPeriodDeposit = v.depositEvery === "month" ? (v.deposit * 12) / n : v.deposit / n
    let balance = v.principal
    let paidIn = v.principal
    const years: Array<string> = []
    const paidSeries: Array<number> = []
    const interestSeries: Array<number> = []
    for (let year = 1; year <= v.years; year += 1) {
      for (let p = 0; p < n; p += 1) {
        balance = balance * (1 + v.rate / 100 / n) + perPeriodDeposit
        paidIn += perPeriodDeposit
      }
      years.push(`Y${year}`)
      paidSeries.push(paidIn)
      interestSeries.push(balance - paidIn)
    }
    const apy = (1 + v.rate / 100 / n) ** n - 1
    return {
      primaryText: fmt.currency(balance, "USD"),
      blocks: [
        B.metric(`Balance after ${v.years} years`, fmt.currency(balance, "USD")),
        B.stats([
          ["You put in", fmt.currency(paidIn, "USD")],
          ["Interest earned", fmt.currency(balance - paidIn, "USD")],
          ["Effective annual rate", fmt.percent(apy, 3)],
        ]),
        B.chart({
          title: "Where the balance comes from",
          type: "stacked-bar",
          categories: years,
          series: [
            { label: "Paid in", values: paidSeries },
            { label: "Interest", values: interestSeries },
          ],
          format: "currency",
          currency: "USD",
        }),
        B.table(
          [
            { label: "Year" },
            { label: "Paid in", align: "end" },
            { label: "Interest", align: "end" },
            { label: "Balance", align: "end" },
          ],
          years.map((y, i) => [
            y,
            fmt.currency(paidSeries[i]!, "USD"),
            fmt.currency(interestSeries[i]!, "USD"),
            fmt.currency(paidSeries[i]! + interestSeries[i]!, "USD"),
          ]),
          { csvName: "compound-interest.csv" },
        ),
      ],
    }
  },
})
```

```ts
// packages/tools/src/compound-interest/compound-interest.test.ts
import { describe, expect, it } from "vitest"
import { runPresetDefaults, computeWith } from "@liteutils/toolkit/testing"
import definition from "./index.ts"

describe("compound-interest", () => {
  it("every preset produces an answer from its defaults", () => {
    for (const result of runPresetDefaults(definition)) {
      expect(result.blocks[0]?.kind).toBe("metric")
    }
  })
  it("matches a known value", () => {
    const result = computeWith(definition, {
      principal: 1000,
      rate: 5,
      years: 10,
      compounding: "yearly",
      deposit: 0,
    })
    expect(result.primaryText).toBe("$1,628.89")
  })
})
```

## 9. Worked example: presets with locked values (JSON studio)

```ts
// packages/tools/src/json-studio/meta.ts (excerpt)
fields: {
  input: F.text("JSON", SAMPLE, { multiline: true, mono: true, primary: true, acceptFiles: [".json"] }),
  mode: F.choice("Mode", "format", [["format", "Format"], ["minify", "Minify"], ["validate", "Validate"]]),
  indent: F.choice("Indent", "2", [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tab"]], { visibleWhen: { field: "mode", is: ["format"] } }),
  sortKeys: F.toggle("Sort keys", false),
},
presets: [
  { slug: "json-format", name: "JSON Formatter", legacySlugs: [], category: "developer", alsoIn: ["data"], /* … */ copy: { faq: [/* … */] } },
  { slug: "json-minifier", name: "JSON Minifier", category: "developer", locked: { mode: "minify" }, /* … */ copy: { faq: [/* … */] } },
  { slug: "json-validator", name: "JSON Validator", category: "developer", locked: { mode: "validate" }, /* … */ copy: { faq: [/* … */] } },
],
```

`json-minifier` hides the Mode switch and the Indent field (Indent is only
visible for `format`).

## 10. Worked example: job (Merge PDF)

```ts
// packages/tools/src/pdf-merge/meta.ts (excerpt)
kind: "job",
primaryAction: "Merge",
accepts: { tokens: ["pdf"], mimes: ["application/pdf"], extensions: [".pdf"], multiple: true, min: 2 },
sample: "pdf",
produces: { type: "files", tokens: ["pdf"], arity: "one" },
fields: {
  ranges: F.list("Page ranges", { range: F.text("Pages", "", { placeholder: "all, or 1-3, 5" }) }, [], { itemLabel: "File", advanced: true }),
  outputName: F.text("File name", "merged.pdf"),
},
```

```ts
// packages/tools/src/pdf-merge/index.ts
import { B, defineJob } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => [{ label: "Pages", value: String(await countPages(file)) }],
  run: async ({ files, values }, ctx) => {
    const { PDFDocument } = await import("pdf-lib")
    const out = await PDFDocument.create()
    for (const [index, file] of files.entries()) {
      if (ctx.signal.aborted) throw new DOMException("Cancelled", "AbortError")
      ctx.progress(Math.round((index / files.length) * 100), `Adding ${file.name}`)
      const doc = await PDFDocument.load(await file.arrayBuffer())
      const pages = await out.copyPages(doc, pickPages(doc, values.ranges[index]?.range))
      for (const page of pages) out.addPage(page)
    }
    const bytes = await out.save()
    return {
      blocks: [
        B.file(
          values.outputName,
          "application/pdf",
          new Blob([bytes], { type: "application/pdf" }),
        ),
        B.stats([
          ["Files", String(files.length)],
          ["Pages", String(out.getPageCount())],
        ]),
      ],
    }
  },
})
```

The job host stages files, shows a file card per file with the `inspect`
facts, lets the visitor reorder them (the order of `files` is the visible
order), puts **Merge** in the tool header, streams `progress` to the
progress card and the status line, and renders the `file` block as a PDF
preview with Download.

## 11. Chaining: ports, plans, recipes and stacks

Decision records: [ADR 0010](../adr/0010-recipes-are-typed-chains-on-one-engine.md)
(recipes) and [ADR 0011](../adr/0011-stacks-are-background-runs.md) (stacks).
New package: `@liteutils/flow` (`packages/flow/src/`). It may import
`@liteutils/toolkit`, `@liteutils/domain` and `effect`, never `effect/ui` or the
DOM, so the planner and the engine are unit-testable in Node.

### 11.1 Ports

```ts
// packages/toolkit/src/ports.ts
export type TextFormat =
  | "text"
  | "json"
  | "csv"
  | "tsv"
  | "markdown"
  | "html"
  | "xml"
  | "yaml"
  | "css"
  | "js"
  | "sql"
  | "svg"

export type Port =
  | { readonly type: "none" } // takes nothing (a generator) or gives nothing chainable
  | { readonly type: "text"; readonly formats: ReadonlyArray<TextFormat> } // in: [] = any text; out: exactly one
  | {
      readonly type: "files"
      readonly tokens: ReadonlyArray<AcceptToken>
      readonly arity: "one" | "many"
    }
  | { readonly type: "unknown" } // legacy tools only: checked at run time

export interface Io {
  readonly in: Port
  readonly out: Port
}
```

The generator derives `io` for every index entry. Nobody writes it by hand.

| Kind                   | `in`                                                                   | `out`                                     |
| ---------------------- | ---------------------------------------------------------------------- | ----------------------------------------- |
| compute, primary field | text, formats from the text tokens in `accepts` (none = any)           | text, `[meta.output ?? "text"]`           |
| compute, no primary    | none (a calculator or generator can only be a first step)              | text when `meta.output` is set, else none |
| job                    | files, `accepts.tokens`, arity `many` if `accepts.multiple` else `one` | from `produces`                           |
| workspace with `batch` | as job                                                                 | from `produces`                           |
| workspace without      | `io: null` (not chainable)                                             |                                           |
| legacy                 | text or files from the old manifest's input mode and accept list       | unknown                                   |
| `chain: false`         | `io: null`                                                             |                                           |

### 11.2 Items

Values that flow between steps:

```ts
// packages/flow/src/item.ts
export type Item =
  | {
      readonly type: "text"
      readonly id: string
      readonly source: string // id of the stack input it descends from ("" outside stacks)
      readonly format: TextFormat
      readonly text: string
      readonly path: string // naming hint: "notes/report.md"
    }
  | {
      readonly type: "file"
      readonly id: string
      readonly source: string
      readonly file: File
      readonly path: string // relative path, keeps folders from a folder pick: "2024/trip/a.jpg"
    }
```

A step's `Result` becomes items like this: `file` blocks become file items,
`primaryText` (or `toText(result)`) becomes one text item, and any other blocks
stay attached to the step's result for display only.

### 11.3 Planner

```ts
// packages/flow/src/plan.ts
export type FlowInput =
  | { readonly type: "text" }
  | { readonly type: "files"; readonly tokens: ReadonlyArray<AcceptToken>; readonly count: number }
  | { readonly type: "none" }

export interface PlannedStep {
  readonly stepId: string
  readonly tool: string // preset slug
  readonly impl: string
  readonly kind: Kind | "legacy"
  readonly mode: "each" | "all" // each: one run per item; all: one run with every item
  readonly adapt: "none" | "text-to-file" | "file-to-text"
}

export interface PlanIssue {
  readonly stepId: string
  readonly code:
    | "incompatible"
    | "needs-input"
    | "first-only"
    | "unknown-tool"
    | "not-chainable"
    | "too-few"
  readonly message: string // written for visitors: "Merge PDF takes PDFs, but Resize Image gives images."
  readonly fixes: ReadonlyArray<string> // up to 3 preset slugs that bridge the gap, featured first
}

export interface Plan {
  readonly steps: ReadonlyArray<PlannedStep>
  readonly issues: ReadonlyArray<PlanIssue>
  readonly output: Port
}

export declare const plan: (
  steps: ReadonlyArray<RecipeStep>,
  lookup: (slug: string) => IndexEntry | undefined,
  input: FlowInput,
) => Plan
```

Rules, applied to each connection (previous `out` or the flow input → next
`in`):

- **text → text** fits. A wrong format (CSV into a JSON-only tool) is an
  `incompatible` issue, with fixes such as `csv-to-json`.
- **text → files** fits through `text-to-file` when a token matches the format
  (`json → json`, `csv → csv`, `markdown → markdown`, `svg → svg`, any → `text`).
  The file is named `<path stem>.<ext>`.
- **files → text** fits through `file-to-text` when every token is text-like
  (`text`, `csv`, `json`, `markdown`, `svg`). Otherwise it is `incompatible`,
  with fixes such as `pdf-to-text`.
- **files → files** fits when the tokens intersect or either side has `any`.
- **unknown** fits anything, and the run checks it.
- `in: none` is a `first-only` issue anywhere but step 1. `io: null` is
  `not-chainable`.
- **Mode**: `in` arity `one` or text means `each`. Arity `many` means `all`,
  unless the step overrides it with `mode: "each"` (compress each PDF on its
  own instead of merging). `too-few` when an `all` step's `accepts.min` cannot
  be met by the item count.
- Fixes come from the index: entries whose `in` fits the left side and whose
  `out` fits the right side.

The planner is pure and synchronous. The editor calls it on every change.

### 11.4 Engine and step runner

```ts
// packages/flow/src/engine.ts
export class StepRunner extends Context.Service<
  StepRunner,
  {
    readonly run: (
      step: PlannedStep,
      values: Readonly<Record<string, unknown>>,
      items: ReadonlyArray<Item>, // one item for `each`, all of them for `all`
      ctx: {
        readonly signal: AbortSignal
        readonly progress: (pct: number, stage: string) => void
      },
    ) => Effect.Effect<
      { readonly result: Result; readonly items: ReadonlyArray<Item> },
      StepFailure
    >
  }
>()("@liteutils/flow/StepRunner") {}

export type FlowEvent =
  | { readonly type: "StepStarted"; readonly stepId: string; readonly source: string }
  | {
      readonly type: "StepProgress"
      readonly stepId: string
      readonly source: string
      readonly pct: number
      readonly stage: string
    }
  | {
      readonly type: "StepDone"
      readonly stepId: string
      readonly source: string
      readonly result: Result
      readonly items: ReadonlyArray<Item>
    }
  | {
      readonly type: "StepFailed"
      readonly stepId: string
      readonly source: string
      readonly message: string
    }
  | { readonly type: "FlowDone"; readonly items: ReadonlyArray<Item> }

export declare const runFlow: (
  plan: Plan, // must have no issues
  values: ReadonlyMap<string, Readonly<Record<string, unknown>>>, // stepId → decoded values
  inputs: ReadonlyArray<Item>,
  options: { readonly fanIn: "stop" | "skip-failed" },
) => Stream.Stream<FlowEvent, never, StepRunner>
```

- **Failure isolation**: a failure ends only that item's lineage. An `all`
  step waits for every lineage. With `fanIn: "stop"` (the default) it fails
  with "2 of 10 inputs failed. Retry them, or continue without them". With
  `"skip-failed"` it runs on the survivors.
- The web app provides `StepRunner`, which routes by kind:
  - compute: decode the values, call `compute` on the main thread with the
    text item in the primary field
  - job, and workspace `batch`: the worker pool (ADR 0007), or the main thread
    when `runsIn: "main"`
  - legacy: today's `ToolExecutor.run({ toolSlug, engineId, files, text, options })`
    with the string options. Removed in Phase 9.
- The tool page, the recipe host and the stack queue all run through
  `runFlow`. A tool page run is a one-step flow.

### 11.5 Recipes v2

```ts
// packages/flow/src/recipe.ts
export interface RecipeStep {
  readonly id: string
  readonly tool: string // preset slug
  readonly impl: string // implementation id, or "legacy"
  readonly v: number // the implementation version the values were saved with
  readonly values: Readonly<Record<string, unknown>> // raw values (CONTRACTS §3), all fields
  readonly mode?: "each" | "all"
  readonly ask?: ReadonlyArray<string> // field ids asked on every run ("recipe options")
  readonly off?: boolean // disabled but kept in place
}

export interface Recipe {
  readonly schema: 2
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly steps: ReadonlyArray<RecipeStep>
  readonly output: {
    readonly naming: string // template: "{name}", "{ext}", "{index}", "{date}"; default "{name}.{ext}"
    readonly deliver: "auto" | "zip" | "files" | "desk" | "folder" // auto: one file → download, many → zip
  }
  readonly origin: "user" | "shared" | "builtin"
  readonly builtinSlug?: string
  readonly createdAt: number
  readonly updatedAt: number
}
```

Storage: localStorage key `liteutils-recipes-v2`. Recipes are small, and
`localStorage` is what v1 uses. Built-in recipes are not copied into storage.
They come from the index, and "Customize" saves a user copy.

**Normalizing on read** (`normalizeRecipe`, async because it loads metas
through the registry), in order, per step:

1. A v1 step (`{ kind?, toolSlug, options }`) becomes a v2 step with
   `impl: "legacy"` and `values: options`.
2. A slug listed in some preset's `legacySlugs` is retargeted to that preset.
3. `impl: "legacy"` and the slug now belongs to a new implementation:
   `values = meta.legacyOptions(options, oldSlug)` merged over the preset
   defaults, and `v = meta.version`.
4. `v < meta.version`: `values = meta.migrate(values, v)`.
5. A v1 `transform` step becomes the matching preset through the table in
   `packages/flow/src/legacyTransforms.ts` (`uppercase` → `case-converter` with
   case upper, `dedupe-lines` → `remove-duplicate-lines`, `replace` →
   `find-replace` and so on). All eight operations map to ported presets, so
   there is no transform execution fallback: a step whose operation has no
   mapping stays as `legacy-transform` and the planner reports `unknown-tool`.
6. A v1 `output` step is removed, and its `filename` option becomes
   `output.naming` with `deliver: "files"`.
7. An unknown slug stays in place. The planner reports `unknown-tool`, and the
   editor offers Remove or Replace.

Normalizing is idempotent, and the result is written back on the next save.
One mapping is recipe-only: `LEGACY_RECIPE_TOOL_TARGETS` in
`packages/flow/src/legacyTransforms.ts` retargets `audio-trimmer` steps to
`extract-audio` and applies its `legacyOptions`. It is not a `legacySlugs`
entry, so `/tools/audio-trimmer` still belongs to the frozen page until its
workspace is ported.

**Share links**: `#recipe=r2.<base64url(gzip(JSON))>`. The JSON omits `id`,
timestamps and `origin`. By default, values of `text` and `list` fields are
**left out** ("Include text values" is off in the share dialog), because they
may be private. `gz.` (v1 compressed) and plain base64 (v1 original) links keep
decoding forever and go through the normalization above.

### 11.6 Built-in recipes

Built-in recipes live in `packages/recipes/src/<slug>.ts`, one
`defineRecipe` file each. `defineRecipe` lives in `@liteutils/toolkit` and is
UI-free. `@liteutils/recipes` imports only the toolkit; the catalog generator
loads `BUILTIN_RECIPES` and writes one index entry per recipe.

```ts
// packages/recipes/src/web-ready-images.ts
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
    faq: [{ q: "Will it keep the folder layout?", a: "Yes, folder picks keep relative paths." }],
  },
})
```

The values are the current fields of the live presets. The example in earlier
drafts used `fit: "inside"`, which is not a field of `image-resize`; the
current fields are `mode`, `width`, `height`, `percent` and `lockAspect`, and
`image-convert` takes `format` and `quality`. The generator rejects stale field
ids rather than letting a public page ship a value nothing reads.

**The transitional legacy step.** A recipe step may set `allowLegacy: true`
only when its `tool` is still a frozen legacy page, and only the generator
accepts this contract. The one current case is `pdf-redact`; `pdf-flatten` is
already a ported job. The recipe step looks like this:

```ts
{
  tool: "pdf-redact",
  allowLegacy: true,
  ask: ["search"],
  values: {
    search: "Account number",
    matchCase: "false",
    wholeWord: "false",
    pages: "all",
    dpi: "150",
    padding: "2",
    outputName: "redacted.pdf",
  },
}
```

Rules for that narrow exception:

- The slug must be `kind: "legacy"` in the generated index and have a frozen
  manifest in `catalog.json`. A new preset cannot opt into the legacy path.
- `allowLegacy` on a non-legacy step is a build error. Ordinary saved recipes
  and tool pages cannot use it at all.
- The values are a complete string record of the frozen manifest's fields. The
  generator rejects unknown keys, missing fields, non-string values, a checkbox
  other than `"true"`/`"false"`, a number outside the manifest range, and a
  value outside a select's choices.
- The generator derives the step's ports from the frozen manifest (via the
  legacy entry's `io`) and runs `plan` against those ports. Runtime keeps
  `impl: "legacy"` and the existing legacy `StepRunner`; Phase 7 replaces the
  page and removes the opt-in. No `pdf-redact` port is part of this phase.

`audio-trimmer` is different: its recipe steps move to the live
`extract-audio` preset through `LEGACY_RECIPE_TOOL_TARGETS` in
`packages/flow/src/legacyTransforms.ts`, so a saved v1/v2 step keeps working.
It is deliberately not a `legacySlugs` entry, because that would redirect
`/tools/audio-trimmer` while the old page is still the live tool.

The generator fails the build when:

- a recipe slug is not kebab-case, is reserved (`new`, `edit`, `mine`), or
  collides with a tool or `legacySlugs` alias
- a step's slug is not a preset, or `allowLegacy` is missing for a legacy page
- a value key is not a field of that step, a lock overrides it, or a value does
  not decode
- an `ask` id is unknown, locked, repeated or the primary text field
- `plan(steps, lookup, firstStepInput)` has any issue, including an unknown
  tool, a first-only or non-chainable step, `too-few`, or a link the ports do
  not allow
- the output naming has an unknown placeholder, or `deliver` is not
  `auto`, `zip`, `files`, `desk` or `folder`
- the copy rules of §7 fail (description length, three keywords, two to five
  how-to steps, at least one FAQ, no placeholder copy)

For every accepted recipe it writes one `IndexEntry` (`kind: "recipe"`,
`impl: ""`, `steps` = the step slugs, `io` = the first step's `in` and the
plan's `output`) and prerenders `/recipes/<slug>` with the authored how-to and
FAQ. Recipe entries are kept out of `TOOL_INDEX`, tool lookup, counts, ranking
and the planner. `RECIPE_INDEX`, `getRecipe` and `recipeHref` are the public
recipe API. Built-ins are not copied into `localStorage`; **Customize** saves a
user copy, and the v1 starters are no longer seeded (an exact v2 starter copy
already saved on a device stays there).

### 11.7 Stacks

```ts
// apps/web/src/stacks/stackStore.ts
export interface StackRecord {
  readonly id: string
  readonly name: string // "Compress Image · 48 files"
  readonly source:
    | { readonly type: "tool"; readonly step: RecipeStep } // a snapshot: later edits do not change a stack
    | { readonly type: "recipe"; readonly recipe: Recipe }
  readonly delivery: Recipe["output"]
  readonly fanIn: "stop" | "skip-failed"
  readonly status: "running" | "paused" | "done" | "cancelled"
  readonly createdAt: number
  readonly settledAt?: number
  readonly items: ReadonlyArray<StackItem>
  readonly combined?: StackItem // the output of a final `all` step (e.g. one merged PDF)
}

export interface StackItem {
  readonly id: string
  readonly path: string // relative input path
  readonly size: number
  readonly status:
    | "queued"
    | "running"
    | "done"
    | "failed"
    | "interrupted"
    | "skipped"
    | "cancelled"
  readonly step: number // the current or failing step index
  readonly pct: number
  readonly error?: string
  readonly outputs: ReadonlyArray<{
    readonly path: string
    readonly size: number
    readonly mime: string
  }>
}
```

Persistence:

- IndexedDB database `liteutils-stacks`, store `stacks`, one record per stack.
  Item updates are batched and written at most every 500 ms.
- OPFS `stacks/<stackId>/in/<itemId>` holds the input bytes, written when the
  stack is created so Retry works after a reload.
  `stacks/<stackId>/out/<itemId>/<output path>` holds the outputs. Use the same
  `createWritable` approach as `deskStore.ts`, or the result of spike 0.5.
- Lifecycle, run on app start and when a stack settles:
  - inputs are deleted once every item has settled and no Retry is pending
  - outputs are deleted 7 days after `settledAt`, or on Clear
  - `running` items found on start become `interrupted`
- Before creating a stack, check `navigator.storage.estimate()`. If the
  inputs plus an estimated output (1× input) do not fit, offer "Run without
  keeping files". That is an in-memory stack, lost on reload, labelled as
  such.

**Queue**: `stackQueueMachine` in `packages/machines`, created once in
`entry-client.ts` next to the workspace and PWA actors. It owns every stack.
It follows `scripts/check-xstate-patterns.mjs`.

- Scheduling: FIFO across stacks. Job items run on the worker pool (pool size
  `max(1, min(4, hardwareConcurrency − 1))`), with one slot kept for the tool
  page when the pool has more than one. With a single slot, a tool-page run
  goes before the next stack item. At most one `runsIn: "main"` item at once. Compute
  items run on the main thread in slices that yield between items.
- Memory guard: the bytes of inputs in flight stay under
  `min(512 MB, deviceMemory GB × 128 MB)`. A single larger item runs alone.
- Commands: `Create`, `Pause`, `Resume`, `Cancel` (running items abort, queued
  items become `cancelled`), `RetryItem`, `RetryFailed`, `Remove`,
  `ContinueWithoutFailed` (for a blocked fan-in).
- Events for the UI: one store subscription for the tray (aggregate counts)
  and one per open detail page. Never re-render the whole app per progress
  tick. Progress is throttled to 4 updates per second per item.
- `beforeunload` warns while any item is running.

**Delivery** (`apps/web/src/stacks/deliver.ts`):

- `zip`: fflate's streaming `Zip`, with `ZipPassThrough` for already
  compressed outputs (JPEG, PNG, WebP, PDF, MP4, MP3, ZIP) and `ZipDeflate`
  for the rest. It writes to a `showSaveFilePicker` stream where available,
  else builds a Blob. Paths keep the input folders.
- `files`: one download per output. The browser may ask once.
- `desk`: Save to Desk.
- `folder`: `showDirectoryPicker` (Chromium), with `zip` as the fallback.
- Names come from `output.naming`. Collisions get ` (2)`, ` (3)` and so on.
