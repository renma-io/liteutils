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

  it("plans the audio cleanup recipe through native audio steps", async () => {
    const definition = BUILTIN_RECIPES.find((recipe) => recipe.slug === "audio-cleanup")
    expect(definition).toBeDefined()
    if (definition === undefined) return

    const recipe = builtinToRecipe(definition)
    expect(recipe.steps.map((step) => ({ tool: step.tool, impl: step.impl, v: step.v }))).toEqual([
      { tool: "remove-silence", impl: "audio-tools", v: 1 },
      { tool: "normalize-audio", impl: "normalize-audio", v: 1 },
      { tool: "audio-trimmer", impl: "audio-trimmer", v: 1 },
    ])
    expect(recipe.steps.every((step) => step.impl !== "legacy")).toBe(true)

    const normalized = await normalizeRecipe(recipe, recipeCatalog)
    expect(normalized.steps.map((step) => [step.tool, step.impl, step.v])).toEqual([
      ["remove-silence", "audio-tools", 1],
      ["normalize-audio", "normalize-audio", 1],
      ["audio-trimmer", "audio-trimmer", 1],
    ])
    expect(normalized.steps.every((step) => step.impl !== "legacy")).toBe(true)

    const first = getTool("remove-silence")
    expect(first?.io).not.toBeNull()
    if (first === undefined || first.io === null) return
    const planned = plan(normalized.steps, getTool, inputFor(first.io.in))
    expect(planned.issues).toEqual([])
    expect(planned.output).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    const entry = RECIPE_INDEX.find((candidate) => candidate.slug === "audio-cleanup")
    expect(entry?.steps).toEqual(["remove-silence", "normalize-audio", "audio-trimmer"])
    expect(entry?.io?.out).toEqual(planned.output)
  })

  it("keeps the web-ready image recipe on version-one native image steps", async () => {
    const definition = BUILTIN_RECIPES.find((recipe) => recipe.slug === "web-ready-image")
    expect(definition).toBeDefined()
    if (definition === undefined) return

    const recipe = builtinToRecipe(definition)
    expect(recipe.schema).toBe(2)
    expect(recipe.steps.map((step) => ({ tool: step.tool, impl: step.impl, v: step.v }))).toEqual([
      { tool: "image-effects", impl: "image-effects", v: 1 },
      { tool: "image-convert", impl: "image-convert", v: 1 },
    ])

    const normalized = await normalizeRecipe(recipe, recipeCatalog)
    expect(normalized.steps.map((step) => [step.tool, step.impl, step.v])).toEqual([
      ["image-effects", "image-effects", 1],
      ["image-convert", "image-convert", 1],
    ])
    expect(normalized.steps.every((step) => step.impl !== "legacy")).toBe(true)

    const first = getTool("image-effects")
    expect(first?.io).not.toBeNull()
    if (first === undefined || first.io === null) return
    const planned = plan(normalized.steps, getTool, inputFor(first.io.in))
    expect(planned.issues).toEqual([])
    expect(planned.output).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    const entry = RECIPE_INDEX.find((candidate) => candidate.slug === "web-ready-image")
    expect(entry?.steps).toEqual(["image-effects", "image-convert"])
    expect(entry?.io?.out).toEqual(planned.output)
  })

  it("chains docs to JSON through the CSV converter, studio and JSON bridge", async () => {
    const definition = BUILTIN_RECIPES.find((recipe) => recipe.slug === "docs-to-json")
    expect(definition).toBeDefined()
    if (definition === undefined) return

    const recipe = builtinToRecipe(definition)
    expect(recipe.schema).toBe(2)
    expect(recipe.steps.map((step) => ({ tool: step.tool, impl: step.impl, v: step.v }))).toEqual([
      { tool: "csv-delimiter-converter", impl: "csv-convert", v: 1 },
      { tool: "csv-studio", impl: "csv-studio", v: 1 },
      { tool: "csv-to-json", impl: "csv-to-json", v: 1 },
      { tool: "json-sort-keys", impl: "json-transform", v: 1 },
    ])

    const normalized = await normalizeRecipe(recipe, recipeCatalog)
    expect(normalized.steps.map((step) => [step.tool, step.impl, step.v])).toEqual([
      ["csv-delimiter-converter", "csv-convert", 1],
      ["csv-studio", "csv-studio", 1],
      ["csv-to-json", "csv-to-json", 1],
      ["json-sort-keys", "json-transform", 1],
    ])
    expect(normalized.steps.every((step) => step.impl !== "legacy")).toBe(true)

    const first = getTool("csv-delimiter-converter")
    expect(first?.io).not.toBeNull()
    if (first === undefined || first.io === null) return
    const planned = plan(normalized.steps, getTool, inputFor(first.io.in))
    expect(planned.issues).toEqual([])
    expect(planned.output).toEqual({ type: "text", formats: ["json"] })
    const entry = RECIPE_INDEX.find((candidate) => candidate.slug === "docs-to-json")
    expect(entry?.steps).toEqual([
      "csv-delimiter-converter",
      "csv-studio",
      "csv-to-json",
      "json-sort-keys",
    ])
    expect(entry?.io?.out).toEqual(planned.output)
  })

  it("chains web-ready photo through resize, metadata removal and WebP compression", async () => {
    const definition = BUILTIN_RECIPES.find((recipe) => recipe.slug === "web-ready-photo")
    expect(definition).toBeDefined()
    if (definition === undefined) return

    const recipe = builtinToRecipe(definition)
    expect(recipe.schema).toBe(2)
    expect(recipe.steps.map((step) => ({ tool: step.tool, impl: step.impl, v: step.v }))).toEqual([
      { tool: "image-resize", impl: "image-resize", v: 1 },
      { tool: "remove-metadata", impl: "remove-metadata", v: 1 },
      { tool: "image-compress", impl: "image-compress", v: 1 },
    ])

    const normalized = await normalizeRecipe(recipe, recipeCatalog)
    expect(normalized.steps.map((step) => [step.tool, step.impl, step.v])).toEqual([
      ["image-resize", "image-resize", 1],
      ["remove-metadata", "remove-metadata", 1],
      ["image-compress", "image-compress", 1],
    ])
    expect(normalized.steps.every((step) => step.impl !== "legacy")).toBe(true)

    const first = getTool("image-resize")
    expect(first?.io).not.toBeNull()
    if (first === undefined || first.io === null) return
    const planned = plan(normalized.steps, getTool, inputFor(first.io.in))
    expect(planned.issues).toEqual([])
    expect(planned.output).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    const entry = RECIPE_INDEX.find((candidate) => candidate.slug === "web-ready-photo")
    expect(entry?.steps).toEqual(["image-resize", "remove-metadata", "image-compress"])
    expect(entry?.io?.out).toEqual(planned.output)
  })
})
