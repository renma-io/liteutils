import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import type { Port } from "@liteutils/toolkit"
import { getTool } from "@liteutils/tools-catalog"
import { Button, buttonClassName } from "../ui/index.ts"
import { chainSuggestions } from "./chainSession.ts"

const ChainMoreMessage = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  Picked: { slug: Schema.String },
})
const ChainMoreEvents = UiSchema.TaggedEnum({ Chosen: { slug: Schema.String } })

/**
 * The overflow list is large (up to forty tools, each with its description).
 * It is drawer-only chrome, so it is mounted when opened rather than
 * serialized into every prerendered tool page.
 */
const ChainMore = Html.component({
  name: "ChainMore",
  props: Schema.Struct({
    items: Schema.Array(
      Schema.Struct({
        slug: Schema.String,
        name: Schema.String,
        description: Schema.String,
      }),
    ),
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: ChainMoreMessage,
  events: ChainMoreEvents,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false }),
    Picked: ($, { slug }) => $.set({ open: false }).emit(ChainMoreEvents.Chosen({ slug })),
  },
  view: (h, model) =>
    h.div.class("relative").children(
      h.button
        .class(
          Html.classNames(
            buttonClassName({ variant: "secondary", size: "sm", shape: "compact" }),
            "cursor-pointer",
          ),
        )
        .attr("type", "button")
        .attr("aria-haspopup", "menu")
        .attr("aria-expanded", model.open ? "true" : "false")
        .attr("data-testid", "chain-more")
        .on(
          "click",
          model.open ? ChainMoreMessage.RequestedClose() : ChainMoreMessage.RequestedOpen(),
        )
        .children("More…"),
      model.open
        ? h.div
            .class(
              "absolute left-0 z-50 mt-1 flex max-h-80 w-72 flex-col gap-0.5 overflow-y-auto rounded-[var(--radius-field)] border border-hairline-2 bg-canvas p-1 text-ink shadow-pop",
            )
            .attr("role", "menu")
            .children(
              ...h.props.items.map((entry) =>
                h.button
                  .key(entry.slug)
                  .class(
                    "flex min-h-9 w-full flex-col items-start gap-0.5 rounded-md px-2 py-1 text-left hover:bg-surface",
                  )
                  .attr("type", "button")
                  .attr("role", "menuitem")
                  .attr("data-chain-target", entry.slug)
                  .on("click", ChainMoreMessage.Picked({ slug: entry.slug }))
                  .children(
                    h.span.class("text-sm font-medium text-ink").children(entry.name),
                    h.span.class("line-clamp-1 text-[11px] text-ink-3").children(entry.description),
                  ),
              ),
            )
        : null,
    ),
})

export interface ChainBarProps<Msg> {
  readonly current: string
  readonly out: Port | null
  readonly onChoose: (slug: string) => Msg
  readonly onSave: () => Msg
  readonly note?: string | null | undefined
}

/**
 * The "Then →" row under a result (UI_SPEC §7.1). Every suggestion is an
 * index entry the planner accepts after this output; "More…" opens the rest
 * of that filtered set in place. Save as recipe keeps the whole session.
 */
export const ChainBar = <Msg>(h: Html.H<Msg>, props: ChainBarProps<Msg>): View.Input<Msg> => {
  // A `chain: false` tool has no output port. Hiding the bar also removes its
  // "Save as recipe" action, so a tool with secret fields cannot record them.
  if (props.out === null) return h.div.class("hidden").attr("data-testid", "chain-bar")
  const current = getTool(props.current)
  const suggestions = chainSuggestions(props.out, props.current, 4, current?.category)
  const more = chainSuggestions(props.out, props.current, 40, current?.category).slice(4)

  const targetButton = (slug: string) => {
    const target = getTool(slug)
    return Button(h, {
      variant: "secondary",
      size: "sm",
      shape: "compact",
      onPress: props.onChoose(slug),
    })
      .attr("data-chain-target", slug)
      .attr("title", target?.description ?? "")
      .children(target?.name ?? slug)
  }

  return h.div
    .class("flex flex-col gap-1.5")
    .attr("data-testid", "chain-bar")
    .attr("data-chain-current", props.current)
    .children(
      h.div.class("flex flex-wrap items-center gap-2").children(
        h.span
          .class("font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3")
          .children("Then →"),
        ...suggestions.map((entry) => h.span.key(entry.slug).children(targetButton(entry.slug))),
        more.length === 0
          ? null
          : ChainMore(h, {
              key: "chain-more",
              props: {
                items: more.map((entry) => ({
                  slug: entry.slug,
                  name: entry.name,
                  description: entry.description,
                })),
              },
              onEmit: {
                Chosen: ({ slug }) => props.onChoose(slug),
              },
            }),
        h.div.class("ml-auto").children(
          Button(h, {
            variant: "link",
            size: "sm",
            shape: "compact",
            onPress: props.onSave(),
          })
            .attr("data-testid", "chain-save-recipe")
            .children("Save as recipe"),
        ),
      ),
      props.note === null || props.note === undefined || props.note.length === 0
        ? null
        : h.p
            .class("m-0 text-xs leading-relaxed text-ink-3")
            .attr("role", "status")
            .attr("data-testid", "chain-note")
            .children(props.note),
    )
}
