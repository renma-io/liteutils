import type { Recipe } from "@liteutils/flow"
import type { BuiltinRecipeDefinition } from "@liteutils/recipes"
import { getTool } from "@liteutils/tools-catalog"

const stepId = (slug: string, index: number): string => `${slug}-${index + 1}`

/**
 * A built-in definition is authored as data; the run page and the library use
 * the same v2 recipe shape as a saved recipe so one engine runs both. Legacy
 * steps keep the frozen `impl: "legacy"` route, which only `allowLegacy`
 * recipes can declare (checked by the generator).
 */
export const builtinToRecipe = (definition: BuiltinRecipeDefinition): Recipe => ({
  schema: 2,
  id: definition.slug,
  name: definition.name,
  description: definition.description,
  steps: definition.steps.map((step, index) => ({
    id: stepId(definition.slug, index),
    tool: step.tool,
    impl: step.allowLegacy === true ? "legacy" : (getTool(step.tool)?.impl ?? step.tool),
    v: 1,
    values: { ...step.values },
    ...(step.mode === undefined ? {} : { mode: step.mode }),
    ...(step.ask === undefined ? {} : { ask: [...step.ask] }),
  })),
  output: {
    naming: definition.output?.naming ?? "{name}.{ext}",
    deliver: definition.output?.deliver ?? "auto",
  },
  origin: "builtin",
  builtinSlug: definition.slug,
  createdAt: 0,
  updatedAt: 0,
})
