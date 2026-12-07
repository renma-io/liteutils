import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  B,
  fmt,
  type Result,
  type WorkspaceAction,
  type WorkspaceComponentProps,
  type WorkspaceStatusTone,
} from "@liteutils/toolkit"
import { recordVoice, voiceReceipt } from "./record.ts"

const DEFAULT_DURATION = 5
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
  duration: Schema.Finite,
  quality: Schema.String,
  recording: Schema.Boolean,
  seconds: Schema.Finite,
  previewUrl: Schema.NullOr(Schema.String),
  outputName: Schema.NullOr(Schema.String),
  outputSize: Schema.Finite,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  RecordRequested: {},
  DurationChanged: { value: Schema.Finite },
  QualityChanged: { quality: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Recorded: { result: Schema.Unknown, seconds: Schema.Finite, quality: Schema.String },
  RecordFailed: { message: Schema.String },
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

const RecordVoice = Command.make(
  "VoiceRecorderRecord",
  { args: { duration: Schema.Finite, quality: Schema.String } },
  ({ duration, quality }) =>
    Effect.tryPromise({
      try: async () => {
        const recording = await recordVoice(duration, quality)
        const text = voiceReceipt(recording, quality)
        const result: Result = {
          blocks: [
            B.file(recording.file.name, recording.mime, recording.file),
            B.stats([
              ["Length", `${recording.seconds.toFixed(1)} s`],
              ["Format", recording.extension.toUpperCase()],
              ["Quality", quality],
              ["Output", `${recording.file.name} · ${fmt.bytes(recording.file.size)}`],
            ]),
            B.text(text),
          ],
          primaryText: text,
        }
        return { result, seconds: recording.seconds, quality }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The recording could not be saved.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.RecordFailed({ message: failure.message }),
        onSuccess: ({ result, seconds, quality: used }) =>
          Message.Recorded({ result, seconds, quality: used }),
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

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => [
  {
    id: "record",
    label: model.recording ? "Recording…" : model.outputName === null ? "Record" : "Record again",
    primary: true,
    ...(model.recording ? { disabledReason: "Recording is already in progress" } : {}),
  },
]

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.recording) return { text: `Recording ${model.duration} s`, tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.outputName !== null) {
    return { text: `Recorded ${model.seconds.toFixed(1)} s · ${model.outputName}`, tone: "done" }
  }
  return { text: "Ready to record", tone: "idle" }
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
  name: "VoiceRecorder",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const model: Model = {
      duration: Math.round(initialNumber($.props.values, "duration", DEFAULT_DURATION)),
      quality: qualities(initialString($.props.values, "quality", DEFAULT_QUALITY)),
      recording: false,
      seconds: 0,
      previewUrl: null,
      outputName: null,
      outputSize: 0,
      error: null,
      lastInvoke: 0,
    }
    return $.set(model).emit(
      Events.ActionsChanged({ actions: [...actionsFor(model)] }),
      Events.StatusChanged({ text: "Ready to record", tone: "idle" }),
    )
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
      case "RecordRequested": {
        if ($.model.recording) return $.model
        const recording = { ...$.model, recording: true, error: null }
        return withState(
          $.set(recording).run(
            RecordVoice.make({ duration: recording.duration, quality: recording.quality }),
          ),
          recording,
          `Recording ${recording.duration} s`,
          "busy",
        )
      }
      case "DurationChanged": {
        const duration = Math.round(message.value)
        if (!Number.isFinite(duration) || duration < 1 || duration > 100) return $.model
        return $.set({ ...$.model, duration })
      }
      case "QualityChanged": {
        if (!QUALITIES.some((quality) => quality === message.quality)) return $.model
        return $.set({ ...$.model, quality: message.quality })
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "record") return $.set(base)
        if (base.recording) return $.set(base)
        const recording = { ...base, recording: true, error: null }
        return withState(
          $.set(recording).run(
            RecordVoice.make({ duration: recording.duration, quality: recording.quality }),
          ),
          recording,
          `Recording ${recording.duration} s`,
          "busy",
        )
      }
      case "Recorded": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const data = file?.kind === "file" ? file.data : undefined
        const previewUrl =
          data !== undefined &&
          typeof URL !== "undefined" &&
          typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(data)
            : null
        const next = {
          ...$.model,
          recording: false,
          seconds: message.seconds,
          previewUrl,
          outputName: file?.kind === "file" ? file.name : null,
          outputSize: data?.size ?? 0,
          error: null,
        }
        return $.set(next).emit(
          Events.OutputsReady({ blocks: [...result.blocks] }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({
            text: `Recorded ${message.seconds.toFixed(1)} s · ${next.outputName ?? "memo"}`,
            tone: "done",
          }),
        )
      }
      case "RecordFailed": {
        const next = { ...$.model, recording: false, error: message.message }
        return withState($.set(next), next, message.message, "error")
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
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

    const recordingPanel = model.recording
      ? h.div
          .class(
            "flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-hairline bg-card px-6 py-10 text-center shadow-card",
          )
          .attr("data-testid", "workspace-recording")
          .attr("role", "status")
          .children(
            h.span.class("size-4 animate-pulse rounded-full bg-bad").attr("aria-hidden", "true"),
            h.p.class("m-0 text-lg font-semibold text-ink").children("Recording…"),
            h.p
              .class("m-0 text-sm text-ink-3")
              .children(`${model.duration} second take · speak into the microphone`),
          )
      : null

    const playback =
      model.previewUrl === null
        ? null
        : h.div
            .class(
              "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
            )
            .attr("data-testid", "workspace-recording-preview")
            .children(
              h.p
                .class("m-0 text-sm font-medium text-ink")
                .children(`${model.outputName ?? "memo"} · ${fmt.bytes(model.outputSize)}`),
              h.audio
                .class("w-full")
                .attr("controls", "")
                .attr("src", model.previewUrl)
                .attr("aria-label", "Recorded audio"),
            )

    const errorOrRecording = error ?? recordingPanel

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-voice-recorder")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2.class("m-0 text-base font-semibold text-ink").children("Voice recorder"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children("The microphone runs only while you record; nothing is uploaded."),
          ),
        errorOrRecording,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]").children(
          h.div
            .class(
              "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 py-10 text-center",
            )
            .children(
              h.span
                .class(
                  "grid size-12 place-items-center rounded-full border border-hairline bg-card text-2xl",
                )
                .attr("aria-hidden", "true")
                .children("●"),
              h.p
                .class("m-0 text-sm text-ink-2")
                .children(
                  model.outputName === null
                    ? "Press Record and allow the microphone when asked."
                    : "Record again, or play the take above and download it.",
                ),
              h.button
                .class(
                  "inline-flex h-10 items-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
                )
                .attr("type", "button")
                .attr("data-testid", "workspace-record")
                .attr("disabled", model.recording ? "" : undefined)
                .on("click", Message.RecordRequested())
                .children(model.outputName === null ? "Record" : "Record again"),
            ),
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
                h.span.children("Recording length"),
                h.input
                  .class(
                    "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                  )
                  .attr("type", "number")
                  .attr("min", "1")
                  .attr("max", "100")
                  .attr("step", "1")
                  .attr("data-testid", "workspace-duration")
                  .value(String(model.duration))
                  .on("input", ({ value }) => {
                    const parsed = Number(value)
                    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
                      return Message.DurationChanged({ value: parsed })
                    }
                    return undefined
                  }),
              ),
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
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children("A take is held in memory until you download it or leave the page."),
            ),
        ),
        playback,
      )
  },
})
