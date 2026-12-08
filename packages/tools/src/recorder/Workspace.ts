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
import {
  attachPreview,
  capturePhoto,
  photoReceipt,
  startCamera,
  startRecording,
  stopActive,
  stopRecording,
  videoReceipt,
  type CapturedPhoto,
  type RecordedVideo,
  type RecorderMode,
} from "./capture.ts"

const DEFAULT_DURATION = 0
const DEFAULT_QUALITY = "medium"
const DEFAULT_PHOTO_FORMAT = "png"
const QUALITIES = ["high", "medium", "low"] as const
const PHOTO_FORMATS = ["png", "jpeg"] as const
const MODES = ["screen", "webcam", "photo"] as const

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
  mode: Schema.String,
  duration: Schema.Finite,
  audio: Schema.Boolean,
  quality: Schema.String,
  mirror: Schema.Boolean,
  photoFormat: Schema.String,
  streaming: Schema.Boolean,
  busy: Schema.Boolean,
  seconds: Schema.Finite,
  previewNonce: Schema.Finite,
  outputName: Schema.NullOr(Schema.String),
  outputUrl: Schema.NullOr(Schema.String),
  outputSize: Schema.Finite,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  StartRequested: {},
  StopRequested: {},
  CancelRequested: {},
  DurationChanged: { value: Schema.Finite },
  AudioChanged: { value: Schema.Boolean },
  QualityChanged: { value: Schema.String },
  MirrorChanged: { value: Schema.Boolean },
  PhotoFormatChanged: { value: Schema.String },
  Invoked: { action: Schema.String, nonce: Schema.Finite },
  Started: { mode: Schema.String, extension: Schema.String, hasAudio: Schema.Boolean },
  StartFailed: { message: Schema.String },
  Stopped: { result: Schema.Unknown, seconds: Schema.Finite },
  PhotoTaken: { result: Schema.Unknown, width: Schema.Finite, height: Schema.Finite },
  Failed: { message: Schema.String },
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

const StartCapture = Command.make(
  "RecorderStart",
  { args: { mode: Schema.String, audio: Schema.Boolean, quality: Schema.String } },
  ({ mode, audio, quality }) =>
    Effect.tryPromise({
      try: async () => {
        if (mode === "photo") {
          await startCamera({ audio })
          return { mode, extension: "" as const, hasAudio: audio }
        }
        const started = await startRecording(mode === "screen" ? "screen" : "webcam", {
          audio,
          quality,
        })
        return { mode, extension: started.extension, hasAudio: started.hasAudio }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The capture could not start.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.StartFailed({ message: failure.message }),
        onSuccess: ({ mode: startedMode, extension, hasAudio }) =>
          Message.Started({ mode: startedMode, extension, hasAudio }),
      }),
    ),
)

const StopCapture = Command.make("RecorderStop", {}, () =>
  Effect.tryPromise({
    try: () => stopRecording(),
    catch: (cause) => ({
      message:
        cause instanceof Error && cause.message.trim().length > 0
          ? cause.message
          : "The recording could not be saved.",
    }),
  }).pipe(
    Effect.match({
      onFailure: (failure) => Message.Failed({ message: failure.message }),
      onSuccess: (recording: RecordedVideo) =>
        Message.Stopped({ result: videoResult(recording), seconds: recording.seconds }),
    }),
  ),
)

const TakePhoto = Command.make(
  "RecorderPhoto",
  { args: { format: Schema.String, mirror: Schema.Boolean } },
  ({ format, mirror }) =>
    Effect.tryPromise({
      try: () => capturePhoto({ format, mirror }),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The photo could not be taken.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.Failed({ message: failure.message }),
        onSuccess: (photo: CapturedPhoto) =>
          Message.PhotoTaken({
            result: photoResult(photo),
            width: photo.width,
            height: photo.height,
          }),
      }),
    ),
)

function videoResult(recording: RecordedVideo): Result {
  const text = videoReceipt(recording, recording.mime.startsWith("video/mp4") ? "webcam" : "screen")
  return {
    blocks: [
      B.file(recording.file.name, recording.mime, recording.file),
      B.stats([
        ["Length", `${recording.seconds.toFixed(1)} s`],
        ["Format", recording.extension.toUpperCase()],
        ["Audio", recording.hasAudio ? "yes" : "no"],
        ["Output", `${recording.file.name} · ${fmt.bytes(recording.file.size)}`],
      ]),
      B.text(text),
    ],
    primaryText: text,
  }
}

function photoResult(photo: CapturedPhoto): Result {
  const text = photoReceipt(photo)
  return {
    blocks: [
      B.file(photo.file.name, photo.mime, photo.file),
      B.stats([
        ["Frame", `${photo.width} × ${photo.height} px`],
        ["Format", photo.extension.toUpperCase()],
        ["Output", `${photo.file.name} · ${fmt.bytes(photo.file.size)}`],
      ]),
      B.text(text),
    ],
    primaryText: text,
  }
}

const initialString = (values: Props["values"], key: string, fallback: string): string => {
  const value = values[key]
  return typeof value === "string" && value.length > 0 ? value : fallback
}

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const initialBoolean = (values: Props["values"], key: string, fallback: boolean): boolean => {
  const value = values[key]
  return typeof value === "boolean" ? value : fallback
}

const modeOf = (value: string): RecorderMode =>
  MODES.includes(value as RecorderMode) ? (value as RecorderMode) : "screen"

const qualityOf = (value: string): string =>
  QUALITIES.find((quality) => quality === value) ?? DEFAULT_QUALITY

const photoFormatOf = (value: string): string =>
  PHOTO_FORMATS.find((format) => format === value) ?? DEFAULT_PHOTO_FORMAT

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const mode = modeOf(model.mode)
  const startLabel =
    mode === "photo"
      ? model.outputName === null
        ? "Start camera"
        : "Take another"
      : model.outputName === null
        ? "Start recording"
        : "Record again"
  const stopLabel = mode === "photo" ? "Take photo" : "Stop recording"
  if (model.busy) {
    return [
      {
        id: model.streaming ? "stop" : "start",
        label: "Working…",
        primary: true,
        disabledReason: "The capture is finishing",
      },
    ]
  }
  return model.streaming
    ? [
        { id: "stop", label: stopLabel, primary: true },
        { id: "cancel", label: "Cancel" },
      ]
    : [{ id: "start", label: startLabel, primary: true }]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  const mode = modeOf(model.mode)
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.busy) {
    if (mode === "photo") {
      return {
        text: model.streaming ? "Taking photo…" : "Starting camera…",
        tone: "busy",
      }
    }
    return {
      text: model.streaming ? "Finishing recording…" : "Starting recording…",
      tone: "busy",
    }
  }
  if (model.streaming) {
    if (mode === "photo") return { text: "Camera on · frame the shot", tone: "busy" }
    return { text: `Recording · ${model.seconds.toFixed(0)} s`, tone: "busy" }
  }
  if (model.outputName !== null) {
    return {
      text: `Saved ${model.outputName} · ${fmt.bytes(model.outputSize)}`,
      tone: "done",
    }
  }
  return { text: "Ready to capture", tone: "idle" }
}

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
) => {
  const status = statusFor(model)
  return step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model)] }),
    Events.StatusChanged({ text: status.text, tone: status.tone }),
  )
}

const preview = (): HTMLVideoElement | null => {
  if (typeof document === "undefined") return null
  const element = document.getElementById("recorder-preview")
  return element instanceof HTMLVideoElement ? element : null
}

export default Html.component({
  name: "Recorder",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const model: Model = {
      mode: modeOf(initialString($.props.values, "mode", "screen")),
      duration: Math.round(initialNumber($.props.values, "duration", DEFAULT_DURATION)),
      audio: initialBoolean($.props.values, "audio", true),
      quality: qualityOf(initialString($.props.values, "quality", DEFAULT_QUALITY)),
      mirror: initialBoolean($.props.values, "mirror", false),
      photoFormat: photoFormatOf(
        initialString($.props.values, "photoFormat", DEFAULT_PHOTO_FORMAT),
      ),
      streaming: false,
      busy: false,
      seconds: 0,
      previewNonce: 0,
      outputName: null,
      outputUrl: null,
      outputSize: 0,
      error: null,
      lastInvoke: 0,
    }
    const status = statusFor(model)
    return $.set(model).emit(
      Events.ActionsChanged({ actions: [...actionsFor(model)] }),
      Events.StatusChanged({ text: status.text, tone: status.tone }),
    )
  },
  subscriptions: ({ model, props }) => {
    const subscriptions: Array<Subscription.Subscription<Message>> = []
    const invoke = props.invoke
    if (invoke !== null && invoke.nonce !== model.lastInvoke) {
      subscriptions.push(
        Subscription.make("invoke", invoke.nonce, () =>
          Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
        ),
      )
    }
    if (model.streaming) {
      subscriptions.push(
        Subscription.make("preview", model.previewNonce, () =>
          Stream.fromEffect(Effect.sync(() => attachPreview(preview))).pipe(Stream.drain),
        ),
      )
      if (modeOf(model.mode) !== "photo" && model.duration > 0) {
        subscriptions.push(
          Subscription.make("auto-stop", model.duration, () =>
            Stream.tick(`${model.duration} seconds`).pipe(Stream.as(Message.StopRequested())),
          ),
        )
      }
    }
    return subscriptions
  },
  update: ($, message) => {
    switch (message._tag) {
      case "StartRequested": {
        if ($.model.streaming) return $.model
        const next: Model = {
          ...$.model,
          streaming: true,
          busy: true,
          seconds: 0,
          error: null,
          outputName: null,
          outputUrl: null,
          outputSize: 0,
          previewNonce: $.model.previewNonce + 1,
        }
        return withState(
          $.set(next)
            .emit(Events.OutputsReady({ blocks: [] }))
            .run(
              StartCapture.make({
                mode: next.mode,
                audio: next.audio,
                quality: next.quality,
              }),
            ),
          next,
        )
      }
      case "StopRequested": {
        if (!$.model.streaming || $.model.busy) return $.model
        const busy: Model = { ...$.model, busy: true, error: null }
        if (modeOf($.model.mode) === "photo") {
          return withState(
            $.set(busy).run(TakePhoto.make({ format: busy.photoFormat, mirror: busy.mirror })),
            busy,
          )
        }
        return withState($.set(busy).run(StopCapture.make()), busy)
      }
      case "CancelRequested": {
        stopActive()
        const next: Model = {
          ...$.model,
          streaming: false,
          busy: false,
          seconds: 0,
          error: null,
          outputName: null,
          outputUrl: null,
          outputSize: 0,
          previewNonce: $.model.previewNonce + 1,
        }
        return withState($.set(next).emit(Events.OutputsReady({ blocks: [] })), next)
      }
      case "DurationChanged": {
        const duration = Math.round(message.value)
        if (!Number.isFinite(duration) || duration < 0 || duration > 300) return $.model
        return $.set({ ...$.model, duration })
      }
      case "AudioChanged":
        return $.set({ ...$.model, audio: message.value })
      case "QualityChanged":
        return $.set({ ...$.model, quality: qualityOf(message.value) })
      case "MirrorChanged":
        return $.set({ ...$.model, mirror: message.value })
      case "PhotoFormatChanged":
        return $.set({ ...$.model, photoFormat: photoFormatOf(message.value) })
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "start") {
          if (base.streaming) return $.set(base)
          const next: Model = {
            ...base,
            streaming: true,
            busy: true,
            seconds: 0,
            error: null,
            outputName: null,
            outputUrl: null,
            outputSize: 0,
            previewNonce: base.previewNonce + 1,
          }
          return withState(
            $.set(next)
              .emit(Events.OutputsReady({ blocks: [] }))
              .run(
                StartCapture.make({
                  mode: next.mode,
                  audio: next.audio,
                  quality: next.quality,
                }),
              ),
            next,
          )
        }
        if (message.action === "stop" && base.streaming && !base.busy) {
          const busy: Model = { ...base, busy: true }
          return withState(
            $.set(busy).run(
              modeOf(base.mode) === "photo"
                ? TakePhoto.make({ format: base.photoFormat, mirror: base.mirror })
                : StopCapture.make(),
            ),
            busy,
          )
        }
        if (message.action === "cancel") {
          stopActive()
          const next: Model = {
            ...base,
            streaming: false,
            busy: false,
            previewNonce: base.previewNonce + 1,
          }
          return withState($.set(next), next)
        }
        return $.set(base)
      }
      case "Started": {
        const next: Model = {
          ...$.model,
          streaming: true,
          busy: false,
          error: null,
          previewNonce: $.model.previewNonce + 1,
        }
        return withState($.set(next), next)
      }
      case "StartFailed": {
        stopActive()
        const next: Model = {
          ...$.model,
          streaming: false,
          busy: false,
          error: message.message,
          previewNonce: $.model.previewNonce + 1,
        }
        return withState($.set(next), next)
      }
      case "Stopped": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const data = file?.kind === "file" ? file.data : undefined
        const outputUrl =
          data !== undefined &&
          typeof URL !== "undefined" &&
          typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(data)
            : null
        if ($.model.outputUrl !== null && typeof URL !== "undefined") {
          URL.revokeObjectURL($.model.outputUrl)
        }
        const next: Model = {
          ...$.model,
          streaming: false,
          busy: false,
          seconds: message.seconds,
          outputName: file?.kind === "file" ? file.name : null,
          outputUrl,
          outputSize: data?.size ?? 0,
          error: null,
          previewNonce: $.model.previewNonce + 1,
        }
        const status = statusFor(next)
        return $.set(next).emit(
          Events.OutputsReady({ blocks: [...result.blocks] }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: status.text, tone: status.tone }),
        )
      }
      case "PhotoTaken": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const data = file?.kind === "file" ? file.data : undefined
        const outputUrl =
          data !== undefined &&
          typeof URL !== "undefined" &&
          typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(data)
            : null
        if ($.model.outputUrl !== null && typeof URL !== "undefined") {
          URL.revokeObjectURL($.model.outputUrl)
        }
        const next: Model = {
          ...$.model,
          streaming: false,
          busy: false,
          seconds: 0,
          outputName: file?.kind === "file" ? file.name : null,
          outputUrl,
          outputSize: data?.size ?? 0,
          error: null,
          previewNonce: $.model.previewNonce + 1,
        }
        const status = statusFor(next)
        return $.set(next).emit(
          Events.OutputsReady({ blocks: [...result.blocks] }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: status.text, tone: status.tone }),
        )
      }
      case "Failed": {
        stopActive()
        const next: Model = {
          ...$.model,
          streaming: false,
          busy: false,
          error: message.message,
          previewNonce: $.model.previewNonce + 1,
        }
        return withState($.set(next), next)
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const mode = modeOf(model.mode)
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

    const durationInput =
      mode === "photo"
        ? null
        : h.label
            .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
            .attr("data-testid", "workspace-duration-field")
            .children(
              h.span.children("Stop after (0 = until Stop)"),
              h.input
                .class(
                  "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                )
                .attr("type", "number")
                .attr("min", "0")
                .attr("max", "300")
                .attr("step", "1")
                .attr("data-testid", "workspace-duration")
                .value(String(model.duration))
                .on("input", ({ value }) => {
                  const parsed = Number(value)
                  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 300) {
                    return Message.DurationChanged({ value: parsed })
                  }
                  return undefined
                }),
            )

    const audioInput =
      mode === "photo"
        ? null
        : h.label
            .class("flex items-center gap-2 text-sm text-ink-2")
            .attr("data-testid", "workspace-audio-field")
            .children(
              h.input
                .attr("type", "checkbox")
                .attr("data-testid", "workspace-audio")
                .attr("checked", model.audio ? "" : undefined)
                .on("change", ({ checked }) => Message.AudioChanged({ value: checked })),
              h.span.children("Record audio"),
            )

    const qualityInput =
      mode === "photo"
        ? null
        : h.label
            .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
            .attr("data-testid", "workspace-quality-field")
            .children(
              h.span.children("Quality"),
              h.select
                .class(
                  "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                )
                .attr("data-testid", "workspace-quality")
                .value(model.quality)
                .on("change", ({ value }) => Message.QualityChanged({ value }))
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
            )

    const mirrorInput =
      mode === "screen"
        ? null
        : h.label
            .class("flex items-center gap-2 text-sm text-ink-2")
            .attr("data-testid", "workspace-mirror-field")
            .children(
              h.input
                .attr("type", "checkbox")
                .attr("data-testid", "workspace-mirror")
                .attr("checked", model.mirror ? "" : undefined)
                .on("change", ({ checked }) => Message.MirrorChanged({ value: checked })),
              h.span.children("Mirror preview"),
            )

    const formatInput =
      mode === "photo"
        ? h.label
            .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
            .attr("data-testid", "workspace-photo-format-field")
            .children(
              h.span.children("Photo format"),
              h.select
                .class(
                  "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
                )
                .attr("data-testid", "workspace-photo-format")
                .value(model.photoFormat)
                .on("change", ({ value }) => Message.PhotoFormatChanged({ value }))
                .children(
                  ...PHOTO_FORMATS.map((format) =>
                    h.option
                      .key(format)
                      .attr("value", format)
                      .selected(format === model.photoFormat)
                      .children(format === "png" ? "PNG" : "JPEG"),
                  ),
                ),
            )
        : null

    const startButton = model.streaming
      ? null
      : h.button
          .class(
            "inline-flex h-10 items-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
          )
          .attr("type", "button")
          .attr("data-testid", "workspace-start")
          .attr("disabled", model.busy ? "" : undefined)
          .on("click", Message.StartRequested())
          .children(
            mode === "photo"
              ? model.outputName === null
                ? "Start camera"
                : "Take another"
              : model.outputName === null
                ? "Start recording"
                : "Record again",
          )

    const stopButton = model.streaming
      ? h.button
          .class(
            "inline-flex h-10 items-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90",
          )
          .attr("type", "button")
          .attr("data-testid", "workspace-stop")
          .attr("disabled", model.busy ? "" : undefined)
          .on("click", Message.StopRequested())
          .children(mode === "photo" ? "Take photo" : "Stop recording")
      : null

    const cancelButton = model.streaming
      ? h.button
          .class(
            "inline-flex h-10 items-center rounded-[var(--radius-field)] border border-hairline bg-card px-4 text-sm font-medium text-ink-2 hover:bg-surface",
          )
          .attr("type", "button")
          .attr("data-testid", "workspace-cancel")
          .attr("disabled", model.busy ? "" : undefined)
          .on("click", Message.CancelRequested())
          .children("Cancel")
      : null

    const previewPanel =
      model.streaming || model.outputUrl !== null
        ? h.video
            .class(
              "aspect-video w-full rounded-[var(--radius-card)] border border-hairline bg-black object-contain",
            )
            .attr("id", "recorder-preview")
            .attr("data-testid", "workspace-recorder-preview")
            .attr("muted", "")
            .attr("autoplay", "")
            .attr("playsinline", "")
            .attr("aria-label", mode === "photo" ? "Live camera preview" : "Live capture preview")
        : null

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-recorder")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 text-base font-semibold text-ink")
              .children(
                mode === "screen"
                  ? "Screen recorder"
                  : mode === "webcam"
                    ? "Webcam recorder"
                    : "Webcam photo",
              ),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                mode === "screen"
                  ? "The screen stream is read only in this tab; nothing is uploaded."
                  : "The camera runs only while this panel is open; nothing is uploaded.",
              ),
          ),
        error,
        h.div.class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]").children(
          h.div
            .class(
              "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 px-6 py-10 text-center",
            )
            .children(
              previewPanel ??
                h.div.class("flex flex-col items-center gap-3").children(
                  h.span
                    .class(
                      "grid size-12 place-items-center rounded-full border border-hairline bg-card text-2xl",
                    )
                    .attr("aria-hidden", "true")
                    .children(mode === "photo" ? "◉" : "●"),
                  h.p
                    .class("m-0 text-sm text-ink-2")
                    .children(
                      mode === "screen"
                        ? "Press Start and choose the screen, window or tab to record."
                        : mode === "webcam"
                          ? "Press Start and allow the camera and microphone."
                          : "Press Start and allow the camera to frame the shot.",
                    ),
                ),
              h.div
                .class("flex flex-wrap items-center justify-center gap-2")
                .children(startButton, stopButton, cancelButton),
            ),
          h.div
            .class(
              "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
            )
            .children(
              durationInput,
              audioInput,
              qualityInput,
              mirrorInput,
              formatInput,
              h.p
                .class("m-0 text-xs leading-relaxed text-ink-3")
                .children(
                  mode === "photo"
                    ? "A photo is held in memory until you download it or leave the page."
                    : "A recording is held in memory until you download it or leave the page.",
                ),
            ),
        ),
      )
  },
})
