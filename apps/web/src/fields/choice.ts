import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Field, Select, ToggleGroup } from "effect/ui/kit"
import type { ChoiceField } from "@liteutils/toolkit"
import { issueAt, rawValue } from "./model.ts"
import {
  errorClass,
  controlId,
  fieldAttrs,
  fieldShell,
  hintClass,
  labelClass,
  triggerClass,
} from "./shared.ts"
import type { FieldRenderOptions } from "./types.ts"

type ChoiceOptions<Msg> = FieldRenderOptions<Msg> & { readonly spec: ChoiceField }

const selectMessage = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  Picked: { value: Schema.String },
  Settled: { open: Schema.Boolean },
})
const selectEvents = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })

/**
 * The kit select owns a popup, so its open state lives in a tiny component.
 * The chosen value is still the host's: every pick is one `Changed` event.
 */
const SelectChoice = Html.component({
  name: "FieldSelectChoice",
  props: Schema.Struct({
    path: Schema.String,
    label: Schema.String,
    hint: Schema.optional(Schema.String),
    error: Schema.optional(Schema.String),
    value: Schema.String,
    disabled: Schema.optional(Schema.Boolean),
    options: Schema.Array(Schema.Struct({ value: Schema.String, label: Schema.String })),
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: selectMessage,
  events: selectEvents,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false }),
    Picked: ($, { value }) => $.set({ open: false }).emit(selectEvents.Changed({ value })),
    Settled: ($, { open }) => $.evolve({ open }),
  },
  view: (h, model) =>
    Field(h, {
      key: h.props.path,
      props: {
        described: h.props.hint !== undefined,
        invalid: h.props.error !== undefined,
      },
      view: (field) =>
        Select(h, {
          props: {
            open: model.open,
            value: h.props.value,
            items: [...h.props.options],
            name: h.props.path,
            ...(h.props.disabled === undefined ? {} : { disabled: h.props.disabled }),
          },
          onEmit: {
            RequestedOpen: () => selectMessage.RequestedOpen(),
            RequestedClose: () => selectMessage.RequestedClose(),
            Picked: ({ value }) =>
              typeof value === "string" ? selectMessage.Picked({ value }) : undefined,
            Settled: ({ open }) => selectMessage.Settled({ open }),
          },
          view: (select) =>
            field
              .root(
                field
                  .focusWithin(h.div.class(fieldShell))
                  .attrs(fieldAttrs("choice", h.props.path)),
              )
              .children(
                select.label(h.div.class(labelClass)).children(h.props.label),
                select
                  .trigger(field.member(h.button.class(triggerClass)))
                  .children(
                    select.value(h.span.class("truncate")),
                    select.icon(h.span.class("text-ink-3")).children("▾"),
                  ),
                h.props.hint === undefined
                  ? null
                  : field.description(h.p.class(hintClass)).children(h.props.hint),
                h.props.error === undefined
                  ? null
                  : field.error(h.div.class(errorClass))?.children(h.props.error),
                // The list can hold a hundred units. Draw it when the popup
                // opens (always in the browser) instead of in every static
                // page: the trigger alone is enough to read and operate the
                // field, and options still keyboard-navigate once mounted.
                select.positioner(h.div.class("z-50 m-0 border-0 bg-transparent p-0")).children(
                  model.open
                    ? select
                        .popup(
                          h.div
                            .class(
                              "max-h-72 min-w-[var(--anchor-width)] overflow-auto rounded-[var(--radius-field)] border border-hairline bg-card p-1 shadow-[var(--shadow-pop)]",
                            )
                            .attr("data-field-select", h.props.path),
                        )
                        .children(
                          ...h.props.options.map((option) =>
                            select
                              .item({
                                element: h.div.class(
                                  "flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm text-ink-2 data-[highlighted]:bg-surface data-[selected]:text-ink",
                                ),
                                value: option.value,
                              })
                              .children(
                                select.itemText(h.div).children(option.label),
                                select
                                  .itemIndicator({
                                    element: h.span.class("text-accent"),
                                    value: option.value,
                                  })
                                  ?.children("✓"),
                              ),
                          ),
                        )
                    : null,
                ),
              ),
        }),
    }),
})

/** A choice as a segmented control, wrapping chips, or a popup select. */
export const ChoiceControl = <Msg>(h: Html.H<Msg>, options: ChoiceOptions<Msg>) => {
  const value = String(rawValue(options.spec, options.value))
  const issue = issueAt(options.issues, options.path)
  const control = options.spec.control ?? "auto"
  const count = options.spec.options.length
  const useSelect = control === "select" || (control === "auto" && count > 4)

  if (useSelect) {
    return SelectChoice(h, {
      key: options.path,
      props: {
        path: options.path,
        label: options.spec.label,
        ...(options.spec.hint === undefined ? {} : { hint: options.spec.hint }),
        ...(issue === undefined ? {} : { error: issue.message }),
        value,
        ...(options.disabled === undefined ? {} : { disabled: options.disabled }),
        options: options.spec.options.map((option) => ({
          value: option.value,
          label: option.label,
        })),
      },
      onEmit: {
        Changed: ({ value: next }) => options.onChange(next),
      },
    })
  }

  const items = options.spec.options.map((option) => ({ value: option.value }))
  const selected = options.spec.options.some((option) => option.value === value) ? [value] : []
  const chips = control === "chips"
  return Field(h, {
    key: options.path,
    props: {
      id: controlId(options.path),
      described: options.spec.hint !== undefined,
      invalid: issue !== undefined,
    },
    view: (field) =>
      ToggleGroup(h, {
        props: { value: selected, items, disabled: field.disabled },
        onEmit: {
          Toggled: ({ value: next }) =>
            next[0] === undefined ? undefined : options.onChange(next[0]),
        },
        view: (group) =>
          group
            .root(field.group(h.div.class(fieldShell)).attrs(fieldAttrs("choice", options.path)))
            .children(
              field.legend(h.legend.class(labelClass)).children(options.spec.label),
              h.div.class(chips ? "chip-group" : "segment-group").children(
                ...options.spec.options.map((option) =>
                  group
                    .item({
                      element: field
                        .member(h.button)
                        .class(chips ? "chip-btn" : "segment-btn")
                        .attr("type", "button"),
                      value: option.value,
                    })
                    .children(option.label),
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
