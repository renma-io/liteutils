import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import {
  inputModeUsesText,
  type ToolField,
  type ToolManifest,
} from "@liteutils/domain"
import { TOOL_MANIFESTS, getTool } from "@liteutils/tools-catalog"
import { StackRun, type StackItem } from "../commands/Stack.ts"
import { StageFiles } from "../commands/StageFiles.ts"

const StackItemSchema = Schema.Struct({
  name: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
  outputNames: Schema.Array(Schema.String),
})

const Model = Schema.Struct({
  files: Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    size: Schema.Finite,
  })),
  slug: Schema.String,
  values: Schema.Record(Schema.String, Schema.String),
  text: Schema.String,
  running: Schema.Boolean,
  items: Schema.Array(StackItemSchema),
  zipUrl: Schema.NullOr(Schema.String),
  zipName: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  FilesPicked: { files: Schema.Array(Schema.instanceOf(File)) },
  FilesStaged: { files: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String, size: Schema.Finite })) },
  RemoveFile: { id: Schema.String },
  ClearFiles: {},
  ToolChanged: { slug: Schema.String },
  FieldChanged: { id: Schema.String, value: Schema.String },
  TextChanged: { text: Schema.String },
  Run: {},
  Result: {
    items: Schema.Array(StackItemSchema),
    zipUrl: Schema.NullOr(Schema.String),
    zipName: Schema.NullOr(Schema.String),
  },
  RunFailed: { message: Schema.String },
  Reset: {},
})
type Message = typeof Message.Type

const defaultValues = (tool: ToolManifest | undefined): Record<string, string> =>
  Object.fromEntries(
    (tool?.fields ?? [])
      .filter((field) => field.defaultValue !== undefined)
      .map((field) => [field.id, field.defaultValue ?? ""]),
  )

const FILE_TOOLS = TOOL_MANIFESTS.filter((tool) => tool.inputMode === "files" || tool.inputMode === "files+text")

const formatBytes = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const Field = (h: Html.H<Message>, field: ToolField, value: string) => {
  const id = `stack-field-${field.id}`
  const onInput = (next: string) => Message.FieldChanged({ id: field.id, value: next })
  return h.div.class("index-field").key(field.id).children(
    h.label.attr("for", id).children(field.label),
    field.type === "select"
      ? h.select
          .id(id)
          .class("field-input")
          .value(value)
          .on("change", ({ value: next }) => onInput(next))
          .children(
            ...(field.options ?? []).map((option) =>
              h.option.key(option.value).attr("value", option.value).children(option.label),
            ),
          )
      : field.type === "checkbox"
        ? h.input
            .id(id)
            .class("field-checkbox")
            .attr("type", "checkbox")
            .checked(value === "true")
            .on("change", ({ checked }) => onInput(checked ? "true" : "false"))
        : field.type === "range"
          ? h.input
              .id(id)
              .class("field-input")
              .attr("type", "range")
              .attr("min", field.min === undefined ? undefined : String(field.min))
              .attr("max", field.max === undefined ? undefined : String(field.max))
              .attr("step", field.step === undefined ? undefined : String(field.step))
              .value(value)
              .on("input", ({ value: next }) => onInput(next))
          : h.input
              .id(id)
              .class("field-input")
              .attr("type", field.type === "number" ? "number" : "text")
              .attr("min", field.min === undefined ? undefined : String(field.min))
              .attr("max", field.max === undefined ? undefined : String(field.max))
              .attr("step", field.step === undefined ? undefined : String(field.step))
              .value(value)
              .on("input", ({ value: next }) => onInput(next)),
    field.hint === undefined ? null : h.p.class("field-hint").children(field.hint),
  )
}

export const StackPage = Html.component({
  name: "StackPage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: () => ({
    files: [],
    slug: "image-resize",
    values: defaultValues(getTool("image-resize")),
    text: "",
    running: false,
    items: [],
    zipUrl: null,
    zipName: null,
    error: null,
  }),
  update: ($, message) => {
    const tool = getTool($.model.slug)
    switch (message._tag) {
      case "FilesPicked":
        return $.set({ ...$.model, error: null }).run(
          StageFiles.make({ files: [...message.files] }).pipe(
            Command.map((files) => Message.FilesStaged({ files })),
          ),
        )
      case "FilesStaged":
        return {
          ...$.model,
          files: [...$.model.files, ...message.files],
          items: [],
          zipUrl: null,
          zipName: null,
        }
      case "RemoveFile":
        return { ...$.model, files: $.model.files.filter((file) => file.id !== message.id) }
      case "ClearFiles":
        return { ...$.model, files: [], items: [], zipUrl: null, zipName: null }
      case "ToolChanged": {
        const next = getTool(message.slug)
        return {
          ...$.model,
          slug: message.slug,
          values: defaultValues(next),
          items: [],
          zipUrl: null,
          zipName: null,
        }
      }
      case "FieldChanged":
        return { ...$.model, values: { ...$.model.values, [message.id]: message.value } }
      case "TextChanged":
        return { ...$.model, text: message.text }
      case "Run":
        if (tool === undefined || $.model.files.length === 0) {
          return { ...$.model, error: "Put at least one file on the stack first." }
        }
        return $.set({ ...$.model, running: true, error: null, items: [], zipUrl: null }).run(
          StackRun.make({
            slug: $.model.slug,
            ids: $.model.files.map((file) => file.id),
            text: $.model.text,
            values: $.model.values,
          }).pipe(
            Command.map((result) =>
              Message.Result({
                items: result.items,
                zipUrl: result.zipUrl,
                zipName: result.zipName,
              }),
            ),
          ),
        )
      case "Result":
        return {
          ...$.model,
          running: false,
          items: [...message.items],
          zipUrl: message.zipUrl,
          zipName: message.zipName,
        }
      case "RunFailed":
        return { ...$.model, running: false, error: message.message }
      case "Reset":
        return { ...$.model, items: [], zipUrl: null, zipName: null, error: null }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const tool = getTool(model.slug)
    const totalSize = model.files.reduce((total, file) => total + file.size, 0)
    const failed = model.items.filter((item) => item.status === "failed").length
    return h.div.class("page stack-page").children(
      h.header.class("page-hero").children(
        h.p.class("eyebrow").children("Stacks"),
        h.h1.children("Many files. One quiet queue."),
        h.p.class("tool-lede").children(
          "Drop a pile of files, pick one local tool, and download a ZIP. A bad file fails alone; the rest of the stack keeps going.",
        ),
      ),
      h.div.class("stack-layout").children(
        h.section.class("stack-setup").children(
          h.label.class("file-button primary-button").children(
            h.span.children("Add files to the stack"),
            h.input
              .attr("type", "file")
              .attr("multiple", "")
              .attr("data-testid", "stack-file-input")
              .class("sr-only")
              .on("change", ({ files }) => Message.FilesPicked({ files: [...files] })),
          ),
          model.files.length === 0
            ? h.p.class("muted").children("No files queued yet. PNG, JPEG, PDF, ZIP, and text all work.")
            : h.div.children(
                h.div.class("stack-summary").children(
                  h.span.children(`${model.files.length} files`),
                  h.span.children(formatBytes(totalSize)),
                  Button(h, { onPress: Message.ClearFiles() })
                    .class("secondary-button small-button")
                    .children("Clear queue"),
                ),
                h.ul.class("staged-list").children(
                  ...model.files.map((file) =>
                    h.li.key(file.id).children(
                      h.span.children(file.name),
                      h.span.class("muted").children(formatBytes(file.size)),
                      h.button
                        .class("link-button")
                        .attr("type", "button")
                        .on("click", Message.RemoveFile({ id: file.id }))
                        .children("Remove"),
                    ),
                  ),
                ),
              ),
          h.div.class("index-card").children(
            h.p.class("card-kicker").children("The recipe"),
            h.label.attr("for", "stack-tool").children("Tool"),
            h.select
              .id("stack-tool")
              .class("field-input")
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
              : h.p.class("field-hint").children(tool.description),
            ...(tool?.fields ?? []).map((field) =>
              Field(h, field, model.values[field.id] ?? field.defaultValue ?? ""),
            ),
            tool !== undefined && inputModeUsesText(tool.inputMode)
              ? h.div.children(
                  h.label.attr("for", "stack-text").children("Shared text"),
                  h.textarea
                    .id("stack-text")
                    .class("tool-text-input")
                    .value(model.text)
                    .on("input", ({ value }) => Message.TextChanged({ text: value })),
                )
              : null,
            Button(h, { onPress: Message.Run() })
              .class("primary-button run-stack")
              .attr("data-testid", "run-stack")
              .children(model.running ? "Running the stack…" : "Run the stack"),
            model.error === null ? null : h.p.class("tool-error").children(model.error),
          ),
        ),
        h.section.class("stack-results").children(
          h.div.class("result-head").children(
            h.h3.children("Receipt"),
            model.items.length > 0
              ? h.span.class("muted").children(
                  `${model.items.length - failed}/${model.items.length} finished`,
                )
              : null,
          ),
          model.running
            ? h.div.class("stack-running").children(
                h.div.class("progress-track").children(h.div.class("progress-fill").attr("style", "width:45%")),
                h.p.class("muted").children("Running one file at a time. Files never leave this tab."),
              )
            : null,
          model.items.length === 0 && !model.running
            ? h.p.class("muted").children("Per-file status and the ZIP link appear here.")
            : null,
          model.items.length === 0
            ? null
            : h.ul.class("stack-status-list").children(
                ...model.items.map((item: StackItem, index) =>
                  h.li
                    .key(`${item.name}-${index}`)
                    .class(`stack-status status-${item.status}`)
                    .children(
                      h.span.class("status-mark").children(item.status === "done" ? "DONE" : "FAILED"),
                      h.div.children(
                        h.strong.children(item.name),
                        h.span.class("muted").children(item.detail),
                        item.outputNames.length === 0
                          ? null
                          : h.span.class("muted").children(item.outputNames.join(" · ")),
                      ),
                    ),
                ),
              ),
          model.zipUrl === null
            ? null
            : h.div.class("zip-result").children(
                h.p.children("The stack is ready. One ZIP, every finished file."),
                h.a
                  .class("primary-button")
                  .attr("href", model.zipUrl)
                  .attr("download", model.zipName ?? "stack.zip")
                  .attr("data-testid", "stack-zip")
                  .children("Download the ZIP"),
              ),
          failed > 0
            ? h.div.class("stack-note").children(
                h.p.children(`${failed} file${failed === 1 ? "" : "s"} failed. The good ones are still in the ZIP.`),
                Button(h, { onPress: Message.Run() })
                  .class("secondary-button")
                  .children("Retry the stack"),
              )
            : null,
        ),
      ),
    )
  },
})
