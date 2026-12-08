import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { type WorkspaceAction, type WorkspaceStatusTone } from "@liteutils/toolkit"
import {
  advancePomodoro,
  clockText,
  formatStatus,
  initialPomodoro,
  tickCountdown,
  type PomodoroPhase,
  type TimerMode,
} from "./timer.ts"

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
  mode: Schema.Literals(["timer", "pomodoro", "stopwatch"]),
  phase: Schema.Literals(["focus", "break", "done"]),
  duration: Schema.Finite,
  breakDuration: Schema.Finite,
  sessions: Schema.Finite,
  sound: Schema.Boolean,
  remaining: Schema.Finite,
  elapsed: Schema.Finite,
  completed: Schema.Finite,
  running: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ToggleRequested: {},
  ResetRequested: {},
  Ticked: {},
  DurationChanged: {
    field: Schema.Literals(["duration", "breakDuration", "sessions"]),
    value: Schema.Finite,
  },
  SoundChanged: { value: Schema.Boolean },
  Chimed: {},
  Invoked: { action: Schema.String, nonce: Schema.Finite },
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

const DEFAULTS = {
  duration: 300,
  breakDuration: 300,
  sessions: 4,
  sound: true,
}

const isMode = (value: unknown): value is TimerMode =>
  value === "timer" || value === "pomodoro" || value === "stopwatch"

const number = (values: Props["values"], key: string, fallback: number): number => {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

const playChime = (): void => {
  if (typeof window === "undefined") return
  try {
    const Context =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Context === undefined) return
    const context = new Context()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = "sine"
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.22)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.24)
    window.setTimeout(() => {
      void context.close().catch(() => undefined)
    }, 500)
  } catch {
    // A blocked or unavailable audio context must never break the clock.
  }
}

const Chime = Command.make("TimerChime", {}, () =>
  Effect.sync(() => {
    playChime()
    return Message.Chimed()
  }),
)

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => {
  const initial =
    model.mode === "stopwatch" ? model.elapsed === 0 : model.remaining === model.duration
  const label = model.running
    ? "Pause"
    : model.phase === "done"
      ? "Start again"
      : initial
        ? "Start"
        : "Resume"
  return [
    { id: "toggle", label, primary: true },
    {
      id: "reset",
      label: "Reset",
      ...(initial && !model.running ? { disabledReason: "The timer is already at its start" } : {}),
    },
  ]
}

const statusFor = (model: Model): { text: string; tone: WorkspaceStatusTone } => {
  if (model.error !== null) return { text: model.error, tone: "error" }
  if (model.mode === "stopwatch") {
    return {
      text:
        model.elapsed === 0
          ? "Stopwatch ready"
          : `${model.running ? "Running" : "Paused"} · ${clockText(model.elapsed)}`,
      tone: model.running ? "busy" : model.elapsed > 0 ? "done" : "idle",
    }
  }
  if (model.mode === "pomodoro") {
    return {
      text: formatStatus(
        {
          phase: model.phase,
          remaining: model.remaining,
          completed: model.completed,
          running: model.running,
        },
        model.breakDuration,
        model.sessions,
      ),
      tone:
        model.phase === "done"
          ? "done"
          : model.running
            ? "busy"
            : model.phase === "break"
              ? "idle"
              : "idle",
    }
  }
  if (model.phase === "done")
    return { text: `Time is up · ${clockText(model.duration)}`, tone: "done" }
  return {
    text: model.running
      ? `${clockText(model.remaining)} remaining`
      : model.remaining === model.duration
        ? `${clockText(model.duration)} ready`
        : `${clockText(model.remaining)} remaining · paused`,
    tone: model.running ? "busy" : "idle",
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

const initialState = (values: Props["values"]): Model => {
  const rawMode = values["mode"]
  const mode: TimerMode = isMode(rawMode) ? rawMode : "timer"
  const duration = Math.max(1, Math.round(number(values, "duration", DEFAULTS.duration)))
  const breakDuration = Math.max(
    1,
    Math.round(number(values, "breakDuration", DEFAULTS.breakDuration)),
  )
  const sessions = Math.max(1, Math.round(number(values, "sessions", DEFAULTS.sessions)))
  const pomodoro = initialPomodoro(duration)
  return {
    mode,
    phase: mode === "pomodoro" ? pomodoro.phase : "focus",
    duration,
    breakDuration,
    sessions,
    sound: typeof values["sound"] === "boolean" ? values["sound"] : DEFAULTS.sound,
    remaining: mode === "stopwatch" ? 0 : duration,
    elapsed: 0,
    completed: 0,
    running: false,
    error: null,
    lastInvoke: 0,
  }
}

const resetModel = (model: Model): Model => {
  if (model.mode === "stopwatch") {
    return { ...model, elapsed: 0, running: false, error: null }
  }
  if (model.mode === "pomodoro") {
    return {
      ...model,
      phase: "focus",
      remaining: model.duration,
      completed: 0,
      running: false,
      error: null,
    }
  }
  return { ...model, phase: "focus", remaining: model.duration, running: false, error: null }
}

export default Html.component({
  name: "Timer",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const model = initialState($.props.values)
    return $.set(model).emit(
      Events.ActionsChanged({ actions: [...actionsFor(model)] }),
      Events.StatusChanged({ text: statusFor(model).text, tone: statusFor(model).tone }),
    )
  },
  subscriptions: ({ model, props }) => {
    const invoke = props.invoke
    return [
      ...(model.running
        ? [
            Subscription.make(
              "tick",
              Stream.tick("1 second").pipe(Stream.map(() => Message.Ticked())),
            ),
          ]
        : []),
      ...(invoke !== null && invoke.nonce !== model.lastInvoke
        ? [
            Subscription.make("invoke", invoke.nonce, () =>
              Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
            ),
          ]
        : []),
    ]
  },
  update: ($, message) => {
    switch (message._tag) {
      case "ToggleRequested": {
        if ($.model.running) {
          const next = { ...$.model, running: false }
          return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
        }
        let base = $.model
        if (base.mode === "stopwatch") {
          base = { ...base, running: true }
        } else if (base.phase === "done" || base.remaining <= 0) {
          base = { ...resetModel(base), running: true }
        } else {
          base = { ...base, running: true }
        }
        return withState($.set(base), base, statusFor(base).text, statusFor(base).tone)
      }
      case "ResetRequested": {
        const next = resetModel($.model)
        return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
      }
      case "Ticked": {
        if (!$.model.running) return $.model
        if ($.model.mode === "stopwatch") {
          const next = { ...$.model, elapsed: $.model.elapsed + 1 }
          return $.set(next).emit(
            Events.StatusChanged({ text: statusFor(next).text, tone: statusFor(next).tone }),
          )
        }
        if ($.model.mode === "pomodoro") {
          const advanced = advancePomodoro(
            {
              phase: $.model.phase,
              remaining: $.model.remaining,
              completed: $.model.completed,
              running: true,
            },
            $.model.duration,
            $.model.breakDuration,
            $.model.sessions,
          )
          const changedPhase = advanced.phase !== $.model.phase
          const next: Model = {
            ...$.model,
            phase: advanced.phase,
            remaining: advanced.remaining,
            completed: advanced.completed,
            running: advanced.running,
          }
          const update = $.set(next).emit(
            Events.StatusChanged({ text: statusFor(next).text, tone: statusFor(next).tone }),
          )
          return (changedPhase || !next.running) && next.sound ? update.run(Chime.make({})) : update
        }
        const remaining = tickCountdown($.model.remaining)
        const next: Model = {
          ...$.model,
          remaining,
          phase: remaining === 0 ? "done" : $.model.phase,
          running: remaining > 0,
        }
        const update = $.set(next).emit(
          Events.ActionsChanged({ actions: [...actionsFor(next)] }),
          Events.StatusChanged({ text: statusFor(next).text, tone: statusFor(next).tone }),
        )
        return remaining === 0 && next.sound ? update.run(Chime.make({})) : update
      }
      case "DurationChanged": {
        if ($.model.running) return $.model
        const value = Math.round(message.value)
        if (!Number.isFinite(value)) return $.model
        if (message.field === "duration") {
          const duration = Math.min(86_400, Math.max(1, value))
          const next = {
            ...$.model,
            duration,
            remaining:
              $.model.mode === "timer" || $.model.phase === "focus" ? duration : $.model.remaining,
            phase: $.model.phase === "done" ? ("focus" as PomodoroPhase) : $.model.phase,
          }
          return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
        }
        if (message.field === "breakDuration") {
          const breakDuration = Math.min(3_600, Math.max(1, value))
          const next = { ...$.model, breakDuration }
          return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
        }
        const sessions = Math.min(24, Math.max(1, value))
        const next = { ...$.model, sessions }
        return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
      }
      case "SoundChanged": {
        const next = { ...$.model, sound: message.value }
        return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action === "reset") {
          const next = resetModel(base)
          return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
        }
        if (message.action !== "toggle") return $.set(base)
        if (base.running) {
          const next = { ...base, running: false }
          return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
        }
        let next = base
        if (next.mode === "stopwatch") next = { ...next, running: true }
        else if (next.phase === "done" || next.remaining <= 0)
          next = { ...resetModel(next), running: true }
        else next = { ...next, running: true }
        return withState($.set(next), next, statusFor(next).text, statusFor(next).tone)
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const display =
      model.mode === "stopwatch"
        ? clockText(model.elapsed)
        : model.mode === "pomodoro"
          ? clockText(model.remaining)
          : clockText(model.remaining)
    const phaseLabel =
      model.mode === "pomodoro"
        ? model.phase === "done"
          ? "Complete"
          : model.phase === "break"
            ? "Break"
            : "Focus"
        : model.mode === "stopwatch"
          ? "Elapsed"
          : model.phase === "done"
            ? "Time is up"
            : "Remaining"
    const percent =
      model.mode === "stopwatch"
        ? 0
        : model.duration > 0
          ? Math.max(0, Math.min(100, (model.remaining / model.duration) * 100))
          : 0

    const numberField = (
      label: string,
      key: "duration" | "breakDuration" | "sessions",
      value: number,
      testId: string,
      max: number,
    ) =>
      h.label.class("flex flex-col gap-1 text-xs font-medium text-ink-3").children(
        h.span.children(label),
        h.input
          .class(
            "h-9 rounded-[var(--radius-field)] border border-hairline bg-card px-2 text-sm text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60",
          )
          .attr("type", "number")
          .attr("min", "1")
          .attr("max", String(max))
          .attr("step", "1")
          .attr("data-testid", testId)
          .attr("disabled", model.running ? "" : undefined)
          .value(String(value))
          .on("input", ({ value: raw }) => {
            const parsed = Number(raw)
            return Number.isFinite(parsed)
              ? Message.DurationChanged({ field: key, value: parsed })
              : undefined
          }),
      )

    const showDuration = model.mode !== "stopwatch"
    const showBreak = model.mode === "pomodoro"

    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-timer")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children(
                model.mode === "pomodoro"
                  ? "Pomodoro timer"
                  : model.mode === "stopwatch"
                    ? "Stopwatch"
                    : "Countdown timer",
              ),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children("Runs only in this tab; nothing is uploaded or saved."),
          ),
        h.div
          .class(
            "flex flex-col items-center gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-6 text-center shadow-card",
          )
          .attr("role", "timer")
          .attr("aria-label", `${phaseLabel}: ${display}`)
          .children(
            h.p
              .class("m-0 text-xs font-semibold uppercase tracking-[0.18em] text-ink-3")
              .attr("data-testid", "workspace-timer-phase")
              .children(phaseLabel),
            h.p
              .class("m-0 font-mono text-5xl font-semibold tabular-nums text-ink sm:text-6xl")
              .attr("data-testid", "workspace-timer-display")
              .children(display),
            model.mode === "pomodoro"
              ? h.p
                  .class("m-0 text-xs text-ink-3")
                  .attr("data-testid", "workspace-timer-sessions-done")
                  .children(`${model.completed} of ${model.sessions} focus sessions complete`)
              : null,
            model.mode === "stopwatch"
              ? null
              : h.div
                  .class("h-2 w-full max-w-md overflow-hidden rounded-full bg-surface-2")
                  .attr("aria-hidden", "true")
                  .children(
                    h.div
                      .class("h-full rounded-full bg-accent transition-[width] duration-500")
                      .style({ width: `${percent}%` }),
                  ),
            h.div.class("flex flex-wrap items-center justify-center gap-2").children(
              h.button
                .class(
                  "inline-flex h-10 min-w-28 items-center justify-center rounded-[var(--radius-field)] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90",
                )
                .attr("type", "button")
                .attr("data-testid", "workspace-timer-toggle")
                .on("click", Message.ToggleRequested())
                .children(
                  model.running
                    ? "Pause"
                    : model.phase === "done"
                      ? "Start again"
                      : model.elapsed > 0 && model.mode === "stopwatch"
                        ? "Resume"
                        : model.remaining < model.duration && model.mode !== "stopwatch"
                          ? "Resume"
                          : "Start",
                ),
              h.button
                .class(
                  "inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] border border-hairline bg-card px-4 text-sm font-medium text-ink-2 hover:bg-surface",
                )
                .attr("type", "button")
                .attr("data-testid", "workspace-timer-reset")
                .on("click", Message.ResetRequested())
                .children("Reset"),
            ),
          ),
        h.div
          .class(
            "grid gap-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4 sm:grid-cols-2",
          )
          .children(
            showDuration
              ? numberField(
                  model.mode === "pomodoro" ? "Focus length (seconds)" : "Timer length (seconds)",
                  "duration",
                  model.duration,
                  "workspace-timer-duration",
                  86_400,
                )
              : null,
            showBreak
              ? numberField(
                  "Break length (seconds)",
                  "breakDuration",
                  model.breakDuration,
                  "workspace-timer-break",
                  3_600,
                )
              : null,
            showBreak
              ? numberField(
                  "Focus sessions",
                  "sessions",
                  model.sessions,
                  "workspace-timer-sessions",
                  24,
                )
              : null,
            h.label.class("flex items-center gap-2 text-sm text-ink-2 sm:col-span-2").children(
              h.input
                .class("size-4 accent-[var(--accent)]")
                .attr("type", "checkbox")
                .attr("data-testid", "workspace-timer-sound")
                .checked(model.sound)
                .on("change", ({ checked }) => Message.SoundChanged({ value: checked })),
              h.span.children("Chime when a block ends"),
            ),
          ),
      )
  },
})
