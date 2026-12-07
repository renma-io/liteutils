import { Field, NumberField, Slider } from "effect/ui/kit"
import type { Html } from "effect/ui/html"
import type { NumberField as NumberFieldSpec } from "@liteutils/toolkit"
import { issueAt, rawValue } from "./model.ts"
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

type NumberOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: NumberFieldSpec }

/**
 * A number field. `control: "slider"` uses the kit slider and shows its live
 * value, unit and double-click reset; every other number is a `NumberField`
 * with optional prefix and unit.
 */
export const NumberControl = <Msg>(h: Html.H<Msg>, options: NumberOptions<Msg>) => {
  const raw = String(rawValue(options.spec, options.value))
  const parsed = raw.trim().length === 0 ? undefined : Number(raw)
  const numeric = parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined
  const issue = issueAt(options.issues, options.path)
  const described = options.spec.hint !== undefined

  if (options.spec.control === "slider") {
    const min = options.spec.min ?? 0
    const max = options.spec.max ?? Math.max(100, Math.ceil(numeric ?? options.spec.default))
    const value = Math.min(max, Math.max(min, numeric ?? options.spec.default))
    return Field(h, {
      key: options.path,
      props: { id: controlId(options.path), described, invalid: issue !== undefined },
      view: (field) =>
        Slider(h, {
          props: {
            value,
            min,
            max,
            ...(options.spec.step === undefined ? {} : { step: options.spec.step }),
            disabled: field.disabled,
          },
          onEmit: {
            Moved: ({ value: next }) =>
              options.onChange(String(Array.isArray(next) ? (next[0] ?? value) : next)),
            Committed: () => undefined,
          },
          view: (slider) =>
            slider
              .root(field.group(h.div.class(fieldShell)).attrs(fieldAttrs("number", options.path)))
              .on("dblclick", () => options.onChange(String(options.spec.default)))
              .children(
                h.div
                  .class("flex items-baseline justify-between gap-2")
                  .children(
                    field.legend(h.legend.class(labelClass)).children(options.spec.label),
                    h.span
                      .class("font-mono text-xs tabular-nums text-ink-3")
                      .children(`${value}${options.spec.unit ?? ""}`),
                  ),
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
                    input: field
                      .member(h.input)
                      .attr("aria-label", options.spec.label)
                      .attr("name", options.path),
                  }),
                ),
                h.p
                  .class(hintClass)
                  .children(
                    options.spec.hint === undefined
                      ? "Double-click the slider to reset."
                      : `${options.spec.hint} Double-click the slider to reset.`,
                  ),
                issue === undefined
                  ? null
                  : field.error(h.div.class(errorClass))?.children(issue.message),
              ),
        }),
    })
  }

  const padding = `${options.spec.prefix === undefined ? "" : "pl-8"} ${
    options.spec.unit === undefined ? "" : "pr-14"
  }`
  return Field(h, {
    key: options.path,
    props: { id: controlId(options.path), described, invalid: issue !== undefined },
    view: (field) =>
      NumberField(h, {
        props: {
          value: numeric ?? null,
          ...(options.spec.min === undefined ? {} : { min: options.spec.min }),
          ...(options.spec.max === undefined ? {} : { max: options.spec.max }),
          ...(options.spec.step === undefined ? {} : { step: options.spec.step }),
          name: options.path,
          disabled: field.disabled,
        },
        onEmit: {
          Updated: ({ value }) => options.onChange(value === null ? "" : String(value)),
          Committed: () => undefined,
        },
        view: (numberField) =>
          numberField
            .root(field.root(h.div.class(fieldShell)).attrs(fieldAttrs("number", options.path)))
            .children(
              field.label(h.label.class(labelClass)).children(options.spec.label),
              h.div
                .class("relative flex items-center")
                .children(
                  numberField
                    .group(h.div.class("relative flex w-full items-center"))
                    .children(
                      options.spec.prefix === undefined
                        ? null
                        : h.span
                            .class(
                              "pointer-events-none absolute left-3 font-mono text-xs text-ink-3",
                            )
                            .children(options.spec.prefix),
                      numberField.input(field.control(h.input.class(`${inputClass} ${padding}`))),
                      options.spec.unit === undefined
                        ? null
                        : h.span
                            .class(
                              "pointer-events-none absolute right-3 font-mono text-[11px] text-ink-3",
                            )
                            .children(options.spec.unit),
                    ),
                ),
              options.spec.hint === undefined
                ? null
                : field.description(h.p.class(hintClass)).children(options.spec.hint),
              issue === undefined
                ? null
                : field.error(h.div.class(errorClass))?.children(issue.message),
            ),
      }),
  })
}
