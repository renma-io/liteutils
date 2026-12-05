import { Schema } from "effect"
import { Route } from "effect/ui"
import { LEGACY_DRAWER_IDS } from "@liteutils/domain"
import {
  ALL_CATEGORY_SLUGS,
  ALL_TOOL_SLUGS,
  categoryHref,
  toolHref,
} from "@liteutils/tools-catalog"

// The drawer URLs stay live until Phase 2.4 re-points the catalog at the
// generated index and answers these paths with the new category redirects.
const CategoryParam = Schema.Literals(LEGACY_DRAWER_IDS)

/**
 * Trailing slashes are deliberate: HtmlServerVite writes `<path>.html`, or
 * `<path>/index.html` when the path ends in `/`. The latter is what static
 * hosts serve cleanly as `/tools/json-format`.
 */
export const AppRoute = Route.union({
  Home: Route.make("/"),
  Desk: Route.make("/desk"),
  Stacks: Route.make("/stacks"),
  Recipes: Route.make("/recipes"),
  Category: Route.make("/category/:category", {
    params: { category: CategoryParam },
  }),
  Tool: Route.make("/tools/:slug", {
    params: { slug: Schema.String },
  }),
  NotFound: Route.make("/*"),
})

export const PRERENDER_PATHS: ReadonlyArray<string> = [
  AppRoute.Home.href(),
  AppRoute.Desk.href(),
  AppRoute.Stacks.href(),
  AppRoute.Recipes.href(),
  ...ALL_CATEGORY_SLUGS.map((category) => categoryHref(category)),
  ...ALL_TOOL_SLUGS.map((slug) => toolHref(slug)),
  "/404",
]
