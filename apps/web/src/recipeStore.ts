import { Schema } from "effect"
import { gunzipSync, gzipSync } from "fflate"
import { getTool } from "@liteutils/tools-catalog"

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

const STORAGE_KEY = "liteutils-recipes-v1"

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

export const STARTER_RECIPES: ReadonlyArray<Recipe> = [
  starter("starter-clean-dataset", "Clean dataset", ["csv-cleaner", "csv-to-json", "json-format"]),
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
  starter("starter-json-handoff", "JSON handoff", ["json-format", "json-to-csv", "csv-cleaner"]),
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

const PAYLOAD_VERSION = "gz."

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

const fromBase64Url = (value: string): Uint8Array => {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/")
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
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
    if (value.startsWith(PAYLOAD_VERSION)) {
      const bytes = gunzipSync(fromBase64Url(value.slice(PAYLOAD_VERSION.length)))
      return parseRecipeJson(new TextDecoder().decode(bytes))
    }
    // Shared links made before compression used plain base64.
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
