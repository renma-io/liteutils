import { Html } from "effect/ui/html"
import type { CategoryId } from "@liteutils/domain"
import { getCategory, toolsByCategory } from "@liteutils/tools-catalog"
import { EmptyState, PageHeader } from "../ui/index.ts"
import { ToolCard } from "./ToolCard.ts"

export interface CategoryPageProps {
  readonly categoryId: CategoryId
}

/** `/category/:id`: the heading, count and every tool page in the category. */
export const CategoryPage = <Msg>(h: Html.H<Msg>, props: CategoryPageProps) => {
  const category = getCategory(props.categoryId)
  const tools = toolsByCategory(props.categoryId)

  return h.div.class("page category-page").children(
    h.nav
      .class("mb-5 flex flex-wrap gap-1 text-sm text-ink-3")
      .attr("aria-label", "Breadcrumb")
      .children(
        h.a
          .class("text-ink-3 no-underline hover:text-ink hover:underline")
          .attr("href", "/")
          .children("Home"),
        h.span.attr("aria-hidden", "true").children(" / "),
        h.span.children(category?.name ?? "Category"),
      ),
    PageHeader(h, {
      eyebrow: "Category",
      title: category?.name ?? "Tools",
      tagline: category?.tagline ?? "",
      taglineColor: category?.accent,
      description: category?.description ?? "",
      meta: `${tools.length} tools · every one runs in this tab`,
      size: "display",
      style: category === undefined ? {} : { "--drawer-accent": category.accent },
    }),
    h.section.class("py-8").children(
      tools.length === 0
        ? EmptyState(h, {
            variant: "plain",
            title: "No tool pages in this category yet.",
            description: "The catalog is still growing. Browse all tools to see what is live.",
            actions: h.a
              .class("text-sm font-medium text-accent no-underline hover:underline")
              .attr("href", "/tools")
              .children("Browse all tools"),
          })
        : h.div
            .class("grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4")
            .children(...tools.map((tool) => ToolCard(h, tool))),
    ),
  )
}
