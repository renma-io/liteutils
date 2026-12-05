import { Component, Command, UiSchema } from "effect/ui"
import { Effect, Schema } from "effect"
import { Html, HtmlFiles } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import { FileArtifact, WorkspaceFile, inputModeUsesFiles, type ToolField } from "@liteutils/domain"
import { getTool, TOOL_MANIFESTS } from "@liteutils/tools-catalog"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { CopyText } from "../commands/CopyText.ts"
import {
  RecipeDelete,
  RecipeList,
  RecipeRun,
  RecipeSave,
  type RecipeLog,
} from "../commands/Recipe.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { triggerDownload } from "../deskStore.ts"
import {
  Recipe,
  RecipeStep,
  encodeRecipe,
  listRecipes,
  newRecipe,
  parseRecipeJson,
  sharedRecipeFromHash,
} from "../recipeStore.ts"
import {
  TRANSFORM_OPERATIONS,
  defaultTransformOptions,
  isTransformOperation,
  type TransformOperation,
} from "../recipeTransforms.ts"

const RecipeLogSchema = Schema.Struct({
  toolName: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
})

const Model = Schema.Struct({
  recipes: Schema.Array(Recipe),
  selectedId: Schema.String,
  name: Schema.String,
  steps: Schema.Array(RecipeStep),
  createdAt: Schema.Finite,
  text: Schema.String,
  running: Schema.Boolean,
  logs: Schema.Array(RecipeLogSchema),
  result: Schema.String,
  error: Schema.NullOr(Schema.String),
  exportText: Schema.String,
  importText: Schema.String,
  shareUrl: Schema.String,
  shareArmed: Schema.Boolean,
  copied: Schema.Boolean,
  cancelRequested: Schema.Boolean,
  cancelled: Schema.Boolean,
  failedIndex: Schema.NullOr(Schema.Finite),
  runIndex: Schema.NullOr(Schema.Finite),
  chainText: Schema.String,
  chainIds: Schema.Array(Schema.String),
  artifacts: Schema.Array(FileArtifact),
  stagedFiles: Schema.Array(WorkspaceFile),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Loaded: { recipes: Schema.Array(Recipe) },
  Select: { id: Schema.String },
  NewRecipe: {},
  Duplicate: {},
  NameChanged: { name: Schema.String },
  TextChanged: { text: Schema.String },
  StepToolChanged: { index: Schema.Finite, slug: Schema.String },
  StepKindChanged: {
    index: Schema.Finite,
    kind: Schema.Literals(["tool", "transform", "output"]),
  },
  StepTransformOperationChanged: { index: Schema.Finite, operation: Schema.String },
  StepOptionChanged: { index: Schema.Finite, id: Schema.String, value: Schema.String },
  AddStep: {},
  AddTransformStep: {},
  AddOutputStep: {},
  RemoveStep: { index: Schema.Finite },
  MoveStep: { index: Schema.Finite, direction: Schema.Literals(["up", "down"]) },
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(WorkspaceFile) },
  RemoveFile: { id: Schema.String },
  Run: {},
  StepResult: {
    index: Schema.Finite,
    text: Schema.String,
    logs: Schema.Array(RecipeLogSchema),
    artifacts: Schema.Array(FileArtifact),
  },
  ArtifactsStaged: { index: Schema.Finite, ids: Schema.Array(Schema.String) },
  Retry: {},
  CancelRun: {},
  Saved: { recipes: Schema.Array(Recipe) },
  Deleted: { recipes: Schema.Array(Recipe) },
  Save: {},
  Delete: {},
  Export: {},
  DownloadJson: {},
  ImportTextChanged: { value: Schema.String },
  Import: {},
  ImportFilePicked: { file: Schema.instanceOf(File) },
  ImportFileRead: { value: Schema.String },
  Share: {},
  ConfirmShare: {},
  ShareCancel: {},
  CopyShare: {},
  Copied: {},
  Error: { message: Schema.String },
})
type Message = typeof Message.Type

const ReadRecipeFile = Command.make(
  "recipes/ReadRecipeFile",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    HtmlFiles.readAsText(file).pipe(
      Effect.match({
        onSuccess: (value) => Message.ImportFileRead({ value }),
        onFailure: () => Message.Error({ message: "That recipe JSON file could not be read." }),
      }),
    ),
)

const defaults = (slug: string): RecipeStep => {
  const tool = getTool(slug)
  return {
    id: crypto.randomUUID(),
    kind: "tool",
    toolSlug: slug,
    options: Object.fromEntries(
      (tool?.fields ?? [])
        .filter((field) => field.defaultValue !== undefined)
        .map((field) => [field.id, field.defaultValue ?? ""]),
    ),
  }
}

const outputStep = (): RecipeStep => ({
  id: crypto.randomUUID(),
  kind: "output",
  toolSlug: "",
  options: { filename: "output.txt" },
})

const transformStep = (operation: TransformOperation = "trim"): RecipeStep => ({
  id: crypto.randomUUID(),
  kind: "transform",
  toolSlug: "",
  options: { ...defaultTransformOptions(operation) },
})

const TOOLS = TOOL_MANIFESTS

const recipeNameOf = (model: Model): string =>
  model.name.trim().length === 0 ? "Untitled recipe" : model.name.trim()

const recipeOf = (model: Model): Recipe => ({
  id: model.selectedId.length === 0 ? crypto.randomUUID() : model.selectedId,
  name: recipeNameOf(model),
  steps: model.steps,
  createdAt: model.createdAt,
})

const exportJson = (model: Model): string =>
  JSON.stringify(
    {
      name: recipeNameOf(model),
      createdAt: model.createdAt,
      steps: model.steps.map((step) => ({
        kind: step.kind ?? "tool",
        toolSlug: step.toolSlug,
        options: step.options,
      })),
    },
    null,
    2,
  )

const fileNameOf = (name: string): string => {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return `${slug.length === 0 ? "recipe" : slug}.json`
}

const applyRecipe = (recipe: Recipe) => ({
  selectedId: recipe.id,
  name: recipe.name,
  steps: recipe.steps,
  createdAt: recipe.createdAt,
  logs: [] as Array<RecipeLog>,
  result: "",
  error: null,
  exportText: "",
  copied: false,
  shareArmed: false,
  shareUrl: "",
  cancelRequested: false,
  cancelled: false,
  failedIndex: null as number | null,
  runIndex: null as number | null,
  chainText: "",
  chainIds: [] as Array<string>,
  artifacts: [] as Array<FileArtifact>,
})

const emptyModel: Model = {
  recipes: [],
  selectedId: "",
  name: "Untitled recipe",
  steps: [],
  createdAt: Date.now(),
  text: "",
  running: false,
  logs: [],
  result: "",
  error: null,
  exportText: "",
  importText: "",
  shareUrl: "",
  shareArmed: false,
  copied: false,
  cancelRequested: false,
  cancelled: false,
  failedIndex: null,
  runIndex: null,
  chainText: "",
  chainIds: [],
  artifacts: [],
  stagedFiles: [],
}

const stepCommand = (
  steps: ReadonlyArray<RecipeStep>,
  text: string,
  ids: ReadonlyArray<string>,
  index: number,
) =>
  RecipeRun.make({ steps, text, stepIndex: index, ids }).pipe(
    Command.map((result) =>
      Message.StepResult({
        index,
        text: result.text,
        logs: result.logs,
        artifacts: result.artifacts,
      }),
    ),
  )

const artifactFiles = (artifacts: ReadonlyArray<FileArtifact>): Array<File> =>
  artifacts.flatMap((artifact) => {
    const file = artifactFile(artifact.id)
    return file === undefined ? [] : [new File([file], artifact.name, { type: artifact.mime })]
  })

const formatBytes = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(0)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const fieldClass =
  "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
const smallButton =
  "inline-flex h-9 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
const hintClass = "m-0 text-xs leading-relaxed text-ink-3"
const cardClass = "rounded-[var(--radius-card)] border border-hairline bg-card p-5 shadow-card"

const StepOption = (h: Html.H<Message>, index: number, field: ToolField, value: string) => {
  const id = `recipe-step-${index}-${field.id}`
  const testId = `step-${index}-option-${field.id}`
  const onInput = (next: string) => Message.StepOptionChanged({ index, id: field.id, value: next })
  const base = () =>
    h.input
      .id(id)
      .class(fieldClass)
      .attr("data-testid", testId)
      .attr("aria-describedby", field.hint === undefined ? undefined : `${id}-hint`)
      .value(value)
      .on("input", ({ value: next }) => onInput(next))

  const control = (() => {
    switch (field.type) {
      case "textarea":
        return h.textarea
          .id(id)
          .class(
            "min-h-[92px] w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-sm leading-relaxed text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25",
          )
          .attr("data-testid", testId)
          .attr("placeholder", field.placeholder)
          .value(value)
          .on("input", ({ value: next }) => onInput(next))
      case "number":
        return base()
          .attr("type", "number")
          .attr("inputmode", "decimal")
          .attr("min", field.min === undefined ? undefined : String(field.min))
          .attr("max", field.max === undefined ? undefined : String(field.max))
          .attr("step", field.step === undefined ? undefined : String(field.step))
          .attr("placeholder", field.placeholder)
      case "range":
        return base()
          .attr("type", "range")
          .attr("min", field.min === undefined ? undefined : String(field.min))
          .attr("max", field.max === undefined ? undefined : String(field.max))
          .attr("step", field.step === undefined ? undefined : String(field.step))
      case "color":
        return h.input
          .id(id)
          .class(
            "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card p-1",
          )
          .attr("data-testid", testId)
          .attr("type", "color")
          .value(value)
          .on("input", ({ value: next }) => onInput(next))
      case "checkbox":
        return h.input
          .id(id)
          .class("size-5 accent-accent")
          .attr("data-testid", testId)
          .attr("type", "checkbox")
          .checked(value === "true")
          .on("change", ({ checked }) => onInput(checked ? "true" : "false"))
      case "select":
        return h.select
          .id(id)
          .class(fieldClass)
          .attr("data-testid", testId)
          .value(value)
          .on("change", ({ value: next }) => onInput(next))
          .children(
            ...(field.options ?? []).map((option) =>
              h.option.key(option.value).attr("value", option.value).children(option.label),
            ),
          )
      default:
        return base().attr("type", "text").attr("placeholder", field.placeholder)
    }
  })()

  return h.div
    .class("flex flex-col gap-1.5")
    .key(field.id)
    .children(
      h.label
        .class("flex items-center justify-between gap-2 text-sm font-medium text-ink")
        .attr("for", id)
        .children(
          h.span.children(field.label),
          field.unit === undefined
            ? null
            : h.span.class("font-mono text-xs font-normal text-ink-3").children(field.unit),
        ),
      control,
      field.hint === undefined
        ? null
        : h.p.class(hintClass).attr("id", `${id}-hint`).children(field.hint),
    )
}

export const RecipePageView = Html.component({
  name: "RecipePage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: ($) =>
    $.set({ ...emptyModel, recipes: listRecipes() }).run(
      RecipeList.make({}).pipe(Command.map((recipes) => Message.Loaded({ recipes }))),
    ),
  update: ($, message) => {
    switch (message._tag) {
      case "Loaded": {
        const shared = sharedRecipeFromHash()
        const recipes = shared === null ? message.recipes : [shared, ...message.recipes]
        const selected = shared ?? recipes[0] ?? { ...newRecipe(), steps: [] }
        return { ...$.model, recipes: [...recipes], ...applyRecipe(selected) }
      }
      case "Select": {
        const selected = $.model.recipes.find((recipe) => recipe.id === message.id)
        return selected === undefined ? $.model : { ...$.model, ...applyRecipe(selected) }
      }
      case "NewRecipe": {
        const recipe = newRecipe()
        return {
          ...$.model,
          ...applyRecipe(recipe),
          recipes: [...$.model.recipes, recipe],
        }
      }
      case "Duplicate": {
        const source = recipeOf($.model)
        const copy: Recipe = {
          id: crypto.randomUUID(),
          name: `Copy of ${source.name}`,
          steps: source.steps.map((step) => ({
            ...step,
            id: crypto.randomUUID(),
            options: { ...step.options },
          })),
          createdAt: Date.now(),
        }
        return $.set({
          ...$.model,
          ...applyRecipe(copy),
          recipes: [...$.model.recipes, copy],
        }).run(
          RecipeSave.make({ recipe: copy }).pipe(
            Command.map((recipes) => Message.Saved({ recipes })),
          ),
        )
      }
      case "NameChanged":
        return { ...$.model, name: message.name }
      case "TextChanged":
        return { ...$.model, text: message.text }
      case "StepToolChanged":
        return {
          ...$.model,
          steps: $.model.steps.map((step, index) =>
            index === message.index ? defaults(message.slug) : step,
          ),
        }
      case "StepKindChanged":
        return {
          ...$.model,
          steps: $.model.steps.map((step, index) => {
            if (index !== message.index) return step
            if (message.kind === "output") {
              return {
                id: step.id,
                kind: "output",
                toolSlug: "",
                options: { filename: step.options["filename"] ?? "output.txt" },
              }
            }
            if (message.kind === "transform") {
              const operation = step.options["operation"] ?? ""
              return {
                ...transformStep(isTransformOperation(operation) ? operation : "trim"),
                id: step.id,
              }
            }
            return { ...defaults("json-format"), id: step.id }
          }),
        }
      case "StepTransformOperationChanged":
        return {
          ...$.model,
          steps: $.model.steps.map((step, index) =>
            index === message.index && isTransformOperation(message.operation)
              ? {
                  ...step,
                  kind: "transform",
                  toolSlug: "",
                  options: { ...defaultTransformOptions(message.operation) },
                }
              : step,
          ),
        }
      case "StepOptionChanged":
        return {
          ...$.model,
          steps: $.model.steps.map((step, index) =>
            index === message.index
              ? { ...step, options: { ...step.options, [message.id]: message.value } }
              : step,
          ),
        }
      case "AddStep":
        return { ...$.model, steps: [...$.model.steps, defaults("json-format")] }
      case "AddTransformStep":
        return { ...$.model, steps: [...$.model.steps, transformStep()] }
      case "AddOutputStep":
        return { ...$.model, steps: [...$.model.steps, outputStep()] }
      case "RemoveStep":
        return { ...$.model, steps: $.model.steps.filter((_, index) => index !== message.index) }
      case "MoveStep": {
        const target = message.direction === "up" ? message.index - 1 : message.index + 1
        if (target < 0 || target >= $.model.steps.length) return $.model
        const steps = [...$.model.steps]
        const current = steps[message.index]
        const next = steps[target]
        if (current === undefined || next === undefined) return $.model
        steps[message.index] = next
        steps[target] = current
        return { ...$.model, steps }
      }
      case "FilesPicked":
        return $.set({ ...$.model, error: null }).run(
          StageFiles.make({ files: [...message.files] }).pipe(
            Command.map((files) => Message.FilesStaged({ files })),
          ),
        )
      case "FilesStaged":
        return { ...$.model, stagedFiles: [...$.model.stagedFiles, ...message.files] }
      case "RemoveFile":
        return {
          ...$.model,
          stagedFiles: $.model.stagedFiles.filter((file) => file.id !== message.id),
        }
      case "Run": {
        if ($.model.steps.length === 0) {
          return { ...$.model, error: "Add at least one step to the recipe." }
        }
        const usesFiles = $.model.steps.some((step) => {
          if ((step.kind ?? "tool") === "output") return false
          if ((step.kind ?? "tool") === "transform") return false
          const tool = getTool(step.toolSlug)
          return tool !== undefined && inputModeUsesFiles(tool.inputMode)
        })
        if (usesFiles && $.model.stagedFiles.length === 0) {
          return { ...$.model, error: "Stage at least one file for this recipe." }
        }
        const ids = $.model.stagedFiles.map((file) => file.id)
        const runningModel = {
          ...$.model,
          running: true,
          error: null,
          logs: [] as Array<RecipeLog>,
          result: "",
          artifacts: [] as Array<FileArtifact>,
          failedIndex: null as number | null,
          runIndex: 0 as number | null,
          cancelRequested: false,
          cancelled: false,
          chainText: $.model.text,
          chainIds: ids,
        }
        return $.set(runningModel).run(
          stepCommand(runningModel.steps, runningModel.chainText, ids, 0),
        )
      }
      case "StepResult": {
        const log = message.logs[0]
        if (log === undefined) {
          return { ...$.model, running: false, error: "The step did not report a status." }
        }
        const completed = log.status === "done"
        const logs = [...$.model.logs, ...message.logs]
        const artifacts =
          message.artifacts.length > 0 ? [...message.artifacts] : [...$.model.artifacts]
        const base = {
          ...$.model,
          logs,
          result: message.text,
          chainText: completed ? message.text : $.model.chainText,
          artifacts,
          runIndex: null as number | null,
          failedIndex: completed ? null : message.index,
        }
        if (!completed) {
          return { ...base, running: false, cancelRequested: false }
        }
        if ($.model.cancelRequested) {
          return { ...base, running: false, cancelRequested: false, cancelled: true }
        }
        const nextIndex = message.index + 1
        if (nextIndex >= $.model.steps.length) {
          return { ...base, running: false }
        }
        const nextFiles = artifactFiles(message.artifacts)
        if (nextFiles.length > 0) {
          const staging = { ...base, runIndex: nextIndex }
          return $.set(staging).run(
            StageFiles.make({ files: nextFiles }).pipe(
              Command.map((files) =>
                Message.ArtifactsStaged({
                  index: nextIndex,
                  ids: files.map((file) => file.id),
                }),
              ),
            ),
          )
        }
        return $.set({ ...base, runIndex: nextIndex }).run(
          stepCommand($.model.steps, message.text, $.model.chainIds, nextIndex),
        )
      }
      case "ArtifactsStaged": {
        const base = { ...$.model, chainIds: [...message.ids], runIndex: message.index }
        if ($.model.cancelRequested) {
          return {
            ...base,
            running: false,
            cancelRequested: false,
            cancelled: true,
            runIndex: null,
          }
        }
        return $.set(base).run(
          stepCommand($.model.steps, $.model.chainText, message.ids, message.index),
        )
      }
      case "Retry": {
        const index = $.model.failedIndex
        if (index === null) return $.model
        const retryModel = {
          ...$.model,
          running: true,
          cancelled: false,
          cancelRequested: false,
          failedIndex: null as number | null,
          runIndex: index as number | null,
          logs: $.model.logs.slice(0, index),
          error: null,
        }
        return $.set(retryModel).run(
          stepCommand(retryModel.steps, retryModel.chainText, retryModel.chainIds, index),
        )
      }
      case "CancelRun":
        return $.model.running ? { ...$.model, cancelRequested: true } : $.model
      case "Save":
        return $.run(
          RecipeSave.make({ recipe: recipeOf($.model) }).pipe(
            Command.map((recipes) => Message.Saved({ recipes })),
          ),
        )
      case "Saved": {
        const current =
          $.model.recipes.find((recipe) => recipe.id === $.model.selectedId) !== undefined
            ? recipeOf($.model)
            : ($.model.recipes.find((recipe) => recipe.name === $.model.name) ?? recipeOf($.model))
        return {
          ...$.model,
          recipes: [...message.recipes],
          selectedId: current.id,
          name: current.name,
          createdAt: current.createdAt,
          error: null,
        }
      }
      case "Delete":
        return $.run(
          RecipeDelete.make({ id: $.model.selectedId }).pipe(
            Command.map((recipes) => Message.Deleted({ recipes })),
          ),
        )
      case "Deleted": {
        const selected = message.recipes[0]
        return {
          ...$.model,
          recipes: [...message.recipes],
          ...(selected === undefined
            ? {
                selectedId: "",
                name: "Untitled recipe",
                steps: [],
                createdAt: Date.now(),
                logs: [],
                result: "",
              }
            : applyRecipe(selected)),
        }
      }
      case "Export":
        return {
          ...$.model,
          exportText: exportJson($.model),
        }
      case "DownloadJson": {
        const json = exportJson($.model)
        if (typeof window === "undefined") return { ...$.model, exportText: json }
        const url = URL.createObjectURL(new Blob([json], { type: "application/json" }))
        triggerDownload(url, fileNameOf(recipeNameOf($.model)))
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
        return { ...$.model, exportText: json }
      }
      case "ImportTextChanged":
        return { ...$.model, importText: message.value }
      case "Import": {
        const imported = parseRecipeJson($.model.importText)
        return imported === null
          ? { ...$.model, error: "That recipe JSON could not be read." }
          : {
              ...$.model,
              ...applyRecipe(imported),
              recipes: [...$.model.recipes, imported],
              importText: $.model.importText,
            }
      }
      case "ImportFilePicked":
        return $.set({ ...$.model, error: null }).run(ReadRecipeFile.make({ file: message.file }))
      case "ImportFileRead": {
        const imported = parseRecipeJson(message.value)
        return imported === null
          ? { ...$.model, error: "That recipe JSON file could not be read." }
          : {
              ...$.model,
              ...applyRecipe(imported),
              recipes: [...$.model.recipes, imported],
              importText: message.value,
            }
      }
      case "Share":
        return {
          ...$.model,
          shareArmed: true,
          shareUrl: "",
          copied: false,
          error: null,
        }
      case "ConfirmShare": {
        if (typeof window === "undefined") return $.model
        const url = `${window.location.origin}/recipes#recipe=${encodeRecipe(recipeOf($.model))}`
        return { ...$.model, shareArmed: false, shareUrl: url, copied: false }
      }
      case "ShareCancel":
        return { ...$.model, shareArmed: false }
      case "CopyShare":
        return $.model.shareUrl.length === 0
          ? $.model
          : $.run(
              CopyText.make({ text: $.model.shareUrl }).pipe(Command.map(() => Message.Copied())),
            )
      case "Copied":
        return { ...$.model, copied: true }
      case "Error":
        return { ...$.model, running: false, error: message.message }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const failed = model.logs.some((log) => log.status === "failed")
    const usesFiles = model.steps.some((step) => {
      if ((step.kind ?? "tool") === "output") return false
      if ((step.kind ?? "tool") === "transform") return false
      const tool = getTool(step.toolSlug)
      return tool !== undefined && inputModeUsesFiles(tool.inputMode)
    })
    const completed = model.logs.filter((log) => log.status === "done").length
    const progress =
      model.steps.length === 0 ? 0 : Math.round((completed / model.steps.length) * 100)
    const progressLabel = model.running
      ? `${progress}% · ${model.runIndex === null ? "Running" : `Step ${model.runIndex + 1} of ${model.steps.length}`}`
      : model.cancelled
        ? `${progress}% · Cancelled after the current step`
        : model.failedIndex === null
          ? `${progress}% · ${completed}/${model.steps.length} steps`
          : `${progress}% · Stopped at step ${model.failedIndex + 1}`
    const eyebrowClass =
      "m-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-3"
    return h.div.class("page recipes-page").children(
      h.header
        .class("flex flex-col gap-2 border-b border-hairline pb-6")
        .children(
          h.p.class(eyebrowClass).children("Recipes"),
          h.h1
            .class("text-3xl font-semibold tracking-tight text-ink sm:text-4xl")
            .children("Chain a few tools. Keep the recipe."),
          h.p
            .class("max-w-[64ch] text-base leading-relaxed text-ink-2")
            .children(
              "A recipe is an ordered list of local tools. Each step hands its text or files to the next. Save it, reload it, share the recipe — never the files.",
            ),
        ),
      h.div
        .class("recipe-layout grid gap-4 pt-5 lg:grid-cols-[260px_minmax(0,1fr)]")
        .children(
          h.aside.class(`${cardClass} self-start`).children(
            h.div
              .class("flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3")
              .children(
                h.h3.class("text-base font-semibold text-ink").children("Saved recipes"),
                Button(h, { onPress: Message.NewRecipe() })
                  .class(smallButton)
                  .children("New"),
              ),
            h.ul.class("m-0 my-3 flex list-none flex-col gap-1 p-0").children(
              ...model.recipes.map((recipe) =>
                h.li.key(recipe.id).children(
                  h.button
                    .class(
                      `recipe-link ${recipe.id === model.selectedId ? "is-active" : ""} flex w-full flex-col gap-0.5 rounded-[var(--radius-field)] border px-3 py-2 text-left text-sm transition-colors ${
                        recipe.id === model.selectedId
                          ? "border-hairline bg-card-2"
                          : "border-transparent bg-transparent hover:border-hairline hover:bg-card-2"
                      }`,
                    )
                    .attr("type", "button")
                    .on("click", Message.Select({ id: recipe.id }))
                    .children(
                      h.span.class("font-medium text-ink").children(recipe.name),
                      h.span
                        .class("font-mono text-[10px] text-ink-3")
                        .children(`${recipe.steps.length} steps`),
                    ),
                ),
              ),
            ),
            h.p
              .class(
                "m-0 border-t border-dashed border-hairline pt-3 text-xs leading-relaxed text-ink-3",
              )
              .children(
                "Starter recipes include text chains and file pipelines. Files stay on this device; only tool names and options travel in a share link.",
              ),
          ),
          h.section.class("recipe-editor grid gap-4").children(
            h.div.class(`${cardClass} flex flex-col gap-3`).children(
              h.p
                .class("m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3")
                .children("Recipe"),
              h.label.class("text-sm font-medium text-ink").attr("for", "recipe-name").children("Name"),
              h.input
                .id("recipe-name")
                .class(fieldClass)
                .attr("data-testid", "recipe-name")
                .value(model.name)
                .on("input", ({ value }) => Message.NameChanged({ name: value })),
              h.div.class("recipe-steps flex flex-col gap-2.5").children(
              ...model.steps.map((step, index) => {
                const tool = getTool(step.toolSlug)
                const isOutput = (step.kind ?? "tool") === "output"
                const isTransform = (step.kind ?? "tool") === "transform"
                const rawOperation = step.options["operation"] ?? "trim"
                const operation: TransformOperation = isTransformOperation(rawOperation)
                  ? rawOperation
                  : "trim"
                return h.div
                  .class(
                    "recipe-step flex items-start gap-3 rounded-[var(--radius-field)] border border-dashed border-hairline bg-card-2 p-3",
                  )
                  .key(step.id)
                  .children(
                    h.span
                      .class("pt-2 font-mono text-[11px] text-ink-3")
                      .children(String(index + 1).padStart(2, "0")),
                    h.div.class("step-body min-w-0 flex-1").children(
                      h.div.class("flex flex-col gap-1.5").children(
                        h.label
                          .class("flex items-center justify-between gap-2 text-sm font-medium text-ink")
                          .attr("for", `recipe-step-kind-${index}`)
                          .children("Step type"),
                        h.select
                          .id(`recipe-step-kind-${index}`)
                          .class(fieldClass)
                          .attr("data-testid", `recipe-step-kind-${index}`)
                          .value(step.kind ?? "tool")
                          .on("change", ({ value }) =>
                            Message.StepKindChanged({
                              index,
                              kind:
                                value === "output"
                                  ? "output"
                                  : value === "transform"
                                    ? "transform"
                                    : "tool",
                            }),
                          )
                          .children(
                            h.option.attr("value", "tool").children("Tool"),
                            h.option.attr("value", "transform").children("Transform"),
                            h.option.attr("value", "output").children("Output file"),
                          ),
                      ),
                      ...(isOutput
                        ? [
                            h.div.class("flex flex-col gap-1.5").children(
                              h.label
                                .class("text-sm font-medium text-ink")
                                .attr("for", `recipe-output-name-${index}`)
                                .children("File name"),
                              h.input
                                .id(`recipe-output-name-${index}`)
                                .class(fieldClass)
                                .attr("data-testid", `recipe-output-name-${index}`)
                                .value(step.options["filename"] ?? "output.txt")
                                .on("input", ({ value }) =>
                                  Message.StepOptionChanged({
                                    index,
                                    id: "filename",
                                    value,
                                  }),
                                ),
                              h.p
                                .class(hintClass)
                                .children(
                                  "Saves the text from the previous step as a downloadable file. The chain keeps running.",
                                ),
                            ),
                          ]
                        : isTransform
                          ? [
                              h.div.class("flex flex-col gap-1.5").children(
                                h.label
                                  .class("text-sm font-medium text-ink")
                                  .attr("for", `recipe-transform-operation-${index}`)
                                  .children("Operation"),
                                h.select
                                  .id(`recipe-transform-operation-${index}`)
                                  .class(fieldClass)
                                  .attr("data-testid", `recipe-transform-operation-${index}`)
                                  .value(operation)
                                  .on("change", ({ value }) =>
                                    Message.StepTransformOperationChanged({
                                      index,
                                      operation: value,
                                    }),
                                  )
                                  .children(
                                    ...TRANSFORM_OPERATIONS.map((candidate) =>
                                      h.option
                                        .key(candidate.id)
                                        .attr("value", candidate.id)
                                        .children(candidate.label),
                                    ),
                                  ),
                                h.p
                                  .class(hintClass)
                                  .children(
                                    TRANSFORM_OPERATIONS.find(
                                      (candidate) => candidate.id === operation,
                                    )?.description ?? "",
                                  ),
                              ),
                              ...(operation === "replace"
                                ? [
                                    h.div.class("flex flex-col gap-1.5").children(
                                      h.label
                                        .class("text-sm font-medium text-ink")
                                        .attr("for", `recipe-transform-find-${index}`)
                                        .children("Find"),
                                      h.input
                                        .id(`recipe-transform-find-${index}`)
                                        .class(fieldClass)
                                        .attr("data-testid", `recipe-transform-find-${index}`)
                                        .value(step.options["find"] ?? "")
                                        .on("input", ({ value }) =>
                                          Message.StepOptionChanged({
                                            index,
                                            id: "find",
                                            value,
                                          }),
                                        ),
                                    ),
                                    h.div.class("flex flex-col gap-1.5").children(
                                      h.label
                                        .class("text-sm font-medium text-ink")
                                        .attr("for", `recipe-transform-replace-${index}`)
                                        .children("Replace with"),
                                      h.input
                                        .id(`recipe-transform-replace-${index}`)
                                        .class(fieldClass)
                                        .attr("data-testid", `recipe-transform-replace-${index}`)
                                        .value(step.options["replace"] ?? "")
                                        .on("input", ({ value }) =>
                                          Message.StepOptionChanged({
                                            index,
                                            id: "replace",
                                            value,
                                          }),
                                        ),
                                    ),
                                  ]
                                : []),
                            ]
                          : [
                              h.select
                                .class(fieldClass)
                                .attr("aria-label", `Step ${index + 1} tool`)
                                .value(step.toolSlug)
                                .on("change", ({ value }) =>
                                  Message.StepToolChanged({ index, slug: value }),
                                )
                                .children(
                                  ...TOOLS.map((candidate) =>
                                    h.option
                                      .key(candidate.slug)
                                      .attr("value", candidate.slug)
                                      .children(candidate.name),
                                  ),
                                ),
                              h.p.class(hintClass).children(tool?.description ?? ""),
                              tool === undefined
                                ? null
                                : h.div
                                    .class(
                                      "mt-3 flex flex-col gap-2.5 border-t border-dotted border-hairline pt-3",
                                    )
                                    .children(
                                      ...tool.fields.map((field) =>
                                        StepOption(
                                          h,
                                          index,
                                          field,
                                          step.options[field.id] ?? field.defaultValue ?? "",
                                        ),
                                      ),
                                    ),
                            ]),
                    ),
                    h.div.class("flex shrink-0 flex-col items-end gap-1").children(
                      Button(h, { onPress: Message.MoveStep({ index, direction: "up" }) })
                        .class("text-xs text-ink-3 underline underline-offset-2 hover:text-ink")
                        .children("↑"),
                      Button(h, { onPress: Message.MoveStep({ index, direction: "down" }) })
                        .class("text-xs text-ink-3 underline underline-offset-2 hover:text-ink")
                        .children("↓"),
                      Button(h, { onPress: Message.RemoveStep({ index }) })
                        .class("text-xs text-ink-3 underline underline-offset-2 hover:text-ink")
                        .children("Remove"),
                    ),
                  )
              }),
            ),
            h.div
              .class("flex flex-wrap items-center gap-2")
              .children(
                Button(h, { onPress: Message.AddStep() })
                  .class(smallButton)
                  .children("Add a step"),
                Button(h, { onPress: Message.AddTransformStep() })
                  .class(smallButton)
                  .attr("data-testid", "add-transform-step")
                  .children("Add a transform"),
                Button(h, { onPress: Message.AddOutputStep() })
                  .class(smallButton)
                  .attr("data-testid", "add-output-step")
                  .children("Add an output file"),
                h.span
                  .class("text-xs text-ink-3")
                  .children("Steps run top to bottom, text in → text or files out."),
              ),
            usesFiles
              ? h.div
                  .class(
                    "flex flex-col gap-2 rounded-[var(--radius-field)] border border-dashed border-hairline bg-card-2 p-3",
                  )
                  .children(
                    h.label
                      .class(
                        "inline-flex h-9 cursor-pointer items-center justify-center self-start rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface",
                      )
                      .children(
                        h.span.children("Stage recipe files"),
                        h.input
                          .attr("type", "file")
                          .attr("multiple", "")
                          .attr("data-testid", "recipe-file-input")
                          .class("sr-only")
                          .value("")
                          .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
                      ),
                    model.stagedFiles.length === 0
                      ? h.p
                          .class(hintClass)
                          .children(
                            "This recipe has file steps. Stage the file it should start from.",
                          )
                      : h.ul
                          .class("staged-list m-0 flex list-none flex-col gap-1.5 p-0")
                          .children(
                            ...model.stagedFiles.map((file) =>
                              h.li
                                .key(file.id)
                                .class(
                                  "flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 text-sm",
                                )
                                .children(
                                  h.span.class("min-w-0 truncate").children(file.name),
                                  h.span
                                    .class("shrink-0 font-mono text-xs text-ink-3")
                                    .children(formatBytes(file.size)),
                                  h.button
                                    .class(
                                      "shrink-0 text-xs font-medium text-ink-3 underline underline-offset-2 transition-colors hover:text-ink",
                                    )
                                    .attr("type", "button")
                                    .on("click", Message.RemoveFile({ id: file.id }))
                                    .children("Remove"),
                                ),
                            ),
                          ),
                  )
              : null,
            h.label
              .class("text-sm font-medium text-ink")
              .attr("for", "recipe-input")
              .children("Starting text"),
            h.textarea
              .id("recipe-input")
              .class(
                "min-h-[120px] w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-sm leading-relaxed text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25",
              )
              .attr("data-testid", "recipe-input")
              .value(model.text)
              .on("input", ({ value }) => Message.TextChanged({ text: value })),
            h.div.class("flex flex-wrap gap-2").children(
              Button(h, {
                props: { disabled: model.running },
                onPress: Message.Run(),
              })
                .class(
                  "inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-2 disabled:cursor-not-allowed disabled:opacity-50",
                )
                .attr("data-testid", "run-recipe")
                .children(model.running ? "Running the chain…" : "Run the recipe"),
              Button(h, {
                props: { disabled: !model.running },
                onPress: Message.CancelRun(),
              })
                .class(smallButton)
                .attr("data-testid", "cancel-recipe")
                .children("Cancel"),
              Button(h, { onPress: Message.Save() })
                .class(smallButton)
                .attr("data-testid", "save-recipe")
                .children("Save"),
              Button(h, { onPress: Message.Duplicate() })
                .class(smallButton)
                .attr("data-testid", "duplicate-recipe")
                .children("Duplicate"),
              Button(h, { onPress: Message.Delete() })
                .class(`${smallButton} text-bad hover:bg-bad/5`)
                .children("Delete"),
            ),
            model.failedIndex === null || model.running
              ? null
              : Button(h, { onPress: Message.Retry() })
                  .class(smallButton)
                  .attr("data-testid", "retry-recipe")
                  .children(`Retry step ${model.failedIndex + 1}`),
            model.error === null
              ? null
              : h.p
                  .class(
                    "m-0 rounded-[var(--radius-field)] border border-bad/40 bg-bad/5 px-3 py-2 text-sm text-ink-2",
                  )
                  .attr("role", "alert")
                  .children(model.error),
          ),
          h.section.class(`${cardClass} flex flex-col gap-3`).children(
            h.h3.class("text-base font-semibold text-ink").children("Run"),
            h.div
              .class("flex flex-wrap items-center gap-3")
              .children(
                h.div
                  .class("h-1.5 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-surface-2")
                  .children(
                    h.div
                      .class("h-full rounded-full bg-accent")
                      .attr("style", `width:${progress}%`),
                  ),
                h.span
                  .class("shrink-0 font-mono text-xs text-ink-3")
                  .attr("role", "status")
                  .attr("data-testid", "recipe-progress")
                  .children(progressLabel),
              ),
            model.steps.length === 0
              ? h.p
                  .class("m-0 text-sm text-ink-3")
                  .children("Step results appear here once the recipe runs.")
              : h.ol.class("recipe-log m-0 flex list-none flex-col p-0").children(
                  ...model.steps.map((step, index) => {
                    const log = model.logs[index]
                    const status =
                      log?.status ??
                      (model.running && model.runIndex === index ? "running" : "pending")
                    const toolName =
                      (step.kind ?? "tool") === "output"
                        ? "Output file"
                        : (step.kind ?? "tool") === "transform"
                          ? `Transform · ${
                              TRANSFORM_OPERATIONS.find(
                                (candidate) =>
                                  candidate.id === (step.options["operation"] ?? "trim"),
                              )?.label ?? "Transform"
                            }`
                          : (getTool(step.toolSlug)?.name ?? step.toolSlug)
                    return h.li
                      .key(`${step.id}-${index}`)
                      .class(
                        `log-${status} flex items-start gap-3 border-b border-dotted border-hairline py-2 last:border-b-0`,
                      )
                      .children(
                        h.span
                          .class(
                            `status-mark shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] ${
                              status === "done"
                                ? "text-ok"
                                : status === "failed"
                                  ? "text-bad"
                                  : status === "running"
                                    ? "text-accent"
                                    : "text-ink-3"
                            }`,
                          )
                          .children(
                            status === "done"
                              ? "DONE"
                              : status === "failed"
                                ? "STOPPED"
                                : status === "running"
                                  ? "RUNNING"
                                  : "WAITING",
                          ),
                        h.div.class("grid min-w-0 gap-0.5").children(
                          h.strong
                            .class("break-words font-medium text-ink")
                            .children(`${index + 1}. ${toolName}`),
                          h.span
                            .class("break-words text-xs text-ink-3")
                            .children(
                              log?.detail ??
                                (status === "running"
                                  ? "Running this step now."
                                  : status === "pending"
                                    ? "Waiting for its turn."
                                    : ""),
                            ),
                        ),
                      )
                  }),
                ),
            model.result.length === 0
              ? null
              : h.pre
                  .class(
                    "m-0 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-field)] border border-hairline bg-card-2 p-4 font-mono text-sm leading-relaxed text-ink",
                  )
                  .attr("data-testid", "recipe-result")
                  .children(model.result),
            model.artifacts.length === 0
              ? null
              : h.div
                  .class("flex flex-col gap-2 border-t border-dashed border-hairline pt-3")
                  .children(
                    h.h4.class("text-sm font-semibold text-ink").children("Output files"),
                    h.ul
                      .class("m-0 flex list-none flex-col gap-1 p-0")
                      .children(
                        ...model.artifacts.map((artifact) =>
                          h.li
                            .key(artifact.id)
                            .class(
                              "flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2 text-sm",
                            )
                            .children(
                              artifact.objectUrl === undefined
                                ? h.span.class("min-w-0 truncate").children(artifact.name)
                                : h.a
                                    .class(
                                      "min-w-0 truncate font-medium text-accent underline-offset-2 hover:underline",
                                    )
                                    .attr("href", artifact.objectUrl)
                                    .attr("download", artifact.name)
                                    .attr("data-testid", "recipe-output")
                                    .children(artifact.name),
                              h.span
                                .class("shrink-0 font-mono text-xs text-ink-3")
                                .children(`${Math.max(1, Math.round(artifact.size / 1024))} KB`),
                            ),
                        ),
                      ),
                  ),
            failed
              ? h.p
                  .class("m-0 text-xs text-ink-3")
                  .children(
                    "The failed step stopped the chain. Earlier steps and outputs were kept.",
                  )
              : null,
            model.cancelled
              ? h.p
                  .class("m-0 text-xs text-ink-3")
                  .children(
                    "Cancelled after the step that was already running. Completed steps were kept.",
                  )
              : null,
          ),
          h.section.class(`${cardClass} flex flex-col gap-3`).children(
            h.h3.class("text-base font-semibold text-ink").children("Move it around"),
            h.div
              .class("flex flex-wrap gap-2")
              .children(
                Button(h, { onPress: Message.Export() })
                  .class(smallButton)
                  .children("Export JSON"),
                Button(h, { onPress: Message.DownloadJson() })
                  .class(smallButton)
                  .attr("data-testid", "download-recipe-json")
                  .children("Download JSON"),
                Button(h, { onPress: Message.Share() })
                  .class(smallButton)
                  .attr("data-testid", "share-recipe")
                  .children("Share…"),
              ),
            model.shareArmed
              ? h.div
                  .class(
                    "rounded-[var(--radius-field)] border border-warn/30 bg-warn/5 p-3 text-sm text-ink-2",
                  )
                  .attr("data-testid", "share-warning")
                  .children(
                    h.p
                      .class("m-0")
                      .children(
                        "A share link contains tool names and options only — never file bytes or local paths. Anyone with the link can rebuild this recipe.",
                      ),
                    h.div
                      .class("mt-2 flex flex-wrap gap-2")
                      .children(
                        Button(h, { onPress: Message.ConfirmShare() })
                          .class(
                            "inline-flex h-9 items-center justify-center rounded-[var(--radius-field)] border border-transparent bg-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-accent-2",
                          )
                          .attr("data-testid", "confirm-share")
                          .children("Confirm share"),
                        Button(h, { onPress: Message.ShareCancel() })
                          .class(smallButton)
                          .children("Cancel"),
                      ),
                  )
              : null,
            model.shareUrl.length === 0
              ? null
              : h.div.class("flex flex-col gap-2").children(
                  h.input
                    .class(`${fieldClass} font-mono text-xs`)
                    .attr("readonly", "")
                    .attr("data-testid", "share-url")
                    .attr("aria-label", "Share link")
                    .value(model.shareUrl),
                  Button(h, { onPress: Message.CopyShare() })
                    .class(`${smallButton} self-start`)
                    .attr("data-testid", "copy-share-link")
                    .children(model.copied ? "Copied" : "Copy link"),
                ),
            model.exportText.length === 0
              ? null
              : h.textarea
                  .class(
                    "min-h-[120px] w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
                  )
                  .attr("readonly", "")
                  .attr("aria-label", "Exported recipe JSON")
                  .value(model.exportText),
            h.label
              .class("text-sm font-medium text-ink")
              .attr("for", "recipe-import")
              .children("Import JSON"),
            h.textarea
              .id("recipe-import")
              .class(
                "min-h-[100px] w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25",
              )
              .attr("placeholder", "Paste an exported recipe here.")
              .value(model.importText)
              .on("input", ({ value }) => Message.ImportTextChanged({ value })),
            h.div.class("flex flex-wrap gap-2").children(
              Button(h, { onPress: Message.Import() })
                .class(smallButton)
                .children("Import recipe"),
              h.label
                .class(
                  "inline-flex h-9 cursor-pointer items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface",
                )
                .children(
                  h.span.children("Import a JSON file"),
                  h.input
                    .attr("type", "file")
                    .attr("accept", ".json,application/json")
                    .attr("data-testid", "recipe-import-file")
                    .class("sr-only")
                    .value("")
                    .on("change", ({ files }) => {
                      const file = files[0]
                      return file === undefined
                        ? Message.Error({ message: "Choose a recipe JSON file first." })
                        : Message.ImportFilePicked({ file })
                    }),
                ),
            ),
          ),
        ),
      ),
    )
  },
})

export const RecipePage = Component.provide(RecipePageView, [
  RecipeList.layer,
  RecipeSave.layer,
  RecipeDelete.layer,
  RecipeRun.layer,
])
