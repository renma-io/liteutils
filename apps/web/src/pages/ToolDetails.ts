import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { toolHref, type CatalogTool } from "@liteutils/tools-catalog"
import { getToolDetail, relatedToolsDetailed } from "@liteutils/tools-catalog/details"

const RelatedList = <Msg>(h: Html.H<Msg>, related: ReadonlyArray<CatalogTool>) =>
  related.length === 0
    ? h.p.class("tool-copy-muted").children("No related tools yet.")
    : h.ul
        .class("related-list")
        .children(
          ...related.map((candidate) =>
            h.li
              .key(candidate.slug)
              .children(
                h.a
                  .class("related-link")
                  .attr("href", toolHref(candidate.slug))
                  .children(
                    h.span.class("min-w-0 truncate").children(candidate.name),
                    h.span.class("shrink-0 text-ink-4").children("→"),
                  ),
              ),
          ),
        )

/**
 * The page copy that needs the frozen FAQ slice. It is a lazy child of the
 * eager tool page, so the entry shell never carries `legacy-compat.json` and
 * the page state only grows by a slug. The prerenderer preloads it before
 * rendering, so the static FAQ and related links stay exact.
 */
export const ToolDetails = Html.component({
  name: "ToolDetails",
  props: Schema.Struct({ slug: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const tool = getToolDetail(h.props.slug)
    if (tool === undefined) return h.span.class("hidden")
    const related = relatedToolsDetailed(tool.slug)
    return h.div
      .class("tool-notes-extra")
      .children(
        h.section
          .attr("aria-labelledby", "questions")
          .children(
            h.h2.id("questions").class("tool-section-title").children("A question people ask"),
            h.details
              .class("faq-item")
              .children(
                h.summary.class("faq-summary").children(tool.faq.question),
                h.p.class("faq-answer").children(tool.faq.answer),
              ),
          ),
        h.section
          .attr("aria-labelledby", "related-tools")
          .children(
            h.h2.id("related-tools").class("tool-section-title").children("Related tools"),
            RelatedList(h, related),
          ),
      )
  },
})
