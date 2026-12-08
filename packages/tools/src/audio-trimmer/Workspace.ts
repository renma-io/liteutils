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
import { decodePcm } from "../_shared/audio.ts"
import { clamp, timecode } from "../_shared/media.ts"
import { trimAudioFile, waveformPeaks } from "./trim.ts"

const BARS = 160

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
  mode: Schema.Literals(["trim", "fade", "volume"]),
  start: Schema.Finite,
  end: Schema.Finite,
  fadeIn: Schema.Finite,
  fadeOut: Schema.Finite,
  volume: Schema.Finite,
  duration: Schema.Finite,
  sampleRate: Schema.Finite,
  peaks: Schema.Array(Schema.Finite),
  previewUrl: Schema.NullOr(Schema.String),
  loading: Schema.Boolean,
  exporting: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  AudioLoaded: {
    duration: Schema.Finite,
    sampleRate: Schema.Finite,
    peaks: Schema.Array(Schema.Finite),
  },
  LoadFailed: { message: Schema.String },
  RangeChanged: { field: Schema.Literals(["start", "end"]), value: Schema.Finite },
  FadeChanged: { field: Schema.Literals(["fadeIn", "fadeOut"]), value: Schema.Finite },
  VolumeChanged: { value: Schema.Finite },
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

const LoadAudio = Command.make(
  "AudioTrimLoad",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    Effect.tryPromise({
      try: async () => {
        const pcm = await decodePcm(file)
        return {
          duration: pcm.duration,
          sampleRate: pcm.sampleRate,
          peaks: [...waveformPeaks(pcm, BARS)],
        }
      },
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The audio could not be read.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.LoadFailed({ message: failure.message }),
        onSuccess: ({ duration, sampleRate, peaks }) =>
          Message.AudioLoaded({ duration, sampleRate, peaks }),
      }),
    ),
)

const TrimAudio = Command.make(
  "AudioTrimExport",
  {
    args: {
      file: Schema.instanceOf(File),
      values: Schema.Struct({
        mode: Schema.Literals(["trim", "fade", "volume"]),
        start: Schema.Finite,
        end: Schema.Finite,
        fadeIn: Schema.Finite,
        fadeOut: Schema.Finite,
        volume: Schema.Finite,
      }),
    },
  },
  ({ file, values }) =>
    Effect.tryPromise({
      try: () => trimAudioFile(file, values, undefined, new AbortController().signal),
      catch: (cause) => ({
        message:
          cause instanceof Error && cause.message.trim().length > 0
            ? cause.message
            : "The audio could not be trimmed.",
      }),
    }).pipe(
      Effect.match({
        onFailure: (failure) => Message.TrimFailed({ message: failure.message }),
        onSuccess: (result) => Message.Trimmed({ result }),
      }),
    ),
)

const initialNumber = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const MODES = ["trim", "fade", "volume"] as const
type Mode = (typeof MODES)[number]

const initialMode = (values: Props["values"]): Mode => {
  const value = values["mode"]
  return MODES.find((mode) => mode === value) ?? "trim"
}

const effectiveEnd = (duration: number, end: number): number =>
  end === 0 ? duration : clamp(end, 0, duration)

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const unavailable = model.loading || model.duration <= 0
  const action =
    model.mode === "fade" ? "Apply fades" : model.mode === "volume" ? "Apply volume" : "Export"
  return [
    {
      id: "export",
      label: model.exporting ? "Working…" : action,
      primary: true,
      ...(unavailable
        ? { disabledReason: "Add audio first" }
        : model.exporting
          ? { disabledReason: "Export in progress" }
          : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.loading) return { text: "Reading audio", tone: "busy" }
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.exporting) return { text: "Working on the audio", tone: "busy" }
  if (model.duration <= 0) return { text: "Add audio to edit", tone: "idle" }
  const end = effectiveEnd(model.duration, model.end)
  const range = `${timecode(model.start)} – ${timecode(end)} · ${Math.max(0, end - model.start).toFixed(1)} s`
  if (model.mode === "fade") {
    return {
      text: `Fade ${model.fadeIn.toFixed(1)} s in / ${model.fadeOut.toFixed(1)} s out`,
      tone: "idle",
    }
  }
  if (model.mode === "volume") return { text: `Volume ${Math.round(model.volume)}%`, tone: "idle" }
  return { text: range, tone: "idle" }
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
  name: "AudioTrimmer",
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
      mode: initialMode($.props.values),
      start: Math.max(0, initialNumber($.props.values, "start", 0)),
      end: Math.max(0, initialNumber($.props.values, "end", 0)),
      fadeIn: Math.max(0, initialNumber($.props.values, "fadeIn", 0)),
      fadeOut: Math.max(0, initialNumber($.props.values, "fadeOut", 0)),
      volume: Math.min(200, Math.max(0, initialNumber($.props.values, "volume", 100))),
      duration: 0,
      sampleRate: 0,
      peaks: [],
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
      : $.set(model).run(LoadAudio.make({ file }))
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
      case "AudioLoaded": {
        const next = {
          ...$.model,
          duration: message.duration,
          sampleRate: message.sampleRate,
          peaks: [...message.peaks],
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
      case "FadeChanged": {
        const value = clamp(message.value, 0, 60)
        const next =
          message.field === "fadeIn"
            ? { ...$.model, fadeIn: value }
            : { ...$.model, fadeOut: value }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "VolumeChanged": {
        const next = { ...$.model, volume: clamp(message.value, 0, 200) }
        return withState($.set(next), next, statusFor(next).text, "idle")
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "export") return $.set(base)
        if (base.loading || base.duration <= 0) return $.set(base)
        const file = $.props.staged[0]?.file
        if (file === undefined) {
          const next = { ...base, error: "The staged audio is no longer available." }
          return withState($.set(next), next, next.error, "error")
        }
        if (base.start >= effectiveEnd(base.duration, base.end)) {
          const next = { ...base, error: "The start must be before the end." }
          return withState($.set(next), next, next.error, "error")
        }
        const exporting = { ...base, exporting: true, error: null }
        return withState(
          $.set(exporting).run(
            TrimAudio.make({
              file,
              values: {
                mode: exporting.mode,
                start: exporting.start,
                end: exporting.end,
                fadeIn: exporting.fadeIn,
                fadeOut: exporting.fadeOut,
                volume: exporting.volume,
              },
            }),
          ),
          exporting,
          "Working on the audio",
          "busy",
        )
      }
      case "Trimmed": {
        const result = message.result as Result
        const file = result.blocks.find((block) => block.kind === "file")
        const name = file?.kind === "file" ? file.name : "trimmed audio"
        const blocks = [...result.blocks]
        if (result.primaryText !== undefined && result.primaryText.trim().length > 0) {
          blocks.push(B.text(result.primaryText))
        }
        const next = { ...$.model, exporting: false, error: null }
        const action =
          next.mode === "fade" ? "Faded" : next.mode === "volume" ? "Adjusted" : "Trimmed"
        return $.set(next).emit(
          Events.OutputsReady({ blocks }),
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: `${action} to ${name}`, tone: "done" }),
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
    const disabled = model.loading || model.exporting
    const max = model.duration > 0 ? model.duration : undefined

    const numberField = (label: string, value: number, testId: string, field: "start" | "end") =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "0")
          .attr("step", "0.1")
          .attr("max", field === "end" && max !== undefined ? String(max) : undefined)
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed)
              ? Message.RangeChanged({ field, value: parsed })
              : undefined
          }),
      )

    const fadeField = (label: string, field: "fadeIn" | "fadeOut", value: number, testId: string) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent",
          )
          .attr("type", "number")
          .attr("min", "0")
          .attr("max", "60")
          .attr("step", "0.1")
          .attr("data-testid", testId)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed)
              ? Message.FadeChanged({ field, value: parsed })
              : undefined
          }),
      )

    const volumeField = h.label
      .class("flex flex-col gap-1 text-xs font-medium text-ink-3")
      .children(
        h.span
          .class("flex items-baseline justify-between gap-3")
          .children(
            h.span.children("Volume"),
            h.span
              .class("font-mono text-[11px] text-ink-2")
              .children(`${Math.round(model.volume)}%`),
          ),
        h.input
          .class("w-full accent-[var(--accent)]")
          .attr("type", "range")
          .attr("min", "0")
          .attr("max", "200")
          .attr("step", "1")
          .attr("data-testid", "workspace-volume")
          .value(String(model.volume))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed) ? Message.VolumeChanged({ value: parsed }) : undefined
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

    const waveform =
      model.peaks.length === 0
        ? h.div
            .class(
              "grid h-24 place-items-center rounded-[var(--radius-card)] border border-dashed border-hairline-2 bg-card-2 text-xs text-ink-3",
            )
            .children("The waveform appears once the audio is read.")
        : h.div
            .class(
              "flex h-24 items-center gap-px overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface-2 px-2",
            )
            .attr("data-testid", "workspace-waveform")
            .children(
              ...model.peaks.map((peak, index) =>
                h.span
                  .key(String(index))
                  .class("min-w-px flex-1 rounded-full bg-accent/80")
                  .style({ height: `${Math.max(4, Math.round(peak * 92))}%` }),
              ),
            )

    const preview =
      model.previewUrl === null
        ? null
        : h.audio
            .class("w-full")
            .attr("controls", "")
            .attr("src", model.previewUrl)
            .attr("data-testid", "workspace-audio-preview")
            .attr("aria-label", file === undefined ? "Staged audio" : `Preview of ${file.name}`)

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-audio-trimmer")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(
                file?.name ??
                  (model.mode === "fade"
                    ? "Audio fades"
                    : model.mode === "volume"
                      ? "Audio volume"
                      : "Audio trimmer"),
              ),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children(
                model.duration > 0
                  ? `${model.duration.toFixed(1)} s · ${model.sampleRate.toLocaleString("en-US")} Hz · WAV output`
                  : model.mode === "volume"
                    ? "Choose a level, then apply it"
                    : "Choose a range and level, then export",
              ),
          ),
        error,
        h.div
          .class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]")
          .children(
            h.div
              .class("flex flex-col gap-3")
              .children(
                waveform,
                preview,
                h.p
                  .class("m-0 text-xs text-ink-3")
                  .children(
                    model.duration <= 0
                      ? "The selected section appears here once the audio is read."
                      : model.mode === "volume"
                        ? `Whole file · ${timecode(model.duration)} · volume ${Math.round(model.volume)}%`
                        : `Selected ${timecode(model.start)} → ${timecode(end)} · ${Math.max(0, end - model.start).toFixed(1)} s`,
                  ),
              ),
            h.div
              .class(
                "flex flex-col gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
              )
              .children(
                model.mode === "volume"
                  ? volumeField
                  : [
                      numberField("Start", model.start, "workspace-start", "start"),
                      numberField("End", model.end, "workspace-end", "end"),
                      ...(model.mode === "fade"
                        ? [
                            fadeField("Fade in", "fadeIn", model.fadeIn, "workspace-fade-in"),
                            fadeField("Fade out", "fadeOut", model.fadeOut, "workspace-fade-out"),
                          ]
                        : []),
                    ],
                h.p
                  .class("m-0 -mt-2 text-xs text-ink-3")
                  .children(
                    model.mode === "volume"
                      ? "Higher levels can clip peaks at the WAV limit."
                      : "End 0 keeps the rest of the audio.",
                  ),
                h.p
                  .class("m-0 text-xs leading-relaxed text-ink-3")
                  .children(
                    disabled
                      ? "The audio is being read or written in this tab."
                      : "The WAV keeps the source sample rate; the original file is untouched.",
                  ),
              ),
          ),
      )
  },
})
