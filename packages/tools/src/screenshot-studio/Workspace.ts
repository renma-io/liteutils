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
import { FRAME_KINDS, frameLabel, frameImageFile, frameMetrics, type FrameKind } from "./frame.ts"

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
  padding: Schema.Finite,
  background: Schema.String,
  caption: Schema.String,
  shadow: Schema.Boolean,
  radius: Schema.Finite,
  frame: Schema.Literals(["none", "browser", "laptop", "phone", "macos", "windows"]),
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
  PaddingChanged: { value: Schema.Finite },
  BackgroundChanged: { value: Schema.String },
  CaptionChanged: { value: Schema.String },
  ShadowChanged: { value: Schema.Boolean },
  RadiusChanged: { value: Schema.Finite },
  FrameChanged: {
    value: Schema.Literals(["none", "browser", "laptop", "phone", "macos", "windows"]),
  },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Framed: { result: Schema.Unknown },
  FrameFailed: { message: Schema.String },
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
  "ScreenshotStudioLoad",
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

const FrameImage = Command.make(
  "ScreenshotStudioExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        padding: Schema.Finite,
        background: Schema.String,
        caption: Schema.String,
        shadow: Schema.Boolean,
        radius: Schema.Finite,
        frame: Schema.Literals(["none", "browser", "laptop", "phone", "macos", "windows"]),
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => frameImageFile(file, values),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The screenshot could not be framed.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.FrameFailed({ message: failure.message }),
        onSuccess: (result) => Message.Framed({ result }),
      }),
    ),
)

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" ? value : fallback
}

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialBoolean = (values: Props["values"], key: string, fallback: boolean): boolean => {
  const value = values[key]
  return typeof value === "boolean" ? value : fallback
}

const initialFrame = (values: Props["values"]): FrameKind => {
  const value = values["frame"]
  return typeof value === "string" && (FRAME_KINDS as ReadonlyArray<string>).includes(value)
    ? (value as FrameKind)
    : "none"
}

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.width < 1 || model.height < 1
  return [
    {
      id: "export",
      label: model.exporting ? "Framing…" : "Export",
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
  if (model.exporting) return { text: "Framing screenshot", tone: "busy" }
  if (model.width < 1 || model.height < 1)
    return { text: "Add a screenshot to frame", tone: "idle" }
  const metrics = frameMetrics(model.width, model.height, model)
  return {
    text: `${model.width} × ${model.height} → ${metrics.width} × ${metrics.height}`,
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

export default Html.component({
  name: "ScreenshotStudio",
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
    const model: Model = {
      padding: initialNumber($.props.values, "padding", 24),
      background: initialString($.props.values, "background", "#F4F0E8"),
      caption: initialString($.props.values, "caption", "Made with Liteutils"),
      shadow: initialBoolean($.props.values, "shadow", true),
      radius: initialNumber($.props.values, "radius", 12),
      frame: initialFrame($.props.values),
      width: 0,
      height: 0,
      previewUrl,
      loading: file !== undefined,
      exporting: false,
      error: null,
      lastInvoke: 0,
    }
    return file === undefined
      ? $.set(model).emit(
          Events.ActionsChanged({ actions: [...actionsFor(model)] }),
          Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
        )
      : $.set(model).run(LoadImage.make({ file }))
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
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "PaddingChanged":
        return $.set({ ...$.model, padding: message.value })
      case "BackgroundChanged":
        return $.set({ ...$.model, background: message.value })
      case "CaptionChanged":
        return $.set({ ...$.model, caption: message.value })
      case "ShadowChanged":
        return $.set({ ...$.model, shadow: message.value })
      case "RadiusChanged":
        return $.set({ ...$.model, radius: message.value })
      case "FrameChanged":
        return $.set({
          ...$.model,
          frame: (FRAME_KINDS as ReadonlyArray<string>).includes(message.value)
            ? (message.value as FrameKind)
            : "none",
        })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged image is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.width < 1 || base.height < 1) return $.set(base)
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            FrameImage.make({
              file,
              values: {
                padding: exporting.padding,
                background: exporting.background,
                caption: exporting.caption,
                shadow: exporting.shadow,
                radius: exporting.radius,
                frame: exporting.frame,
              },
            }),
          ),
          exporting,
          "Framing screenshot",
          "busy",
        )
      }
      case "Framed": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "framed image"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: `Framed to ${name}`, tone: "done" }),
        )
      }
      case "FrameFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const ready = model.width > 0 && model.height > 0
    const metrics = ready ? frameMetrics(model.width, model.height, model) : null
    const disabled = model.loading || model.exporting

    const numberField = (label: string, value: number, testId: string, min: number, max: number) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", String(min))
          .attr("max", String(max))
          .attr("step", "1")
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            if (!Number.isFinite(parsed)) return undefined
            const next = Math.min(max, Math.max(min, Math.round(parsed)))
            return testId === "workspace-padding"
              ? Message.PaddingChanged({ value: next })
              : Message.RadiusChanged({ value: next })
          }),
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

    const previewImage = h.img
      .class("block h-auto w-full")
      .style({
        borderRadius: `${Math.min(64, model.frame === "none" ? model.radius : 6)}px`,
        boxShadow:
          model.shadow && model.frame === "none" ? "0 18px 40px rgba(33, 29, 23, 0.28)" : undefined,
      })
      .attr("src", model.previewUrl ?? "")
      .attr("alt", file === undefined ? "Staged screenshot" : `Preview of ${file.name}`)

    const dots = ["#E06C5A", "#E2B34C", "#6FB27F"].map((color) =>
      h.span.key(color).class("h-2 w-2 rounded-full").style({ background: color }),
    )

    const framedImage = (() => {
      if (model.frame === "phone") {
        return h.div
          .class("mx-auto max-w-[420px] overflow-hidden rounded-[28px] bg-[#1E1C19] p-3")
          .style({ boxShadow: model.shadow ? "0 18px 40px rgba(33, 29, 23, 0.28)" : undefined })
          .children(
            h.div
              .class("mb-2 flex justify-center")
              .children(h.div.class("h-1.5 w-16 rounded-full bg-[#3A3732]")),
            h.div.class("overflow-hidden rounded-[18px]").children(previewImage),
            h.div
              .class("mt-2 flex justify-center")
              .children(h.div.class("h-1 w-14 rounded-full bg-[#5A554D]")),
          )
      }
      if (model.frame === "laptop") {
        return h.div
          .class("mx-auto overflow-hidden rounded-[14px] bg-[#2B2926] p-2")
          .style({ boxShadow: model.shadow ? "0 18px 40px rgba(33, 29, 23, 0.28)" : undefined })
          .children(
            h.div.class("overflow-hidden rounded-[8px]").children(previewImage),
            h.div.class("mt-2 h-2 rounded-full bg-[#C9C2B6]"),
            h.div.class("mx-auto mt-1 h-1 w-1/3 rounded-full bg-[#8D8578]"),
          )
      }
      if (model.frame === "none") return previewImage
      return h.div
        .class("overflow-hidden rounded-[10px] border border-black/10 bg-[#FBF8F2]")
        .style({ boxShadow: model.shadow ? "0 18px 40px rgba(33, 29, 23, 0.28)" : undefined })
        .children(
          h.div
            .class("flex h-8 items-center gap-1.5 border-b border-black/10 bg-[#EDE7DB] px-3")
            .children(
              ...dots,
              model.frame === "browser"
                ? h.div.class("ml-2 h-4 flex-1 rounded-full border border-black/10 bg-white")
                : h.span
                    .class("ml-2 text-[10px] font-medium text-[#5C554A]")
                    .children(model.frame === "windows" ? "Window" : ""),
            ),
          previewImage,
        )
    })()

    const preview =
      model.previewUrl === null
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children("The image preview could not be opened.")
        : h.div
            .class("overflow-hidden rounded-[var(--radius-card)] border border-hairline")
            .attr("data-testid", "workspace-frame-preview")
            .style({ background: model.background })
            .children(
              h.div
                .class("mx-auto max-w-[680px]")
                .style({ padding: `${Math.min(64, model.padding)}px` })
                .children(
                  framedImage,
                  model.caption.trim().length === 0
                    ? null
                    : h.p
                        .class("m-0 text-center font-semibold text-ink")
                        .style({
                          fontSize: `${Math.max(12, Math.round((metrics?.fontSize ?? 20) * 0.7))}px`,
                          marginTop: `${Math.min(40, model.padding + 8)}px`,
                        })
                        .children(model.caption.trim()),
                ),
            )

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-screenshot-studio")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(file?.name ?? "Screenshot studio"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                metrics === null
                  ? "Choose the paper, padding and caption"
                  : `${model.width} × ${model.height} → ${metrics.width} × ${metrics.height}`,
              ),
          ),
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]").children(
          preview,
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              numberField("Padding", model.padding, "workspace-padding", 0, 160),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Background"),
                h.input
                  .class("h-9 w-full rounded-[var(--radius-field)] border border-hairline bg-card")
                  .attr("type", "color")
                  .attr("data-testid", "workspace-background")
                  .value(model.background)
                  .on("input", ({ value }) => Message.BackgroundChanged({ value })),
              ),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Caption"),
                h.input
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("type", "text")
                  .attr("placeholder", "Optional caption")
                  .attr("data-testid", "workspace-caption")
                  .value(model.caption)
                  .on("input", ({ value }) => Message.CaptionChanged({ value })),
              ),
              h.label.class("flex items-center gap-2 text-xs font-medium text-ink-3").children(
                h.input
                  .attr("type", "checkbox")
                  .attr("data-testid", "workspace-shadow")
                  .checked(model.shadow)
                  .on("change", ({ checked }) => Message.ShadowChanged({ value: checked })),
                h.span.children("Drop shadow"),
              ),
              numberField("Corner radius", model.radius, "workspace-radius", 0, 64),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Frame"),
                h.select
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("data-testid", "workspace-frame")
                  .value(model.frame)
                  .on("change", ({ value }) =>
                    Message.FrameChanged({
                      value: (FRAME_KINDS as ReadonlyArray<string>).includes(value)
                        ? (value as FrameKind)
                        : "none",
                    }),
                  )
                  .children(
                    ...FRAME_KINDS.map((frame) =>
                      h.option
                        .key(frame)
                        .attr("value", frame)
                        .selected(frame === model.frame)
                        .children(frameLabel(frame)),
                    ),
                  ),
              ),
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children(
                  disabled
                    ? "The image is being read or framed in this tab."
                    : "The preview is approximate; Export writes the exact PNG.",
                ),
            ),
        ),
      )
  },
})
