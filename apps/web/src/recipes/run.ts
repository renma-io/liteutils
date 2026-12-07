import { normalizeRecipe, type Recipe } from "@liteutils/flow"
import { BUILTIN_RECIPES, getBuiltinRecipe } from "@liteutils/recipes"
import { getTool } from "@liteutils/tools-catalog"
import { recipeCatalog } from "../flow/catalog.ts"
import { editorStepInfo, ensureEditorRecipe, stepValues } from "../flow/editor.ts"
import { readRecipesV2 } from "../recipeStore.ts"
import { builtinToRecipe } from "./builtin.ts"

export interface RelatedRecipe {
  readonly id: string
  readonly name: string
  readonly href: string
}

export interface RecipeCopyView {
  readonly howTo: ReadonlyArray<string>
  readonly faq: ReadonlyArray<{ readonly q: string; readonly a: string }>
}

export interface LoadedRunRecipe {
  readonly recipe: Recipe | null
  readonly missing: boolean
  readonly related: ReadonlyArray<RelatedRecipe>
  readonly builtin: boolean
  readonly copy: RecipeCopyView | null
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
 * Hydration materializes each preset's defaults and locked values after the
 * field metadata loads, so a built-in page can render its copy synchronously
 * and still show the full run values on the first interactive frame.
 */
const materializeRecipe = (recipe: Recipe): Recipe => ({
  ...recipe,
  steps: recipe.steps.map((step) => {
    const info = editorStepInfo(step)
    if (info === undefined) return step
    const values = { ...stepValues(step, info) }
    for (const key of info.locked) values[key] = info.defaults[key]
    return { ...step, v: info.version, values }
  }),
})

const relatedBuiltins = (recipe: Recipe): ReadonlyArray<RelatedRecipe> => {
  const own = new Set(recipe.steps.filter((step) => step.off !== true).map((step) => step.tool))
  return BUILTIN_RECIPES.filter((candidate) => candidate.slug !== recipe.id)
    .filter((candidate) => candidate.steps.some((step) => own.has(step.tool)))
    .slice(0, 4)
    .map((candidate) => ({
      id: candidate.slug,
      name: candidate.name,
      href: `/recipes/${encodeURIComponent(candidate.slug)}`,
    }))
}

/**
 * Load a user recipe for the run page, normalize it, and warm every step's
 * field cache so ask-on-run controls render on the first frame. A built-in
 * comes from the generated index and the authored definitions instead of
 * localStorage, and is never copied into storage unless customized.
 */
export const loadRunRecipe = async (
  id: string,
  options: { readonly builtin?: boolean } = {},
): Promise<LoadedRunRecipe> => {
  if (options.builtin === true) {
    const definition = getBuiltinRecipe(id)
    if (definition === undefined) {
      return { recipe: null, missing: true, related: [], builtin: true, copy: null }
    }
    let recipe = builtinToRecipe(definition)
    try {
      recipe = await normalizeRecipe(recipe, recipeCatalog)
    } catch {
      // The generator already validated the definition; keep it runnable.
    }
    await ensureEditorRecipe(recipe)
    recipe = materializeRecipe(recipe)
    return {
      recipe,
      missing: false,
      related: relatedBuiltins(recipe),
      builtin: true,
      copy: {
        howTo: [...definition.copy.howTo],
        faq: definition.copy.faq.map((entry) => ({ q: entry.q, a: entry.a })),
      },
    }
  }
  const stored = readRecipesV2()
  const found = stored.find((recipe) => recipe.id === id)
  if (found === undefined) {
    return { recipe: null, missing: true, related: [], builtin: false, copy: null }
  }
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
    copy: null,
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
