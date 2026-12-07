// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"
import {
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  decodeRecipe,
  deleteRecipe,
  encodeRecipe,
  listRecipes,
  parseRecipeJson,
  readRecipesV2,
  saveRecipe,
} from "./recipeStore.ts"

const transformRecipe = {
  id: "recipe-transform-test",
  name: "Transform round trip",
  steps: [
    {
      id: "step-transform",
      kind: "transform" as const,
      toolSlug: "",
      options: { operation: "replace", find: "cat", replace: "dog" },
    },
    {
      id: "step-output",
      kind: "output" as const,
      toolSlug: "",
      options: { filename: "result.txt" },
    },
  ],
  createdAt: 1,
}

describe("recipe transforms in the recipe store", () => {
  it("keeps transform steps through compressed share links", () => {
    const decoded = decodeRecipe(encodeRecipe(transformRecipe))
    expect(decoded?.name).toBe("Transform round trip")
    expect(decoded?.steps[0]).toMatchObject({
      kind: "transform",
      options: { operation: "replace", find: "cat", replace: "dog" },
    })
  })

  it("keeps transform steps through exported JSON", () => {
    const parsed = parseRecipeJson(
      JSON.stringify({
        name: transformRecipe.name,
        createdAt: transformRecipe.createdAt,
        steps: transformRecipe.steps.map((step) => ({
          kind: step.kind,
          toolSlug: step.toolSlug,
          options: step.options,
        })),
      }),
    )
    expect(parsed?.steps.map((step) => step.kind)).toEqual(["transform", "output"])
    expect(parsed?.steps[0]?.options).toEqual({
      operation: "replace",
      find: "cat",
      replace: "dog",
    })
  })
})

describe("v2 recipe storage", () => {
  beforeEach(() => localStorage.clear())

  it("migrates the v1 key into the canonical v2 key", () => {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify([transformRecipe]))
    const recipes = listRecipes()
    expect(recipes.map((recipe) => recipe.id)).toEqual([transformRecipe.id])
    expect(recipes[0]?.steps.map((step) => step.kind)).toEqual(["transform", "output"])
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    const stored = readRecipesV2()
    expect(stored[0]?.steps[0]).toMatchObject({
      tool: "legacy-transform",
      values: { operation: "replace", find: "cat", replace: "dog" },
    })
  })

  it("starts empty instead of seeding starters", () => {
    expect(readRecipesV2()).toEqual([])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("keeps an exact seeded v2 copy that a device saved before Phase 6.8", () => {
    const seeded = {
      schema: 2,
      id: "starter-clean-dataset",
      name: "Clean dataset",
      steps: [
        {
          id: "seeded-step",
          tool: "csv-cleaner",
          impl: "csv-cleaner",
          v: 1,
          values: {},
        },
      ],
      output: { naming: "{name}.{ext}", deliver: "auto" },
      origin: "user",
      createdAt: 0,
      updatedAt: 0,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify([seeded]))
    expect(readRecipesV2()).toEqual([seeded])
  })

  it("saves and deletes through the v2 key", () => {
    const recipe = {
      id: "recipe-save-test",
      name: "Saved",
      steps: [{ id: "s1", kind: "tool" as const, toolSlug: "json-format", options: {} }],
      createdAt: 3,
    }
    expect(saveRecipe(recipe).some((item) => item.id === recipe.id)).toBe(true)
    expect(readRecipesV2().some((item) => item.id === recipe.id)).toBe(true)
    expect(deleteRecipe(recipe.id).some((item) => item.id === recipe.id)).toBe(false)
  })
})
