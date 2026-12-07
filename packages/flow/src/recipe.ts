import { Schema } from "effect"
import type { FlowEntry } from "./types.ts"
import { LEGACY_TRANSFORM_IMPL, LEGACY_TRANSFORM_TOOL } from "./types.ts"
import { LEGACY_RECIPE_TOOL_TARGETS, LEGACY_TRANSFORM_TARGETS } from "./legacyTransforms.ts"

export const RecipeStepMode = Schema.Literals(["each", "all"])
export const RecipeDeliver = Schema.Literals(["auto", "zip", "files", "desk", "folder"])

export const RecipeStepSchema = Schema.Struct({
  id: Schema.String,
  /** Preset slug. */
  tool: Schema.String,
  /** Implementation id, or the transitional `legacy-transform`. */
  impl: Schema.String,
  /** The implementation version the values were saved with. */
  v: Schema.Finite,
  values: Schema.Record(Schema.String, Schema.Unknown),
  mode: Schema.optional(RecipeStepMode),
  ask: Schema.optional(Schema.Array(Schema.String)),
  off: Schema.optional(Schema.Boolean),
})
export type RecipeStep = typeof RecipeStepSchema.Type

export const RecipeOutput = Schema.Struct({
  naming: Schema.String,
  deliver: RecipeDeliver,
})
export type RecipeOutput = typeof RecipeOutput.Type

export const RecipeSchema = Schema.Struct({
  schema: Schema.Literal(2),
  id: Schema.String,
  name: Schema.String,
  description: Schema.optional(Schema.String),
  steps: Schema.Array(RecipeStepSchema),
  output: RecipeOutput,
  origin: Schema.Literals(["user", "shared", "builtin"]),
  builtinSlug: Schema.optional(Schema.String),
  createdAt: Schema.Finite,
  updatedAt: Schema.Finite,
})
export type Recipe = typeof RecipeSchema.Type

export const DEFAULT_OUTPUT: RecipeOutput = {
  naming: "{name}.{ext}",
  deliver: "auto",
}

/** The v1 step shape frozen in the old store and share links. */
export interface LegacyRecipeStep {
  readonly id?: string | undefined
  readonly kind?: "tool" | "transform" | "output" | undefined
  readonly toolSlug: string
  readonly options: Readonly<Record<string, string>>
}

export interface LegacyRecipe {
  readonly id?: string | undefined
  readonly name: string
  readonly steps: ReadonlyArray<LegacyRecipeStep>
  readonly createdAt?: number | undefined
}

export interface LegacyRecipeViewStep extends LegacyRecipeStep {
  readonly id: string
}

export interface LegacyRecipeView {
  readonly id: string
  readonly name: string
  readonly steps: ReadonlyArray<LegacyRecipeViewStep>
  readonly createdAt: number
}

export type RecipeInput = Recipe | LegacyRecipe

export interface RecipePresetSource {
  readonly slug: string
  readonly defaults?: Readonly<Record<string, unknown>>
  readonly locked?: Readonly<Record<string, unknown>>
  readonly legacySlugs?: ReadonlyArray<string>
}

export interface RecipeMetaSource {
  readonly version?: number
  readonly migrate?: (
    old: Readonly<Record<string, unknown>>,
    from: number,
  ) => Record<string, unknown>
  readonly legacyOptions?: (
    options: Readonly<Record<string, string>>,
    legacySlug: string,
  ) => Readonly<Record<string, unknown>>
  readonly presets: ReadonlyArray<RecipePresetSource>
}

export interface RecipeCatalog {
  readonly entry: (slug: string) => FlowEntry | undefined
  readonly meta: (impl: string) => Promise<RecipeMetaSource | undefined>
  readonly legacyTarget: (
    slug: string,
  ) => Promise<{ readonly slug: string; readonly impl: string } | undefined>
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isLegacyRecipeStep = (value: unknown): value is LegacyRecipeStep =>
  isRecord(value) && "toolSlug" in value && isRecord(value["options"])

const isLegacyRecipe = (value: unknown): value is LegacyRecipe =>
  isRecord(value) && !("schema" in value) && Array.isArray(value["steps"])

const stringOptions = (values: Readonly<Record<string, unknown>>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).flatMap(([key, value]) => {
      if (typeof value === "string") return [[key, value]]
      if (typeof value === "number" || typeof value === "boolean") {
        return [[key, String(value)]]
      }
      return []
    }),
  )

const presetValues = (preset: RecipePresetSource | undefined): Record<string, unknown> => ({
  ...preset?.defaults,
  ...preset?.locked,
})

const outputFromLegacy = (
  steps: ReadonlyArray<LegacyRecipeStep>,
): { output: RecipeOutput; steps: ReadonlyArray<LegacyRecipeStep> } => {
  let output: RecipeOutput = { ...DEFAULT_OUTPUT }
  let found = false
  const kept: Array<LegacyRecipeStep> = []
  for (const step of steps) {
    if ((step.kind ?? "tool") === "output") {
      found = true
      const raw = step.options["filename"]?.trim() ?? ""
      output = {
        naming: raw.length === 0 ? "{name}.{ext}" : raw,
        deliver: "files",
      }
      continue
    }
    kept.push(step)
  }
  return { output: found ? output : { ...DEFAULT_OUTPUT }, steps: kept }
}

/**
 * Rule 1 and rule 6 of CONTRACTS §11.5: the frozen v1 shape becomes the v2
 * model, its output pseudo-step becomes a recipe setting, and transform steps
 * keep a transitional pseudo-step shape that rule 5 maps to a ported preset.
 */
export const legacyRecipeToRecipe = (
  recipe: LegacyRecipe,
  lookup: (slug: string) => FlowEntry | undefined,
  options: { readonly id?: string; readonly origin?: Recipe["origin"] } = {},
): Recipe => {
  const { output, steps } = outputFromLegacy(recipe.steps)
  const createdAt = recipe.createdAt ?? 0
  return {
    schema: 2,
    id: recipe.id ?? options.id ?? crypto.randomUUID(),
    name: recipe.name,
    steps: steps.map((step, index) => {
      const id = step.id ?? `step-${index}-${step.kind ?? "tool"}`
      if ((step.kind ?? "tool") === "transform") {
        return {
          id,
          tool: LEGACY_TRANSFORM_TOOL,
          impl: LEGACY_TRANSFORM_IMPL,
          v: 1,
          values: { ...step.options },
        }
      }
      return {
        id,
        tool: step.toolSlug,
        // Rule 1 starts every v1 step as legacy; normalization rule 3 retargets
        // it when a port now owns the slug.
        impl: "legacy",
        v: 1,
        values: { ...step.options },
      }
    }),
    output,
    origin: options.origin ?? "user",
    createdAt,
    updatedAt: createdAt,
  }
}

const portedTarget = async (
  step: RecipeStep,
  catalog: RecipeCatalog,
): Promise<
  { readonly slug: string; readonly impl: string; readonly oldSlug: string } | undefined
> => {
  const retarget = LEGACY_RECIPE_TOOL_TARGETS[step.tool]
  if (retarget !== undefined) {
    const entry = catalog.entry(retarget)
    if (entry !== undefined && entry.kind !== "legacy" && entry.impl !== "legacy") {
      return { slug: retarget, impl: entry.impl, oldSlug: step.tool }
    }
  }
  const byLegacySlug = await catalog.legacyTarget(step.tool)
  if (byLegacySlug !== undefined) {
    const entry = catalog.entry(byLegacySlug.slug)
    if (entry !== undefined && entry.kind !== "legacy" && entry.impl !== "legacy") {
      return { ...byLegacySlug, oldSlug: step.tool }
    }
  }
  const entry = catalog.entry(step.tool)
  if (entry !== undefined && entry.kind !== "legacy" && entry.impl !== "legacy") {
    return { slug: entry.slug, impl: entry.impl, oldSlug: step.tool }
  }
  return undefined
}

const normalizeStep = async (step: RecipeStep, catalog: RecipeCatalog): Promise<RecipeStep> => {
  if (step.impl === LEGACY_TRANSFORM_IMPL) {
    const operation = step.values["operation"]
    const target = typeof operation === "string" ? LEGACY_TRANSFORM_TARGETS[operation] : undefined
    if (target !== undefined) {
      const entry = catalog.entry(target.tool)
      if (entry !== undefined && entry.kind !== "legacy" && entry.impl !== "legacy") {
        const meta = await catalog.meta(entry.impl)
        const preset = meta?.presets.find((candidate) => candidate.slug === target.tool)
        return {
          ...step,
          tool: target.tool,
          impl: entry.impl,
          v: meta?.version ?? 1,
          values: {
            ...presetValues(preset),
            ...target.values(step.values),
          },
        }
      }
    }
    return step
  }

  let next: RecipeStep = step
  if (step.impl === "legacy") {
    const target = await portedTarget(step, catalog)
    if (target !== undefined) {
      const meta = await catalog.meta(target.impl)
      const preset = meta?.presets.find((candidate) => candidate.slug === target.slug)
      const converted = meta?.legacyOptions?.(stringOptions(step.values), target.oldSlug) ?? {}
      next = {
        ...step,
        tool: target.slug,
        impl: target.impl,
        v: meta?.version ?? 1,
        values: {
          ...presetValues(preset),
          ...converted,
        },
      }
    }
  }

  const meta = await catalog.meta(next.impl)
  if (meta === undefined) return next
  const version = meta.version ?? 1
  if (next.v < version) {
    const migrated = meta.migrate?.(next.values, next.v) ?? next.values
    return { ...next, v: version, values: { ...migrated } }
  }
  return next
}

/**
 * Normalize on read (CONTRACTS §11.5), in the specified order. It is async
 * because implementation metas are loaded through the generated registry.
 * The result is idempotent and only the next save writes it back.
 */
export const normalizeRecipe = async (
  input: RecipeInput,
  catalog: RecipeCatalog,
): Promise<Recipe> => {
  const base = isLegacyRecipe(input) ? legacyRecipeToRecipe(input, catalog.entry) : input
  const steps: Array<RecipeStep> = []
  for (const step of base.steps) {
    steps.push(await normalizeStep(step, catalog))
  }
  return {
    ...base,
    schema: 2,
    steps,
    output: { ...base.output },
  }
}

/**
 * Convert a v2 recipe back to the frozen v1 shape the legacy commands and the
 * ToolPageFrame recipe panel still consume. The run pages use the v2 model
 * directly; this view keeps the frozen panel working until Phase 9.
 */
export const recipeToLegacyView = (recipe: Recipe): LegacyRecipeView => {
  const steps: Array<LegacyRecipeViewStep> = []
  for (const step of recipe.steps) {
    if (step.impl === LEGACY_TRANSFORM_IMPL) {
      steps.push({
        id: step.id,
        kind: "transform",
        toolSlug: "",
        options: stringOptions(step.values),
      })
      continue
    }
    steps.push({
      id: step.id,
      kind: "tool",
      toolSlug: step.tool,
      options: stringOptions(step.values),
    })
  }
  if (recipe.output.deliver === "files") {
    steps.push({
      id: `${recipe.id}-output`,
      kind: "output",
      toolSlug: "",
      options: { filename: recipe.output.naming },
    })
  }
  return {
    id: recipe.id,
    name: recipe.name,
    steps,
    createdAt: recipe.createdAt,
  }
}
