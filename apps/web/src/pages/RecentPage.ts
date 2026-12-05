import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { getCategory, getTool, toolHref } from "@liteutils/tools-catalog"
import { HistoryState } from "../historyStore.ts"
import { Icon } from "../Icon.ts"
import { toolIcon } from "../toolIcons.ts"
import { EmptyState, PageHeader, buttonClassName, cardClassName } from "../ui/index.ts"

export interface RecentPageProps {
  /** The local history list, newest first. File bodies live in the Desk. */
  readonly history: HistoryState
}

const formatWhen = (at: number): string =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(at)

/**
 * `/recent`: the local trail of tool visits and touched Desk files from
 * `historyStore`. It is a pure view; the App loads and refreshes the list.
 */
const RecentPageView = <Msg>(h: Html.H<Msg>, props: RecentPageProps) => {
  const tools = props.history.tools.flatMap((item) => {
    const tool = getTool(item.slug)
    return tool === undefined ? [] : [{ tool, at: item.at }]
  })
  const files = props.history.files
  const empty = tools.length === 0 && files.length === 0

  return h.div
    .class("page recent-page")
    .attr("data-testid", "recent-page")
    .children(
      PageHeader(h, {
        eyebrow: "Your tools",
        title: "Recent",
        description:
          "Tool pages you opened and files you touched, newest first. This trail stays in this browser and never becomes a profile on a server.",
        meta: empty
          ? "Nothing recent yet"
          : `${tools.length} ${tools.length === 1 ? "tool" : "tools"} · ${files.length} ${files.length === 1 ? "file" : "files"} · only on this device`,
        size: "page",
      }),
      empty
        ? EmptyState(h, {
            variant: "plain",
            eyebrow: "Saved locally",
            title: "Nothing recent yet",
            titleAs: "h2",
            description:
              "Open a tool page and it appears here with a link back. Files you touch on the Desk join the same local trail.",
            icon: Icon(h, "clock", "size-6"),
            actions: h.a
              .class(buttonClassName({ variant: "secondary" }))
              .attr("href", "/tools")
              .children("Browse all tools"),
          }).attr("data-testid", "recent-empty")
        : h.div.class("flex flex-col gap-8 py-8").children(
            tools.length === 0
              ? null
              : h.section
                  .attr("aria-labelledby", "recent-tools-heading")
                  .attr("data-testid", "recent-tools")
                  .children(
                    h.h2
                      .id("recent-tools-heading")
                      .class("m-0 text-xl font-semibold tracking-tight text-ink")
                      .children("Recent tools"),
                    h.ul.class("m-0 mt-3 grid list-none gap-1 p-0 sm:grid-cols-2").children(
                      ...tools.map(({ tool, at }) => {
                        const category = getCategory(tool.category)
                        return h.li.key(tool.slug).children(
                          h.a
                            .class(
                              "flex min-h-11 items-center gap-3 rounded-[var(--radius-field)] border border-transparent px-3 py-1.5 no-underline transition-colors hover:border-hairline hover:bg-card hover:text-ink",
                            )
                            .attr("href", toolHref(tool.slug))
                            .attr("data-recent-tool", tool.slug)
                            .children(
                              h.span
                                .class("text-ink-3")
                                .children(Icon(h, toolIcon(tool), "size-4")),
                              h.span
                                .class("min-w-0 flex-1")
                                .children(
                                  h.span
                                    .class("block truncate text-sm font-medium text-ink-2")
                                    .children(tool.name),
                                  h.span
                                    .class("block truncate text-xs text-ink-3")
                                    .children(category?.name ?? tool.category),
                                ),
                              h.span
                                .class("shrink-0 font-mono text-[10px] text-ink-4")
                                .children(formatWhen(at)),
                            ),
                        )
                      }),
                    ),
                  ),
            files.length === 0
              ? null
              : h.section
                  .attr("aria-labelledby", "recent-files-heading")
                  .attr("data-testid", "recent-files")
                  .children(
                    h.h2
                      .id("recent-files-heading")
                      .class("m-0 text-xl font-semibold tracking-tight text-ink")
                      .children("Recent files"),
                    h.ul.class("m-0 mt-3 grid list-none gap-1 p-0 sm:grid-cols-2").children(
                      ...files.map((file) =>
                        h.li.key(file.id).children(
                          h.a
                            .class(
                              cardClassName({
                                padding: "sm",
                                className:
                                  "flex min-h-11 items-center gap-3 no-underline hover:bg-surface",
                              }),
                            )
                            .attr("href", "/desk")
                            .attr("data-recent-file", file.id)
                            .children(
                              h.span.class("text-ink-3").children(Icon(h, "file", "size-4")),
                              h.span
                                .class("min-w-0 flex-1 truncate text-sm font-medium text-ink-2")
                                .children(file.name),
                              h.span
                                .class("shrink-0 font-mono text-[10px] text-ink-4")
                                .children(formatWhen(file.at)),
                              h.span.class("sr-only").children("Open the Desk"),
                            ),
                        ),
                      ),
                    ),
                    h.a
                      .class(
                        "mt-3 inline-flex text-sm font-medium text-accent no-underline hover:underline",
                      )
                      .attr("href", "/desk")
                      .children("Open the Desk"),
                  ),
          ),
    )
}

/**
 * The page is lazy in the shell so its history rendering stays out of the
 * entry chunk; the server still renders it complete before hydration.
 */
export const RecentPage = Html.component({
  name: "RecentPage",
  props: Schema.Struct({ history: HistoryState }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => RecentPageView(h, { history: h.props.history }),
})
