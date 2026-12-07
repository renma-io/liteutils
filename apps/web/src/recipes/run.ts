import { normalizeRecipe, type Recipe } from "@liteutils/flow"
import { getTool } from "@liteutils/tools-catalog"
import { recipeCatalog } from "../flow/catalog.ts"
import { ensureEditorRecipe } from "../flow/editor.ts"
import { readRecipesV2 } from "../recipeStore.ts"

export interface RelatedRecipe {
  readonly id: string
  readonly name: string
  readonly href: string
}

export interface LoadedRunRecipe {
  readonly recipe: Recipe | null
  readonly missing: boolean
  readonly related: ReadonlyArray<RelatedRecipe>
  readonly builtin: boolean
}

const relatedFor = (recipe: Recipe, all: ReadonlyArray<Recipe>): ReadonlyArray<RelatedRecipe> => {
  const own = new Set(recipe.steps.filter((step) => step.off !== true).map((step) => step.tool))
  return all
    .filter((candidate) => candidate.id !== recipe.id)
    .filter((candidate) => candidate.steps.some((step) => step.off !== true && own.has(step.tool)))
    .slice(0, 4)
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      href: `/recipes/mine/${encodeURIComponent(candidate.id)}`,
    }))
}

/**
 * Load a user recipe for the run page, normalize it, and warm every step's
 * field cache so ask-on-run controls render on the first frame. Built-in
 * recipe definitions arrive with Phase 6.8; the index route is recognized now
 * so its URLs never fall through to the library.
 */
export const loadRunRecipe = async (
  id: string,
  options: { readonly builtin?: boolean } = {},
): Promise<LoadedRunRecipe> => {
  if (options.builtin === true) {
    return { recipe: null, missing: true, related: [], builtin: true }
  }
  const stored = readRecipesV2()
  const found = stored.find((recipe) => recipe.id === id)
  if (found === undefined) return { recipe: null, missing: true, related: [], builtin: false }
  let recipe: Recipe
  try {
    recipe = await normalizeRecipe(found, recipeCatalog)
  } catch {
    recipe = found
  }
  await ensureEditorRecipe(recipe)
  // The run page only needs the step names for analogous recipes; use the
  // stored copy rather than normalizing every candidate.
  return {
    recipe,
    missing: false,
    related: relatedFor(recipe, stored),
    builtin: false,
  }
}

/** The lowercase step summary in the header: "Resize Image › Image Converter". */
export const stepSummary = (recipe: Recipe, limit = 4): string => {
  const names = recipe.steps
    .filter((step) => step.off !== true)
    .flatMap((step) => {
      const tool = getTool(step.tool)
      return tool === undefined ? [step.tool] : [tool.name]
    })
  if (names.length <= limit) return names.join(" › ")
  return `${names.slice(0, limit).join(" › ")} › …`
}
