import { getTool, TOOL_INDEX } from "@liteutils/tools-catalog"
import { readRecipesV2 } from "../recipeStore.ts"
import type { RecipeSearchEntry } from "./types.ts"

const currentSlug = (slug: string): string => getTool(slug)?.slug ?? slug

/**
 * The local half of ⌘K and the tool-page recipe list. It is loaded lazily by
 * the shell after hydration, so the entry chunk never carries the recipe store,
 * fflate or the share codec. Built-in recipes come from the eager index and
 * keep `href` on their prerendered page.
 */
export const loadRecipeSearchEntries = (): ReadonlyArray<RecipeSearchEntry> => {
  const user = readRecipesV2().map((recipe): RecipeSearchEntry => {
    const steps = recipe.steps
      .filter((step) => step.off !== true)
      .map((step) => currentSlug(step.tool))
    return {
      id: recipe.id,
      name: recipe.name,
      steps,
      builtin: false,
      href: `/recipes/mine/${encodeURIComponent(recipe.id)}`,
    }
  })
  const builtin = TOOL_INDEX.filter((entry) => entry.kind === "recipe").map(
    (entry): RecipeSearchEntry => {
      const steps = [...(entry.steps ?? [])]
      return {
        id: entry.slug,
        name: entry.name,
        steps,
        builtin: true,
        href: `/recipes/${encodeURIComponent(entry.slug)}`,
      }
    },
  )
  return [...user, ...builtin]
}
