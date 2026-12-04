import { Schema } from "effect"
import { getTool } from "@liteutils/tools-catalog"

export const RecipeStep = Schema.Struct({
  id: Schema.String,
  toolSlug: Schema.String,
  options: Schema.Record(Schema.String, Schema.String),
})
export type RecipeStep = typeof RecipeStep.Type

export const Recipe = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  steps: Schema.Array(RecipeStep),
  createdAt: Schema.Finite,
})
export type Recipe = typeof Recipe.Type

const STORAGE_KEY = "liteutils-recipes-v1"

const step = (toolSlug: string): RecipeStep => {
  const tool = getTool(toolSlug)
  return {
    id: crypto.randomUUID(),
    toolSlug,
    options: Object.fromEntries(
      (tool?.fields ?? [])
        .filter((field) => field.defaultValue !== undefined)
        .map((field) => [field.id, field.defaultValue ?? ""]),
    ),
  }
}

const starter = (id: string, name: string, slugs: ReadonlyArray<string>): Recipe => ({
  id,
  name,
  steps: slugs.map(step),
  createdAt: 0,
})

export const STARTER_RECIPES: ReadonlyArray<Recipe> = [
  starter("starter-clean-dataset", "Clean dataset", [
    "csv-cleaner",
    "csv-to-json",
    "json-format",
  ]),
  starter("starter-redact-tidy", "Redact and tidy", ["text-redactor", "text-cleaner", "word-count"]),
  starter("starter-title-workshop", "Title workshop", ["slug-generator", "case-converter", "word-count"]),
  starter("starter-json-handoff", "JSON handoff", ["json-format", "json-to-csv", "csv-cleaner"]),
]

const hasStorage = (): boolean => typeof localStorage !== "undefined"

export const listRecipes = (): ReadonlyArray<Recipe> => {
  if (!hasStorage()) return STARTER_RECIPES
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_RECIPES))
      return STARTER_RECIPES
    }
    const decoded = Schema.decodeUnknownSync(Schema.Array(Recipe))(JSON.parse(raw))
    return decoded
  } catch {
    return STARTER_RECIPES
  }
}

const persist = (recipes: ReadonlyArray<Recipe>): void => {
  if (!hasStorage()) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes))
  } catch {
    // A full or disabled localStorage leaves the in-memory list usable.
  }
}

export const saveRecipe = (recipe: Recipe): ReadonlyArray<Recipe> => {
  const existing = listRecipes()
  const index = existing.findIndex((candidate) => candidate.id === recipe.id)
  const next =
    index === -1
      ? [...existing, recipe]
      : existing.map((candidate) => (candidate.id === recipe.id ? recipe : candidate))
  persist(next)
  return next
}

export const deleteRecipe = (id: string): ReadonlyArray<Recipe> => {
  const next = listRecipes().filter((recipe) => recipe.id !== id)
  persist(next)
  return next
}

export const newRecipe = (): Recipe => ({
  id: crypto.randomUUID(),
  name: "Untitled recipe",
  steps: [step("json-format")],
  createdAt: Date.now(),
})

export const encodeRecipe = (recipe: Recipe): string => {
  const json = JSON.stringify({ name: recipe.name, steps: recipe.steps.map((entry) => ({ toolSlug: entry.toolSlug, options: entry.options })) })
  return btoa(unescape(encodeURIComponent(json)))
}

export const parseRecipeJson = (value: string): Recipe | null => {
  try {
    const decoded = Schema.decodeUnknownSync(
      Schema.Struct({
        name: Schema.String,
        steps: Schema.Array(
          Schema.Struct({
            toolSlug: Schema.String,
            options: Schema.Record(Schema.String, Schema.String),
          }),
        ),
      }),
    )(JSON.parse(value))
    return {
      id: crypto.randomUUID(),
      name: decoded.name,
      steps: decoded.steps.map((entry) => ({
        id: crypto.randomUUID(),
        toolSlug: entry.toolSlug,
        options: entry.options,
      })),
      createdAt: Date.now(),
    }
  } catch {
    return null
  }
}

export const decodeRecipe = (value: string): Recipe | null => {
  try {
    return parseRecipeJson(decodeURIComponent(escape(atob(value))))
  } catch {
    return null
  }
}

export const sharedRecipeFromHash = (): Recipe | null => {
  if (typeof window === "undefined") return null
  const match = /(?:^#|&)recipe=([^&]+)/.exec(window.location.hash)
  return match?.[1] === undefined ? null : decodeRecipe(match[1])
}
