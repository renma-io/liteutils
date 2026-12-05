import { Html } from "effect/ui/html"
import {
  CATEGORIES,
  TOOL_INDEX,
  categoryHref,
  toolHref,
  toolsByCategory,
} from "@liteutils/tools-catalog"
import { Icon, isIconName } from "../Icon.ts"
import { PageHeader } from "../ui/index.ts"

export interface AllToolsPageProps<Msg> {
  readonly onOpenSearch: NoInfer<Msg>
}

/**
 * `/tools`: the exhaustive directory. Unlike the home page it may render
 * every tool page, grouped under its primary category in display order.
 */
export const AllToolsPage = <Msg>(h: Html.H<Msg>, props: AllToolsPageProps<Msg>) =>
  h.div
    .class("page all-tools-page")
    .attr("data-testid", "all-tools-page")
    .children(
      h.nav
        .class("mb-5 flex flex-wrap gap-1 text-sm text-ink-3")
        .attr("aria-label", "Breadcrumb")
        .children(
          h.a
            .class("text-ink-3 no-underline hover:text-ink hover:underline")
            .attr("href", "/")
            .children("Home"),
          h.span.attr("aria-hidden", "true").children(" / "),
          h.span.children("All tools"),
        ),
      PageHeader(h, {
        eyebrow: "Directory",
        title: "All tools",
        description:
          "Every page in the live catalog, grouped by its primary category. Open one and the work happens in this tab.",
        meta: `${TOOL_INDEX.length} tool pages · ${CATEGORIES.length} categories`,
        size: "page",
      }),
      h.div.class("flex flex-col gap-3 py-8").children(
        h.button
          .class(
            Html.classNames(
              "flex h-11 w-full max-w-xl items-center gap-2 rounded-[var(--radius-field)]",
              "border border-hairline bg-card px-3 text-sm text-ink-3 transition-colors",
              "hover:border-hairline-2 hover:text-ink",
            ),
          )
          .attr("type", "button")
          .on("click", props.onOpenSearch)
          .children(
            Icon(h, "search"),
            h.span.class("flex-1 text-left").children(`Search ${TOOL_INDEX.length} tools`),
            h.kbd
              .class(
                "rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px]",
              )
              .attr("aria-hidden", "true")
              .children("⌘K"),
          ),
        ...CATEGORIES.map((category) => {
          const tools = toolsByCategory(category.id)
          return h.section
            .key(category.id)
            .id(`category-${category.id}`)
            .class("scroll-mt-24 border-t border-hairline py-6")
            .children(
              h.div.class("mb-3 flex flex-wrap items-center justify-between gap-2").children(
                h.div.class("flex items-center gap-2").children(
                  h.span
                    .class("grid size-8 place-items-center rounded-[var(--radius-field)] border")
                    .style({
                      color: category.accent,
                      background: `${category.accent}14`,
                      borderColor: `${category.accent}33`,
                    })
                    .children(
                      Icon(h, isIconName(category.icon) ? category.icon : "folder", "size-4"),
                    ),
                  h.h2
                    .class("m-0 text-xl font-semibold tracking-tight text-ink")
                    .children(category.name),
                  h.span.class("font-mono text-[11px] text-ink-3").children(String(tools.length)),
                ),
                h.a
                  .class("text-xs font-medium text-accent no-underline hover:underline")
                  .attr("href", categoryHref(category.id))
                  .children("Open category"),
              ),
              tools.length === 0
                ? h.p.class("m-0 text-sm text-ink-3").children("No tool pages here yet.")
                : h.ul
                    .class("m-0 grid list-none gap-1 p-0 sm:grid-cols-2 lg:grid-cols-3")
                    .children(
                      ...tools.map((tool) =>
                        h.li
                          .key(tool.slug)
                          .children(
                            h.a
                              .class(
                                "flex min-h-11 flex-col justify-center rounded-[var(--radius-field)] border border-transparent px-3 py-1.5 no-underline transition-colors hover:border-hairline hover:bg-card hover:text-ink",
                              )
                              .attr("href", toolHref(tool.slug))
                              .children(
                                h.span
                                  .class("truncate text-sm font-medium text-ink-2")
                                  .children(tool.name),
                                h.span
                                  .class("truncate text-xs text-ink-3")
                                  .children(tool.description),
                              ),
                          ),
                      ),
                    ),
            )
        }),
      ),
    )
