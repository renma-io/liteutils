import { normalizeRecipe, type Recipe } from "@liteutils/flow"
import { getBuiltinRecipe } from "@liteutils/recipes"
import { recipeCatalog } from "../flow/catalog.ts"
import { readRecipesV2, writeRecipesV2 } from "../recipeStore.ts"
import { builtinToRecipe } from "./builtin.ts"

/**
 * Save an editable copy of a public recipe. The built-in stays read-only and
 * is never copied into storage unless the visitor asks for this.
 */
export const customizeBuiltin = async (slug: string): Promise<Recipe> => {
  const definition = getBuiltinRecipe(slug)
  if (definition === undefined) throw new Error("That built-in recipe does not exist.")
  const now = Date.now()
  const base = builtinToRecipe(definition)
  const { builtinSlug: _builtinSlug, ...rest } = base
  const normalized = await normalizeRecipe(
    {
      ...rest,
      id: crypto.randomUUID(),
      origin: "user",
      createdAt: now,
      updatedAt: now,
    },
    recipeCatalog,
  )
  writeRecipesV2([...readRecipesV2(), normalized])
  return normalized
}
