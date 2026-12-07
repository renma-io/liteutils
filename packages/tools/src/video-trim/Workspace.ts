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
import { clamp, timecode } from "../_shared/media.ts"
import { loadVideo } from "../_shared/video.ts"
import { effectiveEnd, trimVideoFile } from "./trim.ts"

const DEFAULT_QUALITY = "medium"
const QUALITIES = ["high", "medium", "low"] as const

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
  start: Schema.Finite,
  end: Schema.Finite,
  quality: Schema.String,
  fps: Schema.Finite,
  duration: Schema.Finite,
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
  VideoLoaded: { width: Schema.Finite, height: Schema.Finite, duration: Schema.Finite },
  LoadFailed: { message: Schema.String },
  RangeChanged: { field: Schema.Literals(["start", "end"]), value: Schema.Finite },
  QualityChanged: { quality: Schema.String },
  FpsChanged: { value: Schema.Finite },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Trimmed: { result: Schema.Unknown },
  TrimFailed: { message: Schema.String },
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

const LoadVideo = Command.make(
  "VideoTrimLoad",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    Effect.tryPromise({
      try: async () => {
        const loaded = await loadVideo(file)
        try {
          return {
            width: loaded.width,
            height: loaded.height,
            duration: loaded.duration,
          }
        } finally {
          loaded.close()
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The video could not be read.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ width, height, duration }) =>
          Message.VideoLoaded({ width, height, duration }),
      }),
    ),
)

const TrimVideo = Command.make(
  "VideoTrimExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        start: Schema.Finite,
        end: Schema.Finite,
        quality: Schema.String,
        fps: Schema.Finite,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => trimVideoFile(file, values, () => undefined, new AbortController().signal),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The clip could not be trimmed.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.TrimFailed({ message: failure.message }),
        onSuccess: (result) => Message.Trimmed({ result }),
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

const qualities = (value: string): (typeof QUALITIES)[number] =>
  QUALITIES.find((quality) => quality === value) ?? DEFAULT_QUALITY

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.duration <= 0
  return [
    {
      id: "export",
      label: model.exporting ? "Trimming…" : "Export",
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add a video first" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading video", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Trimming video", tone: "busy" }
  if (model.duration <= 0) return { text: "Add a video to trim", tone: "idle" }
  const end = effectiveEnd(model.duration, model.end)
  return {
    text: `${timecode(model.start)} – ${timecode(end)} · ${(end - model.start).toFixed(1)} s`,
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
  name: "VideoTrim",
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
      start: Math.max(0, initialNumber($.props.values, "start", 0)),
      end: Math.max(0, initialNumber($.props.values, "end", 0)),
      quality: qualities(initialString($.props.values, "quality", DEFAULT_QUALITY)),
      fps: initialNumber($.props.values, "fps", 30),
      duration: 0,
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
      : $.set(model).run(LoadVideo.make({ file }))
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
      case "VideoLoaded": {
        const next = {
          ...$.model,
          width: message.width,
          height: message.height,
          duration: message.duration,
          loading: false,
          error: null,
        }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "LoadFailed": {
        const next = { ...$.model, loading: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      case "RangeChanged": {
        const limit = $.model.duration > 0 ? $.model.duration : Number.POSITIVE_INFINITY
        const value = clamp(message.value, 0, limit)
        const next =
          message.field === "start" ? { ...$.model, start: value } : { ...$.model, end: value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "QualityChanged": {
        if (!QUALITIES.some((quality) => quality === message.quality)) return $.model
        return $.set({ ...$.model, quality: message.quality })
      }
      case "FpsChanged": {
        if (!Number.isFinite(message.value)) return $.model
        return $.set({ ...$.model, fps: clamp(Math.round(message.value), 1, 60) })
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        if (base.loading || base.duration <= 0) return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged video is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.start >= effectiveEnd(base.duration, base.end)) {
          const next = { ...base, error: "The start must be before the end." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            TrimVideo.make({
              file,
              values: {
                start: exporting.start,
                end: exporting.end,
                quality: exporting.quality,
                fps: exporting.fps,
              },
            }),
          ),
          exporting,
          "Trimming video",
          "busy",
        )
      }
      case "Trimmed": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "trimmed clip"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: `Trimmed to ${name}`, tone: "done" }),
        )
      }
      case "TrimFailed": {
        const next = { ...$.model, exporting: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const file = h.props.staged[0]
    const end = effectiveEnd(model.duration, model.end)
    const selectedLeft = model.duration > 0 ? (model.start / model.duration) * 100 : 0
    const selectedWidth =
      model.duration > 0 ? (Math.max(0, end - model.start) / model.duration) * 100 : 0
    const disabled = model.loading || model.exporting
    const max = model.duration > 0 ? model.duration : undefined

    const numberField = (
      label: string,
      value: number,
      testId: string,
      onChange: (next: number) => Message,
      maxValue?: number,
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "0")
          .attr("step", "0.1")
          .attr("max", maxValue === undefined ? undefined : String(maxValue))
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed) ? onChange(parsed) : undefined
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

    const preview =
      model.previewUrl === null
        ? h.p
            .class(
              "m-0 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-4 py-10 text-center text-sm text-ink-3",
            )
            .children("The video preview could not be opened.")
        : h.video
            .class(
              "block max-h-[420px] w-full rounded-[var(--radius-card)] border border-hairline bg-black",
            )
            .attr("controls", "")
            .attr("preload", "metadata")
            .attr("src", model.previewUrl)
            .attr("data-testid", "workspace-video-preview")
            .attr("aria-label", file === undefined ? "Staged video" : `Preview of ${file.name}`)

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-video-trim")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(file?.name ?? "Trim video"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                model.duration > 0
                  ? `${model.width} × ${model.height} · ${model.duration.toFixed(1)} s source`
                  : "Choose a start and end, then export the section",
              ),
          ),
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]").children(
          h.div.class("flex flex-col gap-3").children(
            preview,
            h.div
              .class("relative h-2 rounded-full bg-surface-2")
              .attr("aria-hidden", "true")
              .children(
                h.div
                  .class("absolute inset-y-0 rounded-full bg-accent")
                  .style({ left: `${selectedLeft}%`, width: `${selectedWidth}%` }),
              ),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                model.duration > 0
                  ? `Selected ${timecode(model.start)} → ${timecode(end)} · ${Math.max(0, end - model.start).toFixed(1)} s`
                  : "The selected section appears here once the video is read.",
              ),
          ),
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              numberField("Start", model.start, "workspace-start", (value) =>
                Message.RangeChanged({ field: "start", value }),
              ),
              numberField(
                "End",
                model.end,
                "workspace-end",
                (value) => Message.RangeChanged({ field: "end", value }),
                max,
              ),
              h.p
                .class("m-0 -mt-2 text-xs text-ink-3")
                .children("End 0 keeps the rest of the clip."),
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Quality"),
                h.select
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("data-testid", "workspace-quality")
                  .value(model.quality)
                  .on("change", ({ value }) => Message.QualityChanged({ quality: value }))
                  .children(
                    ...QUALITIES.map((quality) =>
                      h.option
                        .key(quality)
                        .attr("value", quality)
                        .selected(quality === model.quality)
                        .children(
                          quality === "high" ? "High" : quality === "medium" ? "Medium" : "Low",
                        ),
                    ),
                  ),
              ),
              numberField("Frame rate", model.fps, "workspace-fps", (value) =>
                Message.FpsChanged({ value }),
              ),
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children(
                  disabled
                    ? "The clip is being read or encoded in this tab."
                    : "Encoding replays the section in real time; keep the original if you need a pristine copy.",
                ),
            ),
        ),
      )
  },
})
