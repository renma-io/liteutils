import { Html, HtmlKeyboard } from "effect/ui/html"
import { categoryHref, getCategory, toolHref } from "@liteutils/tools-catalog"
import { rankCategories, rankTools } from "./ranking.ts"

export interface SearchPaletteProps<Msg> {
  readonly open: boolean
  readonly query: string
  readonly onQuery: (query: string) => NoInfer<Msg>
  readonly onClose: NoInfer<Msg>
  readonly onSubmit: NoInfer<Msg>
}

/**
 * The ⌘K palette. Tools are ranked by `search/ranking.ts`; categories follow
 * as a second group. Enter is handled by the App so the first result follows
 * the same `Router` path as a click.
 */
export const SearchPalette = <Msg>(h: Html.H<Msg>, props: SearchPaletteProps<Msg>) => {
  const tools = props.open ? rankTools(props.query, 12) : []
  const categories = props.open ? rankCategories(props.query, 4) : []
  const empty = props.open && tools.length === 0 && categories.length === 0

  return h.dialog
    .class(
      Html.classNames(
        "command-palette m-auto w-[min(680px,calc(100vw-2rem))] rounded-[var(--radius-card)]",
        "border border-hairline-2 bg-canvas p-0 text-ink shadow-pop",
        "backdrop:bg-ink/35 backdrop:backdrop-blur-sm",
      ),
    )
    .modal(props.open)
    .on("cancel", props.onClose)
    .attr("aria-label", "Search tools and categories")
    .children(
      h.div.class("p-2.5").children(
        h.div.class("flex items-center gap-2 border-b border-hairline p-1").children(
          h.span.class("font-mono text-ink-3").children("⌘"),
          h.input
            .class(
              "min-h-11 flex-1 border-0 bg-transparent text-base font-medium text-ink outline-none placeholder:text-ink-4",
            )
            .attr("type", "search")
            .attr("role", "searchbox")
            .attr("aria-label", "Search tools")
            .attr("placeholder", "Search PDF, image, JSON, hash…")
            .attr("autofocus", "")
            .value(props.query)
            .on("input", ({ value }) => props.onQuery(value))
            .on(
              "keydown",
              HtmlKeyboard.shortcuts([
                { key: "Enter", message: props.onSubmit, whileTyping: true },
              ]),
              { preventDefault: true },
            ),
          h.button
            .class(
              "min-h-8 rounded-md border border-hairline bg-card-2 px-2 font-mono text-xs text-ink-3 transition-colors hover:bg-surface",
            )
            .attr("type", "button")
            .attr("aria-label", "Close search")
            .on("click", props.onClose)
            .children("Esc"),
        ),
        h.div.class("my-1.5 flex max-h-[min(58vh,460px)] flex-col overflow-auto").children(
          tools.length === 0
            ? null
            : h.div.class("flex flex-col").children(
                h.p
                  .class(
                    "m-0 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                  )
                  .children("Tools"),
                h.ul.class("m-0 list-none p-0").children(
                  ...tools.map((tool, index) =>
                    h.li.key(tool.slug).children(
                      h.a
                        .class(
                          "grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-md px-2.5 py-2 text-ink no-underline hover:bg-card-2",
                        )
                        .attr("href", toolHref(tool.slug))
                        .attr("data-first-result", index === 0 ? "" : undefined)
                        .on("click", props.onClose)
                        .children(
                          h.span.class("font-semibold").children(tool.name),
                          h.span
                            .class("font-mono text-[10px] uppercase text-ink-3")
                            .children(getCategory(tool.category)?.name ?? tool.category),
                          h.span
                            .class("col-span-full text-xs text-ink-3")
                            .children(tool.description),
                        ),
                    ),
                  ),
                ),
              ),
          categories.length === 0
            ? null
            : h.div
                .class("mt-1 flex flex-col border-t border-hairline pt-1")
                .children(
                  h.p
                    .class(
                      "m-0 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                    )
                    .children("Categories"),
                  h.ul
                    .class("m-0 list-none p-0")
                    .children(
                      ...categories.map((category) =>
                        h.li
                          .key(category.id)
                          .children(
                            h.a
                              .class(
                                "flex min-h-9 items-center justify-between gap-3 rounded-md px-2.5 text-sm font-medium text-ink-2 no-underline hover:bg-card-2 hover:text-ink",
                              )
                              .attr("href", categoryHref(category.id))
                              .on("click", props.onClose)
                              .children(
                                h.span.children(category.name),
                                h.span
                                  .class("font-mono text-[10px] text-ink-3")
                                  .children(category.tagline),
                              ),
                          ),
                      ),
                    ),
                ),
        ),
        empty
          ? h.p
              .class("mx-1.5 my-1 font-mono text-xs text-ink-3")
              .children("No tool or category matches that search yet.")
          : h.p
              .class("mx-1.5 my-1 font-mono text-xs text-ink-3")
              .children("Enter opens the first result · Esc closes"),
      ),
    )
}
