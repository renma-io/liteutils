import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  B,
  type Result,
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { decodeImage } from "../_shared/image.ts"
import type { RedactRegion, RedactTool } from "./redact.ts"
import { redactImageFile, toolLabel } from "./redact.ts"

const Region = Schema.Struct({
  x: Schema.Finite,
  y: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite,
})
type Region = typeof Region.Type

const Tool = Schema.Literals(["blur", "solid", "pixelate"])
type Tool = typeof Tool.Type

const Props = Schema.Struct({
  presetSlug: Schema.String,
  values: Schema.Record(Schema.String, Schema.Unknown),
  staged: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      size: Schema.Finite,
      mime: Schema.String,
      file: Schema.instanceOf(File),
    }),
  ),
  invoke: Schema.NullOr(
    Schema.Struct({
      action: Schema.String,
      nonce: Schema.Finite,
    }),
  ),
})
type Props = typeof Props.Type

const Model = Schema.Struct({
  tool: Tool,
  blurRadius: Schema.Finite,
  blockSize: Schema.Finite,
  solidColor: Schema.String,
  outputName: Schema.String,
  regions: Schema.Array(Region),
  draft: Region,
  width: Schema.Finite,
  height: Schema.Finite,
  previewUrl: Schema.NullOr(Schema.String),
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ImageLoaded: { width: Schema.Finite, height: Schema.Finite },
  LoadFailed: { message: Schema.String },
  ToolChanged: { tool: Tool },
  NumberChanged: { field: Schema.Literals(["blurRadius", "blockSize"]), value: Schema.Finite },
  ColorChanged: { value: Schema.String },
  NameChanged: { value: Schema.String },
  DraftChanged: {
    field: Schema.Literals(["x", "y", "width", "height"]),
    value: Schema.Finite,
  },
  RegionAdded: {},
  RegionRemoved: { index: Schema.Finite },
  Cleared: {},
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Exported: { result: Schema.Unknown },
  ExportFailed: { message: Schema.String },
})
type Message = typeof Message.Type

const Events = UiSchema.TaggedEnum({
  ActionsChanged: {
    actions: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        label: Schema.String,
        primary: Schema.optional(Schema.Boolean),
        disabledReason: Schema.optional(Schema.String),
      }),
    ),
  },
  StatusChanged: {
    text: Schema.String,
    tone: Schema.Literals(["idle", "busy", "done", "error"]),
  },
  OutputsReady: { blocks: Schema.Array(Schema.Unknown) },
})

const LoadImage = Command.make(
  "ImageRedactLoad",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    Effect.tryPromise({
      try: async () => {
        const decoded = await decodeImage(file)
        try {
          return { width: decoded.width, height: decoded.height }
        } finally {
          decoded.close()
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The image could not be read.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ width, height }) => Message.ImageLoaded({ width, height }),
      }),
    ),
)

const ExportImage = Command.make(
  "ImageRedactExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        tool: Tool,
        blurRadius: Schema.Finite,
        blockSize: Schema.Finite,
        solidColor: Schema.String,
        outputName: Schema.String,
      }),
      regions: Schema.Array(Region),
    },
  },
  ({ file, values, regions }) =>
    Effect.tryPromise({
      try: () =>
        redactImageFile(file, values, [...regions], () => undefined, new AbortController().signal),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The image could not be redacted.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.ExportFailed({ message: failure.message }),
        onSuccess: (result) => Message.Exported({ result }),
      }),
    ),
)

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" && value.length > 0 ? value : fallback
}

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialTool = (values: Props["values"]): Tool => {
  const value = values["tool"]
  return value === "solid" || value === "pixelate" ? value : "blur"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.width < 1 || model.height < 1
  const noRegions = model.regions.length === 0
  return [
    {
      id: "undo",
      label: "Undo region",
      ...(noRegions
        ? { disabledReason: "There is no region to remove" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "clear",
      label: "Clear regions",
      ...(noRegions
        ? { disabledReason: "There is no region to clear" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "export",
      label: model.exporting ? "Exporting…" : "Export PNG",
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add an image first" }
        : noRegions
          ? { disabledReason: "Add a region first" }
          : model.exporting
            ? { disabledReason: "Export in progress" }
            : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading image", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting PNG", tone: "busy" }
  if (model.width < 1 || model.height < 1) return { text: "Add an image to redact", tone: "idle" }
  return {
    text: `${model.width} × ${model.height} · ${model.regions.length} region${model.regions.length === 1 ? "" : "s"} · ${toolLabel(model.tool).toLowerCase()}`,
    tone: "idle",
  }
}

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
  text: string,
  tone: WorkspaceStatusTone,
) =>
  step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model)] }),
    Events.StatusChanged({ text, tone }),
  )

const regionStyle = (region: Region): Record<string, string> => ({
  left: `${region.x * 100}%`,
  top: `${region.y * 100}%`,
  width: `${region.width * 100}%`,
  height: `${region.height * 100}%`,
})

const regionLook = (model: Model): Record<string, string> => {
  if (model.tool === "solid") {
    return { backgroundColor: model.solidColor, opacity: "0.96" }
  }
  if (model.tool === "blur") {
    return {
      backdropFilter: `blur(${model.blurRadius}px)`,
      backgroundColor: "rgba(244, 240, 232, 0.04)",
    }
  }
  return {
    backgroundColor: "rgba(244, 240, 232, 0.08)",
    backgroundImage:
      "repeating-conic-gradient(rgba(33,29,23,0.35) 0% 25%, rgba(244,240,232,0.2) 0% 50%)",
    backgroundSize: `${Math.max(4, Math.round(model.blockSize / 2))}px ${Math.max(4, Math.round(model.blockSize / 2))}px`,
  }
}

export default Html.component({
  name: "ImageRedact",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const file = $.props.staged[0]?.file
    const previewUrl =
      file !== undefined && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : null
    const pixelateOnly = $.props.presetSlug === "image-pixelate"
    const model: Model = {
      tool: pixelateOnly ? "pixelate" : initialTool($.props.values),
      blurRadius: initialNumber($.props.values, "blurRadius", 12),
      blockSize: initialNumber($.props.values, "blockSize", 16),
      solidColor: initialString($.props.values, "solidColor", "#211D17"),
      outputName: initialString(
        $.props.values,
        "outputName",
        pixelateOnly ? "pixelated.png" : "redacted.png",
      ),
      regions: [],
      draft: { x: 0.25, y: 0.3, width: 0.5, height: 0.22 },
      width: 0,
      height: 0,
      previewUrl,
      loading: file !== undefined,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined ? $.set(model) : $.set(model).run(LoadImage.make({ file }))
  },
  subscriptions: ({ model, props }) => {
    const invoke = props.invoke
    if (invoke === null || invoke.nonce === model.lastInvoke) return []
    return [
      Subscription.make("invoke", invoke.nonce, () =>
        Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
      ),
    ]
  },
  update: ($, message) => {
    switch (message._tag) {
      case "ImageLoaded": {
        const next = {
          ...$.model,
          width: message.width,
          height: message.height,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, `${message.width} × ${message.height} · ready`, "idle")
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "ToolChanged": {
        const next = { ...$.model, tool: message.tool }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "NumberChanged": {
        const value = clamp(
          message.value,
          message.field === "blurRadius" ? 1 : 2,
          message.field === "blurRadius" ? 80 : 96,
        )
        const next = { ...$.model, [message.field]: value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "ColorChanged": {
        const next = { ...$.model, solidColor: message.value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "NameChanged": {
        const next = { ...$.model, outputName: message.value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "DraftChanged": {
        const draft = { ...$.model.draft }
        if (message.field === "width") {
          draft.width = clamp(message.value, 0.02, 1 - draft.x)
        } else if (message.field === "height") {
          draft.height = clamp(message.value, 0.02, 1 - draft.y)
        } else if (message.field === "x") {
          draft.x = clamp(message.value, 0, 1 - draft.width)
        } else {
          draft.y = clamp(message.value, 0, 1 - draft.height)
        }
        const next = { ...$.model, draft }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "RegionAdded": {
        if ($.model.width < 1 || $.model.height < 1) return $.model
        const next = {
          ...$.model,
          regions: [...$.model.regions, $.model.draft],
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "RegionRemoved": {
        const next = {
          ...$.model,
          regions: $.model.regions.filter((_, index) => index !== message.index),
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "Cleared": {
        const next = { ...$.model, regions: [] }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "undo") {
          const next = { ...base, regions: base.regions.slice(0, -1) }
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        if (message.action === "clear") {
          const next = { ...base, regions: [] }
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        if (message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged image is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.regions.length === 0) {
          const next = { ...base, error: "Add at least one region before exporting." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            ExportImage.make({
              file,
              values: {
                tool: exporting.tool,
                blurRadius: exporting.blurRadius,
                blockSize: exporting.blockSize,
                solidColor: exporting.solidColor,
                outputName: exporting.outputName,
              },
              regions: [...exporting.regions],
            }),
          ),
          exporting,
          "Exporting PNG",
          "busy",
        )
      }
      case "Exported": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "redacted image"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({
            text: `Exported ${next.regions.length} region${next.regions.length === 1 ? "" : "s"} to ${name}`,
            tone: "done",
          }),
        )
      }
      case "ExportFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const ready = !model.loading && model.width > 0 && model.height > 0
    const disabled = model.loading || model.exporting
    const pixelateOnly = h.props.presetSlug === "image-pixelate"

    const slider = (
      field: "x" | "y" | "width" | "height",
      label: string,
      value: number,
      testId: string,
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span
          .class("flex items-baseline justify-between gap-3")
          .children(
            h.span.children(label),
            h.span
              .class("font-mono text-[11px] text-ink-2")
              .children(`${Math.round(value * 100)}%`),
          ),
        h.input
          .class("w-full accent-[var(--accent)]")
          .attr("type", "range")
          .attr("min", "0")
          .attr("max", "100")
          .attr("step", "1")
          .attr("data-testid", testId)
          .value(String(Math.round(value * 100)))
          .on("input", ({ value: next }) =>
            Message.DraftChanged({ field, value: Number(next) / 100 }),
          ),
      )

    const toolButton = (tool: Tool, label: string) => {
      const selected = model.tool === tool
      return h.button
        .key(tool)
        .class(
          "h-8 rounded-[var(--radius-field)] border px-2 text-xs font-medium",
          selected
            ? "border-accent bg-accent-soft text-ink"
            : "border-hairline bg-card text-ink-3 hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", selected ? "true" : "false")
        .attr("data-testid", `workspace-tool-${tool}`)
        .attr("disabled", disabled ? "" : undefined)
        .on("click", Message.ToolChanged({ tool }))
        .children(label)
    }

    const error =
      model.error === null
        ? null
        : h.p
            .class(
              "m-0 flex flex-wrap items-center gap-2 rounded-[var(--radius-field)] border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink-2",
            )
            .attr("role", "alert")
            .attr("data-testid", "workspace-error")
            .children(model.error)

    const overlay = (region: Region, key: string, draft = false) =>
      h.div
        .key(key)
        .class(
          draft
            ? "pointer-events-none absolute border-2 border-dashed border-white"
            : "pointer-events-none absolute border border-white/80",
        )
        .style(draft ? regionStyle(region) : { ...regionStyle(region), ...regionLook(model) })
        .attr("data-testid", draft ? "workspace-draft-region" : "workspace-redact-region")

    const preview =
      model.previewUrl === null
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children("The image preview could not be opened.")
        : h.div
            .class(
              "relative max-h-[520px] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface-2",
            )
            .attr("data-testid", "workspace-redact-preview")
            .children(
              h.img
                .class("block h-auto w-full")
                .attr("src", model.previewUrl)
                .attr("alt", file === undefined ? "Staged image" : `Preview of ${file.name}`),
              ...model.regions.map((region, index) => overlay(region, `region-${index}`)),
              overlay(model.draft, "draft", true),
              !ready
                ? h.div
                    .class(
                      "absolute inset-0 grid place-items-center bg-canvas/60 text-sm text-ink-2",
                    )
                    .children("Reading the image…")
                : null,
            )

    const regionRows =
      model.regions.length === 0
        ? [
            h.p
              .class("m-0 text-xs leading-relaxed text-ink-3")
              .children("No regions yet. Position the box and choose Add region."),
          ]
        : model.regions.map((region, index) =>
            h.li
              .key(`region-row-${index}`)
              .class(
                "flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card-2 px-3 py-2",
              )
              .children(
                h.span
                  .class("text-xs text-ink-2")
                  .children(
                    `Region ${index + 1} · ${Math.round(region.width * 100)}% × ${Math.round(region.height * 100)}% at ${Math.round(region.x * 100)}%, ${Math.round(region.y * 100)}%`,
                  ),
                h.button
                  .class(
                    "h-8 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-xs font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
                  )
                  .attr("type", "button")
                  .attr("data-testid", `workspace-remove-region-${index}`)
                  .attr("aria-label", `Remove region ${index + 1}`)
                  .attr("disabled", disabled ? "" : undefined)
                  .on("click", Message.RegionRemoved({ index }))
                  .children("Remove"),
              ),
          )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-image-redact")
      .children(
        h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
          h.div
            .class("flex min-w-0 flex-col gap-0.5")
            .children(
              h.h2
                .class("m-0 truncate text-base font-semibold text-ink")
                .children(file?.name ?? "Blur & Redact"),
              h.p
                .class("m-0 text-xs text-ink-3")
                .children(
                  ready
                    ? `${model.width} × ${model.height} · ${model.regions.length} region${model.regions.length === 1 ? "" : "s"} · ${toolLabel(model.tool)}`
                    : "Choose an image, then place a box over the private part",
                ),
            ),
          h.button
            .class(
              "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
            )
            .attr("type", "button")
            .attr("data-testid", "workspace-add-region")
            .attr("disabled", disabled || !ready ? "" : undefined)
            .on("click", Message.RegionAdded())
            .children("Add region"),
        ),
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]").children(
          preview,
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              !pixelateOnly
                ? h.div
                    .class("flex flex-col gap-2")
                    .children(
                      h.span.class("text-xs font-medium text-ink-3").children("Effect"),
                      h.div
                        .class("grid grid-cols-3 gap-1.5")
                        .attr("role", "group")
                        .attr("aria-label", "Effect")
                        .children(
                          toolButton("blur", "Blur"),
                          toolButton("solid", "Solid fill"),
                          toolButton("pixelate", "Pixelate"),
                        ),
                    )
                : null,
              h.div
                .class("grid grid-cols-2 gap-3")
                .children(
                  slider("x", "Left", model.draft.x, "workspace-draft-left"),
                  slider("y", "Top", model.draft.y, "workspace-draft-top"),
                  slider("width", "Width", model.draft.width, "workspace-draft-width"),
                  slider("height", "Height", model.draft.height, "workspace-draft-height"),
                ),
              model.tool === "blur"
                ? h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                    h.span
                      .class("flex items-baseline justify-between gap-3")
                      .children(
                        h.span.children("Blur radius"),
                        h.span
                          .class("font-mono text-[11px] text-ink-2")
                          .children(`${model.blurRadius} px`),
                      ),
                    h.input
                      .class("w-full accent-[var(--accent)]")
                      .attr("type", "range")
                      .attr("min", "1")
                      .attr("max", "80")
                      .attr("step", "1")
                      .attr("data-testid", "workspace-blur-radius")
                      .value(String(model.blurRadius))
                      .on("input", ({ value: next }) =>
                        Message.NumberChanged({
                          field: "blurRadius",
                          value: Number(next),
                        }),
                      ),
                  )
                : null,
              model.tool === "pixelate"
                ? h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                    h.span
                      .class("flex items-baseline justify-between gap-3")
                      .children(
                        h.span.children("Pixel block"),
                        h.span
                          .class("font-mono text-[11px] text-ink-2")
                          .children(`${model.blockSize} px`),
                      ),
                    h.input
                      .class("w-full accent-[var(--accent)]")
                      .attr("type", "range")
                      .attr("min", "2")
                      .attr("max", "96")
                      .attr("step", "2")
                      .attr("data-testid", "workspace-block-size")
                      .value(String(model.blockSize))
                      .on("input", ({ value: next }) =>
                        Message.NumberChanged({ field: "blockSize", value: Number(next) }),
                      ),
                  )
                : null,
              model.tool === "solid"
                ? h.label
                    .class("flex items-center justify-between gap-3 text-xs font-medium text-ink-3")
                    .children(
                      h.span.children("Fill colour"),
                      h.input
                        .class(
                          "h-9 w-16 rounded-[var(--radius-field)] border border-hairline bg-card p-1",
                        )
                        .attr("type", "color")
                        .attr("data-testid", "workspace-solid-color")
                        .value(model.solidColor)
                        .on("input", ({ value: next }) => Message.ColorChanged({ value: next })),
                    )
                : null,
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("File name"),
                h.input
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("type", "text")
                  .attr("data-testid", "workspace-output-name")
                  .value(model.outputName)
                  .on("input", ({ value: next }) => Message.NameChanged({ value: next })),
              ),
              h.div
                .class("flex flex-col gap-2 border-t border-hairline pt-4")
                .children(
                  h.span.class("text-xs font-medium text-ink-3").children("Regions"),
                  h.ol.class("m-0 flex list-none flex-col gap-2 p-0").children(...regionRows),
                ),
            ),
        ),
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            "The export replaces the selected pixels in a new PNG. A solid fill is the strongest choice; blur and pixelation are visual treatments, not encryption. The original image is never changed.",
          ),
      )
  },
})
