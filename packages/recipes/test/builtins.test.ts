import { describe, expect, it } from "vitest"
import { BUILTIN_RECIPES, BUILTIN_RECIPE_SLUGS, getBuiltinRecipe } from "../src/index.ts"

describe("built-in recipes", () => {
  it("has one uniquely addressable definition per public recipe", () => {
    expect(BUILTIN_RECIPES).toHaveLength(14)
    expect(new Set(BUILTIN_RECIPE_SLUGS).size).toBe(BUILTIN_RECIPES.length)
    for (const recipe of BUILTIN_RECIPES) {
      expect(getBuiltinRecipe(recipe.slug)).toBe(recipe)
      expect(recipe.steps.length).toBeGreaterThan(0)
      expect(recipe.copy.howTo.length).toBeGreaterThanOrEqual(2)
      expect(recipe.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("chains the audio cleanup recipe through native audio steps", () => {
    const recipe = getBuiltinRecipe("audio-cleanup")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Audio Cleanup")
    expect(recipe?.category).toBe("media")
    expect(recipe?.steps).toEqual([
      { tool: "remove-silence", values: { threshold: -45, minSilence: 0.5 } },
      { tool: "normalize-audio", values: { targetPeak: -1 } },
      { tool: "audio-trimmer", values: { start: 0, end: 0 } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.wav" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains the web-ready image recipe through native image steps", () => {
    const recipe = getBuiltinRecipe("web-ready-image")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Web-Ready Image")
    expect(recipe?.category).toBe("images")
    expect(recipe?.steps).toEqual([
      { tool: "image-effects", values: { effect: "sharpen", amount: 45 } },
      { tool: "image-convert", mode: "all", values: { format: "webp", quality: 82 } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.webp" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("opts into a legacy page only where the generator can validate it", () => {
    const legacySteps = BUILTIN_RECIPES.flatMap((recipe) =>
      recipe.steps.filter((step) => step.allowLegacy === true).map((step) => step.tool),
    )
    expect(legacySteps).toEqual([])
  })
})
