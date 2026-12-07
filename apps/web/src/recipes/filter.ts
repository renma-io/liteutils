import type { RecipeSearchEntry } from "./types.ts"

export interface LibraryFilter {
  readonly query: string
  readonly category: string
  readonly favoritesOnly: boolean
}

export interface FilterableRecipe {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly stepNames: ReadonlyArray<string>
  readonly categories: ReadonlyArray<string>
}

const words = (value: string): ReadonlyArray<string> =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word.length > 0)

/**
 * Library filtering is plain substring-plus-word matching, not the ranked
 * palette: the cards are already a small local set, and every token in the
 * query must appear in the name, description or step names.
 */
export const matchesLibraryFilter = (
  recipe: FilterableRecipe,
  filter: LibraryFilter,
  favorites: ReadonlyArray<string>,
): boolean => {
  if (filter.favoritesOnly && !favorites.includes(recipe.id)) return false
  if (filter.category !== "all" && !recipe.categories.includes(filter.category)) return false
  const tokens = words(filter.query)
  if (tokens.length === 0) return true
  const haystack = [recipe.name, recipe.description, ...recipe.stepNames].join(" ").toLowerCase()
  return tokens.every((token) => haystack.includes(token))
}

/**
 * A shared recipe is imported as a new local copy. The helper exists for the
 * library and for chain-saved recipes that arrive from another tab.
 */
export const recipeHref = (entry: Pick<RecipeSearchEntry, "id" | "builtin">): string =>
  entry.builtin
    ? `/recipes/${encodeURIComponent(entry.id)}`
    : `/recipes/mine/${encodeURIComponent(entry.id)}`
