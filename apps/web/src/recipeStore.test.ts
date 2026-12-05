// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { decodeRecipe, encodeRecipe, parseRecipeJson } from "./recipeStore.ts"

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
