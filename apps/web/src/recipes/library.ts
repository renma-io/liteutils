import { Schema } from "effect"
import {
  decodeShare,
  legacyRecipeToRecipe,
  normalizeRecipe,
  type LegacyRecipe,
  type Recipe,
} from "@liteutils/flow"
import { getTool, TOOL_INDEX } from "@liteutils/tools-catalog"
import { recipeCatalog } from "../flow/catalog.ts"
import { readRecipesV2, writeRecipesV2 } from "../recipeStore.ts"
import { lastRunOf } from "./runs.ts"

export const LibraryCard = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
  stepSlugs: Schema.Array(Schema.String),
  stepNames: Schema.Array(Schema.String),
  stepIcons: Schema.Array(Schema.String),
  categories: Schema.Array(Schema.String),
  category: Schema.String,
  updatedAt: Schema.Finite,
  lastRun: Schema.NullOr(Schema.Finite),
  builtin: Schema.Boolean,
  href: Schema.String,
})
export type LibraryCard = typeof LibraryCard.Type

const cardHref = (id: string, builtin: boolean): string =>
  builtin ? `/recipes/${encodeURIComponent(id)}` : `/recipes/mine/${encodeURIComponent(id)}`

const cardOf = (recipe: Recipe, builtin: boolean): LibraryCard => {
  const steps = recipe.steps.filter((step) => step.off !== true)
  const tools = steps.flatMap((step) => {
    const tool = getTool(step.tool)
    return tool === undefined ? [] : [tool]
  })
  const categories = [...new Set(tools.flatMap((tool) => [tool.category, ...tool.alsoIn]))]
  return {
    id: recipe.id,
    name: recipe.name,
    description:
      recipe.description ??
      (tools.length === 0
        ? "An empty recipe."
        : `A saved chain of ${tools.map((tool) => tool.name).join(" → ")}.`),
    stepSlugs: steps.map((step) => getTool(step.tool)?.slug ?? step.tool),
    stepNames: steps.map((step) => getTool(step.tool)?.name ?? step.tool),
    stepIcons: steps.map((step) => getTool(step.tool)?.icon ?? "file"),
    categories,
    category: tools[0]?.category ?? "files",
    updatedAt: recipe.updatedAt,
    lastRun: lastRunOf(recipe.id) ?? null,
    builtin,
    href: cardHref(recipe.id, builtin),
  }
}

/**
 * Normalize every stored recipe before showing its card, because a v1 or
 * older-version step may still need its preset retargeted. A broken recipe
 * stays visible with whatever names the store can supply; the run page will
 * explain the problem.
 */
export const loadLibrary = async (): Promise<{
  readonly yours: ReadonlyArray<LibraryCard>
  readonly builtins: ReadonlyArray<LibraryCard>
}> => {
  const stored = readRecipesV2()
  const normalized = await Promise.all(
    stored.map(async (recipe) => {
      try {
        return await normalizeRecipe(recipe, recipeCatalog)
      } catch {
        return recipe
      }
    }),
  )
  const yours = normalized
    .map((recipe) => cardOf(recipe, false))
    .toSorted((left, right) => right.updatedAt - left.updatedAt)
  const builtins = TOOL_INDEX.filter((entry) => entry.kind === "recipe").map((entry) => {
    const steps = [...(entry.steps ?? [])]
    const recipe: Recipe = {
      schema: 2,
      id: entry.slug,
      name: entry.name,
      description: entry.description,
      steps: steps.map((tool, index) => ({
        id: `${entry.slug}-${index}`,
        tool,
        impl: getTool(tool)?.impl ?? tool,
        v: 1,
        values: {},
      })),
      output: { naming: "{name}.{ext}", deliver: "auto" },
      origin: "builtin",
      builtinSlug: entry.slug,
      createdAt: 0,
      updatedAt: 0,
    }
    return cardOf(recipe, true)
  })
  return { yours, builtins }
}

const LegacyJson = Schema.Struct({
  name: Schema.String,
  createdAt: Schema.optional(Schema.Finite),
  steps: Schema.Array(
    Schema.Struct({
      id: Schema.optional(Schema.String),
      kind: Schema.optional(Schema.Literals(["tool", "transform", "output"])),
      toolSlug: Schema.String,
      options: Schema.Record(Schema.String, Schema.String),
    }),
  ),
})

const isV2 = (value: unknown): value is Recipe =>
  typeof value === "object" && value !== null && "schema" in value && value.schema === 2

const parseRecipeValue = (value: string): Recipe | LegacyRecipe => {
  const trimmed = value.trim()
  const shared = decodeShare(trimmed)
  if (shared !== null) return shared.recipe
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    throw new Error("That is not a recipe share link or a recipe JSON file.")
  }
  if (isV2(parsed)) return parsed
  try {
    return Schema.decodeUnknownSync(LegacyJson)(parsed)
  } catch {
    throw new Error("That JSON does not look like a Liteutils recipe.")
  }
}

/**
 * Import a share link or an exported recipe JSON. The copy gets a fresh id and
 * is normalized before it is written, so the library never stores a v1 shape.
 */
export const importRecipeValue = async (value: string): Promise<Recipe> => {
  const parsed = parseRecipeValue(value)
  const base = isV2(parsed) ? parsed : legacyRecipeToRecipe(parsed, getTool)
  const now = Date.now()
  const recipe = await normalizeRecipe(
    {
      ...base,
      schema: 2,
      id: crypto.randomUUID(),
      origin: "user",
      createdAt: now,
      updatedAt: now,
    },
    recipeCatalog,
  )
  writeRecipesV2([...readRecipesV2(), recipe])
  return recipe
}
