import { Effect, Schema, Stream } from "effect"
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import {
  encodeShare,
  plan,
  RecipeSchema,
  type FlowInput,
  type Recipe,
  type RecipeStep,
} from "@liteutils/flow"
import { getBuiltinRecipe } from "@liteutils/recipes"
import { decodeValues, type FieldIssue, type Result } from "@liteutils/toolkit"
import { WorkspaceFile } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { ResultBlocks } from "../blocks/ResultBlocks.ts"
import { CopyText } from "../commands/CopyText.ts"
import { CreateStack, CreateStackResult } from "../commands/StackCreate.ts"
import { RecipeRunOne, RecipeRunResult, applyRecipeOverrides } from "../commands/RecipeRun.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { FieldControl } from "../fields/index.ts"
import { privateFieldsFor, secretFieldsFor } from "../flow/catalog.ts"
import { editorStepInfo, isFieldVisible, stepValues } from "../flow/editor.ts"
import { flowInputFor, outputName } from "../flow/legacy.ts"
import { Icon } from "../Icon.ts"
import { AppRoute } from "../routes.ts"
import { isRecipeFavorite, toggleRecipeFavorite } from "../recipes/favorites.ts"
import { builtinToRecipe } from "../recipes/builtin.ts"
import { customizeBuiltin } from "../recipes/customize.ts"
import { loadRunRecipe, stepSummary, type RecipeCopyView } from "../recipes/run.ts"
import { RecipeRunLiveEvent, recipeRunEvents } from "../recipes/runBus.ts"
import { RECIPE_FILES_EVENT, isRecipeFilesEventDetail } from "../recipes/runEvents.ts"
import { recordRecipeRun } from "../recipes/runs.ts"
import { stackNameFor } from "../stacks/entry.ts"
import { stackSnapshots } from "../stacks/stackSubscription.ts"
import {
  countsOf,
  formatBytes,
  percentOf,
  StackView,
  totalInBytes,
  totalOutBytes,
} from "../stacks/stackView.ts"
import { Button, EmptyState, IconButton } from "../ui/index.ts"
import { textDataUrl } from "../blocks/shared.ts"

const RelatedRecipeSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  href: Schema.String,
})

const RecipeCopySchema = Schema.Struct({
  howTo: Schema.Array(Schema.String),
  faq: Schema.Array(Schema.Struct({ q: Schema.String, a: Schema.String })),
})

const RunStepView = Schema.Struct({
  stepId: Schema.String,
  status: Schema.Literals(["pending", "running", "done", "failed"]),
  pct: Schema.Finite,
  stage: Schema.String,
  message: Schema.String,
})
type RunStepView = typeof RunStepView.Type

const Model = Schema.Struct({
  ready: Schema.Boolean,
  missing: Schema.Boolean,
  builtin: Schema.Boolean,
  recipe: RecipeSchema,
  copy: Schema.NullOr(RecipeCopySchema),
  text: Schema.String,
  files: Schema.Array(WorkspaceFile),
  overrides: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)),
  favorite: Schema.Boolean,
  busy: Schema.NullOr(Schema.String),
  phase: Schema.Literals(["idle", "running", "stack", "done"]),
  progress: Schema.Finite,
  stage: Schema.String,
  steps: Schema.Array(RunStepView),
  result: Schema.NullOr(Schema.Unknown),
  resultText: Schema.String,
  notice: Schema.NullOr(Schema.String),
  noticeTone: Schema.Literals(["info", "error"]),
  stackId: Schema.NullOr(Schema.String),
  stacks: Schema.Array(StackView),
  related: Schema.Array(RelatedRecipeSchema),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Mounted: { path: Schema.String },
  Loaded: {
    recipe: RecipeSchema,
    missing: Schema.Boolean,
    builtin: Schema.Boolean,
    related: Schema.Array(RelatedRecipeSchema),
    copy: Schema.NullOr(RecipeCopySchema),
    favorite: Schema.Boolean,
  },
  LoadFailed: { message: Schema.String },
  TextChanged: { text: Schema.String },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(WorkspaceFile) },
  FileRemoved: { id: Schema.String },
  AskChanged: { stepId: Schema.String, field: Schema.String, value: Schema.Unknown },
  RunRequested: {},
  RunEvent: { event: RecipeRunLiveEvent },
  RunFinished: { result: RecipeRunResult },
  StackCreated: { result: CreateStackResult },
  StackSnapshot: { ready: Schema.Boolean, stacks: Schema.Array(StackView) },
  FavoriteToggled: {},
  CustomizeRequested: {},
  Customized: { id: Schema.String, name: Schema.String },
  CustomizeFailed: { message: Schema.String },
  ShareRequested: {},
  Shared: { url: Schema.String },
  SharedCopied: {},
  NoticeDismissed: {},
})
type Message = typeof Message.Type

const blankRecipe = (): Recipe => ({
  schema: 2,
  id: "",
  name: "Recipe",
  steps: [],
  output: { naming: "{name}.{ext}", deliver: "auto" },
  origin: "user",
  createdAt: 0,
  updatedAt: 0,
})

const emptyModel: Model = {
  ready: false,
  missing: false,
  builtin: false,
  recipe: blankRecipe(),
  copy: null,
  text: "",
  files: [],
  overrides: {},
  favorite: false,
  busy: null,
  phase: "idle",
  progress: 0,
  stage: "",
  steps: [],
  result: null,
  resultText: "",
  notice: null,
  noticeTone: "info",
  stackId: null,
  stacks: [],
  related: [],
}

const pathInfo = (path: string): { id: string; builtin: boolean } | undefined => {
  const mine = /^\/recipes\/mine\/([^/]+)\/?$/u.exec(path)?.[1]
  if (mine !== undefined) return { id: decodeURIComponent(mine), builtin: false }
  const builtin = /^\/recipes\/([^/]+)\/?$/u.exec(path)?.[1]
  if (builtin === undefined || builtin === "new" || builtin === "edit") return undefined
  return { id: decodeURIComponent(builtin), builtin: true }
}

const Load = Command.make(
  "RecipeRunPageLoad",
  { args: { id: Schema.String, builtin: Schema.Boolean } },
  ({ id, builtin }) =>
    Effect.tryPromise({
      try: () => loadRunRecipe(id, { builtin }),
      catch: (error) => (error instanceof Error ? error.message : "The recipe could not be read."),
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.LoadFailed({ message }),
        onSuccess: (loaded) => {
          const recipe = loaded.recipe ?? blankRecipe()
          return Message.Loaded({
            recipe,
            missing: loaded.missing,
            builtin: loaded.builtin,
            related: [...loaded.related],
            copy: loaded.copy,
            favorite: !loaded.builtin && isRecipeFavorite(recipe.id),
          })
        },
      }),
    ),
)

const Customize = Command.make(
  "RecipeRunCustomize",
  { args: { slug: Schema.String } },
  ({ slug }) =>
    Effect.tryPromise({
      try: () => customizeBuiltin(slug),
      catch: (error) =>
        error instanceof Error ? error.message : "The built-in recipe could not be copied.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.CustomizeFailed({ message }),
        onSuccess: (recipe) => Message.Customized({ id: recipe.id, name: recipe.name }),
      }),
    ),
)

class ShareRecipe extends Command.Service<ShareRecipe>()("@liteutils/web/ShareRecipe", {
  args: { recipe: RecipeSchema },
  success: Schema.String,
}) {
  static readonly layer = ShareRecipe.toLayer(
    Effect.succeed(({ recipe }) =>
      Effect.promise(async () => {
        const privateByStep = new Map<string, ReadonlyArray<string>>()
        const secretByStep = new Map<string, ReadonlyArray<string>>()
        await Promise.all(
          recipe.steps.map(async (step) => {
            privateByStep.set(step.id, await privateFieldsFor(step))
            secretByStep.set(step.id, await secretFieldsFor(step))
          }),
        )
        const payload = encodeShare(recipe, {
          includeTextValues: false,
          privateFields: (step) => privateByStep.get(step.id) ?? [],
          secretFields: (step) => secretByStep.get(step.id) ?? [],
        })
        const origin = typeof window === "undefined" ? "" : window.location.origin
        return `${origin}/recipes/new#recipe=${payload}`
      }),
    ),
  )
}

const isResult = (value: unknown): value is Result =>
  typeof value === "object" && value !== null && "blocks" in value && Array.isArray(value.blocks)

const activeSteps = (recipe: Recipe): ReadonlyArray<RecipeStep> =>
  recipe.steps.filter((step) => step.off !== true)

const firstMode = (recipe: Recipe): "each" | "all" => {
  const first = activeSteps(recipe)[0]
  if (first === undefined) return "each"
  if (first.mode !== undefined) return first.mode
  const entry = getTool(first.tool)
  return entry?.io?.in.type === "files" && entry.io.in.arity === "many" ? "all" : "each"
}

const inputOf = (model: Model): FlowInput =>
  flowInputFor(
    model.recipe.steps,
    model.text,
    model.files.map((file) => file.id),
  )

const planIssueOf = (model: Model): string | undefined =>
  plan(model.recipe.steps, getTool, inputOf(model)).issues[0]?.message

const stepName = (step: RecipeStep): string => getTool(step.tool)?.name ?? step.tool

const TOKEN_LABELS: Readonly<Record<string, readonly [string, string]>> = {
  image: ["image", "images"],
  pdf: ["PDF", "PDFs"],
  video: ["video", "videos"],
  audio: ["audio file", "audio files"],
  zip: ["archive", "archives"],
  font: ["font", "fonts"],
  svg: ["SVG", "SVGs"],
  csv: ["CSV file", "CSV files"],
  json: ["JSON file", "JSON files"],
  text: ["text file", "text files"],
  markdown: ["Markdown file", "Markdown files"],
  any: ["file", "files"],
}

const inputLabel = (model: Model, count: number): string => {
  const first = activeSteps(model.recipe)[0]
  const entry = first === undefined ? undefined : getTool(first.tool)
  const tokens = entry?.io?.in.type === "files" ? entry.io.in.tokens : (["any"] as const)
  const labels = tokens.flatMap((token) => {
    const pair = TOKEN_LABELS[token]
    return pair === undefined ? [] : [count === 1 ? pair[0] : pair[1]]
  })
  return labels.length === 0 ? (count === 1 ? "file" : "files") : labels.join(" or ")
}

const mergedValues = (
  step: RecipeStep,
  overrides: Readonly<Record<string, unknown>> | undefined,
): Readonly<Record<string, unknown>> => {
  const info = editorStepInfo(step)
  const raw = info === undefined ? { ...step.values } : stepValues(step, info)
  return { ...raw, ...overrides }
}

const askedFields = (
  recipe: Recipe,
): ReadonlyArray<{
  readonly step: RecipeStep
  readonly keys: ReadonlyArray<string>
}> =>
  activeSteps(recipe).flatMap((step) => {
    const keys = (step.ask ?? []).filter((key) => {
      const info = editorStepInfo(step)
      const field = info?.fields[key]
      return (
        field !== undefined &&
        info !== undefined &&
        !info.locked.has(key) &&
        !(field.type === "text" && field.primary === true) &&
        isFieldVisible(field, mergedValues(step, {}))
      )
    })
    return keys.length === 0 ? [] : [{ step, keys }]
  })

const askIssueOf = (model: Model): string | undefined => {
  for (const { step, keys } of askedFields(model.recipe)) {
    const info = editorStepInfo(step)
    if (info === undefined) continue
    const merged = mergedValues(step, model.overrides[step.id])
    const decoded = decodeValues(info.fields, merged)
    const issue = decoded.issues.find((candidate) => keys.includes(candidate.field))
    if (issue !== undefined) return `${stepName(step)}: ${issue.message}`
  }
  return undefined
}

const issueRows = (
  step: RecipeStep,
  issues: ReadonlyArray<FieldIssue>,
): ReadonlyArray<FieldIssue> =>
  issues.map((issue) => ({
    field: `${step.id}.${issue.field}`,
    message: issue.message,
  }))

const stepBadge = (status: RunStepView["status"]): string => {
  switch (status) {
    case "pending":
      return "Waiting"
    case "running":
      return "Running"
    case "done":
      return "Done"
    case "failed":
      return "Failed"
    default:
      return "Waiting"
  }
}

const RunProgress = (h: Html.H<Message>, model: Model) =>
  model.steps.length === 0
    ? null
    : h.section
        .class(
          "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
        )
        .attr("data-testid", "recipe-run-progress")
        .attr("aria-live", "polite")
        .children(
          h.div
            .class("flex flex-wrap items-center justify-between gap-2")
            .children(
              h.h2.class("m-0 text-base font-semibold text-ink").children("Run"),
              h.span
                .class("font-mono text-[11px] text-ink-3")
                .children(model.busy === "run" ? model.stage : "Finished"),
            ),
          h.div
            .class("h-1.5 overflow-hidden rounded-full bg-surface-2")
            .children(
              h.div
                .class("h-full rounded-full bg-accent transition-[width]")
                .attr("style", `width:${Math.round(model.progress)}%`),
            ),
          h.ol.class("m-0 flex list-none flex-col gap-1.5 p-0").children(
            ...model.steps.map((step, index) => {
              const saved = model.recipe.steps.find((candidate) => candidate.id === step.stepId)
              return h.li
                .key(step.stepId)
                .class(
                  "flex items-center gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-2.5 py-1.5",
                )
                .attr("data-testid", "recipe-run-step")
                .attr("data-step-status", step.status)
                .children(
                  h.span
                    .class(
                      "grid size-6 shrink-0 place-items-center rounded-full border border-hairline bg-card font-mono text-[10px] text-ink-3",
                    )
                    .children(String(index + 1).padStart(2, "0")),
                  h.span
                    .class("min-w-0 flex-1 truncate text-sm text-ink-2")
                    .children(saved === undefined ? "Step" : stepName(saved)),
                  step.status === "running"
                    ? h.span
                        .class("font-mono text-[10px] text-ink-3")
                        .children(`${Math.round(step.pct)}%`)
                    : null,
                  h.span
                    .class(
                      Html.classNames(
                        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em]",
                        step.status === "done"
                          ? "bg-ok/10 text-ok"
                          : step.status === "failed"
                            ? "bg-bad/10 text-bad"
                            : step.status === "running"
                              ? "bg-accent-soft text-ink"
                              : "bg-surface-2 text-ink-3",
                      ),
                    )
                    .children(stepBadge(step.status)),
                )
            }),
          ),
          model.notice !== null && model.noticeTone === "error"
            ? h.p.class("m-0 text-sm text-bad").attr("role", "alert").children(model.notice)
            : null,
        )

const StackInline = (h: Html.H<Message>, model: Model) => {
  if (model.stackId === null) return null
  const stack = model.stacks.find((candidate) => candidate.id === model.stackId)
  const counts = stack === undefined ? undefined : countsOf(stack)
  const percent = stack === undefined ? 0 : percentOf(stack)
  return h.section
    .class(
      "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
    )
    .attr("data-testid", "recipe-run-stack")
    .children(
      h.div
        .class("flex flex-wrap items-start justify-between gap-2")
        .children(
          h.div
            .class("flex min-w-0 items-start gap-2")
            .children(
              h.span.class("mt-0.5 text-ink-3").children(Icon(h, "layers", "size-4")),
              h.div
                .class("grid min-w-0 gap-0.5")
                .children(
                  h.h2
                    .class("m-0 truncate text-base font-semibold text-ink")
                    .children(stack?.name ?? "Starting the stack…"),
                  h.p
                    .class("m-0 text-xs text-ink-3")
                    .children(
                      counts === undefined
                        ? "Saving the inputs and creating the queue record."
                        : `${counts.done} done${counts.failed > 0 ? ` · ${counts.failed} failed` : ""} · ${counts.remaining} remaining`,
                    ),
                ),
            ),
          counts === undefined
            ? null
            : h.span
                .class(
                  "shrink-0 rounded-full border border-hairline bg-card-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-3",
                )
                .children(`${counts.processed}/${counts.total}`),
        ),
      stack === undefined
        ? h.p.class("m-0 text-sm text-ink-3").children("The tray will follow this stack.")
        : h.div.class("flex flex-col gap-2").children(
            h.div
              .class("h-1.5 overflow-hidden rounded-full bg-surface-2")
              .children(
                h.div.class("h-full rounded-full bg-accent").attr("style", `width:${percent}%`),
              ),
            h.div.class("flex flex-wrap items-center justify-between gap-2").children(
              h.p
                .class("m-0 font-mono text-[11px] text-ink-3")
                .children(
                  `${formatBytes(totalInBytes(stack))} → ${formatBytes(totalOutBytes(stack))}`,
                ),
              h.a
                .class(
                  "inline-flex h-8 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-xs font-medium text-ink-2 no-underline hover:bg-surface",
                )
                .attr("href", `/stacks/${encodeURIComponent(stack.id)}`)
                .attr("data-testid", "recipe-run-stack-open")
                .children("Open stack"),
            ),
          ),
    )
}

const AskFields = (h: Html.H<Message>, model: Model) => {
  const groups = askedFields(model.recipe)
  if (groups.length === 0) return null
  return h.section
    .class(
      "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
    )
    .attr("data-testid", "recipe-run-ask")
    .children(
      h.div
        .class("flex flex-col gap-0.5")
        .children(
          h.h2.class("m-0 text-base font-semibold text-ink").children("Options for this run"),
          h.p
            .class("m-0 text-xs leading-relaxed text-ink-3")
            .children(
              "These fields were marked ask on run; the saved recipe keeps its own values.",
            ),
        ),
      ...groups.map(({ step, keys }) => {
        const info = editorStepInfo(step)
        if (info === undefined) return null
        const overrides = model.overrides[step.id] ?? {}
        const merged = mergedValues(step, overrides)
        const decoded = decodeValues(info.fields, merged)
        return h.fieldset
          .key(step.id)
          .class(
            "flex flex-col gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3",
          )
          .children(
            h.legend
              .class("flex items-center gap-1.5 px-1 text-xs font-semibold text-ink-2")
              .children(Icon(h, getTool(step.tool)?.icon ?? "file", "size-3.5"), stepName(step)),
            ...keys.flatMap((key) => {
              const field = info.fields[key]
              if (field === undefined) return []
              return [
                h.div
                  .key(key)
                  .class("flex flex-col gap-1.5")
                  .attr("data-testid", `recipe-ask-${step.id}-${key}`)
                  .children(
                    FieldControl(h, {
                      name: `${step.id}.${key}`,
                      spec: field,
                      value: merged[key],
                      issues: issueRows(step, decoded.issues),
                      onChange: (value) =>
                        Message.AskChanged({ stepId: step.id, field: key, value }),
                    }),
                  ),
              ]
            }),
          )
      }),
    )
}

const inputCard = (h: Html.H<Message>, model: Model) => {
  const input = inputOf(model)
  const wantsFiles = input.type === "files"
  const count = model.files.length
  const stacks = wantsFiles && count > 1 && firstMode(model.recipe) === "each"
  return h.aside
    .class(
      "flex min-w-0 flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card lg:sticky lg:top-20 lg:self-start",
    )
    .attr("data-testid", "recipe-run-input")
    .children(
      h.div
        .class("flex items-center justify-between gap-2")
        .children(
          h.h2.class("m-0 text-base font-semibold text-ink").children("Input"),
          h.span
            .class("font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3")
            .children(wantsFiles ? `${count} ${inputLabel(model, count)}` : input.type),
        ),
      wantsFiles
        ? h.div.class("flex flex-col gap-2").children(
            h.label
              .class(
                "flex flex-col items-center gap-2 rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-4 py-6 text-center transition-colors hover:border-hairline-2 hover:bg-surface",
              )
              .children(
                h.span.class("text-ink-3").children(Icon(h, "folder", "size-6")),
                h.span
                  .class("text-sm font-medium text-ink-2")
                  .children(
                    count === 0
                      ? `Drop ${inputLabel(model, 2)} here`
                      : `Add more ${inputLabel(model, 2)}`,
                  ),
                h.span
                  .class("text-xs leading-relaxed text-ink-3")
                  .children("They stay in this tab; only the step values are saved."),
                h.span.class("sr-only").children("Choose files"),
                h.input
                  .class("sr-only")
                  .attr("type", "file")
                  .attr("multiple", "")
                  .attr("data-testid", "recipe-run-file-input")
                  .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
              ),
            model.files.length === 0
              ? null
              : h.ul.class("m-0 flex list-none flex-col gap-1.5 p-0").children(
                  ...model.files.map((file) =>
                    h.li
                      .key(file.id)
                      .class(
                        "flex items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-2.5 py-1.5 text-sm",
                      )
                      .children(
                        h.span.class("min-w-0 flex-1 truncate").children(file.name),
                        h.span
                          .class("shrink-0 font-mono text-[10px] text-ink-3")
                          .children(formatBytes(file.size)),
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
            h.p
              .class("m-0 text-xs leading-relaxed text-ink-3")
              .children(
                stacks
                  ? `${count} files will run as a background stack; this page follows its progress.`
                  : count > 1
                    ? "This step takes all of them in one run."
                    : "One file runs here and shows its result below.",
              ),
          )
        : input.type === "text"
          ? h.label.class("flex flex-col gap-1.5").children(
              h.span.class("text-sm font-medium text-ink").children("Starting text"),
              h.textarea
                .class(
                  "min-h-36 w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25",
                )
                .attr("data-testid", "recipe-run-text")
                .attr("placeholder", "Paste the text this recipe starts from")
                .value(model.text)
                .on("input", ({ value }) => Message.TextChanged({ text: value })),
            )
          : h.p
              .class("m-0 text-sm leading-relaxed text-ink-3")
              .children("This recipe starts by itself; there is nothing to add."),
      Button(h, {
        variant: "primary",
        props: { disabled: model.busy !== null || model.missing || !model.ready },
        onPress: Message.RunRequested(),
      })
        .class("w-full")
        .attr("data-testid", "recipe-run-button")
        .children(
          model.busy === "stack"
            ? "Starting stack…"
            : model.busy === "run"
              ? "Running…"
              : model.recipe.steps.length === 0
                ? "Add a step first"
                : "Run recipe",
        ),
    )
}

const ResultCard = (h: Html.H<Message>, model: Model) => {
  if (model.phase !== "done" && model.result === null && model.resultText.length === 0) return null
  const result = isResult(model.result) ? model.result : undefined
  const hasFiles = result?.blocks.some((block) => block.kind === "file") === true
  const source = model.files[0]?.name ?? "output.txt"
  const name = outputName(model.recipe.output.naming, source)
  return h.section
    .class(
      "flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
    )
    .attr("data-testid", "recipe-run-result")
    .children(
      h.div.class("flex flex-wrap items-center justify-between gap-2").children(
        h.h2.class("m-0 text-base font-semibold text-ink").children("Result"),
        h.div.class("flex flex-wrap items-center gap-2").children(
          hasFiles || model.resultText.trim().length === 0
            ? null
            : h.a
                .class(
                  "inline-flex h-8 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-xs font-medium text-ink-2 no-underline hover:bg-surface",
                )
                .attr("href", textDataUrl("text/plain", model.resultText))
                .attr("download", name)
                .attr("data-testid", "recipe-run-download")
                .children("Download"),
          Button(h, {
            variant: "quiet",
            size: "sm",
            shape: "compact",
            onPress: Message.RunRequested(),
          }).children("Run again"),
        ),
      ),
      result === undefined
        ? h.pre
            .class(
              "m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3 font-mono text-xs leading-relaxed text-ink",
            )
            .attr("data-testid", "recipe-run-output")
            .children(model.resultText)
        : h.div
            .class("flex flex-col gap-3")
            .attr("data-testid", "recipe-run-output")
            .children(ResultBlocks(h, result)),
      model.notice !== null && model.noticeTone === "error"
        ? h.p.class("m-0 text-sm text-bad").attr("role", "alert").children(model.notice)
        : model.notice === null
          ? null
          : h.p.class("m-0 text-sm text-ink-2").children(model.notice),
    )
}

const Header = (h: Html.H<Message>, model: Model) => {
  const recipe = model.recipe
  return h.header
    .class("sticky top-14 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-md lg:top-0")
    .attr("data-testid", "recipe-run-header")
    .children(
      h.div
        .class("flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 sm:px-6")
        .children(
          h.span
            .class(
              "grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-surface text-ink-2",
            )
            .children(Icon(h, "layers", "size-5")),
          h.div.class("flex min-w-0 flex-1 flex-col").children(
            h.nav
              .class("flex items-center gap-1 text-[11px] text-ink-3")
              .attr("aria-label", "Breadcrumb")
              .children(
                h.a
                  .class("text-ink-3 no-underline hover:text-ink hover:underline")
                  .attr("href", "/recipes")
                  .children("Recipes"),
                h.span.class("text-ink-4").attr("aria-hidden", "true").children("/"),
                h.span.children(model.builtin ? "Built-in recipe" : "Your recipe"),
              ),
            h.h1
              .class("m-0 truncate text-xl font-semibold leading-tight tracking-tight text-ink")
              .children(recipe.name),
            h.p
              .class("m-0 truncate font-mono text-[10px] uppercase tracking-[0.06em] text-ink-3")
              .children(stepSummary(recipe)),
          ),
          h.div
            .class("flex w-full flex-wrap items-center justify-end gap-1.5 sm:ml-auto sm:w-auto")
            .children(
              model.builtin
                ? null
                : IconButton(h, {
                    label: `${model.favorite ? "Unfavorite" : "Favorite"} ${recipe.name}`,
                    size: "lg",
                    variant: "outline",
                  })
                    .attr("data-testid", "recipe-run-favorite")
                    .attr("aria-pressed", model.favorite ? "true" : "false")
                    .on("click", () => Message.FavoriteToggled())
                    .children(Icon(h, "star")),
              IconButton(h, {
                label: "Share this recipe",
                size: "lg",
                variant: "outline",
              })
                .attr("data-testid", "recipe-run-share")
                .on("click", () => Message.ShareRequested())
                .children(Icon(h, "share")),
              model.builtin && !model.missing
                ? Button(h, {
                    variant: "secondary",
                    size: "lg",
                    shape: "compact",
                    props: { disabled: model.busy !== null },
                    onPress: Message.CustomizeRequested(),
                  })
                    .attr("data-testid", "recipe-run-customize")
                    .children("Customize")
                : model.missing
                  ? null
                  : h.a
                      .class(
                        "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 no-underline hover:bg-surface",
                      )
                      .attr("href", `/recipes/mine/${encodeURIComponent(recipe.id)}/edit`)
                      .attr("data-testid", "recipe-run-edit")
                      .children("Edit"),
              Button(h, {
                variant: "primary",
                size: "lg",
                shape: "compact",
                props: {
                  disabled: model.busy !== null || model.missing || !model.ready,
                },
                onPress: Message.RunRequested(),
              })
                .attr("data-testid", "recipe-run-primary")
                .children(
                  model.busy === "run"
                    ? "Running…"
                    : model.busy === "stack"
                      ? "Starting stack…"
                      : "Run",
                ),
            ),
        ),
    )
}

const BelowFold = (h: Html.H<Message>, model: Model) => {
  const recipe = model.recipe
  const steps = activeSteps(recipe)
  const input = inputOf(model)
  const copy: RecipeCopyView | null = model.copy
  const howTo =
    copy === null
      ? [
          input.type === "files"
            ? "Drop the files the first step needs, or choose them here. They stay in this tab."
            : input.type === "text"
              ? "Paste the starting text, or edit the options this recipe asks for on every run."
              : "Change any option this recipe asks for; the first step starts by itself.",
          "Press Run once. A single input shows every step and the final result here; several files on a one-at-a-time step start a background stack, followed inline.",
          "Download the result, or edit the recipe to change its saved values. Nothing is uploaded.",
        ]
      : copy.howTo
  const faq =
    copy === null
      ? [
          {
            q: "Is my file sent anywhere when I run a recipe?",
            a: "No. Each step runs in this browser, and the saved recipe holds tool names and option values, never file bytes.",
          },
          {
            q: "Can I change a step before running?",
            a: "Yes. Edit opens the recipe editor, where every step keeps the same controls as its tool page. Ask-on-run fields stay editable here without changing the saved recipe.",
          },
        ]
      : copy.faq
  return h.div
    .class("mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-4 pb-16 pt-8 sm:px-6")
    .children(
      copy === null
        ? null
        : h.p
            .class("m-0 max-w-[78ch] text-base leading-relaxed text-ink-2")
            .attr("data-testid", "recipe-run-description")
            .children(recipe.description ?? ""),
      h.section.attr("aria-labelledby", "recipe-steps").children(
        h.h2
          .id("recipe-steps")
          .class("m-0 text-xl font-semibold tracking-tight text-ink")
          .children("Steps"),
        steps.length === 0
          ? h.p.class("mt-2 text-sm text-ink-3").children("This recipe has no active steps yet.")
          : h.ol.class("m-0 mt-3 flex list-none flex-col gap-1.5 p-0").children(
              ...steps.map((step, index) => {
                const tool = getTool(step.tool)
                return h.li
                  .key(step.id)
                  .class(
                    "flex items-center gap-2 rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2",
                  )
                  .children(
                    h.span
                      .class(
                        "grid size-6 shrink-0 place-items-center rounded-full border border-hairline bg-card-2 font-mono text-[10px] text-ink-3",
                      )
                      .children(String(index + 1).padStart(2, "0")),
                    h.span.class("text-ink-3").children(Icon(h, tool?.icon ?? "file", "size-4")),
                    h.span
                      .class("min-w-0 flex-1 truncate text-sm text-ink-2")
                      .children(tool?.name ?? step.tool),
                    h.span
                      .class("font-mono text-[10px] uppercase tracking-[0.06em] text-ink-4")
                      .children(
                        [
                          step.mode ?? (tool?.io?.in.type === "files" ? "each" : "one"),
                          (step.ask ?? []).length === 0 ? null : `${(step.ask ?? []).length} asked`,
                        ]
                          .filter((value): value is string => value !== null)
                          .join(" · "),
                      ),
                  )
              }),
            ),
      ),
      h.section
        .attr("aria-labelledby", "recipe-how-to")
        .children(
          h.h2
            .id("recipe-how-to")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("How to use it"),
          h.ol
            .class("mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-ink-2")
            .children(...howTo.map((step, index) => h.li.key(`how-to-${index}`).children(step))),
        ),
      h.section
        .attr("aria-labelledby", "recipe-questions")
        .attr("data-testid", "recipe-faq")
        .children(
          h.h2
            .id("recipe-questions")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("Questions people ask"),
          ...faq.map((entry, index) =>
            h.details
              .key(`faq-${index}`)
              .class(
                Html.classNames(
                  "faq-item rounded-[var(--radius-field)] border border-hairline bg-card",
                  index === 0 ? "mt-3" : "mt-2",
                ),
              )
              .children(
                h.summary
                  .class("min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-ink")
                  .children(entry.q),
                h.p.class("m-0 px-4 pb-4 text-sm leading-relaxed text-ink-2").children(entry.a),
              ),
          ),
        ),
      h.section
        .attr("aria-labelledby", "related-recipes")
        .children(
          h.h2
            .id("related-recipes")
            .class("m-0 text-xl font-semibold tracking-tight text-ink")
            .children("Related recipes"),
          model.related.length === 0
            ? h.p
                .class("mt-2 text-sm text-ink-3")
                .children(
                  model.builtin
                    ? "No other built-in recipe shares a step with this one yet."
                    : "No other saved recipe shares a step with this one yet.",
                )
            : h.ul
                .class("related-list m-0 mt-3 grid list-none gap-1 p-0 sm:grid-cols-2")
                .children(
                  ...model.related.map((related) =>
                    h.li
                      .key(related.id)
                      .children(
                        h.a
                          .class(
                            "flex min-h-10 items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm text-ink-2 no-underline transition-colors hover:border-hairline hover:bg-surface hover:text-ink",
                          )
                          .attr("href", related.href)
                          .children(
                            h.span.class("min-w-0 truncate").children(related.name),
                            h.span.class("shrink-0 text-ink-4").children("→"),
                          ),
                      ),
                  ),
                ),
        ),
      h.section
        .class(
          "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card-2 p-5",
        )
        .children(
          h.h2
            .class("m-0 flex items-center gap-2 text-base font-semibold text-ink")
            .children(Icon(h, "shield", "size-4"), "Works offline"),
          h.p
            .class("m-0 max-w-[76ch] text-sm leading-relaxed text-ink-2")
            .children(
              "The recipe and its steps are local code. With the network off, the same run still works after the shell has cached this page.",
            ),
        ),
    )
}

const initialModel = ($: {
  readonly props: { readonly id?: string | undefined; readonly slug?: string | undefined }
}): Model => {
  const slug = $.props.slug
  const definition = slug === undefined ? undefined : getBuiltinRecipe(slug)
  if (definition === undefined) return emptyModel
  return {
    ...emptyModel,
    ready: true,
    builtin: true,
    recipe: builtinToRecipe(definition),
    copy: {
      howTo: [...definition.copy.howTo],
      faq: definition.copy.faq.map((entry) => ({ q: entry.q, a: entry.a })),
    },
  }
}

export const RecipeRunPageView = Html.component({
  name: "RecipeRunPage",
  props: Schema.Struct({
    id: Schema.optional(Schema.String),
    slug: Schema.optional(Schema.String),
  }),
  model: Model,
  message: Message,
}).make({
  init: initialModel,
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "Mounted": {
        const info = pathInfo(message.path)
        if (info === undefined) {
          const id = $.props.id ?? $.props.slug ?? ""
          return $.set({ ...model, busy: "load" }).run(
            Load.make({ id, builtin: $.props.slug !== undefined }),
          )
        }
        return $.set({ ...model, busy: "load" }).run(
          Load.make({ id: info.id, builtin: info.builtin }),
        )
      }
      case "Loaded":
        return {
          ...model,
          ready: true,
          missing: message.missing,
          builtin: message.builtin,
          recipe: message.recipe,
          copy: message.copy,
          favorite: message.favorite,
          related: [...message.related],
          busy: null,
          phase: "idle",
          progress: 0,
          stage: "",
          steps: [],
          result: null,
          resultText: "",
          notice: null,
          stackId: null,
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
      case "TextChanged":
        return { ...model, text: message.text }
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
        }
      case "FileRemoved":
        return { ...model, files: model.files.filter((file) => file.id !== message.id) }
      case "AskChanged":
        return {
          ...model,
          overrides: {
            ...model.overrides,
            [message.stepId]: {
              ...model.overrides[message.stepId],
              [message.field]: message.value,
            },
          },
        }
      case "RunRequested": {
        if (model.busy !== null || !model.ready || model.missing) return model
        const issue = planIssueOf(model) ?? askIssueOf(model)
        if (issue !== undefined) {
          return { ...model, notice: issue, noticeTone: "error" }
        }
        if (activeSteps(model.recipe).length === 0) {
          return {
            ...model,
            notice: "This recipe has no steps yet. Edit it and add one.",
            noticeTone: "error",
          }
        }
        const input = inputOf(model)
        if (input.type === "files" && model.files.length === 0) {
          return {
            ...model,
            notice: `Add at least one ${inputLabel(model, 1)} to run this recipe.`,
            noticeTone: "error",
          }
        }
        if (
          input.type === "files" &&
          model.files.length > 1 &&
          firstMode(model.recipe) === "each"
        ) {
          return $.set({
            ...model,
            busy: "stack",
            phase: "stack",
            notice: null,
            progress: 0,
            stage: "Starting",
          }).run(
            CreateStack.make({
              name: stackNameFor(model.recipe.name, model.files.length),
              source: {
                type: "recipe",
                recipe: applyRecipeOverrides(model.recipe, model.overrides),
              },
              delivery: model.recipe.output,
              fanIn: "stop",
              storage: "files",
              items: model.files.map((file) => ({ id: file.id })),
            }).pipe(Command.map((result) => Message.StackCreated({ result }))),
          )
        }
        const steps = activeSteps(model.recipe).map(
          (step): RunStepView => ({
            stepId: step.id,
            status: "pending",
            pct: 0,
            stage: "",
            message: "",
          }),
        )
        return $.set({
          ...model,
          busy: "run",
          phase: "running",
          notice: null,
          progress: 0,
          stage: "Starting",
          steps,
          result: null,
          resultText: "",
        }).run(
          RecipeRunOne.make({
            recipe: model.recipe,
            text: model.text,
            ids: model.files.map((file) => file.id),
            overrides: model.overrides,
          }).pipe(Command.map((result) => Message.RunFinished({ result }))),
        )
      }
      case "RunEvent": {
        const event = message.event
        if (event.type === "flow-done" || event.stepId.length === 0) {
          return { ...model, stage: event.stage, progress: event.pct }
        }
        const steps = model.steps.map((step) => {
          if (step.stepId !== event.stepId) return step
          switch (event.type) {
            case "started":
              return {
                ...step,
                status: "running" as const,
                pct: 0,
                stage: event.stage,
                message: "",
              }
            case "progress":
              return {
                ...step,
                status: "running" as const,
                pct: event.pct,
                stage: event.stage,
              }
            case "done":
              return { ...step, status: "done" as const, pct: 100, stage: event.stage }
            case "failed":
              return {
                ...step,
                status: "failed" as const,
                pct: 100,
                stage: event.stage,
                message: event.message,
              }
            default:
              return step
          }
        })
        return { ...model, steps, progress: event.pct, stage: event.stage }
      }
      case "RunFinished": {
        recordRecipeRun(model.recipe.id)
        const result = message.result
        const steps = model.steps.map((step) => {
          const row = result.steps.find((candidate) => candidate.stepId === step.stepId)
          if (row === undefined) return step
          return {
            ...step,
            status: row.status,
            pct: 100,
            stage: row.status === "done" ? "Done" : "Failed",
            message: row.message,
          }
        })
        const final = result.steps.findLast((step) => step.result !== undefined)
        const failed = result.steps.find((step) => step.status === "failed")
        return {
          ...model,
          busy: null,
          phase: "done",
          progress: 100,
          stage: result.ok ? "Done" : "Stopped",
          steps,
          result: final?.result ?? null,
          resultText: result.text,
          notice: failed?.message ?? null,
          noticeTone: failed === undefined ? "info" : "error",
        }
      }
      case "StackCreated": {
        if (!message.result.ok || message.result.id === null) {
          return {
            ...model,
            busy: null,
            phase: "idle",
            notice: message.result.message,
            noticeTone: "error",
          }
        }
        recordRecipeRun(model.recipe.id)
        return {
          ...model,
          busy: null,
          phase: "stack",
          stackId: message.result.id,
          progress: 0,
          stage: "Starting",
          result: null,
          resultText: "",
          notice: null,
        }
      }
      case "StackSnapshot":
        return { ...model, stacks: [...message.stacks] }
      case "FavoriteToggled": {
        const favorite = toggleRecipeFavorite(model.recipe.id)
        return { ...model, favorite }
      }
      case "CustomizeRequested":
        return $.set({ ...model, busy: "customize" }).run(
          Customize.make({ slug: model.recipe.builtinSlug ?? model.recipe.id }),
        )
      case "Customized":
        return $.set({
          ...model,
          busy: null,
          notice: `Saved an editable copy of “${message.name}”. The public recipe is unchanged.`,
          noticeTone: "info",
        }).run(
          Router.Push.make({
            route: AppRoute.RecipeMineEdit({ params: { id: message.id } }),
          }).pipe(Command.asNoop),
        )
      case "CustomizeFailed":
        return { ...model, busy: null, notice: message.message, noticeTone: "error" }
      case "ShareRequested":
        return $.set({ ...model, busy: "share" }).run(
          ShareRecipe.make({ recipe: model.recipe }).pipe(
            Command.map((url) => Message.Shared({ url })),
          ),
        )
      case "Shared":
        return $.set({
          ...model,
          busy: null,
          notice: "Share link copied. Text values were left out.",
          noticeTone: "info",
        }).run(CopyText.make({ text: message.url }).pipe(Command.map(() => Message.SharedCopied())))
      case "SharedCopied":
        return model
      case "NoticeDismissed":
        return { ...model, notice: null }
      default:
        return model
    }
  },
  subscriptions: ({ model }) => [
    Subscription.make("recipe-run-mounted", 0, () =>
      Stream.fromEffect(
        Effect.sync(() =>
          Message.Mounted({
            path: typeof window === "undefined" ? "" : window.location.pathname,
          }),
        ),
      ),
    ),
    Subscription.make("recipe-run-events", 0, () =>
      recipeRunEvents.pipe(Stream.map((event) => Message.RunEvent({ event }))),
    ),
    Subscription.make("recipe-run-stacks", 0, () =>
      stackSnapshots.pipe(
        Stream.map((snapshot) =>
          Message.StackSnapshot({ ready: snapshot.ready, stacks: [...snapshot.stacks] }),
        ),
      ),
    ),
    HtmlSubscription.onCustomEvent(RECIPE_FILES_EVENT, (payload) => {
      if (!isRecipeFilesEventDetail(payload.detail)) return undefined
      if (model.missing) return undefined
      return Message.FilesPicked({ files: [...payload.detail.files] })
    }),
  ],
  view: (h, model) => {
    if (!model.ready) {
      return h.div
        .class("page recipe-run-page")
        .attr("data-recipe-run-ready", "false")
        .children(
          h.p
            .class("m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3")
            .children("Recipe"),
          h.p.class("m-0 text-sm text-ink-3").children("Opening this recipe from this browser."),
        )
    }
    if (model.missing) {
      return h.div
        .class("page recipe-run-page")
        .attr("data-recipe-run-ready", "true")
        .attr("data-recipe-missing", "true")
        .children(
          EmptyState(h, {
            variant: "page",
            eyebrow: model.builtin ? "Built-in recipe" : "Your recipe",
            title: model.builtin
              ? "This built-in recipe is not ready yet."
              : "This recipe is not in this browser.",
            description: model.builtin
              ? "Built-in recipes arrive with a catalog update. Your saved recipes are in the library."
              : (model.notice ?? "It may have been removed, or it belongs to another browser."),
            actions: h.a
              .class(
                "inline-flex h-11 items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white no-underline",
              )
              .attr("href", "/recipes")
              .children("Back to recipes"),
          }),
        )
    }

    const planState = plan(model.recipe.steps, getTool, inputOf(model))
    const issue = planState.issues[0]?.message
    const askIssue = askIssueOf(model)
    const input = inputOf(model)
    const canRun =
      model.busy === null &&
      activeSteps(model.recipe).length > 0 &&
      issue === undefined &&
      askIssue === undefined &&
      (input.type !== "files" || model.files.length > 0)
    const hint = issue ?? askIssue

    return h.div
      .class("recipe-run-page")
      .attr("data-recipe-run-ready", "true")
      .attr("data-recipe-id", model.recipe.id)
      .children(
        Header(h, model),
        h.main
          .class("mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 py-4 sm:px-6")
          .children(
            model.notice !== null && model.noticeTone === "info"
              ? h.p
                  .class(
                    "m-0 flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm text-ink-2",
                  )
                  .attr("role", "status")
                  .children(
                    h.span.children(model.notice),
                    h.button
                      .class(
                        "shrink-0 text-xs text-ink-3 underline underline-offset-2 hover:text-ink",
                      )
                      .attr("type", "button")
                      .on("click", () => Message.NoticeDismissed())
                      .children("Dismiss"),
                  )
              : null,
            model.builtin
              ? h.p
                  .class(
                    "m-0 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-xs leading-relaxed text-ink-2",
                  )
                  .attr("data-testid", "recipe-builtin-copy")
                  .children(
                    "This is a built-in recipe. Customize saves an editable copy in your library; the public recipe stays as it is.",
                  )
              : null,
            h.div
              .class("grid gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:items-start")
              .children(
                h.div
                  .class("flex flex-col gap-4")
                  .children(
                    inputCard(h, model),
                    AskFields(h, model),
                    hint === undefined
                      ? null
                      : h.p
                          .class(
                            "m-0 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-relaxed text-ink-2",
                          )
                          .attr("role", "alert")
                          .children(hint),
                  ),
                h.div.class("flex min-w-0 flex-col gap-4").children(
                  model.busy === null && model.phase === "idle"
                    ? h.section
                        .class(
                          "flex flex-col gap-2 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 p-5",
                        )
                        .children(
                          h.h2
                            .class("m-0 text-base font-semibold text-ink")
                            .children("Ready to run"),
                          h.p
                            .class("m-0 max-w-[60ch] text-sm leading-relaxed text-ink-2")
                            .children(
                              input.type === "files"
                                ? `Add ${inputLabel(model, 2)} on the left, then press Run. One input stays on this page; several files on a one-at-a-time step become a stack.`
                                : input.type === "text"
                                  ? "Paste your text on the left, then press Run. The steps and final result appear here."
                                  : "Press Run. There is no file or text input for this recipe.",
                            ),
                          Button(h, {
                            variant: "primary",
                            props: { disabled: !canRun },
                            onPress: Message.RunRequested(),
                          })
                            .attr("data-testid", "recipe-run-start")
                            .children("Run recipe"),
                        )
                    : null,
                  RunProgress(h, model),
                  StackInline(h, model),
                  ResultCard(h, model),
                ),
              ),
          ),
        BelowFold(h, model),
      )
  },
})

export const RecipeRunPage = Component.provide(RecipeRunPageView, [
  RecipeRunOne.layer,
  CreateStack.layer,
  ShareRecipe.layer,
])
