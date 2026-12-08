import { Effect, Schema, Stream } from "effect"
import { Command, Component, Mount, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { SortableList } from "effect/ui/kit"
import { WorkspaceFile } from "@liteutils/domain"
import {
  DEFAULT_OUTPUT,
  plan,
  RecipeSchema,
  RecipeStepSchema,
  type FlowInput,
  type PlannedStep,
  type Recipe,
  type RecipeStep,
} from "@liteutils/flow"
import {
  decodeValues,
  type FieldIssue,
  type FieldSpec,
  type Port,
  type Result,
} from "@liteutils/toolkit"
import { getTool, toolHref, type IndexEntry } from "@liteutils/tools-catalog"
import { TOOL_SEARCH } from "@liteutils/tools-catalog/search"
import { ResultBlocks } from "../blocks/ResultBlocks.ts"
import { CopyText } from "../commands/CopyText.ts"
import {
  EditorRunResult,
  RecipeEditorRun,
  loadEditorRecipe,
  saveEditorRecipe,
  shareEditorRecipe,
} from "../commands/RecipeEditor.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { StageSample } from "../commands/StageSample.ts"
import { FieldControl } from "../fields/index.ts"
import {
  createStep,
  editorStepInfo,
  firstBlock,
  isFieldVisible,
  previewRecipe,
  stepValues,
  type EditorStepInfo,
  type StepPreview,
} from "../flow/editor.ts"
import { chainFits, chainSuggestions } from "../flow/chainSession.ts"
import { flowInputFor } from "../flow/legacy.ts"
import { Icon } from "../Icon.ts"
import { Button, CopyIconButton, EmptyState } from "../ui/index.ts"

const RunView = Schema.Struct({
  through: Schema.NullOr(Schema.String),
  result: EditorRunResult,
})
type RunView = typeof RunView.Type

const Model = Schema.Struct({
  ready: Schema.Boolean,
  missing: Schema.Boolean,
  recipe: RecipeSchema,
  baseline: Schema.String,
  text: Schema.String,
  files: Schema.Array(WorkspaceFile),
  paletteOpen: Schema.Boolean,
  paletteIndex: Schema.NullOr(Schema.Finite),
  paletteQuery: Schema.String,
  expanded: Schema.Array(Schema.String),
  shareOpen: Schema.Boolean,
  includeText: Schema.Boolean,
  shareUrl: Schema.String,
  shareCopied: Schema.Boolean,
  busy: Schema.NullOr(Schema.String),
  notice: Schema.NullOr(Schema.String),
  noticeTone: Schema.Literals(["info", "error"]),
  lastRun: Schema.NullOr(RunView),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Mounted: { path: Schema.String, hash: Schema.String },
  Loaded: {
    recipe: RecipeSchema,
    missing: Schema.Boolean,
    stored: Schema.Boolean,
  },
  LoadFailed: { message: Schema.String },
  NameChanged: { name: Schema.String },
  TextChanged: { text: Schema.String },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(WorkspaceFile) },
  FileRemoved: { id: Schema.String },
  SampleRequested: {},
  SampleStaged: { file: WorkspaceFile },
  StepFieldChanged: { stepId: Schema.String, field: Schema.String, value: Schema.Unknown },
  StepAskToggled: { stepId: Schema.String, field: Schema.String, asked: Schema.Boolean },
  StepModeChanged: { stepId: Schema.String, mode: Schema.Literals(["each", "all"]) },
  StepOffChanged: { stepId: Schema.String, off: Schema.Boolean },
  StepDuplicated: { stepId: Schema.String },
  StepMoved: { from: Schema.Finite, to: Schema.Finite },
  StepRemoved: { stepId: Schema.String },
  StepAdded: { step: RecipeStepSchema, index: Schema.Finite, replace: Schema.Boolean },
  PaletteOpened: { index: Schema.NullOr(Schema.Finite) },
  PaletteClosed: {},
  PaletteQueryChanged: { query: Schema.String },
  PaletteSubmitted: {},
  InsertFix: { slug: Schema.String, index: Schema.Finite, replace: Schema.Boolean },
  ExpandToggled: { stepId: Schema.String },
  OutputNamingChanged: { value: Schema.String },
  OutputDeliverChanged: {
    deliver: Schema.Literals(["auto", "zip", "files", "desk", "folder"]),
  },
  RunRequested: {},
  RunToHere: { stepId: Schema.String },
  RunFinished: { through: Schema.NullOr(Schema.String), result: EditorRunResult },
  SaveRequested: {},
  Saved: { recipe: RecipeSchema },
  ShareOpened: {},
  ShareClosed: {},
  ShareIncludeTextChanged: { include: Schema.Boolean },
  ShareRequested: {},
  Shared: { url: Schema.String },
  CopyShare: {},
  Copied: {},
  Error: { message: Schema.String },
  NoticeDismissed: {},
})
type Message = typeof Message.Type

const blankRecipe = (): Recipe => ({
  schema: 2,
  id: "",
  name: "Untitled recipe",
  steps: [],
  output: { ...DEFAULT_OUTPUT },
  origin: "user",
  createdAt: 0,
  updatedAt: 0,
})

const emptyModel: Model = {
  ready: false,
  missing: false,
  recipe: blankRecipe(),
  baseline: "",
  text: "",
  files: [],
  paletteOpen: false,
  paletteIndex: null,
  paletteQuery: "",
  expanded: [],
  shareOpen: false,
  includeText: false,
  shareUrl: "",
  shareCopied: false,
  busy: null,
  notice: null,
  noticeTone: "info",
  lastRun: null,
}

const Load = Command.make(
  "RecipeEditorLoad",
  {
    args: {
      id: Schema.String,
      hash: Schema.String,
    },
  },
  ({ id, hash }) =>
    Effect.tryPromise({
      try: () => loadEditorRecipe(id, hash),
      catch: (error) =>
        error instanceof Error ? error.message : "The recipe could not be loaded.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.LoadFailed({ message }),
        onSuccess: (loaded) =>
          Message.Loaded({
            recipe: loaded.recipe,
            missing: loaded.missing,
            stored: loaded.stored,
          }),
      }),
    ),
)

const AddStep = Command.make(
  "RecipeEditorAddStep",
  {
    args: {
      slug: Schema.String,
      index: Schema.Finite,
      replace: Schema.Boolean,
    },
  },
  ({ slug, index, replace }) =>
    Effect.tryPromise({
      try: () => createStep(slug),
      catch: () => "The step could not be created.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.Error({ message }),
        onSuccess: (step) =>
          step === undefined
            ? Message.Error({ message: `“${slug}” is not a chainable tool.` })
            : Message.StepAdded({ step, index, replace }),
      }),
    ),
)

const Save = Command.make("RecipeEditorSave", { args: { recipe: RecipeSchema } }, ({ recipe }) =>
  Effect.try({
    try: () => saveEditorRecipe(recipe),
    catch: (error) => (error instanceof Error ? error.message : "The recipe could not be saved."),
  }).pipe(
    Effect.match({
      onFailure: (message) => Message.Error({ message }),
      onSuccess: (saved) => Message.Saved({ recipe: saved }),
    }),
  ),
)

const Share = Command.make(
  "RecipeEditorShare",
  { args: { recipe: RecipeSchema, includeText: Schema.Boolean } },
  ({ recipe, includeText }) =>
    Effect.tryPromise({
      try: () => shareEditorRecipe(recipe, includeText),
      catch: (error) =>
        error instanceof Error ? error.message : "The share link could not be created.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.Error({ message }),
        onSuccess: (url) => Message.Shared({ url }),
      }),
    ),
)

const FocusSearch = Mount.make("RecipeEditorFocusSearch", { args: {} }, (node: HTMLElement) =>
  Effect.sync(() => {
    node.focus()
    return Component.noop
  }),
)

const UnsavedGuard = Mount.make(
  "RecipeEditorUnsavedGuard",
  { args: { dirty: Schema.Boolean } },
  (_node, initial, changes) =>
    Effect.gen(function* () {
      if (typeof window === "undefined") return Component.noop
      let dirty = initial.dirty
      const beforeUnload = (event: BeforeUnloadEvent): void => {
        if (!dirty) return
        event.preventDefault()
        event.returnValue = ""
      }
      window.addEventListener("beforeunload", beforeUnload)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => window.removeEventListener("beforeunload", beforeUnload)),
      )
      yield* Stream.runForEach(changes, ({ dirty: next }) =>
        Effect.sync(() => {
          dirty = next
        }),
      )
      return Component.noop
    }),
)

const isResult = (value: unknown): value is Result =>
  typeof value === "object" && value !== null && "blocks" in value && Array.isArray(value.blocks)

const activeSteps = (steps: ReadonlyArray<RecipeStep>): ReadonlyArray<RecipeStep> =>
  steps.filter((step) => step.off !== true)

const effectiveMode = (step: RecipeStep): "each" | "all" => {
  if (step.mode !== undefined) return step.mode
  const entry = getTool(step.tool)
  return entry?.io?.in.type === "files" && entry.io.in.arity === "many" ? "all" : "each"
}

const initialCount = (input: FlowInput): number => {
  if (input.type === "files") return input.count
  return input.type === "text" ? 1 : 0
}

const countAfter = (steps: ReadonlyArray<RecipeStep>, count: number): number => {
  let next = count
  for (const step of activeSteps(steps)) {
    const entry = getTool(step.tool)
    if (entry?.io === null || entry?.io === undefined) continue
    const mode = effectiveMode(step)
    if (mode === "each") {
      next = Math.max(1, next)
    } else if (entry.io.out.type === "text") {
      next = 1
    } else if (entry.io.out.type === "files") {
      next = entry.io.out.arity === "one" ? 1 : Math.max(1, next)
    }
  }
  return next
}

const tokenLabel = (token: string, plural: boolean): string => {
  switch (token) {
    case "image":
      return plural ? "images" : "image"
    case "pdf":
      return plural ? "PDFs" : "PDF"
    case "svg":
      return plural ? "SVGs" : "SVG"
    case "audio":
      return plural ? "audio files" : "audio file"
    case "video":
      return plural ? "videos" : "video"
    case "text":
      return plural ? "text files" : "text file"
    case "csv":
      return plural ? "CSV files" : "CSV file"
    case "json":
      return plural ? "JSON files" : "JSON file"
    case "zip":
      return plural ? "ZIP files" : "ZIP file"
    case "docx":
      return plural ? "Word documents" : "Word document"
    case "pptx":
      return plural ? "PowerPoint decks" : "PowerPoint deck"
    default:
      return plural ? "files" : "file"
  }
}

const describeFlow = (port: Port, count: number): string => {
  switch (port.type) {
    case "none":
      return "nothing"
    case "text":
      if (port.formats.length === 0) return "text"
      if (port.formats.length === 1 && port.formats[0] === "text") return "text"
      return `${port.formats.join(" or ")} text`
    case "files": {
      const names = port.tokens.map((token) => tokenLabel(token, count !== 1)).join(" or ")
      return count > 0 ? `${count} ${names}` : names
    }
    case "unknown":
      return "an unknown format"
    default:
      return "something"
  }
}

/**
 * The id from the browser path. Direct visits to an edit URL hydrate from the
 * `/recipes/new` shell, so the route props may still describe the new page
 * when the editor mounts; the path is the reliable source.
 */
const editorIdFromPath = (path: string): string | undefined => {
  const byEdit = /^\/recipes\/edit\/([^/]+)\/?$/u.exec(path)?.[1]
  if (byEdit !== undefined) return decodeURIComponent(byEdit)
  const byMine = /^\/recipes\/mine\/([^/]+)\/edit\/?$/u.exec(path)?.[1]
  return byMine === undefined ? undefined : decodeURIComponent(byMine)
}

const planInputFor = (model: Model): FlowInput =>
  flowInputFor(
    model.recipe.steps,
    model.text,
    model.files.map((file) => file.id),
  )

const planIssue = (model: Model): string | undefined =>
  plan(model.recipe.steps, getTool, planInputFor(model)).issues[0]?.message

const stepName = (step: RecipeStep): string =>
  getTool(step.tool)?.name ?? (step.impl === "legacy-transform" ? "Text transform" : step.tool)

const fieldIssues = (
  step: RecipeStep,
  info: EditorStepInfo,
): {
  readonly raw: Readonly<Record<string, unknown>>
  readonly issues: ReadonlyArray<FieldIssue>
} => {
  const raw = stepValues(step, info)
  const decoded = decodeValues(info.fields, raw)
  return {
    raw,
    issues: decoded.issues.map((issue) => ({
      field: `${step.id}.${issue.field}`,
      message: issue.message,
    })),
  }
}

const visibleEntries = (
  info: EditorStepInfo,
  raw: Readonly<Record<string, unknown>>,
  advanced: boolean,
): ReadonlyArray<readonly [string, FieldSpec]> =>
  Object.entries(info.fields).filter(
    ([key, field]) =>
      !info.locked.has(key) &&
      !(field.type === "text" && field.primary === true) &&
      (field.advanced === true) === advanced &&
      isFieldVisible(field, raw),
  )

const previewOf = (previews: ReadonlyArray<StepPreview>, stepId: string): StepPreview | undefined =>
  previews.find((preview) => preview.stepId === stepId)

const previewSummary = (result: Result): string => {
  const block = result.blocks[0]
  if (block === undefined) return result.primaryText === undefined ? "No result" : "Text"
  if (block.kind === "text") {
    const text = block.text.trim().replaceAll(/\s+/gu, " ")
    return text.length > 80 ? `${text.slice(0, 77)}…` : text.length === 0 ? "Empty text" : text
  }
  if (block.kind === "file") return block.name
  return block.kind
}

const paletteCandidates = (model: Model): ReadonlyArray<IndexEntry> => {
  const index = model.paletteIndex
  const before = index === null ? model.recipe.steps : model.recipe.steps.slice(0, index)
  const input = flowInputFor(
    before,
    model.text,
    model.files.map((file) => file.id),
  )
  const prefixPlan = plan(before, getTool, input)
  const current = index === null ? undefined : model.recipe.steps[index]
  const out = prefixPlan.output
  const suggestions =
    before.length === 0
      ? []
      : chainSuggestions(out, current?.tool ?? "", 8, getTool(before[0]?.tool ?? "")?.category)
  const chainable = TOOL_SEARCH.filter(
    (entry) => entry.kind !== "recipe" && entry.io !== null && chainFits(out, entry),
  )
  const all = TOOL_SEARCH.filter((entry) => entry.kind !== "recipe" && entry.io !== null)
  const query = model.paletteQuery.trim().toLowerCase()
  const matches = (entry: IndexEntry): boolean => {
    if (query.length === 0) return true
    return [entry.name, entry.slug, entry.description, ...entry.keywords]
      .join(" ")
      .toLowerCase()
      .includes(query)
  }
  if (query.length === 0) {
    const base =
      before.length === 0
        ? all.toSorted(
            (a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name),
          )
        : suggestions
    return base.slice(0, 12)
  }
  const seen = new Set<string>()
  const merged: Array<IndexEntry> = []
  for (const entry of suggestions.filter(matches)) {
    if (seen.has(entry.slug)) continue
    seen.add(entry.slug)
    merged.push(entry)
  }
  for (const entry of [...chainable, ...all]) {
    if (!matches(entry) || seen.has(entry.slug)) continue
    seen.add(entry.slug)
    merged.push(entry)
  }
  return merged.slice(0, 12)
}

const paletteLikelyFits = (model: Model, entry: IndexEntry): boolean => {
  const index = model.paletteIndex
  const before = index === null ? model.recipe.steps : model.recipe.steps.slice(0, index)
  if (before.length === 0) return true
  const input = flowInputFor(
    before,
    model.text,
    model.files.map((file) => file.id),
  )
  return chainFits(plan(before, getTool, input).output, entry)
}

const stepModeChip = (h: Html.H<Message>, step: RecipeStep, index: number) => {
  const entry = getTool(step.tool)
  if (entry?.io?.in.type !== "files" || entry.io.in.arity !== "many") return null
  const mode = effectiveMode(step)
  return h.div
    .class(
      "inline-flex items-center gap-0.5 rounded-[var(--radius-field)] border border-hairline bg-surface p-0.5",
    )
    .attr("role", "group")
    .attr("aria-label", `Step ${index + 1} mode`)
    .children(
      ...(["each", "all"] as const).map((candidate) =>
        h.button
          .class(
            Html.classNames(
              "h-7 rounded-md px-2 font-mono text-[10px] font-medium uppercase tracking-[0.08em] transition-colors",
              mode === candidate ? "bg-card text-ink shadow-sm" : "text-ink-3 hover:text-ink",
            ),
          )
          .attr("type", "button")
          .attr("aria-pressed", mode === candidate ? "true" : "false")
          .attr("data-testid", `step-${index}-mode-${candidate}`)
          .on("click", () => Message.StepModeChanged({ stepId: step.id, mode: candidate }))
          .children(candidate),
      ),
    )
}

const fieldWrapper = (
  h: Html.H<Message>,
  step: RecipeStep,
  index: number,
  key: string,
  field: FieldSpec,
  raw: Readonly<Record<string, unknown>>,
  issues: ReadonlyArray<FieldIssue>,
) =>
  h.div
    .class("flex flex-col gap-1.5")
    .attr("data-testid", `step-${index}-field-${key}`)
    .children(
      FieldControl(h, {
        name: `${step.id}.${key}`,
        spec: field,
        value: raw[key],
        issues,
        onChange: (value) => Message.StepFieldChanged({ stepId: step.id, field: key, value }),
      }),
      h.label
        .class("inline-flex min-h-7 items-center gap-1.5 self-start text-xs text-ink-3")
        .children(
          h.input
            .class("size-3.5 accent-accent")
            .attr("type", "checkbox")
            .attr("data-testid", `step-${index}-ask-${key}`)
            .checked((step.ask ?? []).includes(key))
            .on("change", ({ checked }) =>
              Message.StepAskToggled({ stepId: step.id, field: key, asked: checked }),
            ),
          h.span.children(`Ask on run: ${field.label}`),
        ),
    )

const stepCard = (
  h: Html.H<Message>,
  model: Model,
  step: RecipeStep,
  index: number,
  previews: ReadonlyArray<StepPreview>,
  plannedKind: PlannedStep["kind"] | undefined,
) => {
  const info = editorStepInfo(step)
  const entry = getTool(step.tool)
  const name = stepName(step)
  const icon = entry?.icon ?? "file"
  const expanded = model.expanded.includes(step.id)
  const preview = previewOf(previews, step.id)
  const runStep = model.lastRun?.result.steps.find((candidate) => candidate.stepId === step.id)
  const decoded = info === undefined ? undefined : fieldIssues(step, info)
  const visible =
    info === undefined || decoded === undefined ? [] : visibleEntries(info, decoded.raw, false)
  const advanced =
    info === undefined || decoded === undefined ? [] : visibleEntries(info, decoded.raw, true)
  const issueCount = decoded?.issues.length ?? 0
  const busy = model.busy === `run:${step.id}` || model.busy === "run"

  return h.article
    .class(
      Html.classNames(
        "recipe-step-card flex flex-col rounded-[var(--radius-card)] border bg-card shadow-card transition-opacity",
        step.off === true ? "opacity-60" : "",
        issueCount > 0 ? "border-bad/40" : "border-hairline",
      ),
    )
    .attr("data-testid", `recipe-step-${index}`)
    .attr("data-step-id", step.id)
    .children(
      h.header
        .class("flex flex-wrap items-start gap-2 border-b border-hairline px-3 py-2.5")
        .children(
          h.span
            .class(
              "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-hairline bg-card-2 font-mono text-[11px] text-ink-3",
            )
            .children(String(index + 1).padStart(2, "0")),
          h.span.class("mt-0.5 shrink-0 text-ink-3").children(Icon(h, icon, "size-4")),
          h.div
            .class("flex min-w-0 flex-1 flex-col gap-0.5")
            .children(
              entry === undefined
                ? h.span.class("truncate text-sm font-semibold text-ink").children(name)
                : h.a
                    .class(
                      "truncate text-sm font-semibold text-ink underline-offset-2 hover:underline",
                    )
                    .attr("href", toolHref(entry.slug))
                    .children(name),
              h.span
                .class("font-mono text-[10px] uppercase tracking-[0.08em] text-ink-4")
                .children(step.off === true ? "Disabled" : (plannedKind ?? "legacy")),
            ),
          stepModeChip(h, step, index),
          h.button
            .class(
              "grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface hover:text-ink sm:hidden",
            )
            .attr("type", "button")
            .attr("aria-expanded", expanded ? "true" : "false")
            .attr("aria-label", `${expanded ? "Collapse" : "Expand"} ${name}`)
            .on("click", () => Message.ExpandToggled({ stepId: step.id }))
            .children(expanded ? "▴" : "▾"),
          h.details.class("relative shrink-0").children(
            h.summary
              .class(
                "grid size-8 cursor-pointer list-none place-items-center rounded-md text-lg leading-none text-ink-3 hover:bg-surface hover:text-ink",
              )
              .attr("aria-label", `Step ${index + 1} actions`)
              .children("⋮"),
            h.div
              .class(
                "absolute right-0 z-30 mt-1 flex w-44 flex-col gap-0.5 rounded-[var(--radius-field)] border border-hairline bg-card p-1 shadow-pop",
              )
              .children(
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-surface",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-duplicate`)
                  .on("click", () => Message.StepDuplicated({ stepId: step.id }))
                  .children("Duplicate"),
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-surface",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-disable`)
                  .on("click", () =>
                    Message.StepOffChanged({ stepId: step.id, off: step.off !== true }),
                  )
                  .children(step.off === true ? "Enable" : "Disable"),
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-surface disabled:opacity-45",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-move-up`)
                  .disabled(index === 0)
                  .on("click", () => Message.StepMoved({ from: index, to: index - 1 }))
                  .children("Move up"),
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-surface disabled:opacity-45",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-move-down`)
                  .disabled(index === model.recipe.steps.length - 1)
                  .on("click", () => Message.StepMoved({ from: index, to: index + 1 }))
                  .children("Move down"),
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-surface",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-replace`)
                  .on("click", () => Message.PaletteOpened({ index }))
                  .children("Replace…"),
                h.button
                  .class(
                    "menu-item rounded-md px-2 py-1.5 text-left text-sm text-bad hover:bg-bad/5",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `step-${index}-remove`)
                  .on("click", () => Message.StepRemoved({ stepId: step.id }))
                  .children("Remove"),
              ),
          ),
        ),
      h.div
        .class(Html.classNames("flex flex-col gap-4 p-3 sm:flex", expanded ? "flex" : "hidden"))
        .children(
          info === undefined
            ? h.p.class("m-0 text-xs text-ink-3").children("Loading this step's fields…")
            : visible.length === 0 && advanced.length === 0
              ? h.p
                  .class("m-0 text-xs text-ink-3")
                  .children("This step has no options; it uses the values that flow into it.")
              : h.div
                  .class("grid gap-3 sm:grid-cols-2")
                  .children(
                    ...visible.map(([key, field]) =>
                      fieldWrapper(
                        h,
                        step,
                        index,
                        key,
                        field,
                        decoded?.raw ?? {},
                        decoded?.issues ?? [],
                      ),
                    ),
                  ),
          advanced.length === 0
            ? null
            : h.details
                .class("rounded-[var(--radius-field)] border border-hairline bg-card-2")
                .children(
                  h.summary
                    .class(
                      "flex min-h-9 cursor-pointer list-none items-center justify-between px-3 text-xs font-medium text-ink-2",
                    )
                    .children(
                      h.span.children("More options"),
                      h.span
                        .class("font-mono text-[10px] text-ink-3")
                        .children(String(advanced.length)),
                    ),
                  h.div
                    .class("grid gap-3 border-t border-hairline p-3 sm:grid-cols-2")
                    .children(
                      ...advanced.map(([key, field]) =>
                        fieldWrapper(
                          h,
                          step,
                          index,
                          key,
                          field,
                          decoded?.raw ?? {},
                          decoded?.issues ?? [],
                        ),
                      ),
                    ),
                ),
          preview === undefined
            ? null
            : h.details
                .class("rounded-[var(--radius-field)] border border-hairline bg-card-2")
                .attr("data-testid", `step-${index}-preview`)
                .children(
                  h.summary
                    .class(
                      "flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 px-3 text-xs text-ink-2",
                    )
                    .children(
                      h.span
                        .class("truncate")
                        .children(`Preview: ${previewSummary(preview.result)}`),
                      h.span.class("font-mono text-[10px] uppercase text-ok").children("Live"),
                    ),
                  h.div
                    .class("border-t border-hairline p-3")
                    .children(ResultBlocks(h, firstBlock(preview.result))),
                ),
          runStep === undefined
            ? null
            : h.div
                .class(
                  runStep.status === "failed"
                    ? "rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 p-3 text-xs text-bad"
                    : "rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3",
                )
                .attr("data-testid", `step-${index}-run-result`)
                .children(
                  runStep.status === "failed"
                    ? runStep.message
                    : h.div
                        .class("flex flex-col gap-2")
                        .children(
                          h.p
                            .class(
                              "m-0 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3",
                            )
                            .children("Run to here"),
                          ...(isResult(runStep.result) ? [ResultBlocks(h, runStep.result)] : []),
                        ),
                ),
          plannedKind !== undefined && plannedKind !== "compute"
            ? Button(h, {
                variant: "secondary",
                size: "sm",
                shape: "compact",
                props: { disabled: busy || model.busy !== null },
                onPress: Message.RunToHere({ stepId: step.id }),
              })
                .attr("data-testid", `step-${index}-run-to-here`)
                .children(busy ? "Running…" : "Run to here")
            : null,
          decoded !== undefined && decoded.issues.length > 0
            ? h.p
                .class("m-0 text-xs text-bad")
                .attr("role", "alert")
                .children("Fix the highlighted fields before running this step.")
            : null,
        ),
    )
}

const issueRow = (
  h: Html.H<Message>,
  model: Model,
  step: RecipeStep,
  index: number,
  issues: ReadonlyArray<{
    readonly stepId: string
    readonly message: string
    readonly fixes: ReadonlyArray<string>
  }>,
) => {
  const fixes = [...new Set(issues.flatMap((issue) => issue.fixes))]
  return h.div
    .class(
      "flex flex-col gap-2 rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 px-3 py-2 text-sm text-ink-2",
    )
    .attr("role", "status")
    .attr("data-plan-issue", "")
    .attr("data-testid", "plan-issue")
    .children(
      ...issues.map((issue) => h.p.key(issue.message).class("m-0").children(issue.message)),
      h.div.class("flex flex-wrap items-center gap-2").children(
        ...fixes.map((slug) =>
          Button(h, {
            variant: "secondary",
            size: "sm",
            shape: "compact",
            props: { disabled: model.busy !== null },
            onPress: Message.InsertFix({ slug, index, replace: false }),
          })
            .attr("data-testid", `insert-fix-${slug}`)
            .children(`Insert ${getTool(slug)?.name ?? slug}`),
        ),
        Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          onPress: Message.PaletteOpened({ index }),
        })
          .attr("data-testid", "replace-step")
          .children("Replace step"),
        Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          onPress: Message.StepRemoved({ stepId: step.id }),
        })
          .attr("data-testid", "remove-step")
          .children("Remove"),
      ),
    )
}

const palette = (h: Html.H<Message>, model: Model) => {
  if (!model.paletteOpen) return null
  const candidates = paletteCandidates(model)
  const replacing = model.paletteIndex === null ? undefined : model.recipe.steps[model.paletteIndex]
  return h.div
    .class(
      "flex flex-col gap-3 rounded-[var(--radius-card)] border border-accent/40 bg-card p-3 shadow-pop",
    )
    .attr("data-testid", "step-palette")
    .children(
      h.div.class("flex items-start justify-between gap-3").children(
        h.div
          .class("flex flex-col gap-0.5")
          .children(
            h.h3
              .class("m-0 text-sm font-semibold text-ink")
              .children(replacing === undefined ? "Add a step" : `Replace ${stepName(replacing)}`),
            h.p
              .class("m-0 text-xs leading-relaxed text-ink-3")
              .children("Suggestions fit the connection; type to search every chainable tool."),
          ),
        Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          onPress: Message.PaletteClosed(),
        }).children("Close"),
      ),
      h.input
        .class(
          "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
        )
        .attr("type", "search")
        .attr("role", "searchbox")
        .attr("aria-label", "Search tools")
        .attr("placeholder", "Search tools")
        .attr("autofocus", "")
        .attr("data-testid", "step-palette-search")
        .onMount(FocusSearch({}))
        .value(model.paletteQuery)
        .on("input", ({ value }) => Message.PaletteQueryChanged({ query: value }))
        .on(
          "keydown",
          // Enter adds the first visible tool; the buttons stay for pointer use.
          (event) => {
            if (event.key !== "Enter") return undefined
            return Message.PaletteSubmitted()
          },
          { preventDefault: true },
        ),
      candidates.length === 0
        ? h.p.class("m-0 text-xs text-ink-3").children("No tool matches that search.")
        : h.div.class("grid max-h-72 gap-1 overflow-auto sm:grid-cols-2").children(
            ...candidates.map((entry) => {
              const fits = paletteLikelyFits(model, entry)
              return h.button
                .key(entry.slug)
                .class(
                  "flex min-h-10 items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card px-2.5 py-1.5 text-left text-sm text-ink-2 transition-colors hover:border-hairline-2 hover:bg-surface",
                )
                .attr("type", "button")
                .attr("data-testid", `palette-tool-${entry.slug}`)
                .on("click", () =>
                  Message.InsertFix({
                    slug: entry.slug,
                    index: model.paletteIndex ?? model.recipe.steps.length,
                    replace: model.paletteIndex !== null,
                  }),
                )
                .children(
                  h.span.class("min-w-0 truncate").children(entry.name),
                  h.span
                    .class(
                      Html.classNames(
                        "shrink-0 font-mono text-[10px] uppercase tracking-[0.08em]",
                        fits ? "text-ok" : "text-warn",
                      ),
                    )
                    .children(fits ? "fits" : "issue"),
                )
            }),
          ),
    )
}

const inputCard = (h: Html.H<Message>, model: Model) => {
  const first = activeSteps(model.recipe.steps)[0]
  const firstEntry = first === undefined ? undefined : getTool(first.tool)
  const wantsFiles = firstEntry?.io?.in.type === "files"
  const info = first === undefined ? undefined : editorStepInfo(first)
  const primary =
    info === undefined
      ? undefined
      : Object.entries(info.fields).find(
          ([, field]) => field.type === "text" && field.primary === true,
        )
  const sample = primary?.[1].type === "text" ? primary[1].default : undefined

  return h.aside
    .class(
      "flex min-w-0 flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card lg:sticky lg:top-4 lg:self-start",
    )
    .children(
      h.div
        .class("flex items-center justify-between gap-2")
        .children(
          h.h2.class("m-0 text-base font-semibold text-ink").children("Input"),
          h.span
            .class("font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3")
            .children(wantsFiles ? "files" : "text"),
        ),
      wantsFiles
        ? h.div.class("flex flex-col gap-2").children(
            h.label
              .class(
                "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 text-sm font-medium text-ink-2 transition-colors hover:border-hairline-2 hover:bg-surface",
              )
              .children(
                h.span.children("Drop files or choose"),
                h.input
                  .class("sr-only")
                  .attr("type", "file")
                  .attr("multiple", "")
                  .attr("data-testid", "recipe-editor-file-input")
                  .value("")
                  .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
              ),
            model.files.length === 0
              ? h.p
                  .class("m-0 text-xs leading-relaxed text-ink-3")
                  .children("Stage the files this recipe starts from. They stay in this tab.")
              : h.ul.class("m-0 flex list-none flex-col gap-1.5 p-0").children(
                  ...model.files.map((file) =>
                    h.li
                      .key(file.id)
                      .class(
                        "flex items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-2.5 py-1.5 text-sm",
                      )
                      .children(
                        h.span.class("min-w-0 truncate").children(file.name),
                        h.button
                          .class(
                            "shrink-0 text-xs text-ink-3 underline underline-offset-2 hover:text-ink",
                          )
                          .attr("type", "button")
                          .on("click", () => Message.FileRemoved({ id: file.id }))
                          .children("Remove"),
                      ),
                  ),
                ),
          )
        : null,
      h.label.class("flex flex-col gap-1.5").children(
        h.span.class("text-sm font-medium text-ink").children("Starting text"),
        h.textarea
          .class(
            "min-h-28 w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25",
          )
          .attr("data-testid", "recipe-editor-input")
          .attr("placeholder", "Paste the text the first step should receive")
          .value(model.text)
          .on("input", ({ value }) => Message.TextChanged({ text: value })),
      ),
      h.div.class("flex flex-wrap gap-2").children(
        sample === undefined
          ? null
          : Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              onPress: Message.TextChanged({ text: sample }),
            }).children("Try a sample"),
        h.span
          .class("text-xs leading-relaxed text-ink-3")
          .children(
            first === undefined
              ? "Add a step to see what this recipe needs."
              : firstEntry?.io?.in.type === "files"
                ? "This recipe starts from files."
                : "Compute steps preview as you edit.",
          ),
      ),
    )
}

export const RecipeEditorPageView = Html.component({
  name: "RecipeEditorPage",
  props: Schema.Struct({ id: Schema.optional(Schema.String) }),
  model: Model,
  message: Message,
}).make({
  init: () => emptyModel,
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "Mounted":
        return $.set({ ...model, busy: "load" }).run(
          Load.make({
            id: editorIdFromPath(message.path) ?? $.props.id ?? "",
            hash: message.hash,
          }),
        )
      case "Loaded":
        return {
          ...model,
          ready: true,
          missing: message.missing,
          recipe: message.recipe,
          baseline: message.missing || !message.stored ? "" : JSON.stringify(message.recipe),
          expanded: message.recipe.steps[0] === undefined ? [] : [message.recipe.steps[0].id],
          busy: null,
          notice: null,
          shareUrl: "",
          lastRun: null,
        }
      case "LoadFailed":
        return {
          ...model,
          ready: true,
          missing: true,
          busy: null,
          notice: message.message,
          noticeTone: "error",
        }
      case "NameChanged":
        return { ...model, recipe: { ...model.recipe, name: message.name } }
      case "TextChanged":
        return { ...model, text: message.text, lastRun: null }
      case "FilesPicked":
        return $.set({ ...model, busy: "files" }).run(
          StageFiles.make({ files: [...message.files] }).pipe(
            Command.map((files) => Message.FilesStaged({ files: [...files] })),
          ),
        )
      case "FilesStaged":
        return {
          ...model,
          busy: null,
          files: [
            ...model.files,
            ...message.files.filter(
              (file) => !model.files.some((existing) => existing.id === file.id),
            ),
          ],
          lastRun: null,
        }
      case "FileRemoved":
        return {
          ...model,
          files: model.files.filter((file) => file.id !== message.id),
          lastRun: null,
        }
      case "SampleRequested": {
        const first = activeSteps(model.recipe.steps)[0]
        const info = first === undefined ? undefined : editorStepInfo(first)
        const primary =
          info === undefined
            ? undefined
            : Object.entries(info.fields).find(
                ([, field]) => field.type === "text" && field.primary === true,
              )?.[1]
        if (info?.sampleKind !== undefined && first !== undefined) {
          return $.set({ ...model, busy: "sample" }).run(
            StageSample.make({ kind: info.sampleKind }).pipe(
              Command.map((result) =>
                result.file === undefined
                  ? Message.Error({ message: result.error ?? "The sample could not be built." })
                  : Message.SampleStaged({ file: result.file }),
              ),
            ),
          )
        }
        if (primary?.type === "text") {
          return { ...model, text: primary.default }
        }
        return { ...model, notice: "This step has no sample to try.", noticeTone: "info" }
      }
      case "SampleStaged":
        return {
          ...model,
          busy: null,
          files: [...model.files, message.file],
          lastRun: null,
        }
      case "StepFieldChanged":
        return {
          ...model,
          lastRun: null,
          recipe: {
            ...model.recipe,
            steps: model.recipe.steps.map((step) =>
              step.id === message.stepId
                ? { ...step, values: { ...step.values, [message.field]: message.value } }
                : step,
            ),
          },
        }
      case "StepAskToggled":
        return {
          ...model,
          recipe: {
            ...model.recipe,
            steps: model.recipe.steps.map((step) => {
              if (step.id !== message.stepId) return step
              const current = step.ask ?? []
              const next = message.asked
                ? [...current.filter((field) => field !== message.field), message.field]
                : current.filter((field) => field !== message.field)
              const { ask: _ask, ...rest } = step
              return next.length === 0 ? rest : { ...step, ask: next }
            }),
          },
        }
      case "StepModeChanged":
        return {
          ...model,
          lastRun: null,
          recipe: {
            ...model.recipe,
            steps: model.recipe.steps.map((step) =>
              step.id === message.stepId ? { ...step, mode: message.mode } : step,
            ),
          },
        }
      case "StepOffChanged":
        return {
          ...model,
          lastRun: null,
          recipe: {
            ...model.recipe,
            steps: model.recipe.steps.map((step) => {
              if (step.id !== message.stepId) return step
              if (!message.off) {
                const { off: _off, ...rest } = step
                return rest
              }
              return { ...step, off: true }
            }),
          },
        }
      case "StepDuplicated": {
        const index = model.recipe.steps.findIndex((step) => step.id === message.stepId)
        const source = model.recipe.steps[index]
        if (source === undefined) return model
        const copy: RecipeStep = {
          ...source,
          id: crypto.randomUUID(),
          values: { ...source.values },
        }
        const steps = [...model.recipe.steps]
        steps.splice(index + 1, 0, copy)
        return {
          ...model,
          lastRun: null,
          recipe: { ...model.recipe, steps },
          expanded: [...model.expanded, copy.id],
        }
      }
      case "StepMoved": {
        if (
          message.from < 0 ||
          message.from >= model.recipe.steps.length ||
          message.to < 0 ||
          message.to >= model.recipe.steps.length
        ) {
          return model
        }
        const steps = [...model.recipe.steps]
        const [moved] = steps.splice(message.from, 1)
        if (moved === undefined) return model
        steps.splice(message.to, 0, moved)
        return {
          ...model,
          lastRun: null,
          recipe: { ...model.recipe, steps },
        }
      }
      case "StepRemoved":
        return {
          ...model,
          lastRun: null,
          paletteOpen: false,
          recipe: {
            ...model.recipe,
            steps: model.recipe.steps.filter((step) => step.id !== message.stepId),
          },
        }
      case "StepAdded": {
        const steps = [...model.recipe.steps]
        if (message.replace && message.index >= 0 && message.index < steps.length) {
          steps[message.index] = message.step
        } else {
          steps.splice(Math.max(0, Math.min(message.index, steps.length)), 0, message.step)
        }
        return {
          ...model,
          lastRun: null,
          paletteOpen: false,
          paletteQuery: "",
          expanded: [...new Set([...model.expanded, message.step.id])],
          recipe: { ...model.recipe, steps },
        }
      }
      case "PaletteOpened":
        return {
          ...model,
          paletteOpen: true,
          paletteIndex: message.index,
          paletteQuery: "",
        }
      case "PaletteClosed":
        return { ...model, paletteOpen: false, paletteQuery: "" }
      case "PaletteQueryChanged":
        return { ...model, paletteQuery: message.query }
      case "PaletteSubmitted": {
        const candidate = paletteCandidates(model)[0]
        if (candidate === undefined) return model
        return $.set({ ...model }).run(
          AddStep.make({
            slug: candidate.slug,
            index: model.paletteIndex ?? model.recipe.steps.length,
            replace: model.paletteIndex !== null,
          }),
        )
      }
      case "InsertFix":
        return $.set({ ...model, paletteOpen: false, paletteQuery: "" }).run(
          AddStep.make({
            slug: message.slug,
            index: message.index,
            replace: message.replace,
          }),
        )
      case "ExpandToggled":
        return {
          ...model,
          expanded: model.expanded.includes(message.stepId)
            ? model.expanded.filter((id) => id !== message.stepId)
            : [...model.expanded, message.stepId],
        }
      case "OutputNamingChanged":
        return {
          ...model,
          recipe: {
            ...model.recipe,
            output: { ...model.recipe.output, naming: message.value },
          },
        }
      case "OutputDeliverChanged":
        return {
          ...model,
          recipe: {
            ...model.recipe,
            output: { ...model.recipe.output, deliver: message.deliver },
          },
        }
      case "RunRequested": {
        const issue = planIssue(model)
        if (issue !== undefined) return { ...model, notice: issue, noticeTone: "error" }
        return $.set({ ...model, busy: "run", lastRun: null, notice: null }).run(
          RecipeEditorRun.make({
            recipe: model.recipe,
            text: model.text,
            ids: model.files.map((file) => file.id),
          }).pipe(Command.map((result) => Message.RunFinished({ through: null, result }))),
        )
      }
      case "RunToHere": {
        // A job preview runs on the first staged file only; a stack is for
        // whole batches, not for trying one card.
        const target = model.recipe.steps.find((step) => step.id === message.stepId)
        const files =
          target !== undefined && getTool(target.tool)?.kind === "job"
            ? model.files.slice(0, 1)
            : model.files
        return $.set({ ...model, busy: `run:${message.stepId}`, lastRun: null, notice: null }).run(
          RecipeEditorRun.make({
            recipe: model.recipe,
            text: model.text,
            ids: files.map((file) => file.id),
            through: message.stepId,
          }).pipe(
            Command.map((result) => Message.RunFinished({ through: message.stepId, result })),
          ),
        )
      }
      case "RunFinished": {
        const failed = message.result.steps.find((step) => step.status === "failed")
        return {
          ...model,
          busy: null,
          lastRun: { through: message.through, result: message.result },
          notice: failed?.message ?? null,
          noticeTone: failed === undefined ? "info" : "error",
        }
      }
      case "SaveRequested":
        return $.set({ ...model, busy: "save" }).run(Save.make({ recipe: model.recipe }))
      case "Saved":
        return {
          ...model,
          recipe: message.recipe,
          baseline: JSON.stringify(message.recipe),
          busy: null,
          notice: `Saved “${message.recipe.name}”.`,
          noticeTone: "info",
        }
      case "ShareOpened":
        return { ...model, shareOpen: true, shareUrl: "", shareCopied: false, notice: null }
      case "ShareClosed":
        return { ...model, shareOpen: false }
      case "ShareIncludeTextChanged":
        return { ...model, includeText: message.include }
      case "ShareRequested":
        return $.set({ ...model, busy: "share" }).run(
          Share.make({ recipe: model.recipe, includeText: model.includeText }),
        )
      case "Shared":
        return {
          ...model,
          busy: null,
          shareUrl: message.url,
          shareCopied: false,
          notice: model.includeText
            ? "Share link created with text values."
            : "Share link created. Text values were left out.",
          noticeTone: "info",
        }
      case "CopyShare":
        return model.shareUrl.length === 0
          ? model
          : $.run(CopyText.make({ text: model.shareUrl }).pipe(Command.map(() => Message.Copied())))
      case "Copied":
        return { ...model, shareCopied: true, notice: "Share link copied.", noticeTone: "info" }
      case "Error":
        return { ...model, busy: null, notice: message.message, noticeTone: "error" }
      case "NoticeDismissed":
        return { ...model, notice: null }
      default:
        return model
    }
  },
  subscriptions: () => [
    Subscription.make("recipe-editor-mounted", 0, () =>
      Stream.fromEffect(
        Effect.sync(() =>
          Message.Mounted({
            path: typeof window === "undefined" ? "" : window.location.pathname,
            hash: typeof window === "undefined" ? "" : window.location.hash,
          }),
        ),
      ),
    ),
  ],
  view: (h, model) => {
    if (!model.ready) {
      return h.div
        .class("page recipe-editor-page")
        .attr("data-recipe-editor-ready", "false")
        .children(
          h.p
            .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
            .children("Recipe editor"),
          h.p.class("m-0 text-sm text-ink-3").children("Opening this recipe from this browser."),
        )
    }
    if (model.missing) {
      return h.div.class("page recipe-editor-page").children(
        EmptyState(h, {
          variant: "page",
          eyebrow: "Recipe editor",
          title: "This recipe is not in this browser.",
          description:
            model.notice ?? "Open it from a share link, or make a new recipe and save it here.",
          actions: h.a
            .class(
              "inline-flex h-11 items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white no-underline",
            )
            .attr("href", "/recipes/new")
            .children("New recipe"),
        }),
      )
    }

    const recipe = model.recipe
    const input = planInputFor(model)
    const planState = plan(recipe.steps, getTool, input)
    const previews = previewRecipe(recipe, model.text)
    const plannedById = new Map(planState.steps.map((step) => [step.stepId, step]))
    const issuesById = new Map<string, Array<(typeof planState.issues)[number]>>()
    for (const issue of planState.issues) {
      const list = issuesById.get(issue.stepId) ?? []
      list.push(issue)
      issuesById.set(issue.stepId, list)
    }
    const count = countAfter(recipe.steps, initialCount(input))
    const dirty = model.baseline !== JSON.stringify(recipe)
    const runResult = model.lastRun?.result
    const lastDone = runResult?.steps.findLast(
      (step) => step.status === "done" && isResult(step.result),
    )
    const finalResult =
      lastDone !== undefined && isResult(lastDone.result) ? lastDone.result : undefined
    const canRun = recipe.steps.length > 0 && planState.issues.length === 0 && model.busy === null

    const connectionRow = (index: number) => {
      const step = recipe.steps[index]
      if (step === undefined || step.off === true) return null
      const issues = issuesById.get(step.id) ?? []
      if (issues.length > 0) return issueRow(h, model, step, index, issues)
      if (index === 0) return null
      const before = recipe.steps.slice(0, index)
      const beforePlan = plan(before, getTool, input)
      const beforeCount = countAfter(before, initialCount(input))
      return h.p
        .class("m-0 flex items-center gap-2 px-1 font-mono text-[11px] text-ok")
        .attr("data-testid", "connection-ok")
        .children(
          h.span.attr("aria-hidden", "true").children("✓"),
          h.span.children(describeFlow(beforePlan.output, beforeCount)),
        )
    }

    const renderSteps = () => {
      if (recipe.steps.length === 0) {
        return h.p
          .class(
            "m-0 rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 py-6 text-center text-sm text-ink-3",
          )
          .children("Add the first step, or open a saved recipe.")
      }
      return SortableList(h, {
        props: { items: recipe.steps.map((step) => step.id) },
        onEmit: {
          Reordered: ({ from, to }) => Message.StepMoved({ from, to }),
        },
        view: (sortable) =>
          h.div.class("flex flex-col gap-2").children(
            sortable.list(h.ol.class("m-0 flex list-none flex-col gap-2 p-0")).children(
              ...recipe.steps.flatMap((step, index) => {
                const planned = plannedById.get(step.id)
                const row = connectionRow(index)
                const card = sortable
                  .item({ element: h.li, id: step.id })
                  .class("flex flex-col gap-2")
                  .children(
                    row,
                    h.div.class("flex items-start gap-2").children(
                      sortable
                        .handle({ element: h.button, id: step.id })
                        .class(
                          "mt-3 grid size-7 shrink-0 cursor-grab place-items-center rounded-md border border-hairline bg-card text-sm text-ink-3 hover:bg-surface hover:text-ink",
                        )
                        .attr("aria-label", `Reorder step ${index + 1}`)
                        .children("⠿"),
                      h.div
                        .class("min-w-0 flex-1")
                        .children(stepCard(h, model, step, index, previews.steps, planned?.kind)),
                    ),
                  )
                return [card]
              }),
            ),
            sortable
              .status(h.p.class("sr-only"))
              .children(
                sortable.announcement === undefined
                  ? ""
                  : `Step ${sortable.announcement.position} of ${recipe.steps.length}.`,
              ),
          ),
      })
    }

    return h.div
      .class("page recipe-editor-page pb-24 sm:pb-0")
      .attr("data-recipe-editor-ready", "true")
      .attr("data-recipe-origin", recipe.origin)
      .onMount(UnsavedGuard({ dirty }))
      .children(
        h.header.class("flex flex-col gap-3 border-b border-hairline pb-4").children(
          h.div
            .class("flex flex-wrap items-center gap-2")
            .children(
              h.a
                .class("text-xs font-medium text-accent no-underline hover:underline")
                .attr("href", "/recipes")
                .children("Recipes"),
              h.span.class("text-xs text-ink-4").children("/"),
              h.span
                .class("text-xs text-ink-3")
                .children(recipe.origin === "shared" ? "Shared recipe" : "Recipe editor"),
              dirty
                ? h.span
                    .class(
                      "rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-warn",
                    )
                    .attr("data-testid", "recipe-dirty")
                    .children("Unsaved")
                : h.span
                    .class("font-mono text-[10px] uppercase tracking-[0.08em] text-ink-4")
                    .attr("data-testid", "recipe-dirty")
                    .children("Saved"),
            ),
          h.div
            .class("flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between")
            .children(
              h.input
                .class(
                  "w-full min-w-0 flex-1 border-0 bg-transparent text-3xl font-semibold tracking-tight text-ink outline-none placeholder:text-ink-4 focus:ring-0 sm:text-4xl",
                )
                .attr("aria-label", "Recipe name")
                .attr("data-testid", "recipe-name")
                .attr("placeholder", "Recipe name")
                .value(recipe.name)
                .on("input", ({ value }) => Message.NameChanged({ name: value })),
              h.div.class("flex flex-wrap items-center gap-2").children(
                Button(h, {
                  variant: "secondary",
                  onPress: Message.ShareOpened(),
                })
                  .attr("data-testid", "share-recipe")
                  .children("Share"),
                Button(h, {
                  variant: "secondary",
                  props: { disabled: model.busy !== null },
                  onPress: Message.SaveRequested(),
                })
                  .attr("data-testid", "save-recipe")
                  .children(model.busy === "save" ? "Saving…" : "Save"),
                Button(h, {
                  variant: "primary",
                  props: { disabled: !canRun },
                  onPress: Message.RunRequested(),
                })
                  .attr("data-testid", "run-recipe-editor")
                  .children(model.busy === "run" ? "Running…" : "Run recipe"),
              ),
            ),
          h.p
            .class("m-0 max-w-[76ch] text-sm leading-relaxed text-ink-2")
            .children(
              "Each card shows the same controls as its tool page. The planner checks every connection before anything runs; previews update as you type.",
            ),
          model.notice === null
            ? null
            : h.div
                .class(
                  Html.classNames(
                    "flex items-start justify-between gap-3 rounded-[var(--radius-field)] border px-3 py-2 text-sm",
                    model.noticeTone === "error"
                      ? "border-bad/40 bg-bad/5 text-ink-2"
                      : "border-hairline bg-card-2 text-ink-2",
                  ),
                )
                .attr("role", model.noticeTone === "error" ? "alert" : "status")
                .attr("data-testid", "recipe-editor-notice")
                .children(
                  h.span.class("min-w-0").children(model.notice),
                  h.button
                    .class(
                      "shrink-0 text-xs text-ink-3 underline underline-offset-2 hover:text-ink",
                    )
                    .attr("type", "button")
                    .on("click", () => Message.NoticeDismissed())
                    .children("Dismiss"),
                ),
          model.shareOpen
            ? h.section
                .class(
                  "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card-2 p-3",
                )
                .attr("data-testid", "share-panel")
                .children(
                  h.div.class("flex flex-wrap items-start justify-between gap-2").children(
                    h.div
                      .class("flex flex-col gap-0.5")
                      .children(
                        h.h3
                          .class("m-0 text-sm font-semibold text-ink")
                          .children("Share this recipe"),
                        h.p
                          .class("m-0 max-w-[70ch] text-xs leading-relaxed text-ink-3")
                          .children(
                            "A link carries the steps and settings, never file bytes. Text values are left out unless you include them.",
                          ),
                      ),
                    Button(h, {
                      variant: "quiet",
                      size: "sm",
                      shape: "compact",
                      onPress: Message.ShareClosed(),
                    }).children("Close"),
                  ),
                  h.label
                    .class("inline-flex min-h-8 items-center gap-2 self-start text-xs text-ink-2")
                    .children(
                      h.input
                        .class("size-4 accent-accent")
                        .attr("type", "checkbox")
                        .attr("data-testid", "share-include-text")
                        .checked(model.includeText)
                        .on("change", ({ checked }) =>
                          Message.ShareIncludeTextChanged({ include: checked }),
                        ),
                      h.span.children("Include text values"),
                    ),
                  h.div.class("flex flex-wrap items-center gap-2").children(
                    Button(h, {
                      variant: "secondary",
                      size: "sm",
                      shape: "compact",
                      props: { disabled: model.busy !== null },
                      onPress: Message.ShareRequested(),
                    })
                      .attr("data-testid", "confirm-share")
                      .children(model.busy === "share" ? "Creating…" : "Create share link"),
                    model.shareUrl.length === 0
                      ? null
                      : CopyIconButton(h, {
                          copied: model.shareCopied,
                          label: "Copy share link",
                          title: "Copy link",
                          size: "sm",
                          variant: "quiet",
                          onPress: Message.CopyShare(),
                        }).attr("data-testid", "copy-share-link"),
                  ),
                  model.shareUrl.length === 0
                    ? null
                    : h.input
                        .class(
                          "h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-2 font-mono text-[11px] text-ink-2",
                        )
                        .attr("readonly", "")
                        .attr("aria-label", "Share link")
                        .attr("data-testid", "share-url")
                        .value(model.shareUrl),
                )
            : null,
        ),
        h.div
          .class("grid gap-4 pt-4 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:items-start")
          .children(
            inputCard(h, model),
            h.section.class("flex min-w-0 flex-col gap-3").children(
              h.div
                .class("flex flex-wrap items-center justify-between gap-2")
                .children(
                  h.h2.class("m-0 text-base font-semibold text-ink").children("Steps"),
                  h.span
                    .class("font-mono text-[11px] text-ink-3")
                    .children(
                      `${activeSteps(recipe.steps).length} active · ${recipe.steps.length} total`,
                    ),
                ),
              renderSteps(),
              h.div.class("flex flex-wrap items-center gap-2").children(
                Button(h, {
                  variant: "secondary",
                  onPress: Message.PaletteOpened({ index: null }),
                })
                  .attr("data-testid", "add-step")
                  .children("+ Add step"),
                h.span
                  .class("text-xs text-ink-3")
                  .children(
                    "The palette suggests tools that fit; you can still search for anything.",
                  ),
              ),
              palette(h, model),
              h.section
                .class(
                  "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
                )
                .children(
                  h.h2.class("m-0 text-base font-semibold text-ink").children("Output"),
                  h.div.class("grid gap-3 sm:grid-cols-2").children(
                    h.label.class("flex flex-col gap-1.5").children(
                      h.span.class("text-sm font-medium text-ink").children("File name"),
                      h.input
                        .class(
                          "h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 font-mono text-xs text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
                        )
                        .attr("data-testid", "recipe-output-naming")
                        .value(recipe.output.naming)
                        .on("input", ({ value }) => Message.OutputNamingChanged({ value })),
                      h.span
                        .class("text-xs text-ink-3")
                        .children("Use {name}, {ext}, {index} or {date}."),
                    ),
                    h.label.class("flex flex-col gap-1.5").children(
                      h.span.class("text-sm font-medium text-ink").children("Deliver"),
                      h.select
                        .class(
                          "h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
                        )
                        .attr("data-testid", "recipe-output-deliver")
                        .value(recipe.output.deliver)
                        .on("change", ({ value }) =>
                          Message.OutputDeliverChanged({
                            deliver:
                              value === "zip" ||
                              value === "files" ||
                              value === "desk" ||
                              value === "folder"
                                ? value
                                : "auto",
                          }),
                        )
                        .children(
                          h.option.attr("value", "auto").children("Auto"),
                          h.option.attr("value", "zip").children("ZIP"),
                          h.option.attr("value", "files").children("Separate files"),
                          h.option.attr("value", "desk").children("Save to Desk"),
                          h.option.attr("value", "folder").children("Save to folder"),
                        ),
                    ),
                  ),
                  h.p
                    .class("m-0 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-3")
                    .attr("data-testid", "recipe-output-verdict")
                    .children(
                      h.span.children("Output:"),
                      h.span.class("text-ink-2").children(describeFlow(planState.output, count)),
                      h.span.attr("aria-hidden", "true").children("·"),
                      h.span.children(recipe.output.naming),
                      h.span.attr("aria-hidden", "true").children("·"),
                      h.span.children(recipe.output.deliver),
                    ),
                ),
              previews.steps.length === 0
                ? null
                : h.section
                    .class(
                      "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
                    )
                    .attr("data-testid", "recipe-output-preview")
                    .children(
                      h.h2.class("m-0 text-base font-semibold text-ink").children("Output preview"),
                      h.pre
                        .class(
                          "m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3 font-mono text-xs leading-relaxed text-ink",
                        )
                        .attr("data-testid", "recipe-editor-output")
                        .children(previews.output),
                    ),
              runResult === undefined
                ? null
                : h.section
                    .class(
                      "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
                    )
                    .attr("data-testid", "recipe-run-result")
                    .children(
                      h.h2
                        .class("m-0 text-base font-semibold text-ink")
                        .children(
                          model.lastRun?.through === null
                            ? "Run result"
                            : `Run to step ${recipe.steps.findIndex((step) => step.id === model.lastRun?.through) + 1}`,
                        ),
                      runResult.ok
                        ? runResult.text.trim().length > 0
                          ? h.pre
                              .class(
                                "m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3 font-mono text-xs leading-relaxed text-ink",
                              )
                              .attr("data-testid", "recipe-run-output")
                              .children(runResult.text)
                          : finalResult !== undefined
                            ? h.div
                                .class(
                                  "rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3",
                                )
                                .attr("data-testid", "recipe-run-output")
                                .children(ResultBlocks(h, finalResult))
                            : h.p
                                .class("m-0 text-sm text-ink-3")
                                .attr("data-testid", "recipe-run-output")
                                .children("The recipe finished without a visible result.")
                        : h.p
                            .class("m-0 text-sm text-bad")
                            .attr("role", "alert")
                            .children(
                              runResult.steps.find((step) => step.status === "failed")?.message ??
                                "The recipe did not finish.",
                            ),
                    ),
            ),
          ),
        h.div
          .class(
            "fixed inset-x-0 bottom-0 z-40 flex items-center justify-end gap-2 border-t border-hairline bg-canvas px-4 py-2 sm:hidden",
          )
          .attr("data-testid", "recipe-mobile-bar")
          .children(
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              onPress: Message.ShareOpened(),
            }).children("Share"),
            Button(h, {
              variant: "secondary",
              size: "sm",
              shape: "compact",
              props: { disabled: model.busy !== null },
              onPress: Message.SaveRequested(),
            }).children("Save"),
            Button(h, {
              variant: "primary",
              size: "sm",
              shape: "compact",
              props: { disabled: !canRun },
              onPress: Message.RunRequested(),
            }).children("Run"),
          ),
      )
  },
})

export const RecipeEditorPage = Component.provide(RecipeEditorPageView, [RecipeEditorRun.layer])
