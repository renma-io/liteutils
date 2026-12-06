import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import type { Port } from "@liteutils/toolkit"
import { getTool } from "@liteutils/tools-catalog"
import { Button, buttonClassName } from "../ui/index.ts"
import { chainSuggestions } from "./chainSession.ts"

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
          : h.details.class("relative").children(
              h.summary
                .class(
                  Html.classNames(
                    buttonClassName({ variant: "secondary", size: "sm", shape: "compact" }),
                    "cursor-pointer list-none",
                  ),
                )
                .attr("aria-haspopup", "menu")
                .attr("data-testid", "chain-more")
                .children("More…"),
              h.div
                .class(
                  "absolute left-0 z-50 mt-1 flex max-h-80 w-72 flex-col gap-0.5 overflow-y-auto rounded-[var(--radius-field)] border border-hairline-2 bg-canvas p-1 text-ink shadow-pop",
                )
                .attr("role", "menu")
                .children(
                  ...more.map((entry) =>
                    h.button
                      .key(entry.slug)
                      .class(
                        "flex min-h-9 w-full flex-col items-start gap-0.5 rounded-md px-2 py-1 text-left hover:bg-surface",
                      )
                      .attr("type", "button")
                      .attr("role", "menuitem")
                      .attr("data-chain-target", entry.slug)
                      .on("click", props.onChoose(entry.slug))
                      .children(
                        h.span.class("text-sm font-medium text-ink").children(entry.name),
                        h.span
                          .class("line-clamp-1 text-[11px] text-ink-3")
                          .children(entry.description),
                      ),
                  ),
                ),
            ),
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
