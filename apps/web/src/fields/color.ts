import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Field, Input, Slider } from "effect/ui/kit"
import type { ColorField } from "@liteutils/toolkit"
import { alphaOf, hexOf, issueAt, rawValue, withAlpha } from "./model.ts"
import {
  errorClass,
  controlId,
  fieldAttrs,
  fieldShell,
  hintClass,
  inputClass,
  labelClass,
} from "./shared.ts"
import type { FieldRenderOptions } from "./types.ts"

type ColorOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: ColorField }

interface EyeDropperResult {
  readonly sRGBHex: string
}

interface EyeDropperInstance {
  readonly open: () => Promise<EyeDropperResult>
}

const isEyeDropper = (value: unknown): value is EyeDropperInstance =>
  typeof value === "object" && value !== null && typeof Reflect.get(value, "open") === "function"

const eyeDropperOf = (): EyeDropperInstance | undefined => {
  const constructor: unknown = Reflect.get(globalThis, "EyeDropper")
  if (typeof constructor !== "function") return undefined
  const instance: unknown = Reflect.construct(constructor, [])
  return isEyeDropper(instance) ? instance : undefined
}

const pickerMessage = UiSchema.TaggedEnum({
  Pressed: {},
  Picked: { color: Schema.NullOr(Schema.String) },
})
const pickerEvents = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })

/** The screen picker is optional: an unsupported browser gets a notice. */
class PickScreenColor extends Command.Service<PickScreenColor>()("@liteutils/web/PickScreenColor", {
  args: {},
  success: Schema.NullOr(Schema.String),
}) {
  static readonly layer = PickScreenColor.toLayer(
    Effect.succeed(() =>
      Effect.suspend(() => {
        const dropper = eyeDropperOf()
        if (dropper === undefined) return Effect.succeed(null)
        return Effect.promise(() => dropper.open()).pipe(
          Effect.map((result) => result.sRGBHex),
          Effect.catchCause(() => Effect.succeed(null)),
        )
      }),
    ),
  )
}

const ScreenPickView = Html.component({
  name: "FieldScreenColor",
  props: Schema.Struct({
    label: Schema.String,
    disabled: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({ notice: Schema.NullOr(Schema.String) }),
  message: pickerMessage,
  events: pickerEvents,
}).make({
  init: () => ({ notice: null }),
  update: {
    Pressed: ($) =>
      $.set({ notice: null }).run(
        PickScreenColor.make({}).pipe(Command.map((color) => pickerMessage.Picked({ color }))),
      ),
    Picked: ($, { color }) =>
      color === null
        ? $.evolve({
            notice: "Screen color picking is not available in this browser.",
          })
        : $.set({ notice: null }).emit(pickerEvents.Changed({ value: color })),
  },
  view: (h, model) =>
    h.div.class("flex flex-col gap-1").children(
      h.button
        .class(
          "grid size-10 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-card text-ink-3 transition-colors hover:border-hairline-2 hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40",
        )
        .attr("type", "button")
        .attr("aria-label", `Pick ${h.props.label} from the screen`)
        .disabled(h.props.disabled === true)
        .on("click", pickerMessage.Pressed())
        .children("⌖"),
      model.notice === null
        ? null
        : h.p
            .class("m-0 max-w-40 text-[11px] leading-snug text-ink-3")
            .attr("role", "status")
            .children(model.notice),
    ),
})

const ScreenPick = Component.provide(ScreenPickView, PickScreenColor.layer)

/** A swatch picker, a hex input and, with `alpha`, an opacity slider. */
export const ColorControl = <Msg>(h: Html.H<Msg>, options: ColorOptions<Msg>) => {
  const value = String(rawValue(options.spec, options.value))
  const issue = issueAt(options.issues, options.path)
  const alpha = alphaOf(value)

  return Field(h, {
    key: options.path,
    props: {
      id: controlId(options.path),
      described: options.spec.hint !== undefined,
      invalid: issue !== undefined,
    },
    view: (field) =>
      field.root(h.div.class(fieldShell).attrs(fieldAttrs("color", options.path))).children(
        field.legend(h.legend.class(labelClass)).children(options.spec.label),
        field.group(h.div.class("flex flex-col gap-2")).children(
          h.div.class("flex items-center gap-2").children(
            h.input
              .class(
                "size-10 shrink-0 cursor-pointer rounded-[var(--radius-field)] border border-hairline bg-card p-1",
              )
              .attrs({
                type: "color",
                "aria-label": `${options.spec.label} color picker`,
                name: `${options.path}-swatch`,
              })
              .disabled(field.disabled)
              .value(hexOf(value))
              .on("input", ({ value: next }) => options.onChange(next)),
            Input(h, {
              element: field.member(h.input),
              props: { value, disabled: field.disabled },
              onUpdate: ({ value: next }) => options.onChange(next),
            })
              .class(`${inputClass} font-mono uppercase`)
              .attrs({
                "aria-label": `${options.spec.label} hex value`,
                name: options.path,
              }),
            ScreenPick(h, {
              key: `${options.path}:screen`,
              props: {
                label: options.spec.label,
                ...(options.disabled === undefined ? {} : { disabled: options.disabled }),
              },
              onEmit: {
                Changed: ({ value: next }) => options.onChange(next),
              },
            }),
          ),
          options.spec.alpha === true
            ? Slider(h, {
                props: {
                  value: Math.round(alpha * 100),
                  min: 0,
                  max: 100,
                  step: 1,
                  disabled: field.disabled,
                },
                onEmit: {
                  Moved: ({ value: next }) =>
                    options.onChange(
                      withAlpha(value, (typeof next === "number" ? next : (next[0] ?? 0)) / 100),
                    ),
                  Committed: () => undefined,
                },
                view: (slider) =>
                  h.div.class("flex flex-col gap-1.5").children(
                    h.div
                      .class("flex items-baseline justify-between gap-2")
                      .children(
                        h.span.class("text-xs font-medium text-ink-2").children("Opacity"),
                        h.span
                          .class("font-mono text-xs tabular-nums text-ink-3")
                          .children(`${Math.round(alpha * 100)}%`),
                      ),
                    slider.root(h.div.class("relative flex h-6 items-center")).children(
                      slider.control(h.div.class("relative flex h-6 items-center")).children(
                        slider
                          .track(h.div.class("relative h-1.5 w-full rounded-full bg-surface-2"))
                          .children(
                            slider.indicator(
                              h.div
                                .class("absolute h-full rounded-full bg-accent")
                                .attr("style", "left:0;width:var(--slider-indicator-size)"),
                            ),
                          ),
                        slider.thumb({
                          element: h.div
                            .class(
                              "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow",
                            )
                            .attr("style", "left:var(--slider-thumb-position)"),
                          input: field.member(h.input).attrs({
                            "aria-label": `${options.spec.label} opacity`,
                            name: `${options.path}-alpha`,
                          }),
                        }),
                      ),
                    ),
                  ),
              })
            : null,
        ),
        options.spec.hint === undefined
          ? null
          : field.description(h.p.class(hintClass)).children(options.spec.hint),
        issue === undefined ? null : field.error(h.div.class(errorClass))?.children(issue.message),
      ),
  })
}
