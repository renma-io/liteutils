import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { getCategory, getTool, toolHref } from "@liteutils/tools-catalog"
import { Icon } from "../Icon.ts"
import { toolIcon } from "../toolIcons.ts"
import { EmptyState, IconButton, PageHeader, buttonClassName, cardClassName } from "../ui/index.ts"

export interface FavoritesPageProps {
  /** Ordered newest-first; unknown or removed slugs are skipped. */
  readonly favorites: ReadonlyArray<string>
}

/**
 * `/favorites`: the local star list. It is a pure view over slugs from
 * `favoritesStore`; the App keeps the list fresh after a star change.
 */
const FavoritesPageView = <Msg>(h: Html.H<Msg>, props: FavoritesPageProps) => {
  const tools = props.favorites.flatMap((slug) => {
    const tool = getTool(slug)
    return tool === undefined ? [] : [tool]
  })

  return h.div
    .class("page favorites-page")
    .attr("data-testid", "favorites-page")
    .children(
      PageHeader(h, {
        eyebrow: "Your tools",
        title: "Favorites",
        description:
          "The tool pages you starred, kept in this browser. A star is a shortcut, not an account: clearing site data also clears this list.",
        meta:
          tools.length === 0
            ? "Nothing starred yet"
            : `${tools.length} starred ${tools.length === 1 ? "tool" : "tools"} · only on this device`,
        size: "page",
      }),
      tools.length === 0
        ? EmptyState(h, {
            variant: "plain",
            eyebrow: "Saved locally",
            title: "No favorites yet",
            titleAs: "h2",
            description:
              "Open any tool and press the star in its header. It will appear here and in the sidebar, even after a reload.",
            icon: Icon(h, "star", "size-6"),
            actions: h.a
              .class(buttonClassName({ variant: "secondary" }))
              .attr("href", "/tools")
              .children("Browse all tools"),
          }).attr("data-testid", "favorites-empty")
        : h.ul
            .class("m-0 grid list-none gap-2 py-8 sm:grid-cols-2")
            .attr("data-testid", "favorites-list")
            .children(
              ...tools.map((tool) => {
                const category = getCategory(tool.category)
                return h.li
                  .key(tool.slug)
                  .class(cardClassName({ padding: "sm", className: "flex items-start gap-3" }))
                  .children(
                    h.span
                      .class(
                        "grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border",
                      )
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
                    h.div
                      .class("min-w-0 flex-1")
                      .children(
                        h.a
                          .class(
                            "block truncate text-sm font-semibold text-ink no-underline hover:text-accent hover:underline",
                          )
                          .attr("href", toolHref(tool.slug))
                          .children(tool.name),
                        h.p
                          .class("m-0 mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-3")
                          .children(tool.description),
                        h.p
                          .class(
                            "m-0 mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3",
                          )
                          .children(category?.name ?? tool.category),
                      ),
                    IconButton(h, {
                      label: `Remove ${tool.name} from favorites`,
                      size: "lg",
                      variant: "quiet",
                    })
                      .attr("data-favorite-tool", tool.slug)
                      .attr("aria-pressed", "true")
                      .children(Icon(h, "star")),
                  )
              }),
            ),
    )
}

/**
 * The page is lazy in the shell so its list rendering stays out of the entry
 * chunk; the server still renders it complete before hydration.
 */
export const FavoritesPage = Html.component({
  name: "FavoritesPage",
  props: Schema.Struct({ favorites: Schema.Array(Schema.String) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => FavoritesPageView(h, { favorites: h.props.favorites }),
})
