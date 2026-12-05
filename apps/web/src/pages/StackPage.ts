import { Component, Command, UiSchema } from "effect/ui"
import { Effect, Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import {
  FileArtifact,
  inputModeUsesText,
  type ToolField,
  type ToolManifest,
} from "@liteutils/domain"
import { TOOL_MANIFESTS, getTool } from "@liteutils/tools-catalog"
import { RecipeList, RecipeSave } from "../commands/Recipe.ts"
import { StackItemSchema, StackRun, buildStackZip } from "../commands/Stack.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { Recipe, RecipeStep } from "../recipeStore.ts"
import { transformLabel } from "../recipeTransforms.ts"

const StackStatus = Schema.Literals(["queued", "running", "done", "failed", "skipped"])
type StackStatus = typeof StackStatus.Type

const StackRow = Schema.Struct({
  fileId: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
  status: StackStatus,
  detail: Schema.String,
  outputNames: Schema.Array(Schema.String),
  artifacts: Schema.Array(FileArtifact),
})
type StackRow = typeof StackRow.Type

const Model = Schema.Struct({
  files: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      size: Schema.Finite,
    }),
  ),
  slug: Schema.String,
  values: Schema.Record(Schema.String, Schema.String),
  text: Schema.String,
  recipes: Schema.Array(Recipe),
  recipeId: Schema.String,
  running: Schema.Boolean,
  retrying: Schema.Boolean,
  items: Schema.Array(StackRow),
  zipUrl: Schema.NullOr(Schema.String),
  zipName: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  notice: Schema.NullOr(Schema.String),
  recipeName: Schema.String,
  recipeNotice: Schema.NullOr(Schema.String),
  runId: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: {
    files: Schema.Array(
      Schema.Struct({ id: Schema.String, name: Schema.String, size: Schema.Finite }),
    ),
  },
  RemoveFile: { id: Schema.String },
  ClearFiles: {},
  ToolChanged: { slug: Schema.String },
  RecipesLoaded: { recipes: Schema.Array(Recipe) },
  RecipeChanged: { id: Schema.String },
  FieldChanged: { id: Schema.String, value: Schema.String },
  TextChanged: { text: Schema.String },
  Run: {},
  Result: { runId: Schema.Finite, item: Schema.NullOr(StackItemSchema) },
  ZipReady: {
    runId: Schema.Finite,
    zipUrl: Schema.NullOr(Schema.String),
    zipName: Schema.NullOr(Schema.String),
  },
  RunFailed: { runId: Schema.Finite, message: Schema.String },
  Cancel: {},
  RetryFailed: {},
  RemoveResult: { fileId: Schema.String },
  ClearCompleted: {},
  RecipeNameChanged: { name: Schema.String },
  SaveRecipe: {},
  RecipeSaved: { name: Schema.String },
})
type Message = typeof Message.Type

const defaultValues = (tool: ToolManifest | undefined): Record<string, string> =>
  Object.fromEntries(
    (tool?.fields ?? [])
      .filter((field) => field.defaultValue !== undefined)
      .map((field) => [field.id, field.defaultValue ?? ""]),
  )

const FILE_TOOLS = TOOL_MANIFESTS.filter(
  (tool) => tool.inputMode === "files" || tool.inputMode === "files+text",
)

const formatBytes = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(0)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const fieldClass =
  "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
const smallButton =
  "inline-flex h-9 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
const hintClass = "m-0 text-xs leading-relaxed text-ink-3"

const isFinished = (row: StackRow): boolean =>
  row.status === "done" || row.status === "failed" || row.status === "skipped"

const statusLabel = (status: StackStatus): string => {
  switch (status) {
    case "queued":
      return "QUEUED"
    case "running":
      return "RUNNING"
    case "done":
      return "DONE"
    case "failed":
      return "FAILED"
    case "skipped":
      return "SKIPPED"
  }
}

const runningRow = (row: StackRow): StackRow => ({
  ...row,
  status: "running",
  detail: "Running now",
})

const selectedRecipeOf = (model: Model): Recipe | undefined =>
  model.recipeId.length === 0
    ? undefined
    : model.recipes.find((recipe) => recipe.id === model.recipeId)

const stepsOf = (model: Model): ReadonlyArray<RecipeStep> | undefined => {
  const recipe = selectedRecipeOf(model)
  return recipe === undefined || recipe.steps.length === 0 ? undefined : recipe.steps
}

const runItemCommand = (model: Model, fileId: string, runId: number) => {
  const recipe = selectedRecipeOf(model)
  const steps = stepsOf(model)
  return StackRun.make({
    slug: steps?.[0]?.toolSlug ?? model.slug,
    ids: [fileId],
    text: model.text,
    values: recipe === undefined ? model.values : {},
    ...(steps === undefined ? {} : { steps }),
  }).pipe(
    Command.map((result): Message => {
      const item = result.items[0]
      return item === undefined
        ? Message.RunFailed({ runId, message: "The tool did not report a result for this file." })
        : Message.Result({ runId, item })
    }),
  )
}

/**
 * Building the ZIP reads artifact bytes the tools already made. It never
 * resolves the source files or reruns the selected tool.
 */
const zipCommand = (model: Model, items: ReadonlyArray<StackRow>, runId: number) =>
  Command.make("StackZip", {}, () =>
    Effect.promise(() =>
      buildStackZip(
        selectedRecipeOf(model)?.name ?? model.slug,
        items
          .filter((item) => item.status === "done")
          .map((item) => ({ name: item.name, artifacts: item.artifacts })),
      ),
    ).pipe(
      Effect.map((zip) =>
        Message.ZipReady({
          runId,
          zipUrl: zip?.zipUrl ?? null,
          zipName: zip?.zipName ?? null,
        }),
      ),
    ),
  ).make({})

const Field = (h: Html.H<Message>, field: ToolField, value: string, disabled: boolean) => {
  const id = `stack-field-${field.id}`
  const onInput = (next: string) => Message.FieldChanged({ id: field.id, value: next })
  return h.div
    .class("index-field flex flex-col gap-1.5")
    .key(field.id)
    .children(
      h.label.class("text-sm font-medium text-ink").attr("for", id).children(field.label),
      field.type === "select"
        ? h.select
            .id(id)
            .class(fieldClass)
            .value(value)
            .attr("disabled", disabled ? "" : undefined)
            .on("change", ({ value: next }) => onInput(next))
            .children(
              ...(field.options ?? []).map((option) =>
                h.option.key(option.value).attr("value", option.value).children(option.label),
              ),
            )
        : field.type === "checkbox"
          ? h.input
              .id(id)
              .class("size-5 accent-accent")
              .attr("type", "checkbox")
              .attr("disabled", disabled ? "" : undefined)
              .checked(value === "true")
              .on("change", ({ checked }) => onInput(checked ? "true" : "false"))
          : field.type === "range"
            ? h.input
                .id(id)
                .class(fieldClass)
                .attr("type", "range")
                .attr("disabled", disabled ? "" : undefined)
                .attr("min", field.min === undefined ? undefined : String(field.min))
                .attr("max", field.max === undefined ? undefined : String(field.max))
                .attr("step", field.step === undefined ? undefined : String(field.step))
                .value(value)
                .on("input", ({ value: next }) => onInput(next))
            : h.input
                .id(id)
                .class(fieldClass)
                .attr("type", field.type === "number" ? "number" : "text")
                .attr("disabled", disabled ? "" : undefined)
                .attr("min", field.min === undefined ? undefined : String(field.min))
                .attr("max", field.max === undefined ? undefined : String(field.max))
                .attr("step", field.step === undefined ? undefined : String(field.step))
                .value(value)
                .on("input", ({ value: next }) => onInput(next)),
      field.hint === undefined ? null : h.p.class(hintClass).children(field.hint),
    )
}

export const StackPageView = Html.component({
  name: "StackPage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: ($) =>
    $.set({
      files: [],
      slug: "image-resize",
      values: defaultValues(getTool("image-resize")),
      text: "",
      recipes: [],
      recipeId: "",
      running: false,
      retrying: false,
      items: [],
      zipUrl: null,
      zipName: null,
      error: null,
      notice: null,
      recipeName: "",
      recipeNotice: null,
      runId: 0,
    }).run(RecipeList.make({}).pipe(Command.map((recipes) => Message.RecipesLoaded({ recipes })))),
  update: ($, message) => {
    const tool = getTool($.model.slug)
    switch (message._tag) {
      case "FilesPicked":
        if ($.model.running) return $.model
        return $.set({ ...$.model, error: null }).run(
          StageFiles.make({ files: [...message.files] }).pipe(
            Command.map((files) => Message.FilesStaged({ files })),
          ),
        )
      case "FilesStaged":
        if ($.model.running) return $.model
        return {
          ...$.model,
          files: [...$.model.files, ...message.files],
          items: [],
          zipUrl: null,
          zipName: null,
          notice: null,
        }
      case "RemoveFile":
        if ($.model.running) return $.model
        return { ...$.model, files: $.model.files.filter((file) => file.id !== message.id) }
      case "ClearFiles":
        if ($.model.running) return $.model
        return {
          ...$.model,
          files: [],
          items: [],
          zipUrl: null,
          zipName: null,
          notice: null,
          error: null,
        }
      case "ToolChanged": {
        if ($.model.running) return $.model
        const next = getTool(message.slug)
        return {
          ...$.model,
          slug: message.slug,
          recipeId: "",
          values: defaultValues(next),
          items: [],
          zipUrl: null,
          zipName: null,
          notice: null,
          error: null,
        }
      }
      case "RecipesLoaded":
        return { ...$.model, recipes: [...message.recipes] }
      case "RecipeChanged": {
        if ($.model.running) return $.model
        const recipe = $.model.recipes.find((candidate) => candidate.id === message.id)
        const firstTool = recipe?.steps.find(
          (step) => (step.kind ?? "tool") === "tool" && getTool(step.toolSlug) !== undefined,
        )
        return {
          ...$.model,
          recipeId: recipe === undefined ? "" : message.id,
          slug: firstTool?.toolSlug ?? $.model.slug,
          items: [],
          zipUrl: null,
          zipName: null,
          notice: null,
          error: null,
          recipeNotice: null,
        }
      }
      case "FieldChanged":
        if ($.model.running) return $.model
        return { ...$.model, values: { ...$.model.values, [message.id]: message.value } }
      case "TextChanged":
        if ($.model.running) return $.model
        return { ...$.model, text: message.text }
      case "Run": {
        if ($.model.running) return $.model
        const selected = selectedRecipeOf($.model)
        if ((selected === undefined && tool === undefined) || $.model.files.length === 0) {
          return { ...$.model, error: "Put at least one file on the stack first." }
        }
        const runId = $.model.runId + 1
        const items: Array<StackRow> = $.model.files.map((file) => ({
          fileId: file.id,
          name: file.name,
          size: file.size,
          status: "queued",
          detail: "Waiting for its turn",
          outputNames: [],
          artifacts: [],
        }))
        const first = items[0]
        if (first === undefined) return $.model
        const started = items.map((item) =>
          item.fileId === first.fileId ? runningRow(item) : item,
        )
        const next: Model = {
          ...$.model,
          runId,
          running: true,
          retrying: false,
          items: started,
          zipUrl: null,
          zipName: null,
          error: null,
          notice: null,
          recipeNotice: null,
        }
        return $.set(next).run(runItemCommand(next, first.fileId, runId))
      }
      case "Result": {
        if (message.runId !== $.model.runId || !$.model.running) return $.model
        if (message.item === null) {
          return {
            ...$.model,
            running: false,
            error: "The stack could not read that tool result.",
          }
        }
        const item = message.item
        const items = $.model.items.map((row) =>
          row.fileId === item.fileId || row.status === "running"
            ? {
                ...row,
                status: item.status,
                detail: item.detail,
                outputNames: [...item.outputNames],
                artifacts: [...item.artifacts],
              }
            : row,
        )
        const nextRow = items.find((row) => row.status === "queued")
        if (nextRow !== undefined) {
          const started = items.map((row) =>
            row.fileId === nextRow.fileId ? runningRow(row) : row,
          )
          return $.set({ ...$.model, items: started }).run(
            runItemCommand($.model, nextRow.fileId, message.runId),
          )
        }

        const done = items.filter((row) => row.status === "done").length
        const failed = items.filter((row) => row.status === "failed").length
        const finished = items.filter(isFinished).length
        const summary =
          failed > 0
            ? `${finished}/${items.length} finished. ${failed} failed; the ZIP keeps the successful outputs.`
            : `${finished}/${items.length} finished. The ZIP is ready.`
        const notice = $.model.retrying ? `Retried the failed files. ${summary}` : summary
        const next: Model = {
          ...$.model,
          running: false,
          retrying: false,
          items,
          notice,
          error: null,
          zipUrl: null,
          zipName: null,
        }
        return done === 0 ? next : $.set(next).run(zipCommand(next, items, message.runId))
      }
      case "ZipReady":
        if (message.runId !== $.model.runId) return $.model
        return {
          ...$.model,
          zipUrl: message.zipUrl,
          zipName: message.zipName,
        }
      case "RunFailed":
        if (message.runId !== $.model.runId) return $.model
        return { ...$.model, running: false, error: message.message }
      case "Cancel": {
        if (!$.model.running) return $.model
        const runId = $.model.runId + 1
        const items: Array<StackRow> = $.model.items.map((row) => {
          if (row.status === "running") {
            return {
              ...row,
              status: "skipped",
              detail: "Cancelled before this file finished.",
              outputNames: [],
              artifacts: [],
            }
          }
          if (row.status === "queued") {
            return {
              ...row,
              status: "skipped",
              detail: "Skipped when the stack was cancelled.",
            }
          }
          return row
        })
        const done = items.filter((row) => row.status === "done").length
        const skipped = items.filter((row) => row.status === "skipped").length
        const notice =
          done > 0
            ? `Cancelled. ${done} finished ${done === 1 ? "file is" : "files are"} still in the ZIP; ${skipped} skipped.`
            : `Cancelled. ${skipped} ${skipped === 1 ? "file was" : "files were"} skipped; there are no finished outputs yet.`
        const next: Model = {
          ...$.model,
          runId,
          running: false,
          items,
          zipUrl: null,
          zipName: null,
          error: null,
          notice,
        }
        return done > 0
          ? $.set(next).run(Command.interrupt(StackRun), zipCommand(next, items, runId))
          : $.set(next).run(Command.interrupt(StackRun))
      }
      case "RetryFailed": {
        if ($.model.running) return $.model
        const retryable = $.model.items.some(
          (row) => row.status === "failed" || row.status === "skipped",
        )
        if (!retryable) {
          return { ...$.model, notice: "Nothing failed or skipped, so there is nothing to retry." }
        }
        const runId = $.model.runId + 1
        const items: Array<StackRow> = $.model.items.map((row) =>
          row.status === "failed" || row.status === "skipped"
            ? {
                ...row,
                status: "queued",
                detail: "Waiting for a retry",
                outputNames: [],
                artifacts: [],
              }
            : row,
        )
        const first = items.find((row) => row.status === "queued")
        if (first === undefined) return $.model
        const started = items.map((row) => (row.fileId === first.fileId ? runningRow(row) : row))
        const next: Model = {
          ...$.model,
          runId,
          running: true,
          retrying: true,
          items: started,
          zipUrl: null,
          zipName: null,
          error: null,
          notice: null,
        }
        return $.set(next).run(runItemCommand(next, first.fileId, runId))
      }
      case "RemoveResult": {
        const items = $.model.items.filter((row) => row.fileId !== message.fileId)
        const done = items.filter((row) => row.status === "done").length
        const next: Model = {
          ...$.model,
          items,
          zipUrl: null,
          zipName: null,
          notice: "Removed that receipt. Other finished files keep their outputs.",
        }
        if ($.model.running || done === 0) return next
        return $.set(next).run(zipCommand(next, items, $.model.runId))
      }
      case "ClearCompleted": {
        const items = $.model.items.filter(
          (row) => row.status === "queued" || row.status === "running",
        )
        const removed = $.model.items.length - items.length
        if (removed === 0) {
          return { ...$.model, notice: "No completed receipts to clear." }
        }
        return {
          ...$.model,
          items,
          zipUrl: null,
          zipName: null,
          notice: `Cleared ${removed} completed ${removed === 1 ? "receipt" : "receipts"}. The queue is untouched.`,
        }
      }
      case "RecipeNameChanged":
        return {
          ...$.model,
          recipeName: message.name,
          recipeNotice: null,
        }
      case "SaveRecipe": {
        if ($.model.files.length === 0) {
          return {
            ...$.model,
            error: "Add at least one file to the stack before saving this recipe.",
            recipeNotice: null,
          }
        }
        const name = $.model.recipeName.trim()
        if (name.length === 0) {
          return {
            ...$.model,
            error: "Give this stack recipe a name first.",
            recipeNotice: null,
          }
        }
        const selected = selectedRecipeOf($.model)
        const steps: Array<RecipeStep> =
          selected === undefined || selected.steps.length === 0
            ? [
                {
                  id: crypto.randomUUID(),
                  kind: "tool",
                  toolSlug: $.model.slug,
                  options: { ...$.model.values },
                },
              ]
            : selected.steps.map((step) => ({
                id: crypto.randomUUID(),
                kind: step.kind ?? "tool",
                toolSlug: step.toolSlug,
                options: { ...step.options },
              }))
        const recipe: Recipe = {
          id: crypto.randomUUID(),
          name,
          steps,
          createdAt: Date.now(),
        }
        return $.run(
          RecipeSave.make({ recipe }).pipe(Command.map(() => Message.RecipeSaved({ name }))),
        )
      }
      case "RecipeSaved":
        return {
          ...$.model,
          error: null,
          recipeNotice: `Saved “${message.name}” to your recipes.`,
        }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const tool = getTool(model.slug)
    const selectedRecipe = selectedRecipeOf(model)
    const recipeUsesText =
      selectedRecipe?.steps.some((step) => {
        const stepTool = getTool(step.toolSlug)
        return stepTool !== undefined && inputModeUsesText(stepTool.inputMode)
      }) ?? false
    const usesSharedText =
      selectedRecipe === undefined
        ? tool !== undefined && inputModeUsesText(tool.inputMode)
        : recipeUsesText
    const totalSize = model.files.reduce((total, file) => total + file.size, 0)
    const failed = model.items.filter((item) => item.status === "failed").length
    const finished = model.items.filter(isFinished).length
    const retryable = model.items.filter(
      (item) => item.status === "failed" || item.status === "skipped",
    ).length
    const percent = model.items.length === 0 ? 0 : Math.round((finished / model.items.length) * 100)
    const eyebrowClass =
      "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3"
    return h.div.class("page stack-page").children(
      h.header
        .class("flex flex-col gap-2 border-b border-hairline pb-6")
        .children(
          h.p.class(eyebrowClass).children("Stacks"),
          h.h1
            .class("text-3xl font-semibold tracking-tight text-ink sm:text-4xl")
            .children("Many files. One quiet queue."),
          h.p
            .class("max-w-[64ch] text-base leading-relaxed text-ink-2")
            .children(
              "Drop a pile of files, pick one local tool, and download a ZIP. A bad file fails alone; the rest of the stack keeps going.",
            ),
        ),
      h.div
        .class(
          "stack-layout grid gap-4 pt-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]",
        )
        .children(
          h.section
            .class(
              "stack-setup rounded-[var(--radius-card)] border border-hairline bg-card p-5 shadow-card",
            )
            .children(
              h.label
                .class(
                  "inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2",
                )
                .children(
                  h.span.children(
                    model.running ? "The stack is running" : "Add files to the stack",
                  ),
                  h.input
                    .attr("type", "file")
                    .attr("multiple", "")
                    .attr("disabled", model.running ? "" : undefined)
                    .attr("data-testid", "stack-file-input")
                    .class("sr-only")
                    .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
                ),
              model.files.length === 0
                ? h.p
                    .class("m-0 mt-3 text-sm text-ink-3")
                    .children("No files queued yet. PNG, JPEG, PDF, ZIP, and text all work.")
                : h.div.children(
                    h.div
                      .class("stack-summary mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-3")
                      .children(
                        h.span.children(`${model.files.length} files`),
                        h.span.children(formatBytes(totalSize)),
                        Button(h, {
                          onPress: Message.ClearFiles(),
                          props: { disabled: model.running },
                        })
                          .class(smallButton)
                          .children("Clear queue"),
                      ),
                    h.p
                      .class(`${hintClass} mt-1`)
                      .attr("data-testid", "stack-estimate")
                      .children(
                        `${model.files.length} total · ${formatBytes(totalSize)} · ${model.files.length} expected ${model.files.length === 1 ? "output" : "outputs"} (one per file)`,
                      ),
                    h.ul
                      .class("m-0 mt-2 flex list-none flex-col gap-1.5 p-0")
                      .children(
                        ...model.files.map((file) =>
                          h.li
                            .key(file.id)
                            .class(
                              "flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm",
                            )
                            .children(
                              h.span.class("min-w-0 truncate").children(file.name),
                              h.span
                                .class("shrink-0 font-mono text-xs text-ink-3")
                                .children(formatBytes(file.size)),
                              h.button
                                .class(
                                  "shrink-0 text-xs font-medium text-ink-3 underline underline-offset-2 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50",
                                )
                                .attr("type", "button")
                                .attr("disabled", model.running ? "" : undefined)
                                .on("click", Message.RemoveFile({ id: file.id }))
                                .children("Remove"),
                            ),
                        ),
                      ),
                  ),
              h.div
                .class(
                  "mt-4 flex flex-col gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 p-4",
                )
                .children(
                  h.p
                    .class(
                      "m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3",
                    )
                    .children("The recipe"),
                  h.label.class("text-sm font-medium text-ink").attr("for", "stack-recipe").children("Stack recipe"),
                  h.select
                    .id("stack-recipe")
                    .class(fieldClass)
                    .attr("disabled", model.running ? "" : undefined)
                    .attr("data-testid", "stack-recipe-select")
                    .value(model.recipeId)
                    .on("change", ({ value }) => Message.RecipeChanged({ id: value }))
                    .children(
                      h.option.attr("value", "").children("One tool"),
                      ...model.recipes.map((recipe) =>
                        h.option
                          .key(recipe.id)
                          .attr("value", recipe.id)
                          .children(
                            `${recipe.name} (${recipe.steps.length} ${recipe.steps.length === 1 ? "step" : "steps"})`,
                          ),
                      ),
                    ),
            ...(selectedRecipe === undefined
              ? [
                  h.label.class("text-sm font-medium text-ink").attr("for", "stack-tool").children("Tool"),
                  h.select
                    .id("stack-tool")
                    .class(fieldClass)
                    .attr("disabled", model.running ? "" : undefined)
                    .attr("data-testid", "stack-tool")
                    .value(model.slug)
                    .on("change", ({ value }) => Message.ToolChanged({ slug: value }))
                    .children(
                      ...FILE_TOOLS.map((candidate) =>
                        h.option
                          .key(candidate.slug)
                          .attr("value", candidate.slug)
                          .children(candidate.name),
                      ),
                    ),
                  tool === undefined
                    ? null
                    : h.p.class(hintClass).children(tool.description),
                  ...(tool?.fields ?? []).map((field) =>
                    Field(
                      h,
                      field,
                      model.values[field.id] ?? field.defaultValue ?? "",
                      model.running,
                    ),
                  ),
                ]
              : [
                  h.p
                    .class(hintClass)
                    .children(
                      `Runs ${selectedRecipe.steps.length} ${selectedRecipe.steps.length === 1 ? "step" : "steps"} on every file, in order.`,
                    ),
                  h.ul
                    .class(
                      "stack-recipe-steps m-0 mt-1 flex list-none flex-col gap-1.5 p-0",
                    )
                    .children(
                      ...selectedRecipe.steps.map((step, index) =>
                        h.li
                          .key(step.id)
                          .class(
                            "flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm",
                          )
                          .children(
                            h.span.class("min-w-0 truncate").children(
                              `${index + 1}. ${
                                (step.kind ?? "tool") === "output"
                                  ? `Output ${step.options["filename"] ?? "output.txt"}`
                                  : (step.kind ?? "tool") === "transform"
                                    ? `Transform · ${transformLabel(step.options["operation"] ?? "trim")}`
                                    : (getTool(step.toolSlug)?.name ?? step.toolSlug)
                              }`,
                            ),
                            h.span
                              .class("shrink-0 font-mono text-xs text-ink-3")
                              .children(`${Object.keys(step.options).length} options`),
                          ),
                      ),
                    ),
                ]),
            usesSharedText
              ? h.div.class("flex flex-col gap-1.5").children(
                  h.label.class("text-sm font-medium text-ink").attr("for", "stack-text").children("Shared text"),
                  h.textarea
                    .id("stack-text")
                    .class(
                      "min-h-[120px] w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-sm leading-relaxed text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50",
                    )
                    .attr("disabled", model.running ? "" : undefined)
                    .value(model.text)
                    .on("input", ({ value }) => Message.TextChanged({ text: value })),
                )
              : null,
            h.div.class("mt-3 flex flex-wrap gap-2").children(
              Button(h, {
                onPress: Message.Run(),
                props: { disabled: model.running },
              })
                .class(
                  "inline-flex h-10 flex-1 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2 disabled:cursor-not-allowed disabled:opacity-50",
                )
                .attr("data-testid", "run-stack")
                .children(model.running ? "Running the stack…" : "Run the stack"),
              Button(h, {
                onPress: Message.Cancel(),
                props: { disabled: !model.running },
              })
                .class(smallButton)
                .attr("data-testid", "cancel-stack")
                .children("Cancel"),
            ),
            model.error === null
              ? null
              : h.p
                  .class(
                    "tool-error m-0 mt-3 rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 px-3 py-2 text-sm text-ink-2",
                  )
                  .attr("role", "alert")
                  .children(model.error),
            h.div
              .class("mt-4 border-t border-dashed border-hairline pt-3")
              .children(
                h.label
                  .class("text-sm font-medium text-ink")
                  .attr("for", "stack-recipe-name")
                  .children("Save this stack as a recipe"),
                h.div.class("mt-2 flex flex-col gap-1.5").children(
                  h.input
                    .id("stack-recipe-name")
                    .class(fieldClass)
                    .attr("type", "text")
                    .attr("data-testid", "stack-recipe-name")
                    .attr("placeholder", "Recipe name")
                    .value(model.recipeName)
                    .on("input", ({ value }) => Message.RecipeNameChanged({ name: value })),
                  h.p
                    .class(hintClass)
                    .children(
                      "Saves the selected recipe, or the selected tool and its settings. Files stay out of the recipe.",
                    ),
                ),
                Button(h, { onPress: Message.SaveRecipe() })
                  .class(`${smallButton} mt-2`)
                  .attr("data-testid", "save-stack-recipe")
                  .children("Save as recipe"),
                model.recipeNotice === null
                  ? null
                  : h.p
                      .class("mt-2 text-sm text-ink-3")
                      .attr("data-testid", "stack-recipe-notice")
                      .children(
                        model.recipeNotice,
                        " ",
                        h.a
                          .class(
                            "font-medium text-accent underline underline-offset-2 hover:text-accent-2",
                          )
                          .attr("href", "/recipes")
                          .attr("data-testid", "stack-recipe-link")
                          .children("Open recipes"),
                      ),
              ),
          ),
        ),
        h.section
          .class(
            "stack-results rounded-[var(--radius-card)] border border-hairline bg-card p-5 shadow-card",
          )
          .children(
            h.div
              .class("flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3")
              .children(
                h.h3.class("text-base font-semibold text-ink").children("Receipt"),
                model.items.length > 0
                  ? h.span
                      .class("font-mono text-xs text-ink-3")
                      .children(`${finished}/${model.items.length} finished`)
                  : null,
              ),
            model.items.length === 0
              ? null
              : h.div.class("mt-3 flex flex-col gap-2").children(
                  h.div
                    .class("h-1.5 overflow-hidden rounded-full bg-surface-2")
                    .children(
                      h.div
                        .class("h-full rounded-full bg-accent")
                        .attr("style", `width:${percent}%`),
                    ),
                  h.p
                    .class("m-0 text-xs leading-relaxed text-ink-3")
                    .children(
                      model.running
                        ? `${percent}% complete. Running one file at a time; files never leave this tab.`
                        : `${percent}% complete.`,
                    ),
                ),
            model.notice === null
              ? null
              : h.div
                  .class(
                    "mt-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm text-ink-2",
                  )
                  .attr("data-testid", "stack-notice")
                  .children(h.p.class("m-0").children(model.notice)),
            model.items.length === 0 && !model.running
              ? h.p
                  .class("m-0 mt-3 text-sm text-ink-3")
                  .children("Per-file status and the ZIP link appear here.")
              : null,
            model.items.length === 0
              ? null
              : h.ul.class("m-0 mt-3 flex list-none flex-col p-0").children(
                  ...model.items.map((item) =>
                    h.li
                      .key(item.fileId)
                      .class(
                        `stack-status status-${item.status} flex items-start gap-3 border-b border-dotted border-hairline py-2.5 last:border-b-0`,
                      )
                      .children(
                        h.span
                          .class(
                            `status-mark shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] ${
                              item.status === "failed" || item.status === "skipped"
                                ? "text-bad"
                                : item.status === "running"
                                  ? "text-accent"
                                  : item.status === "queued"
                                    ? "text-ink-3"
                                    : "text-ok"
                            }`,
                          )
                          .children(statusLabel(item.status)),
                        h.div.class("grid min-w-0 gap-0.5").children(
                          h.strong.class("break-words font-medium text-ink").children(item.name),
                          h.span
                            .class("break-words text-xs text-ink-3")
                            .children(item.detail),
                          item.outputNames.length === 0
                            ? null
                            : h.span
                                .class("break-words text-xs text-ink-3")
                                .children(item.outputNames.join(" · ")),
                        ),
                        isFinished(item)
                          ? h.button
                              .class(
                                "shrink-0 text-xs font-medium text-ink-3 underline underline-offset-2 transition-colors hover:text-ink",
                              )
                              .attr("type", "button")
                              .attr("data-testid", `remove-result-${item.fileId}`)
                              .on("click", Message.RemoveResult({ fileId: item.fileId }))
                              .children("Remove")
                          : null,
                      ),
                  ),
                ),
            finished > 0 || retryable > 0
              ? h.div.class("mt-3 flex flex-wrap gap-2").children(
                  retryable > 0
                    ? Button(h, {
                        onPress: Message.RetryFailed(),
                        props: { disabled: model.running },
                      })
                        .class(smallButton)
                        .attr("data-testid", "retry-failed")
                        .children(
                          `Retry ${retryable} failed or skipped ${retryable === 1 ? "file" : "files"}`,
                        )
                    : null,
                  finished > 0
                    ? Button(h, { onPress: Message.ClearCompleted() })
                        .class(smallButton)
                        .attr("data-testid", "clear-completed")
                        .children("Clear completed")
                    : null,
                )
              : null,
            model.zipUrl === null
              ? null
              : h.div
                  .class(
                    "mt-4 rounded-[var(--radius-field)] border border-ok/30 bg-ok/5 p-4",
                  )
                  .children(
                    h.p
                      .class("m-0 text-sm text-ink-2")
                      .children("The stack is ready. One ZIP, every finished file."),
                    h.a
                      .class(
                        "mt-3 inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-white no-underline transition-colors hover:bg-accent-2",
                      )
                      .attr("href", model.zipUrl)
                      .attr("download", model.zipName ?? "stack.zip")
                      .attr("data-testid", "stack-zip")
                      .children("Download the ZIP"),
                  ),
            failed > 0
              ? h.div
                  .class(
                    "mt-3 rounded-[var(--radius-field)] border border-bad/30 bg-bad/5 px-3 py-2",
                  )
                  .children(
                    h.p
                      .class("m-0 text-sm text-ink-2")
                      .children(
                        `${failed} ${failed === 1 ? "file failed" : "files failed"}. The successful files are still in the ZIP.`,
                      ),
                  )
              : null,
          ),
      ),
    )
  },
})

export const StackPage = Component.provide(StackPageView, [
  StackRun.layer,
  RecipeList.layer,
  RecipeSave.layer,
])
