import { describe, expect, it } from "vitest"
import { BUILTIN_RECIPES, BUILTIN_RECIPE_SLUGS, getBuiltinRecipe } from "../src/index.ts"

describe("built-in recipes", () => {
  it("has one uniquely addressable definition per public recipe", () => {
    expect(BUILTIN_RECIPES).toHaveLength(12)
    expect(new Set(BUILTIN_RECIPE_SLUGS).size).toBe(BUILTIN_RECIPES.length)
    for (const recipe of BUILTIN_RECIPES) {
      expect(getBuiltinRecipe(recipe.slug)).toBe(recipe)
      expect(recipe.steps.length).toBeGreaterThan(0)
      expect(recipe.copy.howTo.length).toBeGreaterThanOrEqual(2)
      expect(recipe.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("opts into a legacy page only where the generator can validate it", () => {
    const legacySteps = BUILTIN_RECIPES.flatMap((recipe) =>
      recipe.steps.filter((step) => step.allowLegacy === true).map((step) => step.tool),
    )
    expect(legacySteps).toEqual(["pdf-redact"])
  })
})
