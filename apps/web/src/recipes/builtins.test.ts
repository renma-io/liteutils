import { describe, expect, it } from "vitest"
import { normalizeRecipe, plan, type FlowInput } from "@liteutils/flow"
import { BUILTIN_RECIPES } from "@liteutils/recipes"
import type { Port } from "@liteutils/toolkit"
import { RECIPE_INDEX, getTool } from "@liteutils/tools-catalog"
import { recipeCatalog } from "../flow/catalog.ts"
import { builtinToRecipe } from "./builtin.ts"

const inputFor = (port: Port): FlowInput => {
  switch (port.type) {
    case "none":
      return { type: "none" }
    case "text":
      return { type: "text" }
    case "files":
      return { type: "files", tokens: [...port.tokens], count: 1 }
    default:
      return { type: "none" }
  }
}

describe("built-in recipe plans", () => {
  it("normalizes every built-in into the saved-recipe shape", async () => {
    for (const definition of BUILTIN_RECIPES) {
      const normalized = await normalizeRecipe(builtinToRecipe(definition), recipeCatalog)
      expect(normalized.id, definition.slug).toBe(definition.slug)
      expect(normalized.steps, definition.slug).toHaveLength(definition.steps.length)
      for (const [index, step] of normalized.steps.entries()) {
        expect(step.tool, `${definition.slug}/${index}`).toBe(definition.steps[index]?.tool)
        expect(step.impl.length, `${definition.slug}/${index}`).toBeGreaterThan(0)
      }
    }
  })

  it("plans every public recipe against the live index", () => {
    expect(BUILTIN_RECIPES.length).toBe(RECIPE_INDEX.length)
    for (const definition of BUILTIN_RECIPES) {
      const recipe = builtinToRecipe(definition)
      const first = getTool(recipe.steps[0]?.tool ?? "")
      expect(first, `${definition.slug} has no first tool`).toBeDefined()
      if (first === undefined || first.io === null) continue

      const planned = plan(recipe.steps, getTool, inputFor(first.io.in))
      expect(planned.issues, definition.slug).toEqual([])
      const entry = RECIPE_INDEX.find((candidate) => candidate.slug === definition.slug)
      expect(entry?.io?.out, definition.slug).toEqual(planned.output)
      for (const step of recipe.steps) {
        expect(getTool(step.tool), `${definition.slug}/${step.tool}`).toBeDefined()
      }
    }
  })
})
