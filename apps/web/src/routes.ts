import { Schema } from "effect"
import { Route } from "effect/ui"
import { CATEGORY_IDS } from "@liteutils/domain"
import {
  ALL_CATEGORY_SLUGS,
  ALL_RECIPE_SLUGS,
  ALL_TOOL_SLUGS,
  categoryHref,
  recipeHref,
  toolHref,
} from "@liteutils/tools-catalog"

// ADR 0005 category URLs. The old drawer ids are 301 redirects in the
// generated `apps/web/public/_redirects`.
const CategoryParam = Schema.Literals(CATEGORY_IDS)

/**
 * Trailing slashes are deliberate: HtmlServerVite writes `<path>.html`, or
 * `<path>/index.html` when the path ends in `/`. The latter is what static
 * hosts serve cleanly as `/tools/json-format`.
 */
export const AppRoute = Route.union({
  Home: Route.make("/"),
  AllTools: Route.make("/tools"),
  Favorites: Route.make("/favorites"),
  Recent: Route.make("/recent"),
  Privacy: Route.make("/privacy"),
  Desk: Route.make("/desk"),
  Stacks: Route.make("/stacks"),
  StackDetail: Route.make("/stacks/:id", {
    params: { id: Schema.String },
  }),
  Recipes: Route.make("/recipes"),
  RecipeNew: Route.make("/recipes/new"),
  RecipeEdit: Route.make("/recipes/edit/:id", {
    params: { id: Schema.String },
  }),
  RecipeMineEdit: Route.make("/recipes/mine/:id/edit", {
    params: { id: Schema.String },
  }),
  RecipeMine: Route.make("/recipes/mine/:id", {
    params: { id: Schema.String },
  }),
  /** Built-in recipes are prerendered here in Phase 6.8. */
  RecipeBuiltin: Route.make("/recipes/:slug", {
    params: { slug: Schema.String },
  }),
  Category: Route.make("/category/:category", {
    params: { category: CategoryParam },
  }),
  Tool: Route.make("/tools/:slug", {
    params: { slug: Schema.String },
  }),
  /** Development-only renderer galleries. Never added to PRERENDER_PATHS. */
  Dev: Route.make("/dev/blocks"),
  DevFields: Route.make("/dev/fields"),
  DevJob: Route.make("/dev/job"),
  DevStacks: Route.make("/dev/stacks"),
  NotFound: Route.make("/*"),
})

export const PRERENDER_PATHS: ReadonlyArray<string> = [
  AppRoute.Home.href(),
  AppRoute.AllTools.href(),
  AppRoute.Favorites.href(),
  AppRoute.Recent.href(),
  AppRoute.Privacy.href(),
  AppRoute.Desk.href(),
  AppRoute.Stacks.href(),
  AppRoute.Recipes.href(),
  AppRoute.RecipeNew.href(),
  ...ALL_CATEGORY_SLUGS.map((category) => categoryHref(category)),
  ...ALL_TOOL_SLUGS.map((slug) => toolHref(slug)),
  ...ALL_RECIPE_SLUGS.map((slug) => recipeHref(slug)),
  // The e2e build keeps one development seed route available; the production
  // build never emits this page or its chunk.
  ...(import.meta.env.MODE === "e2e" ? [AppRoute.DevStacks.href()] : []),
  "/404",
]
