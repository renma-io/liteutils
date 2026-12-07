import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { RecipeSearchEntry } from "../recipes/types.ts"

/**
 * The "Recipes using this tool" list is not needed for first paint and depends
 * on the local recipe rows loaded after hydration, so it ships in its own small
 * chunk rather than in the shell entry.
 */
const ToolRecipesView = Html.component({
  name: "ToolRecipes",
  props: Schema.Struct({
    slug: Schema.String,
    recipes: Schema.Array(RecipeSearchEntry),
  }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const usingThisTool = h.props.recipes
      .filter((recipe) => recipe.steps.includes(h.props.slug))
      .slice(0, 6)
    return h.section
      .attr("aria-labelledby", "recipes-with-tool")
      .children(
        h.h2
          .id("recipes-with-tool")
          .class("m-0 text-xl font-semibold tracking-tight text-ink")
          .children("Recipes using this tool"),
        usingThisTool.length === 0
          ? h.p
              .class("mt-2 max-w-[76ch] text-sm leading-relaxed text-ink-3")
              .children(
                "No saved recipe includes this page yet. Use Then → under a result, or build one from Recipes when you want to chain this step with another tool.",
              )
          : h.p
              .class("mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm")
              .children(
                ...usingThisTool.map((recipe) =>
                  h.a
                    .key(recipe.id)
                    .class("text-accent no-underline hover:underline")
                    .attr("href", recipe.href)
                    .attr("data-testid", "tool-recipe-link")
                    .children(recipe.name),
                ),
              ),
        h.a
          .class("mt-2 inline-flex text-sm font-medium text-accent no-underline hover:underline")
          .attr("href", "/recipes")
          .children("Open Recipes"),
      )
  },
})

export const ToolRecipes = ToolRecipesView
