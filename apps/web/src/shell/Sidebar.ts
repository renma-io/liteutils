import { Html } from "effect/ui/html"
import type { Category, CategoryId } from "@liteutils/domain"
import {
  CATEGORIES,
  TOOL_INDEX,
  categoryHref,
  getTool,
  toolHref,
  toolsByCategory,
  type CatalogTool,
} from "@liteutils/tools-catalog"
import { REPO_URL } from "../github.ts"
import type { HistoryState } from "../historyStore.ts"
import { Icon, isIconName } from "../Icon.ts"
import type { AppRoute } from "../routes.ts"
import { IconButton } from "../ui/index.ts"

export interface SidebarActions<Msg> {
  /** Open the ⌘K palette. */
  readonly openSearch: NoInfer<Msg>
  /** Close the mobile drawer after a navigation. */
  readonly closeMobile: NoInfer<Msg>
  /** Dismiss the service-worker update prompt. */
  readonly dismissUpdate: NoInfer<Msg>
}

export interface SidebarProps<Msg> extends SidebarActions<Msg> {
  readonly route: typeof AppRoute.Type
  readonly favorites: ReadonlyArray<string>
  readonly history: HistoryState
  readonly online: boolean
  readonly updateReady: boolean
  readonly installAvailable: boolean
  /** The drawer copy keeps the brand visible next to its close button. */
  readonly mobile?: boolean | undefined
}

/** Keep the two personal lists short; their pages hold the full lists. */
const SIDEBAR_LIST_LIMIT = 4

const activeCategoryOf = (route: typeof AppRoute.Type): CategoryId | undefined => {
  if (route._tag === "Category") return route.params.category
  if (route._tag === "Tool") return getTool(route.params.slug)?.category
  return undefined
}

const activeSlugOf = (route: typeof AppRoute.Type): string | undefined =>
  route._tag === "Tool" ? route.params.slug : undefined

const navLinkClass = (active: boolean): string =>
  Html.classNames("nav-link", active ? "is-active" : "")

const sectionLabelClass = "sidebar-section"

const categoryIcon = (category: Category) => (isIconName(category.icon) ? category.icon : "folder")

const categoryTile = <Msg>(h: Html.H<Msg>, category: Category) =>
  h.span
    .class("sidebar-tile")
    .style({
      color: category.accent,
      background: `${category.accent}14`,
      borderColor: `${category.accent}33`,
    })
    .children(Icon(h, categoryIcon(category), "size-3.5"))

const searchButton = <Msg>(h: Html.H<Msg>, actions: SidebarActions<Msg>) =>
  h.button
    .class("sidebar-search")
    .attr("type", "button")
    .attr("data-testid", "sidebar-search")
    .on("click", actions.openSearch)
    .children(
      Icon(h, "search"),
      h.span.class("flex-1 text-left").children("Search tools"),
      h.kbd.class("sidebar-kbd").attr("aria-hidden", "true").children("⌘K"),
    )

const sidebarBrand = <Msg>(h: Html.H<Msg>) =>
  h.a
    .class("sidebar-brand")
    .attr("href", "/")
    .children(
      h.span.class("sidebar-brand-mark").children("L"),
      h.span.class("sidebar-brand-name").children("Liteutils"),
    )

const pwaRow = <Msg>(h: Html.H<Msg>, props: SidebarProps<Msg>) => {
  const update = props.updateReady
    ? h.div
        .class("flex items-center gap-1.5")
        .children(
          h.button
            .class("sidebar-notice")
            .attr("type", "button")
            .attr("data-update-app", "")
            .attr("aria-label", "Update available. Reload to apply the update.")
            .attr("title", "Reload to apply the update. Desk files stay on this device.")
            .children(
              h.span.class("size-1.5 rounded-full bg-ok"),
              h.span.children("Update available · reload"),
            ),
          h.button
            .class("sidebar-dismiss")
            .attr("type", "button")
            .attr("data-dismiss-update", "")
            .attr("aria-label", "Dismiss update notification")
            .on("click", props.dismissUpdate)
            .children("×"),
        )
    : null

  return h.div
    .class("flex flex-col gap-2")
    .children(
      update,
      props.installAvailable
        ? h.button
            .class("sidebar-notice")
            .attr("type", "button")
            .attr("data-install-app", "")
            .attr("aria-label", "Install app")
            .attr("title", "Install Liteutils for offline use. Files stay on this device.")
            .children(h.span.class("size-1.5 rounded-full bg-ok"), h.span.children("Install app"))
        : null,
    )
}

/**
 * The persistent 256 px sidebar from UI_SPEC §1. It is a pure view: the App
 * owns the palette, drawer and PWA state and passes the messages back in.
 */
export const SidebarContent = <Msg>(h: Html.H<Msg>, props: SidebarProps<Msg>) => {
  const activeCategory = activeCategoryOf(props.route)
  const activeSlug = activeSlugOf(props.route)

  const link = (href: string, label: string, icon: Parameters<typeof Icon>[1], active: boolean) =>
    h.a
      .class(navLinkClass(active))
      .attr("href", href)
      .attr("aria-current", active ? "page" : undefined)
      .on("click", props.closeMobile)
      .children(Icon(h, icon), h.span.attr("data-nav-label", "").children(label))

  const savedToolLink = (tool: CatalogTool, dataAttribute: string) =>
    h.a
      .key(tool.slug)
      .class("sidebar-saved-link")
      .attr("href", toolHref(tool.slug))
      .attr("aria-current", tool.slug === activeSlug ? "page" : undefined)
      .attr(dataAttribute, tool.slug)
      .attr("title", tool.name)
      .on("click", props.closeMobile)
      .children(h.span.class("truncate").children(tool.name))

  const savedList = (
    label: "Favorites" | "Recent",
    icon: Parameters<typeof Icon>[1],
    tools: ReadonlyArray<CatalogTool>,
    total: number,
    href: string,
    dataAttribute: string,
    testId: string,
  ) =>
    h.div
      .class("flex flex-col")
      .attr("data-testid", testId)
      .children(
        link(href, label, icon, props.route._tag === label),
        tools.length === 0
          ? null
          : h.div.class("sidebar-personal-list").children(
              ...tools.map((tool) => savedToolLink(tool, dataAttribute)),
              total > tools.length
                ? h.a
                    .class("sidebar-all-link")
                    .attr("href", href)
                    .on("click", props.closeMobile)
                    .children(`All ${total}`, Icon(h, "arrow-right", "size-3"))
                : null,
            ),
      )

  const favoriteSlugs = props.favorites.flatMap((slug) => {
    const tool = getTool(slug)
    return tool === undefined ? [] : [tool]
  })
  const recentSlugs = props.history.tools.flatMap((item) => {
    const tool = getTool(item.slug)
    return tool === undefined ? [] : [tool]
  })
  const favoriteTools = favoriteSlugs.slice(0, SIDEBAR_LIST_LIMIT)
  const recentTools = recentSlugs.slice(0, SIDEBAR_LIST_LIMIT)

  return h.div.class("flex min-h-full flex-col gap-5 px-3 pb-4 pt-3").children(
    h.div
      .class("flex items-center justify-between gap-2 px-1")
      .children(
        sidebarBrand(h),
        props.mobile
          ? h.a
              .class(
                "rounded-md px-2 py-1 text-xs font-medium text-ink-3 no-underline hover:bg-surface hover:text-ink",
              )
              .attr("href", "/")
              .on("click", props.closeMobile)
              .children("Home")
          : null,
      ),
    h.div.class("flex flex-col").children(
      searchButton(h, props),
      h.nav
        .class("mt-4 flex flex-col gap-0.5")
        .attr("aria-label", "Primary")
        .children(
          link("/", "Home", "home", props.route._tag === "Home"),
          link("/tools", "All tools", "grid", props.route._tag === "AllTools"),
        ),
      h.nav
        .class("mt-1 flex flex-col gap-0.5")
        .attr("aria-label", "Your tools")
        .children(
          savedList(
            "Favorites",
            "star",
            favoriteTools,
            favoriteSlugs.length,
            "/favorites",
            "data-sidebar-favorite",
            "sidebar-favorites",
          ),
          savedList(
            "Recent",
            "clock",
            recentTools,
            recentSlugs.length,
            "/recent",
            "data-sidebar-recent",
            "sidebar-recent",
          ),
        ),
      h.div.class("my-3 border-t border-hairline"),
      h.p.class(sectionLabelClass).children("Your files"),
      h.nav
        .class("mt-1 flex flex-col gap-0.5")
        .attr("aria-label", "Your files")
        .children(
          link("/desk", "Desk", "folder", props.route._tag === "Desk"),
          link(
            "/stacks",
            "Stacks",
            "layers",
            props.route._tag === "Stacks" || props.route._tag === "StackDetail",
          ),
          link(
            "/recipes",
            "Recipes",
            "list",
            props.route._tag === "Recipes" ||
              props.route._tag === "RecipeNew" ||
              props.route._tag === "RecipeEdit" ||
              props.route._tag === "RecipeMineEdit",
          ),
        ),
      h.div.class("my-3 border-t border-hairline"),
      h.p.class(sectionLabelClass).children("Categories"),
      h.nav
        .class("mt-1 flex flex-col gap-0.5")
        .attr("aria-label", "Categories")
        .children(
          ...CATEGORIES.map((category) => {
            const tools = toolsByCategory(category.id)
            const active = category.id === activeCategory
            const featured = tools.filter((tool) => tool.featured).slice(0, 4)
            const shown = featured.length > 0 ? featured : tools.slice(0, 3)
            return h.div
              .key(category.id)
              .class("flex flex-col")
              .children(
                h.a
                  .class("sidebar-category")
                  .attr("href", categoryHref(category.id))
                  .attr("aria-current", active ? "page" : undefined)
                  .attr("data-category", category.id)
                  .on("click", props.closeMobile)
                  .children(
                    categoryTile(h, category),
                    h.span
                      .class("sidebar-label")
                      .attr("data-nav-label", "")
                      .children(category.name),
                    h.span
                      .class("sidebar-count")
                      .attr("data-category-count", category.id)
                      .children(String(tools.length)),
                    Icon(h, active ? "chevron-down" : "chevron-right", "sidebar-chevron"),
                  ),
                active
                  ? h.div.class("sidebar-expand").children(
                      ...shown.map((tool) =>
                        h.a
                          .key(tool.slug)
                          .class("sidebar-saved-link")
                          .attr("href", toolHref(tool.slug))
                          .attr("aria-current", tool.slug === activeSlug ? "page" : undefined)
                          .attr("title", tool.name)
                          .on("click", props.closeMobile)
                          .children(h.span.class("truncate").children(tool.name)),
                      ),
                      h.a
                        .class("sidebar-all-link")
                        .attr("href", categoryHref(category.id))
                        .on("click", props.closeMobile)
                        .children(`All ${tools.length}`, Icon(h, "arrow-right", "size-3")),
                    )
                  : null,
              )
          }),
        ),
    ),
    h.div.class("mt-auto flex flex-col gap-2 border-t border-hairline pt-3").children(
      pwaRow(h, props),
      h.div.class("flex items-center justify-between gap-2").children(
        h.a
          .class("sidebar-privacy")
          .attr("href", "/privacy")
          .on("click", props.closeMobile)
          .children(
            h.span
              .class(Html.classNames("size-1.5 rounded-full", props.online ? "bg-ok" : "bg-warn"))
              .attr("aria-hidden", "true"),
            h.span.children("0 uploads · works offline"),
          ),
        IconButton(h, { label: "Switch theme", size: "sm" })
          .attr("data-theme-toggle", "")
          .children(
            h.span.class("dark:hidden").children("☀"),
            h.span.class("hidden dark:inline").children("☾"),
          ),
      ),
      h.a
        .class("sidebar-privacy")
        .attr("href", REPO_URL)
        .attr("target", "_blank")
        .attr("rel", "noopener noreferrer")
        .attr("data-testid", "github-link")
        .children(Icon(h, "github", "size-3.5"), h.span.children("Open source · Star on GitHub")),
      h.p
        .class("sidebar-version")
        .children(`${TOOL_INDEX.length} tools · ${CATEGORIES.length} categories`),
    ),
  )
}

/** The desktop sidebar. Below 1024 px the same content lives in MobileNav. */
export const Sidebar = <Msg>(h: Html.H<Msg>, props: SidebarProps<Msg>) =>
  h.aside
    .class(
      Html.classNames(
        "fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r border-hairline",
        "bg-canvas-2 lg:flex",
      ),
    )
    .attr("data-testid", "sidebar")
    .attr("aria-label", "Liteutils navigation")
    .children(SidebarContent(h, props))

export const activeCategoryId = activeCategoryOf
