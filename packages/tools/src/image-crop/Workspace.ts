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
import { cropFrame, cropGeometry, cropImageFile } from "./crop.ts"
import { CROP_RATIOS } from "./meta.ts"

const DEFAULT_RATIO = "1:1"
const DEFAULT_OFFSET = 50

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
  mode: Schema.Literals(["crop", "edit"]),
  ratio: Schema.String,
  offsetX: Schema.Finite,
  offsetY: Schema.Finite,
  rotate: Schema.Finite,
  brightness: Schema.Finite,
  contrast: Schema.Finite,
  saturation: Schema.Finite,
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
  RatioChanged: { ratio: Schema.String },
  OffsetChanged: { axis: Schema.Literals(["x", "y"]), value: Schema.Finite },
  EditChanged: {
    field: Schema.Literals(["rotate", "brightness", "contrast", "saturation"]),
    value: Schema.Finite,
  },
  CenterCrop: {},
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Cropped: { result: Schema.Unknown },
  CropFailed: { message: Schema.String },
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
  "ImageCropLoad",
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

const CropImage = Command.make(
  "ImageCropExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        mode: Schema.Literals(["crop", "edit"]),
        ratio: Schema.String,
        offsetX: Schema.Finite,
        offsetY: Schema.Finite,
        rotate: Schema.Finite,
        brightness: Schema.Finite,
        contrast: Schema.Finite,
        saturation: Schema.Finite,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => cropImageFile(file, values),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The image could not be cropped.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.CropFailed({ message: failure.message }),
        onSuccess: (result) => Message.Cropped({ result }),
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

const isKnownRatio = (ratio: string): boolean => CROP_RATIOS.some(([value]) => value === ratio)

const initialMode = (values: Props["values"]): "crop" | "edit" =>
  values["mode"] === "edit" ? "edit" : "crop"

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const initialRatio = model.mode === "edit" ? "original" : DEFAULT_RATIO
  const centered =
    model.ratio === initialRatio &&
    model.offsetX === DEFAULT_OFFSET &&
    model.offsetY === DEFAULT_OFFSET &&
    model.rotate === 0 &&
    model.brightness === 0 &&
    model.contrast === 0 &&
    model.saturation === 0
  const unavailable = model.loading || model.width < 1 || model.height < 1
  return [
    {
      id: "reset",
      label: model.mode === "edit" ? "Reset edits" : "Reset crop",
      ...(centered
        ? { disabledReason: "The crop already uses the defaults" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
    {
      id: "export",
      label: model.exporting ? "Exporting…" : "Export",
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add an image first" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading image", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Exporting image", tone: "busy" }
  if (model.width < 1 || model.height < 1) return { text: "Add an image to crop", tone: "idle" }
  const geometry = cropGeometry(model.width, model.height, model)
  return {
    text:
      model.mode === "edit"
        ? `${model.width} × ${model.height} · ${geometry.width} × ${geometry.height} · ${model.rotate}°`
        : `${model.width} × ${model.height} · ${geometry.width} × ${geometry.height} crop`,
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

const previewStyle = (model: Model): Record<string, string> => {
  if (model.width < 1 || model.height < 1) {
    return { left: "0", top: "0", width: "100%", height: "100%" }
  }
  return cropFrame(model.width, model.height, model)
}

export default Html.component({
  name: "ImageCrop",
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
    const mode = initialMode($.props.values)
    const initialRatio = mode === "edit" ? "original" : DEFAULT_RATIO
    const ratioValue = initialString($.props.values, "ratio", initialRatio)
    const model: Model = {
      mode,
      ratio: isKnownRatio(ratioValue) ? ratioValue : initialRatio,
      offsetX: initialNumber($.props.values, "offsetX", DEFAULT_OFFSET),
      offsetY: initialNumber($.props.values, "offsetY", DEFAULT_OFFSET),
      rotate: initialNumber($.props.values, "rotate", 0),
      brightness: initialNumber($.props.values, "brightness", 0),
      contrast: initialNumber($.props.values, "contrast", 0),
      saturation: initialNumber($.props.values, "saturation", 0),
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
        return withState(
          $.set(next),
          next,
          `${message.width} × ${message.height} · ${next.ratio} crop`,
          "idle",
        )
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "RatioChanged": {
        if (!isKnownRatio(message.ratio)) return $.model
        const next = { ...$.model, ratio: message.ratio }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "OffsetChanged": {
        const next =
          message.axis === "x"
            ? { ...$.model, offsetX: message.value }
            : { ...$.model, offsetY: message.value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "EditChanged": {
        const value =
          message.field === "rotate"
            ? Math.min(180, Math.max(-180, message.value))
            : Math.min(100, Math.max(-100, message.value))
        const next = { ...$.model, [message.field]: value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "CenterCrop": {
        const next = { ...$.model, offsetX: DEFAULT_OFFSET, offsetY: DEFAULT_OFFSET }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "reset") {
          const next = {
            ...base,
            ratio: base.mode === "edit" ? "original" : DEFAULT_RATIO,
            offsetX: DEFAULT_OFFSET,
            offsetY: DEFAULT_OFFSET,
            rotate: 0,
            brightness: 0,
            contrast: 0,
            saturation: 0,
          }
          return withState($.set(next), next, statusFor(next).text, "idle")
        }
        if (message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged image is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.width < 1 || base.height < 1) {
          const next = { ...base, error: "The image is still being read." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            CropImage.make({
              file,
              values: {
                mode: exporting.mode,
                ratio: exporting.ratio,
                offsetX: exporting.offsetX,
                offsetY: exporting.offsetY,
                rotate: exporting.rotate,
                brightness: exporting.brightness,
                contrast: exporting.contrast,
                saturation: exporting.saturation,
              },
            }),
          ),
          exporting,
          "Exporting image",
          "busy",
        )
      }
      case "Cropped": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "cropped image"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        const geometry = cropGeometry(next.width, next.height, next)
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({
            text:
              next.mode === "edit"
                ? `Exported ${geometry.width} × ${geometry.height} · ${next.rotate}° to ${name}`
                : `Exported ${geometry.width} × ${geometry.height} to ${name}`,
            tone: "done",
          }),
        )
      }
      case "CropFailed": {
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
    const frame = previewStyle(model)
    const disabled = model.loading || model.exporting

    const slider = (axis: "x" | "y", label: string, value: number, testId: string) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span
          .class("flex items-baseline justify-between gap-3")
          .children(
            h.span.children(label),
            h.span.class("font-mono text-[11px] text-ink-2").children(`${Math.round(value)}%`),
          ),
        h.input
          .class("w-full accent-[var(--accent)]")
          .attr("type", "range")
          .attr("min", "0")
          .attr("max", "100")
          .attr("step", "1")
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: next }) => Message.OffsetChanged({ axis, value: Number(next) })),
      )

    const editSlider = (
      field: "brightness" | "contrast" | "saturation",
      label: string,
      value: number,
      testId: string,
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span
          .class("flex items-baseline justify-between gap-3")
          .children(
            h.span.children(label),
            h.span.class("font-mono text-[11px] text-ink-2").children(`${Math.round(value)}%`),
          ),
        h.input
          .class("w-full accent-[var(--accent)]")
          .attr("type", "range")
          .attr("min", "-100")
          .attr("max", "100")
          .attr("step", "1")
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: next }) => Message.EditChanged({ field, value: Number(next) })),
      )

    const rotationField = h.label
      .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span.children("Rotation"),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "-180")
          .attr("max", "180")
          .attr("step", "1")
          .attr("data-testid", "workspace-rotate")
          .value(String(model.rotate))
          .on("input", ({ value: next }) => {
            const parsed = Number(next)
            return Number.isFinite(parsed)
              ? Message.EditChanged({ field: "rotate", value: parsed })
              : undefined
          }),
      )

    const ratioButton = ([value, label]: (typeof CROP_RATIOS)[number]) => {
      const selected = model.ratio === value
      return h.button
        .key(value)
        .class(
          "h-8 rounded-[var(--radius-field)] border px-2 text-xs font-medium",
          selected
            ? "border-accent bg-accent-soft text-ink"
            : "border-hairline bg-card text-ink-3 hover:bg-surface",
        )
        .attr("type", "button")
        .attr("aria-pressed", selected ? "true" : "false")
        .attr("data-testid", `workspace-ratio-${value.replace(":", "x")}`)
        .attr("disabled", disabled ? "" : undefined)
        .on("click", Message.RatioChanged({ ratio: value }))
        .children(label)
    }

    const heading = h.div.class("flex min-w-0 flex-wrap items-end justify-between gap-3").children(
      h.div
        .class("flex min-w-0 flex-col gap-0.5")
        .children(
          h.h2
            .class("m-0 truncate text-base font-semibold text-ink")
            .children(file?.name ?? "Image cropper"),
          h.p
            .class("m-0 text-xs text-ink-3")
            .children(
              ready
                ? `${model.width} × ${model.height} · crop ${cropGeometry(model.width, model.height, model).width} × ${cropGeometry(model.width, model.height, model).height}`
                : model.mode === "edit"
                  ? "Choose a ratio, rotate, then adjust the look"
                  : "Choose a ratio, then move the crop",
            ),
        ),
      h.div.class("flex flex-wrap items-end gap-2").children(
        h.button
          .class(
            "inline-flex h-9 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50",
          )
          .attr("type", "button")
          .attr("data-testid", "workspace-center-crop")
          .attr("disabled", disabled ? "" : undefined)
          .on("click", Message.CenterCrop())
          .children("Center crop"),
      ),
    )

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
            .attr("data-testid", "workspace-image-preview")
            .children(
              h.img
                .class("block h-auto w-full")
                .attr("src", model.previewUrl)
                .attr("alt", file === undefined ? "Staged image" : `Preview of ${file.name}`),
              h.div
                .class("pointer-events-none absolute border-2 border-white")
                .style({
                  left: frame.left,
                  top: frame.top,
                  width: frame.width,
                  height: frame.height,
                  boxShadow: "0 0 0 9999px rgba(33, 29, 23, 0.45)",
                })
                .attr("data-testid", "workspace-crop-box"),
            )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-image-crop")
      .children(
        heading,
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]").children(
          preview,
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              h.div.class("flex flex-col gap-2").children(
                h.span.class("text-xs font-medium text-ink-3").children("Aspect ratio"),
                h.div
                  .class("grid grid-cols-4 gap-1.5")
                  .attr("role", "group")
                  .attr("aria-label", "Aspect ratio")
                  .children(...CROP_RATIOS.map(ratioButton)),
              ),
              slider("x", "Horizontal offset", model.offsetX, "workspace-offset-x"),
              slider("y", "Vertical offset", model.offsetY, "workspace-offset-y"),
              model.mode === "edit"
                ? h.div
                    .class("flex flex-col gap-4 border-t border-hairline pt-4")
                    .children(
                      rotationField,
                      editSlider(
                        "brightness",
                        "Brightness",
                        model.brightness,
                        "workspace-brightness",
                      ),
                      editSlider("contrast", "Contrast", model.contrast, "workspace-contrast"),
                      editSlider(
                        "saturation",
                        "Saturation",
                        model.saturation,
                        "workspace-saturation",
                      ),
                    )
                : null,
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children(
                  ready
                    ? "The crop box keeps the largest rectangle of this ratio; the offsets choose which part."
                    : "The image is read in this tab; the original is never changed.",
                ),
            ),
        ),
        h.p
          .class("m-0 text-xs leading-relaxed text-ink-3")
          .children(
            "The editor keeps the image in this tab. Export writes a new file; the original stays untouched.",
          ),
      )
  },
})
