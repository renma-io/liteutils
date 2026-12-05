import { Component, Command, UiSchema } from "effect/ui"
import { Layer, Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import {
  EngineId,
  FileArtifact,
  ToolArchetype,
  ToolInputMode,
  inputModeUsesFiles,
  inputModeUsesText,
  type ToolField,
  type ToolManifest,
  type ToolPipelineInput,
} from "@liteutils/domain"
import { getTool, relatedTools, toolHref } from "@liteutils/tools-catalog"
import { subscribeSnapshots } from "@liteutils/ui-bridge"
import { CopyText } from "./commands/CopyText.ts"
import { StageSample } from "./commands/StageSample.ts"
import { DeskList, DeskSaveArtifacts, DeskStageFile } from "./commands/Desk.ts"
import { HistoryRecordTool } from "./commands/History.ts"
import { RecipeList, RecipeRun } from "./commands/Recipe.ts"
import { DeskEntry } from "./deskStore.ts"
import { Recipe, listRecipes } from "./recipeStore.ts"
import { ToolPipeline, ToolPipelineDispatch } from "./layers/ToolPipelineActor.ts"

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})
type StagedFile = typeof StagedFile.Type

const PipelineStatus = Schema.Literals([
  "idle",
  "preparingEngine",
  "processing",
  "completed",
  "failed",
  "cancelled",
])
type PipelineStatus = typeof PipelineStatus.Type

const ToolRecipeLog = Schema.Struct({
  toolName: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
})

const Model = Schema.Struct({
  text: Schema.String,
  values: Schema.Record(Schema.String, Schema.String),
  stagedExtra: Schema.Array(StagedFile),
  status: PipelineStatus,
  progress: Schema.Finite,
  stage: Schema.String,
  outputs: Schema.Array(FileArtifact),
  resultText: Schema.String,
  error: Schema.NullOr(Schema.String),
  copied: Schema.Boolean,
  deskEntries: Schema.Array(DeskEntry),
  deskBusy: Schema.Boolean,
  deskNotice: Schema.NullOr(Schema.String),
  recipes: Schema.Array(Recipe),
  recipeRunning: Schema.Boolean,
  recipeResult: Schema.String,
  recipeLogs: Schema.Array(ToolRecipeLog),
  recipeError: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  TextChanged: { text: Schema.String },
  FieldChanged: { id: Schema.String, value: Schema.String },
  Run: {},
  Cancel: {},
  Reset: {},
  UsedExample: {},
  ExampleStaged: {
    file: Schema.NullOr(
      Schema.Struct({ id: Schema.String, name: Schema.String, size: Schema.Finite }),
    ),
    error: Schema.NullOr(Schema.String),
  },
  DeskLoaded: { entries: Schema.Array(DeskEntry) },
  DeskStage: { id: Schema.String },
  DeskStaged: {
    file: Schema.NullOr(
      Schema.Struct({ id: Schema.String, name: Schema.String, size: Schema.Finite }),
    ),
    error: Schema.NullOr(Schema.String),
  },
  SaveToDesk: {},
  DeskSaved: { entries: Schema.Array(DeskEntry), note: Schema.String },
  DeskSaveFailed: { message: Schema.String },
  DismissDeskNotice: {},
  HistoryRecorded: {},
  RunToolRecipe: { id: Schema.String },
  ToolRecipeDone: { text: Schema.String, logs: Schema.Array(ToolRecipeLog) },
  ToolRecipeFailed: { message: Schema.String },
  Copied: {},
  CopyRequested: {},
  PipelineChanged: {
    status: PipelineStatus,
    progress: Schema.Finite,
    stage: Schema.String,
    outputs: Schema.Array(FileArtifact),
    resultText: Schema.String,
    error: Schema.NullOr(Schema.String),
  },
})
type Message = typeof Message.Type

const Props = Schema.Struct({
  slug: Schema.String,
  engineId: EngineId,
  archetype: ToolArchetype,
  inputMode: ToolInputMode,
  timeoutMs: Schema.Finite,
  staged: Schema.Array(StagedFile),
})
type Props = typeof Props.Type

const ARCHETYPE_LABELS: Readonly<Record<ToolArchetype, string>> = {
  "file-pipeline": "File pipeline",
  "text-transform": "Text transform",
  "calculator-generator": "Calculator / generator",
  inspector: "Inspector",
  "diff-compare": "Compare",
  "document-builder": "Document builder",
  studio: "Studio",
  lookup: "Lookup",
}

const isRunning = (status: PipelineStatus): boolean =>
  status === "preparingEngine" || status === "processing"

const canReset = (status: PipelineStatus): boolean =>
  status === "completed" || status === "failed" || status === "cancelled"

const valuesOf = (tool: ToolManifest, overrides: Readonly<Record<string, string>> = {}) => ({
  ...Object.fromEntries(
    tool.fields
      .filter((field) => field.defaultValue !== undefined)
      .map((field) => [field.id, field.defaultValue ?? ""]),
  ),
  ...overrides,
})

const exampleValues = (tool: ToolManifest): Record<string, string> =>
  valuesOf(
    tool,
    Object.fromEntries(
      Object.entries(tool.exampleInput)
        .filter(([, value]) => typeof value === "string")
        .map(([key, value]) => [key, String(value)]),
    ),
  )

const hasRequiredInput = (props: Props, model: Model, tool: ToolManifest): boolean => {
  const hasFiles = props.staged.length + model.stagedExtra.length > 0
  if (inputModeUsesFiles(props.inputMode) && !hasFiles) return false
  if (inputModeUsesText(props.inputMode) && model.text.trim().length === 0) return false
  if (tool.fields.some((field) => field.type === "number") && tool.inputMode === "none") {
    return true
  }
  return true
}

const inputHint = (props: Props): string => {
  const files = inputModeUsesFiles(props.inputMode)
  const text = inputModeUsesText(props.inputMode)
  if (files && text) return "Stage a file and paste text to enable the run button."
  if (files) return "Stage a file to enable the run button."
  if (text) return "Paste text to enable the run button."
  return ""
}

const runLabel = (status: PipelineStatus): string => {
  switch (status) {
    case "failed":
      return "Retry"
    case "completed":
    case "cancelled":
      return "Run again"
    default:
      return "Run locally"
  }
}

const statusLabel = (model: Model): string => {
  switch (model.status) {
    case "preparingEngine":
      return "Loading engine"
    case "processing":
      return model.stage.length > 0 ? model.stage : "Running"
    case "completed":
      return "Completed locally"
    case "failed":
      return "Run failed"
    case "cancelled":
      return "Cancelled"
    default:
      return "Ready"
  }
}

const InputControl = (h: Html.H<Message>, field: ToolField, value: string) => {
  const id = `tool-field-${field.id}`
  const onInput = (next: string) => Message.FieldChanged({ id: field.id, value: next })
  const base = () =>
    h.input
      .id(id)
      .class("field-input")
      .attr("aria-describedby", field.hint === undefined ? undefined : `${id}-hint`)
      .value(value)
      .on("input", ({ value: next }) => onInput(next))

  switch (field.type) {
    case "textarea":
      return h.textarea
        .id(id)
        .class("field-input field-textarea")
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
        .class("field-color")
        .attr("type", "color")
        .value(value)
        .on("input", ({ value: next }) => onInput(next))
    case "checkbox":
      return h.input
        .id(id)
        .class("field-checkbox")
        .attr("type", "checkbox")
        .checked(value === "true")
        .on("change", ({ checked }) => onInput(checked ? "true" : "false"))
    case "select":
      return h.select
        .id(id)
        .class("field-input field-select")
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
}

const FieldCard = (h: Html.H<Message>, field: ToolField, value: string) => {
  const id = `tool-field-${field.id}`
  return h.div
    .class(`index-field field-${field.type}`)
    .key(field.id)
    .children(
      h.label
        .attr("for", id)
        .children(
          h.span.class("field-label").children(field.label),
          field.unit === undefined ? null : h.span.class("field-unit").children(field.unit),
        ),
      InputControl(h, field, value),
      field.hint === undefined
        ? null
        : h.p.class("field-hint").attr("id", `${id}-hint`).children(field.hint),
    )
}

const ToolPageFrameView = Html.component({
  name: "ToolPageFrame",
  props: Props,
  model: Model,
  message: Message,
}).make({
  init: ($) => {
    const tool = getTool($.props.slug)
    return $.set({
      text: "",
      values: tool === undefined ? {} : valuesOf(tool),
      stagedExtra: [],
      status: "idle",
      progress: 0,
      stage: "",
      outputs: [],
      resultText: "",
      error: null,
      copied: false,
      deskEntries: [],
      deskBusy: false,
      deskNotice: null,
      recipes: listRecipes(),
      recipeRunning: false,
      recipeResult: "",
      recipeLogs: [],
      recipeError: null,
    })
      .run(DeskList.make({}).pipe(Command.map((entries) => Message.DeskLoaded({ entries }))))
      .run(
        HistoryRecordTool.make({
          slug: tool?.slug ?? $.props.slug,
          name: tool?.name ?? $.props.slug,
        }).pipe(Command.map(() => Message.HistoryRecorded())),
      )
  },
  update: ($, message) => {
    const tool = getTool($.props.slug)
    switch (message._tag) {
      case "TextChanged":
        return { ...$.model, text: message.text, copied: false }
      case "FieldChanged":
        return {
          ...$.model,
          values: { ...$.model.values, [message.id]: message.value },
          copied: false,
        }
      case "Run":
        if (tool === undefined) return $.model
        return hasRequiredInput($.props, $.model, tool)
          ? $.run(
              ToolPipelineDispatch.make({
                event: {
                  type: "RUN",
                  inputIds: [...$.props.staged, ...$.model.stagedExtra].map((file) => file.id),
                  options: { text: $.model.text, ...$.model.values },
                },
              }),
            )
          : $.model
      case "Cancel":
        return $.run(ToolPipelineDispatch.make({ event: { type: "CANCEL" } }))
      case "Reset":
        return $.set({
          ...$.model,
          status: "idle",
          progress: 0,
          stage: "",
          outputs: [],
          resultText: "",
          error: null,
          copied: false,
        }).run(ToolPipelineDispatch.make({ event: { type: "RESET" } }))
      case "UsedExample":
        if (tool === undefined) return $.model
        {
          const next = {
            ...$.model,
            text:
              typeof tool.exampleInput["text"] === "string"
                ? tool.exampleInput["text"]
                : $.model.text,
            values: exampleValues(tool),
            copied: false,
          }
          if (tool.sample === undefined) {
            return $.set(next)
          }
          return $.set(next).run(
            StageSample.make({ kind: tool.sample }).pipe(
              Command.map((result) =>
                Message.ExampleStaged({
                  file:
                    result.file === undefined
                      ? null
                      : { id: result.file.id, name: result.file.name, size: result.file.size },
                  error: result.error ?? null,
                }),
              ),
            ),
          )
        }
      case "ExampleStaged":
        return {
          ...$.model,
          stagedExtra:
            message.file === null ? $.model.stagedExtra : [...$.model.stagedExtra, message.file],
          error: message.error,
        }
      case "DeskLoaded":
        return { ...$.model, deskEntries: [...message.entries] }
      case "DeskStage":
        return $.set({ ...$.model, deskBusy: true, deskNotice: null }).run(
          DeskStageFile.make({ id: message.id }).pipe(
            Command.map((result) => Message.DeskStaged({ file: result.file, error: result.error })),
          ),
        )
      case "DeskStaged":
        return {
          ...$.model,
          stagedExtra:
            message.file === null ? $.model.stagedExtra : [...$.model.stagedExtra, message.file],
          deskBusy: false,
          deskNotice:
            message.error ??
            (message.file === null ? null : `Staged “${message.file.name}” from the Desk.`),
        }
      case "SaveToDesk": {
        if (tool === undefined) return $.model
        const hasOutput = $.model.outputs.length > 0 || $.model.resultText.trim().length > 0
        if (!hasOutput) return $.model
        return $.set({ ...$.model, deskBusy: true, deskNotice: null }).run(
          DeskSaveArtifacts.make({
            artifacts: $.model.outputs,
            text: $.model.resultText,
            name: tool.name,
          }).pipe(
            Command.map((entries) =>
              entries.length === 0
                ? Message.DeskSaveFailed({ message: "The result has no bytes to save." })
                : Message.DeskSaved({
                    entries: [...entries],
                    note: `Saved ${entries.length} ${entries.length === 1 ? "file" : "files"} to the Desk.`,
                  }),
            ),
          ),
        )
      }
      case "DeskSaved": {
        const byId = new Map($.model.deskEntries.map((entry) => [entry.id, entry]))
        for (const entry of message.entries) byId.set(entry.id, entry)
        return {
          ...$.model,
          deskEntries: [...byId.values()].toSorted(
            (a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt,
          ),
          deskBusy: false,
          deskNotice: message.note,
        }
      }
      case "DeskSaveFailed":
        return { ...$.model, deskBusy: false, deskNotice: message.message }
      case "DismissDeskNotice":
        return { ...$.model, deskNotice: null }
      case "HistoryRecorded":
        return $.model
      case "RunToolRecipe": {
        const recipe = $.model.recipes.find((candidate) => candidate.id === message.id)
        if (recipe === undefined) return $.model
        return $.set({
          ...$.model,
          recipeRunning: true,
          recipeResult: "",
          recipeLogs: [],
          recipeError: null,
        }).run(
          RecipeRun.make({ steps: recipe.steps, text: $.model.text }).pipe(
            Command.map((result) =>
              Message.ToolRecipeDone({ text: result.text, logs: [...result.logs] }),
            ),
          ),
        )
      }
      case "ToolRecipeDone": {
        const failed = message.logs.some((log) => log.status === "failed")
        return {
          ...$.model,
          recipeRunning: false,
          recipeResult: message.text,
          recipeLogs: [...message.logs],
          recipeError: failed
            ? (message.logs.find((log) => log.status === "failed")?.detail ?? "The recipe failed.")
            : null,
        }
      }
      case "ToolRecipeFailed":
        return { ...$.model, recipeRunning: false, recipeError: message.message }
      case "Copied":
        return { ...$.model, copied: true }
      case "CopyRequested":
        return $.run(
          CopyText.make({ text: $.model.resultText }).pipe(Command.map(() => Message.Copied())),
        )
      case "PipelineChanged":
        return {
          ...$.model,
          status: message.status,
          progress: message.progress,
          stage: message.stage,
          outputs: [...message.outputs],
          resultText: message.resultText,
          error: message.error,
        }
      default:
        return $.model
    }
  },
  subscriptions: () => [
    subscribeSnapshots("tool-pipeline", ToolPipeline, (snapshot) => {
      const status: PipelineStatus = snapshot.matches("preparingEngine")
        ? "preparingEngine"
        : snapshot.matches("processing")
          ? "processing"
          : snapshot.matches("completed")
            ? "completed"
            : snapshot.matches("failed")
              ? "failed"
              : snapshot.matches("cancelled")
                ? "cancelled"
                : "idle"

      return Message.PipelineChanged({
        status,
        progress: snapshot.context.progress,
        stage: snapshot.context.stage,
        outputs: snapshot.context.outputs,
        resultText: snapshot.context.resultText,
        error: snapshot.context.error,
      })
    }),
  ],
  view: (h, model) => {
    const tool = getTool(h.props.slug)
    const related = relatedTools(h.props.slug)
    const running = isRunning(model.status)
    const usesFiles = inputModeUsesFiles(h.props.inputMode)
    const usesText = inputModeUsesText(h.props.inputMode)
    const ready = tool === undefined ? false : hasRequiredInput(h.props, model, tool)
    const staged = [...h.props.staged, ...model.stagedExtra]
    const hasCopyableResult = model.resultText.length > 0
    const recipeCandidates = model.recipes.filter((recipe) => {
      if (!recipe.steps.some((step) => step.toolSlug === h.props.slug)) return false
      return recipe.steps.every((step) => {
        if ((step.kind ?? "tool") === "transform" || (step.kind ?? "tool") === "output") {
          return true
        }
        const stepTool = getTool(step.toolSlug)
        return stepTool !== undefined && !inputModeUsesFiles(stepTool.inputMode)
      })
    })

    return h.section.class("tool-workbench").children(
      h.div.class("workbench-head").children(
        h.div.children(
          h.p.class("eyebrow").children("Workbench"),
          h.h2.children(
            `${h.props.engineId} engine · ${ARCHETYPE_LABELS[h.props.archetype]} · local execution`,
          ),
        ),
        h.div.class("workbench-actions").children(
          Button(h, {
            props: { disabled: running || !ready },
            onPress: Message.Run(),
          })
            .class("primary-button")
            .attr("data-testid", "run-tool")
            .children(running ? "Running…" : runLabel(model.status)),
          Button(h, {
            props: { disabled: !running },
            onPress: Message.Cancel(),
          })
            .class("secondary-button")
            .children("Cancel"),
          Button(h, {
            props: { disabled: !canReset(model.status) },
            onPress: Message.Reset(),
          })
            .class("secondary-button")
            .children("Reset"),
        ),
      ),
      h.div.class("progress-row").children(
        h.div
          .class("progress-track")
          .children(h.div.class("progress-fill").attr("style", `width:${model.progress}%`)),
        h.span
          .class("progress-label")
          .attr("role", "status")
          .children(`${Math.round(model.progress)}% · ${statusLabel(model)}`),
      ),
      h.div.class("workbench-grid").children(
        h.div.class("workspace-panel").children(
          ...(usesText
            ? [
                h.label.attr("for", "tool-text-input").children("Text input"),
                h.textarea
                  .id("tool-text-input")
                  .class("tool-text-input")
                  .attr("aria-label", "Tool input")
                  .attr("placeholder", "Paste or type here. It never leaves this tab.")
                  .value(model.text)
                  .on("input", ({ value }) => Message.TextChanged({ text: value })),
              ]
            : []),
          ...(tool !== undefined && tool.fields.length > 0
            ? [
                h.div
                  .class("index-card")
                  .children(
                    h.p.class("card-kicker").children("Options"),
                    ...tool.fields.map((field) =>
                      FieldCard(h, field, model.values[field.id] ?? field.defaultValue ?? ""),
                    ),
                  ),
              ]
            : []),
          ...(usesFiles
            ? [
                h.h3.children("On the desk"),
                staged.length === 0
                  ? h.p
                      .class("muted")
                      .children("No files staged. Drop a file anywhere, or use the example below.")
                  : h.ul
                      .class("staged-list")
                      .children(
                        ...staged.map((file) =>
                          h.li
                            .key(file.id)
                            .children(
                              h.span.children(file.name),
                              h.span
                                .class("muted")
                                .children(`${Math.max(1, Math.round(file.size / 1024))} KB`),
                            ),
                        ),
                      ),
                h.div
                  .class("desk-shelf")
                  .attr("data-testid", "desk-shelf")
                  .dropTarget({ accepts: ["application/x-liteutils-desk-id"], dropEffect: "copy" })
                  .on("drop", ({ data }) => {
                    const id = data["application/x-liteutils-desk-id"]
                    return id === undefined || id.length === 0
                      ? Message.DismissDeskNotice()
                      : Message.DeskStage({ id })
                  })
                  .children(
                    h.div
                      .class("result-head")
                      .children(
                        h.h3.children("From the Desk"),
                        h.a.class("text-link").attr("href", "/desk").children("Open the Desk"),
                      ),
                    model.deskEntries.length === 0
                      ? h.p
                          .class("muted")
                          .children(
                            "The Desk is empty. Put a file there once and every tool can borrow it.",
                          )
                      : h.ul.class("desk-shelf-list").children(
                          ...model.deskEntries.slice(0, 6).map((entry) =>
                            h.li.key(entry.id).children(
                              h.span.class("desk-shelf-name").children(entry.name),
                              Button(h, {
                                props: { disabled: model.deskBusy },
                                onPress: Message.DeskStage({ id: entry.id }),
                              })
                                .class("secondary-button small-button")
                                .attr("data-testid", "stage-desk-file")
                                .children("Stage"),
                            ),
                          ),
                        ),
                  ),
              ]
            : []),
          !usesFiles && !usesText
            ? h.p
                .class("muted")
                .children("This tool needs no input. Press Run to compute the result.")
            : null,
          !ready ? h.p.class("muted").children(inputHint(h.props)) : null,
        ),
        h.div.class("chain-panel").children(
          h.div.class("result-head").children(
            h.h3.children("Result"),
            h.div.class("result-actions").children(
              model.outputs.length > 0 || hasCopyableResult
                ? Button(h, {
                    props: { disabled: running || model.deskBusy },
                    onPress: Message.SaveToDesk(),
                  })
                    .class("secondary-button")
                    .attr("data-testid", "save-to-desk")
                    .children(model.deskBusy ? "Saving…" : "Save to Desk")
                : null,
              hasCopyableResult
                ? h.button
                    .class("secondary-button copy-button")
                    .attr("type", "button")
                    .on("click", Message.CopyRequested())
                    .children(model.copied ? "Copied" : "Copy")
                : null,
            ),
          ),
          model.deskNotice === null
            ? null
            : h.p
                .class("desk-notice")
                .attr("role", "status")
                .attr("data-testid", "desk-notice")
                .children(
                  model.deskNotice,
                  " ",
                  h.button
                    .class("link-button")
                    .attr("type", "button")
                    .on("click", Message.DismissDeskNotice())
                    .children("Dismiss"),
                ),
          hasCopyableResult
            ? h.pre
                .class("receipt result-receipt")
                .attr("data-testid", "tool-result")
                .children(model.resultText)
            : model.outputs.length === 0
              ? h.p
                  .class("muted")
                  .children("Run the tool to see a receipt here. Nothing is uploaded.")
              : null,
          model.outputs.length === 0
            ? null
            : h.ul
                .class("output-list")
                .children(
                  ...model.outputs.map((artifact) =>
                    h.li
                      .key(artifact.id)
                      .children(
                        artifact.objectUrl === undefined
                          ? h.span.children(artifact.name)
                          : h.a
                              .attr("href", artifact.objectUrl)
                              .attr("download", artifact.name)
                              .children(artifact.name),
                        h.span
                          .class("muted")
                          .children(`${Math.max(1, Math.round(artifact.size / 1024))} KB`),
                      ),
                  ),
                ),
          h.h3.children("Chain this output"),
          related.length === 0
            ? h.p.class("muted").children("No related tools yet.")
            : h.ul
                .class("related-list")
                .children(
                  ...related.map((relatedTool) =>
                    h.li
                      .key(relatedTool.slug)
                      .children(
                        h.a
                          .attr("href", toolHref(relatedTool.slug))
                          .children(`${relatedTool.name} →`),
                      ),
                  ),
                ),
          h.h3.children("Run a recipe"),
          recipeCandidates.length === 0
            ? h.p
                .class("muted")
                .children("No saved text recipe includes this tool yet. Build one in Recipes.")
            : h.ul.class("related-list").children(
                ...recipeCandidates.slice(0, 3).map((recipe) =>
                  h.li.key(recipe.id).children(
                    h.span.children(
                      `${recipe.name} · ${recipe.steps.length} ${recipe.steps.length === 1 ? "step" : "steps"}`,
                    ),
                    Button(h, {
                      props: { disabled: model.recipeRunning },
                      onPress: Message.RunToolRecipe({ id: recipe.id }),
                    })
                      .class("secondary-button small-button")
                      .attr("data-testid", "run-tool-recipe")
                      .children(model.recipeRunning ? "Running…" : "Run"),
                  ),
                ),
              ),
          h.a.class("text-link").attr("href", "/recipes").children("Open Recipes"),
          model.recipeError === null ? null : h.p.class("tool-error").children(model.recipeError),
          model.recipeLogs.length === 0
            ? null
            : h.ul.class("recipe-log workbench-recipe-log").children(
                ...model.recipeLogs.map((log, index) =>
                  h.li
                    .key(`${log.toolName}-${index}`)
                    .class(`log-${log.status}`)
                    .children(
                      h.span.class("log-mark").children(log.status === "done" ? "DONE" : "FAILED"),
                      h.div.children(
                        h.strong.children(log.toolName),
                        h.span.class("muted").children(log.detail),
                      ),
                    ),
                ),
              ),
          model.recipeResult.length === 0
            ? null
            : h.pre
                .class("receipt")
                .attr("data-testid", "tool-recipe-result")
                .children(model.recipeResult),
        ),
      ),
      tool === undefined
        ? null
        : h.section
            .class("example-block")
            .children(
              h.div.children(
                h.p.class("eyebrow").children("Try it"),
                h.p.class("example-line").children(tool.example),
              ),
              Button(h, { onPress: Message.UsedExample() })
                .class("secondary-button")
                .attr("data-testid", "use-example")
                .children("Use this example"),
            ),
      model.error === null
        ? null
        : h.div
            .class("tool-error")
            .attr("role", "alert")
            .children(
              h.strong.children("The tool did not finish."),
              h.p.children(model.error),
              h.p.class("muted").children("Check the input and try again. Nothing left this tab."),
            ),
    )
  },
})

/**
 * The provider is deliberately per instance: a tool page owns its actor, and
 * the actor's Scope closes when the page unmounts. The key at the call site
 * (`tool.slug`) is what makes a navigation replace the actor instead of
 * reusing the previous tool's lifecycle.
 */
export const ToolPageFrame = Component.provide(ToolPageFrameView, (props: Props) =>
  Layer.mergeAll(
    ToolPipelineDispatch.layer({
      toolSlug: props.slug,
      engineId: props.engineId,
      timeoutMs: props.timeoutMs,
    } satisfies ToolPipelineInput),
    RecipeList.layer,
    RecipeRun.layer,
  ),
)
