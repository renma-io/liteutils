import { Schema } from "effect"

/**
 * The small, serializable row the shell keeps for ⌘K and the "Recipes using
 * this tool" list. Recipes themselves stay in localStorage; the shell only
 * holds what search and navigation need after hydration.
 */
export const RecipeSearchEntry = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** Current preset slugs, in step order, with disabled steps removed. */
  steps: Schema.Array(Schema.String),
  builtin: Schema.Boolean,
  href: Schema.String,
})
export type RecipeSearchEntry = typeof RecipeSearchEntry.Type
