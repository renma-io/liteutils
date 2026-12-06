import type { View } from "effect/ui"
import { UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { ToggleGroup } from "effect/ui/kit"
import { headerClass, monoClass, surfaceClass } from "./shared.ts"

const Message = UiSchema.TaggedEnum({
  ChangedView: { view: Schema.Literals(["tree", "raw"]) },
})
type Message = typeof Message.Type

const primitive = <Msg>(h: Html.H<Msg>, value: unknown): View.Input<Msg> => {
  if (value === null) return h.span.class("text-ink-3").children("null")
  switch (typeof value) {
    case "string":
      return h.span.class("break-words text-ok").children(JSON.stringify(value))
    case "number":
    case "boolean":
      return h.span.class("text-accent").children(String(value))
    case "undefined":
      return h.span.class("text-ink-3").children("undefined")
    default:
      return h.span.class("break-words text-ink-2").children("[Unsupported]")
  }
}

const JsonNode = <Msg>(
  h: Html.H<Msg>,
  value: unknown,
  key: string,
  seen: WeakSet<object>,
): View.Input<Msg> => {
  if (value === null || typeof value !== "object") return primitive(h, value)
  if (seen.has(value)) return h.span.class("text-warn").children("[Circular]")
  seen.add(value)

  if (Array.isArray(value)) {
    const rows = value.map((item, index) =>
      h.li
        .key(String(index))
        .class("flex min-w-0 flex-wrap items-baseline gap-1.5")
        .children(
          h.span.class("shrink-0 font-mono text-[11px] text-ink-3").children(`${index}:`),
          JsonNode(h, item, `${key}-${index}`, seen),
        ),
    )
    seen.delete(value)
    return h.details
      .key(key)
      .class("min-w-0")
      .attr("open", "")
      .children(
        h.summary
          .class("cursor-pointer font-mono text-xs text-ink-2")
          .children(`Array(${value.length})`),
        h.ul
          .class("m-0 mt-1 flex list-none flex-col gap-1 border-l border-hairline pl-3")
          .children(...rows),
      )
  }

  const entries = Object.entries(value)
  seen.delete(value)
  return h.details
    .key(key)
    .class("min-w-0")
    .attr("open", "")
    .children(
      h.summary
        .class("cursor-pointer font-mono text-xs text-ink-2")
        .children(entries.length === 0 ? "Object {}" : `Object · ${entries.length} keys`),
      h.ul.class("m-0 mt-1 flex list-none flex-col gap-1 border-l border-hairline pl-3").children(
        ...entries.map(([name, item]) =>
          h.li
            .key(name)
            .class("flex min-w-0 flex-wrap items-baseline gap-1.5")
            .children(
              h.span.class("shrink-0 font-mono text-[11px] text-accent").children(name),
              JsonNode(h, item, `${key}-${name}`, seen),
            ),
        ),
      ),
    )
}

const rawJson = (value: unknown): string => {
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

/** Collapsible JSON tree; the raw toggle shows the exact serialisation. */
export const JsonBlockView = Html.component({
  name: "ResultJsonBlock",
  props: Schema.Struct({ value: Schema.Unknown }),
  model: Schema.Struct({ view: Schema.Literals(["tree", "raw"]) }),
  message: Message,
}).make({
  init: () => ({ view: "tree" }),
  update: {
    ChangedView: ($, { view }) => $.evolve({ view }),
  },
  view: (h, model) =>
    h.div
      .class(surfaceClass)
      .attr("data-block-kind", "json")
      .children(
        h.div.class(headerClass).children(
          h.p.class("m-0 font-medium text-ink-2").children("JSON"),
          h.fieldset.class("m-0 flex items-center gap-2 border-0 p-0").children(
            h.legend.class("sr-only").children("JSON view"),
            ToggleGroup(h, {
              props: {
                value: [model.view],
                items: [{ value: "tree" }, { value: "raw" }],
              },
              onEmit: ({ value }) =>
                Message.ChangedView({ view: value[0] === "raw" ? "raw" : "tree" }),
              view: (group) =>
                group
                  .root(h.div.class("inline-flex rounded-md border border-hairline bg-card p-0.5"))
                  .children(
                    ...(["tree", "raw"] as const).map((value) =>
                      group
                        .item({
                          value,
                          element: h.button
                            .class(
                              "h-6 rounded px-2 text-[11px] font-medium text-ink-3 data-[pressed]:bg-surface-2 data-[pressed]:text-ink",
                            )
                            .attr("type", "button"),
                        })
                        .children(value === "tree" ? "Tree" : "Raw"),
                    ),
                  ),
            }),
          ),
        ),
        model.view === "tree"
          ? h.div
              .class("max-h-96 overflow-auto p-3 text-sm")
              .children(JsonNode(h, h.props.value, "json-root", new WeakSet()))
          : h.pre
              .class(`m-0 max-h-96 overflow-auto p-3 text-ink ${monoClass}`)
              .children(rawJson(h.props.value)),
      ),
})
