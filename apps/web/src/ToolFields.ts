import { Html } from "effect/ui/html"
import { Field, Input, NumberField, Slider, Switch, ToggleGroup } from "effect/ui/kit"
import type { ToolField } from "@liteutils/domain"

/**
 * Idiomatic controls for catalog fields, built from the headless `effect/ui`
 * kit wherever one fits (Field, Input, NumberField, Slider, Switch,
 * ToggleGroup). Native elements are used only where the kit has no component
 * (a textarea, a colour swatch, a long select).
 */

const fieldShell = "flex flex-col gap-1.5"

const inputClass =
  "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25"

const stepButton =
  "absolute top-1/2 z-10 grid size-7 -translate-y-1/2 place-items-center rounded-md border border-hairline bg-card text-sm text-ink-2 hover:bg-surface"

const hexOf = (value: string): string => {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const [r, g, b] = value.slice(1)
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return "#000000"
}

const TextControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) =>
  Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      field
        .root(h.div.class(fieldShell))
        .children(
          field.label(h.label.class("text-sm font-medium text-ink")).children(spec.label),
          Input(h, {
            element: field.control(h.input),
            props: { value },
            onUpdate: ({ value: next }) => onChange(next),
          })
            .class(inputClass)
            .attr("placeholder", spec.placeholder),
          spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
        ),
  })

const TextareaControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) =>
  Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      field
        .root(h.div.class(fieldShell))
        .children(
          field.label(h.label.class("text-sm font-medium text-ink")).children(spec.label),
          field
            .control(h.textarea)
            .class(
              "min-h-24 w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2.5 font-mono text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25",
            )
            .attr("placeholder", spec.placeholder)
            .value(value)
            .on("input", ({ value: next }) => onChange(next)),
          spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
        ),
  })

const NumberControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) => {
  const parsed = Number.parseFloat(value)
  return Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      NumberField(h, {
        props: {
          value: Number.isFinite(parsed) ? parsed : null,
          min: spec.min,
          max: spec.max,
          step: spec.step,
          name: spec.id,
          disabled: field.disabled,
        },
        onEmit: {
          Updated: ({ value: next }) => onChange(next === null ? "" : String(next)),
          Committed: () => undefined,
        },
        view: (numberField) =>
          numberField.root(field.root(h.div.class(fieldShell))).children(
            field.label(h.label.class("text-sm font-medium text-ink")).children(spec.label),
            h.div.class("relative flex items-center").children(
              numberField.group(h.div.class("relative flex w-full items-center")).children(
                numberField.decrement({ element: h.button.class(`${stepButton} left-1`) }).children("−"),
                numberField.input(field.control(h.input.class(`${inputClass} text-center`))),
                numberField.increment({ element: h.button.class(`${stepButton} right-1`) }).children("+"),
              ),
              spec.unit === undefined
                ? null
                : h.span
                    .class("pointer-events-none absolute right-11 font-mono text-[11px] text-ink-3")
                    .children(spec.unit),
            ),
            spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
          ),
      }),
  })
}

const RangeControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) => {
  const min = spec.min ?? 0
  const max = spec.max ?? 100
  const current = Number.parseFloat(value)
  const number = Number.isFinite(current) ? Math.min(max, Math.max(min, current)) : min
  return Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      Slider(h, {
        props: { value: number, min, max, step: spec.step, disabled: field.disabled },
        onEmit: {
          Moved: ({ value: next }) => onChange(String(next)),
          Committed: () => undefined,
        },
        view: (slider) =>
          slider.root(field.group(h.div.class("flex flex-col gap-1.5"))).children(
            h.div.class("flex items-baseline justify-between gap-2").children(
              field.legend(h.legend.class("text-sm font-medium text-ink")).children(spec.label),
              h.span
                .class("font-mono text-xs tabular-nums text-ink-3")
                .children(`${value}${spec.unit ?? ""}`),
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
                input: field.member(h.input).attr("aria-label", spec.label),
              }),
            ),
            spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
          ),
      }),
  })
}

const SelectControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) => {
  const options = spec.options ?? []
  if (options.length > 0 && options.length <= 4) {
    return Field(h, {
      key: spec.id,
      props: { described: spec.hint !== undefined },
      view: (field) =>
        ToggleGroup(h, {
          props: {
            value: [value],
            items: options.map((option) => ({ value: option.value })),
            disabled: field.disabled,
          },
          onEmit: ({ value: next }) => onChange(next[0] ?? value),
          view: (group) =>
            group.root(field.group(h.div.class("flex flex-col gap-1.5"))).children(
              field.legend(h.legend.class("text-sm font-medium text-ink")).children(spec.label),
              h.div
                .class(
                  "inline-flex w-fit flex-wrap gap-0.5 rounded-[var(--radius-field)] border border-hairline bg-surface p-0.5",
                )
                .children(
                  ...options.map((option) =>
                    group
                      .item({
                        element: h.button
                          .class(
                            "h-8 rounded-md px-3 text-sm font-medium text-ink-2 transition-colors aria-pressed:bg-card aria-pressed:text-ink aria-pressed:shadow-sm",
                          )
                          .attr("type", "button"),
                        value: option.value,
                      })
                      .children(option.label),
                  ),
                ),
              spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
            ),
        }),
    })
  }
  return Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      field
        .root(h.div.class(fieldShell))
        .children(
          field.label(h.label.class("text-sm font-medium text-ink")).children(spec.label),
          field
            .control(h.select)
            .class(`${inputClass} appearance-none pr-8`)
            .value(value)
            .on("change", ({ value: next }) => onChange(next))
            .children(
              ...options.map((option) =>
                h.option.key(option.value).attr("value", option.value).children(option.label),
              ),
            ),
          spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
        ),
  })
}

const CheckboxControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) => {
  const checked = value === "true"
  return Switch(h, {
    props: { checked, name: spec.id },
    onToggle: ({ checked: next }) => onChange(next ? "true" : "false"),
    view: (parts) =>
      h.label
        .class(
          "flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2",
        )
        .children(
          h.span.class("flex min-w-0 flex-col").children(
            h.span.class("text-sm font-medium text-ink").children(spec.label),
            spec.hint === undefined
              ? null
              : h.span.class("text-xs text-ink-3").children(spec.hint),
          ),
          parts
            .root(
              h.button
                .class(
                  "relative h-6 w-11 shrink-0 rounded-full border border-hairline-2 transition-colors",
                )
                .class(checked ? "bg-accent" : "bg-surface-2"),
            )
            .children(
              parts.thumb(
                h.span
                  .class(
                    "absolute top-0.5 size-[18px] rounded-full bg-white shadow transition-[left]",
                  )
                  .class(checked ? "left-[22px]" : "left-0.5"),
              ),
            ),
        ),
  })
}

const ColorControl = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) =>
  Field(h, {
    key: spec.id,
    props: { described: spec.hint !== undefined },
    view: (field) =>
      field
        .root(h.div.class(fieldShell))
        .children(
          field.label(h.label.class("text-sm font-medium text-ink")).children(spec.label),
          h.div.class("flex items-center gap-2").children(
            h.input
              .class(
                "size-10 shrink-0 cursor-pointer rounded-[var(--radius-field)] border border-hairline bg-card p-1",
              )
              .attr("type", "color")
              .attr("aria-label", `${spec.label} picker`)
              .value(hexOf(value))
              .on("input", ({ value: next }) => onChange(next)),
            Input(h, {
              element: field.control(h.input),
              props: { value },
              onUpdate: ({ value: next }) => onChange(next),
            }).class(`${inputClass} font-mono uppercase`),
          ),
          spec.hint === undefined ? null : field.description(h.p).children(spec.hint),
        ),
  })

/** One catalog field, rendered with the best control for its type. */
export const ToolFieldView = <Msg,>(
  h: Html.H<Msg>,
  spec: ToolField,
  value: string,
  onChange: (value: string) => Msg,
) => {
  switch (spec.type) {
    case "textarea":
      return TextareaControl(h, spec, value, onChange)
    case "number":
      return NumberControl(h, spec, value, onChange)
    case "range":
      return RangeControl(h, spec, value, onChange)
    case "select":
      return SelectControl(h, spec, value, onChange)
    case "checkbox":
      return CheckboxControl(h, spec, value, onChange)
    case "color":
      return ColorControl(h, spec, value, onChange)
    default:
      return TextControl(h, spec, value, onChange)
  }
}
