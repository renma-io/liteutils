import { Html } from "effect/ui/html"
import { getCategory, toolHref, type CatalogTool } from "@liteutils/tools-catalog"
import { Icon } from "../Icon.ts"
import { toolIcon } from "../toolIcons.ts"
import { cardClassName } from "../ui/index.ts"

/** One tool page card, shared by the home, category and all-tools pages. */
export const ToolCard = <Msg>(h: Html.H<Msg>, tool: CatalogTool) => {
  const category = getCategory(tool.category)
  return h.a
    .key(tool.slug)
    .class(
      cardClassName({
        variant: "interactive",
        padding: "md",
        className: "tool-card group flex min-h-[124px] flex-col gap-2",
      }),
    )
    .attr("href", toolHref(tool.slug))
    .attr("data-tool-card", tool.slug)
    .children(
      h.span
        .class("grid size-9 place-items-center rounded-[var(--radius-field)] border")
        .style(
          category === undefined
            ? {}
            : {
                color: category.accent,
                background: `${category.accent}14`,
                borderColor: `${category.accent}33`,
              },
        )
        .children(Icon(h, toolIcon(tool), "size-5")),
      h.h3
        .class("text-[15px] font-semibold leading-snug tracking-tight text-ink")
        .children(tool.name),
      h.p
        .class("m-0 line-clamp-2 text-[13px] leading-relaxed text-ink-3")
        .children(tool.description),
    )
}
