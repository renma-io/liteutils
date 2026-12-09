import { Schema, Stream } from "effect"
import { Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import { type WorkspaceAction, type WorkspaceStatusTone } from "@liteutils/toolkit"
import { HISTORY_LIMIT, keyLabel, modifierList, type KeyInfo } from "./keyboard.ts"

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

const KeyRow = Schema.Struct({
  key: Schema.String,
  code: Schema.String,
  modifiers: Schema.String,
  repeat: Schema.Boolean,
})

const Model = Schema.Struct({
  lastKey: Schema.String,
  lastCode: Schema.String,
  modifiers: Schema.String,
  repeat: Schema.Boolean,
  history: Schema.Array(KeyRow),
  count: Schema.Finite,
  lastInvoke: Schema.Finite,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  KeyPressed: {
    key: Schema.String,
    code: Schema.String,
    shift: Schema.Boolean,
    ctrl: Schema.Boolean,
    alt: Schema.Boolean,
    meta: Schema.Boolean,
    repeat: Schema.Boolean,
  },
  ClearRequested: {},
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

const actionsFor = (model: Model): ReadonlyArray<WorkspaceAction> => [
  {
    id: "clear",
    label: "Clear history",
    ...(model.count === 0 ? { disabledReason: "There are no key events to clear" } : {}),
  },
]

const statusFor = (model: Model): { readonly text: string; readonly tone: WorkspaceStatusTone } =>
  model.count === 0
    ? { text: "Ready · press any key", tone: "idle" }
    : {
        text: `Captured ${model.count} key${model.count === 1 ? "" : "s"} · last ${model.lastKey}`,
        tone: "done",
      }

const infoOf = (message: Extract<Message, { _tag: "KeyPressed" }>): KeyInfo => ({
  key: message.key,
  code: message.code,
  shift: message.shift,
  ctrl: message.ctrl,
  alt: message.alt,
  meta: message.meta,
  repeat: message.repeat,
})

const withState = (
  step: Component.Step<Model, Message, typeof Events.Type, unknown, {}>,
  model: Model,
) =>
  step.emit(
    Events.ActionsChanged({ actions: [...actionsFor(model)] }),
    Events.StatusChanged(statusFor(model)),
  )

const cleared = (model: Model): Model => ({
  ...model,
  lastKey: "",
  lastCode: "",
  modifiers: "",
  repeat: false,
  history: [],
  count: 0,
})

export default Html.component({
  name: "KeyboardInspector",
  props: Props,
  model: Model,
  message: Message,
  events: Events,
}).make({
  init: ($) => {
    const model: Model = {
      lastKey: "",
      lastCode: "",
      modifiers: "",
      repeat: false,
      history: [],
      count: 0,
      lastInvoke: 0,
    }
    return $.set(model).emit(
      Events.ActionsChanged({ actions: [...actionsFor(model)] }),
      Events.StatusChanged(statusFor(model)),
    )
  },
  subscriptions: ({ model, props }) => {
    const invoke = props.invoke
    const invoked =
      invoke === null || invoke.nonce === model.lastInvoke
        ? []
        : [
            Subscription.make("invoke", invoke.nonce, () =>
              Stream.make(Message.Invoked({ action: invoke.action, nonce: invoke.nonce })),
            ),
          ]
    const keys = HtmlSubscription.onDocument("keydown", (payload) => {
      if (payload.composing) return undefined
      return Message.KeyPressed({
        key: payload.key,
        code: payload.code,
        shift: payload.shift,
        ctrl: payload.ctrl,
        alt: payload.alt,
        meta: payload.meta,
        repeat: payload.repeat,
      })
    })
    return [...invoked, keys]
  },
  update: ($, message) => {
    switch (message._tag) {
      case "KeyPressed": {
        const info = infoOf(message)
        const label = keyLabel(message.key)
        const row = {
          key: label,
          code: message.code,
          modifiers: modifierList(info).join(" + ") || "None",
          repeat: message.repeat,
        }
        const next: Model = {
          ...$.model,
          lastKey: label,
          lastCode: message.code,
          modifiers: row.modifiers,
          repeat: message.repeat,
          history: [row, ...$.model.history].slice(0, HISTORY_LIMIT),
          count: $.model.count + 1,
        }
        return withState($.set(next), next)
      }
      case "ClearRequested": {
        const next = cleared($.model)
        return withState($.set(next), next)
      }
      case "Invoked": {
        const base = { ...$.model, lastInvoke: message.nonce }
        if (message.action !== "clear") return $.set(base)
        return withState($.set(cleared(base)), cleared(base))
      }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const modifiers =
      model.modifiers.length > 0 && model.modifiers !== "None" ? model.modifiers.split(" + ") : []
    return h.div
      .class("flex flex-col gap-4")
      .attr("data-testid", "workspace-keyboard-tester")
      .children(
        h.div
          .class("flex min-w-0 flex-col gap-0.5")
          .children(
            h.h2
              .class("m-0 truncate text-base font-semibold text-ink")
              .children("Keyboard inspector"),
            h.p
              .class("m-0 text-xs text-ink-3")
              .children("Press any key. Only the last eight events stay in this tab."),
          ),
        h.div
          .class(
            "flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-6 text-center shadow-card",
          )
          .attr("role", "group")
          .attr("aria-label", "Last key event")
          .children(
            h.p
              .class("m-0 text-xs font-semibold uppercase tracking-[0.18em] text-ink-3")
              .children("Key"),
            h.p
              .class(
                "m-0 max-w-full break-all font-mono text-4xl font-semibold text-ink sm:text-5xl",
              )
              .attr("data-testid", "workspace-key")
              .children(model.lastKey.length > 0 ? model.lastKey : "Press a key"),
            h.p
              .class("m-0 font-mono text-xs text-ink-3")
              .attr("data-testid", "workspace-code")
              .children(model.lastCode.length > 0 ? `code: ${model.lastCode}` : "No key yet"),
            h.div
              .class("flex min-h-7 flex-wrap items-center justify-center gap-1.5")
              .attr("data-testid", "workspace-modifiers")
              .children(
                ...(modifiers.length > 0
                  ? modifiers.map((modifier) =>
                      h.span
                        .key(modifier)
                        .class(
                          "rounded-full border border-hairline bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink-2",
                        )
                        .children(modifier),
                    )
                  : [h.span.class("text-xs text-ink-3").children("No modifiers")]),
                ...(model.repeat
                  ? [
                      h.span
                        .key("repeat")
                        .class(
                          "rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-xs font-medium text-ink-2",
                        )
                        .children("Repeat"),
                    ]
                  : []),
              ),
          ),
        h.div
          .class(
            "flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-card p-4",
          )
          .children(
            h.div
              .class("flex items-center justify-between gap-2")
              .children(
                h.h3.class("m-0 text-sm font-semibold text-ink").children("Recent keys"),
                h.span
                  .class("text-xs text-ink-3")
                  .attr("data-testid", "workspace-count")
                  .children(`${model.count} captured`),
              ),
            model.history.length === 0
              ? h.p
                  .class("m-0 text-sm text-ink-3")
                  .children("The log is empty. Press a key to start.")
              : h.ul
                  .class("m-0 flex list-none flex-col gap-1 p-0")
                  .attr("data-testid", "workspace-key-history")
                  .children(
                    ...model.history.map((row, index) =>
                      h.li
                        .key(`${row.code}-${index}`)
                        .class(
                          "flex flex-wrap items-baseline justify-between gap-2 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm",
                        )
                        .children(
                          h.span.class("font-mono font-medium text-ink").children(row.key),
                          h.span
                            .class("font-mono text-xs text-ink-3")
                            .children(
                              `${row.code} · ${row.modifiers}${row.repeat ? " · repeat" : ""}`,
                            ),
                        ),
                    ),
                  ),
          ),
        h.p
          .class("m-0 text-xs text-ink-3")
          .children(
            "This page listens to keydown only. It does not prevent the browser's own Tab, arrow-key or shortcut behaviour.",
          ),
      )
  },
})
