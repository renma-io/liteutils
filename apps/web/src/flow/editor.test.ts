// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"
import {
  legacyRecipeToRecipe,
  normalizeRecipe,
  type Recipe,
  type RecipeStep,
} from "@liteutils/flow"
import { getTool } from "@liteutils/tools-catalog"
import { privateFieldsFor, recipeCatalog } from "./catalog.ts"
import { clearEditorCache, ensureEditorRecipe, previewRecipe } from "./editor.ts"

const recipeOf = (steps: ReadonlyArray<RecipeStep>): Recipe => ({
  schema: 2,
  id: "editor-preview",
  name: "Preview",
  steps,
  output: { naming: "{name}.{ext}", deliver: "auto" },
  origin: "user",
  createdAt: 0,
  updatedAt: 0,
})

beforeEach(() => {
  clearEditorCache()
})

describe("recipe editor preview", () => {
  it("runs a text compute chain synchronously", async () => {
    const recipe = recipeOf([
      {
        id: "format",
        tool: "json-formatter",
        impl: "json-formatter",
        v: 1,
        values: { text: '{"name":"Ada","age":36}', indent: "2", minify: false },
      },
      {
        id: "csv",
        tool: "json-to-csv",
        impl: "json-to-csv",
        v: 1,
        values: { text: "", delimiter: "," },
      },
    ])
    await ensureEditorRecipe(recipe)
    const preview = previewRecipe(recipe, '{"name":"Ada","age":36}')
    expect(preview.steps).toHaveLength(2)
    expect(preview.output).toContain("name,age")
    expect(preview.output).toContain("Ada,36")
  })

  it("previews a normalized v1 transform and output recipe", async () => {
    const legacy = legacyRecipeToRecipe(
      {
        name: "Transform story",
        steps: [
          {
            kind: "transform",
            toolSlug: "",
            options: { operation: "replace", find: "cat", replace: "dog" },
          },
          {
            kind: "transform",
            toolSlug: "",
            options: { operation: "uppercase" },
          },
          {
            kind: "output",
            toolSlug: "",
            options: { filename: "story.txt" },
          },
        ],
        createdAt: 0,
      },
      getTool,
    )
    const recipe = await normalizeRecipe(legacy, recipeCatalog)
    await ensureEditorRecipe(recipe)
    expect(recipe.steps.map((step) => step.tool)).toEqual(["find-replace", "case-converter"])
    expect(recipe.output).toEqual({ naming: "story.txt", deliver: "files" })
    expect(previewRecipe(recipe, "The cat sat.").output).toBe("THE DOG SAT.")
  })

  it("keeps every text and list value out of a default share", async () => {
    const privateFields = await privateFieldsFor({
      id: "find",
      tool: "find-replace",
      impl: "find-replace",
      v: 1,
      values: {
        text: "The cat sat.",
        find: "cat",
        replace: "dog",
        mode: "plain",
        flags: "gi",
        all: true,
      },
    })
    expect([...privateFields].sort()).toEqual(["find", "flags", "replace", "text"])
  })
})
