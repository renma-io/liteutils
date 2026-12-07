import { Schema } from "effect"
import { gzipSync } from "fflate"
import { getTool } from "@liteutils/tools-catalog"
import {
  RecipeSchema as RecipeV2Schema,
  decodeShare,
  legacyRecipeToRecipe,
  recipeToLegacyView,
  type LegacyRecipe,
  type Recipe as RecipeV2,
} from "@liteutils/flow"
import { RECIPES_CHANGED_EVENT } from "./recipes/events.ts"

export const RecipeStepKind = Schema.Literals(["tool", "transform", "output"])

export const RecipeStep = Schema.Struct({
  id: Schema.String,
  kind: Schema.optional(RecipeStepKind),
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

/** The v2 store (CONTRACTS §11.5). v1 data is read once and migrated. */
export const STORAGE_KEY = "liteutils-recipes-v2"
export const LEGACY_STORAGE_KEY = "liteutils-recipes-v1"

/** The shell reloads the search rows after the editor or a library import. */
export { RECIPES_CHANGED_EVENT }

const notifyRecipesChanged = (): void => {
  try {
    if (typeof document === "undefined") return
    document.dispatchEvent(new Event(RECIPES_CHANGED_EVENT))
  } catch {
    // A closed document or an event-less host is not a reason to fail a save.
  }
}

const step = (toolSlug: string): RecipeStep => {
  const tool = getTool(toolSlug)
  return {
    id: crypto.randomUUID(),
    kind: "tool",
    toolSlug,
    options: Object.fromEntries(
      (tool?.fields ?? [])
        .filter((field) => field.defaultValue !== undefined)
        .map((field) => [field.id, field.defaultValue ?? ""]),
    ),
  }
}

export const outputFileFor = (entry: RecipeStep, text: string): File => {
  const raw = entry.options["filename"] ?? "output.txt"
  const name =
    raw.trim().length === 0 ? "output.txt" : raw.trim().replaceAll("/", "-").replaceAll("\\", "-")
  return new File([text], name, { type: "text/plain" })
}

const starter = (id: string, name: string, slugs: ReadonlyArray<string>): Recipe => ({
  id,
  name,
  steps: slugs.map(step),
  createdAt: 0,
})

/**
 * The seven v1 starters, frozen as migration and parity fixtures. They are no
 * longer seeded into storage; public built-in recipes replace them. A device
 * that seeded an exact v2 copy before Phase 6.8 keeps that copy until the
 * visitor removes it.
 */
export const STARTER_RECIPES: ReadonlyArray<Recipe> = [
  starter("starter-clean-dataset", "Clean dataset", [
    "csv-cleaner",
    "csv-to-json",
    "json-formatter",
  ]),
  starter("starter-redact-tidy", "Redact and tidy", [
    "text-redactor",
    "text-cleaner",
    "word-count",
  ]),
  starter("starter-title-workshop", "Title workshop", [
    "slug-generator",
    "case-converter",
    "word-count",
  ]),
  starter("starter-json-handoff", "JSON handoff", ["json-formatter", "json-to-csv", "csv-cleaner"]),
  starter("starter-publish-screenshot", "Publish-ready screenshot", [
    "image-resize",
    "image-convert",
    "image-compress",
  ]),
  starter("starter-redact-flatten", "Redact and flatten", ["pdf-redact", "pdf-flatten"]),
  // The catalog calls these Sound Trim and Sound Level. There is no
  // `audio-normalize` slug, so the starter uses the real tool names.
  starter("starter-podcast-episode", "Podcast episode", ["audio-trimmer", "normalize-audio"]),
]

const hasStorage = (): boolean => typeof localStorage !== "undefined"

const decodeV2 = (raw: string): ReadonlyArray<RecipeV2> =>
  Schema.decodeUnknownSync(Schema.Array(RecipeV2Schema))(JSON.parse(raw))

const toV2 = (recipe: Recipe): RecipeV2 =>
  legacyRecipeToRecipe(
    {
      id: recipe.id,
      name: recipe.name,
      steps: recipe.steps,
      createdAt: recipe.createdAt,
    },
    getTool,
    { origin: "user" },
  )

const persistV2 = (recipes: ReadonlyArray<RecipeV2>): void => {
  if (!hasStorage()) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes))
  } catch {
    // A full or disabled localStorage leaves the in-memory list usable.
  }
  notifyRecipesChanged()
}

/**
 * Read the canonical v2 recipes, migrating the v1 key on first use. A new
 * device starts empty: built-in recipes come from the generated index, not
 * from localStorage, and "Customize" is the only path that copies one in.
 */
export const readRecipesV2 = (): ReadonlyArray<RecipeV2> => {
  if (!hasStorage()) return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw !== null) return decodeV2(raw)
  } catch {
    // A corrupt v2 value falls through to the v1 read path.
  }
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacy !== null) {
      const recipes = Schema.decodeUnknownSync(Schema.Array(Recipe))(JSON.parse(legacy))
      const migrated = recipes.map(toV2)
      persistV2(migrated)
      return migrated
    }
  } catch {
    // A corrupt v1 value leaves the visitor with an empty personal library.
  }
  return []
}

export const writeRecipesV2 = (recipes: ReadonlyArray<RecipeV2>): void => persistV2(recipes)

/** The frozen v1 view the legacy commands and recipe panel still consume. */
export const listRecipes = (): ReadonlyArray<Recipe> => readRecipesV2().map(recipeToLegacyView)

export const saveRecipe = (recipe: Recipe): ReadonlyArray<Recipe> => {
  const existing = readRecipesV2()
  const saved = toV2(recipe)
  const index = existing.findIndex((candidate) => candidate.id === recipe.id)
  const next =
    index === -1
      ? [...existing, saved]
      : existing.map((candidate) => (candidate.id === recipe.id ? saved : candidate))
  persistV2(next)
  return next.map(recipeToLegacyView)
}

export const deleteRecipe = (id: string): ReadonlyArray<Recipe> => {
  const next = readRecipesV2().filter((recipe) => recipe.id !== id)
  persistV2(next)
  return next.map(recipeToLegacyView)
}

export const newRecipe = (): Recipe => ({
  id: crypto.randomUUID(),
  name: "Untitled recipe",
  steps: [step("json-formatter")],
  createdAt: Date.now(),
})

const PAYLOAD_VERSION = "gz."

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

const recipePayload = (recipe: Recipe): string =>
  JSON.stringify({
    name: recipe.name,
    createdAt: recipe.createdAt,
    steps: recipe.steps.map((entry) => ({
      kind: entry.kind ?? "tool",
      toolSlug: entry.toolSlug,
      options: entry.options,
    })),
  })

/**
 * The old page still writes v1 `gz.` links. The flow share codec owns the new
 * `r2.` links and decodes both v1 forms; see `decodeShare`.
 */
export const encodeRecipe = (recipe: Recipe): string => {
  const compressed = gzipSync(new TextEncoder().encode(recipePayload(recipe)), { level: 6 })
  return `${PAYLOAD_VERSION}${toBase64Url(compressed)}`
}

export const parseRecipeJson = (value: string): Recipe | null => {
  try {
    const decoded = Schema.decodeUnknownSync(
      Schema.Struct({
        name: Schema.String,
        createdAt: Schema.optional(Schema.Finite),
        steps: Schema.Array(
          Schema.Struct({
            kind: Schema.optional(RecipeStepKind),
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
        kind: entry.kind ?? "tool",
        toolSlug: entry.toolSlug,
        options: entry.options,
      })),
      createdAt: decoded.createdAt ?? Date.now(),
    }
  } catch {
    return null
  }
}

export const decodeRecipe = (value: string): Recipe | null => {
  try {
    const decoded = decodeShare(value)
    if (decoded === null) {
      // Keep the pre-compression plain base64 fallback for values that are not
      // wrapped in the recipe hash.
      return parseRecipeJson(decodeURIComponent(escape(atob(value))))
    }
    if (decoded.format === "r2") {
      return recipeToLegacyView(decoded.recipe as RecipeV2)
    }
    const legacy = decoded.recipe as LegacyRecipe
    return {
      id: legacy.id ?? crypto.randomUUID(),
      name: legacy.name,
      steps: legacy.steps.map((entry, index) => ({
        id: entry.id ?? `step-${index}`,
        kind: entry.kind ?? "tool",
        toolSlug: entry.toolSlug,
        options: entry.options,
      })),
      createdAt: legacy.createdAt ?? Date.now(),
    }
  } catch {
    return null
  }
}

export const sharedRecipeFromHash = (): Recipe | null => {
  if (typeof window === "undefined") return null
  const match = /(?:^#|&)recipe=([^&]+)/.exec(window.location.hash)
  return match?.[1] === undefined ? null : decodeRecipe(match[1])
}
