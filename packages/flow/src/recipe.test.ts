import { describe, expect, it } from "vitest"
import type { Io } from "@liteutils/toolkit"
import {
  legacyRecipeToRecipe,
  normalizeRecipe,
  recipeToLegacyView,
  type LegacyRecipe,
  type Recipe,
  type RecipeCatalog,
  type RecipeMetaSource,
} from "./recipe.ts"
import { plan, type FlowInput } from "./plan.ts"
import { LEGACY_TRANSFORM_IMPL, LEGACY_TRANSFORM_TOOL, type FlowEntry } from "./types.ts"

const text = (): Io => ({
  in: { type: "text", formats: [] },
  out: { type: "text", formats: ["text"] },
})

const entry = (
  slug: string,
  options: Partial<FlowEntry> = {},
  io: Io | null = text(),
): FlowEntry => ({
  slug,
  name: slug,
  impl: `impl-${slug}`,
  kind: "compute",
  accepts: [],
  featured: false,
  io,
  ...options,
})

const catalog = (options: {
  readonly entries?: ReadonlyArray<FlowEntry>
  readonly metas?: Readonly<Record<string, RecipeMetaSource>>
  readonly targets?: Readonly<Record<string, { slug: string; impl: string }>>
}): RecipeCatalog => {
  const entries = new Map((options.entries ?? []).map((item) => [item.slug, item]))
  const targets = new Map(Object.entries(options.targets ?? {}))
  return {
    entry: (slug) => entries.get(slug),
    meta: async (impl) => options.metas?.[impl],
    legacyTarget: async (slug) => targets.get(slug),
  }
}

const step = (id: string, tool: string, options: Readonly<Record<string, string>> = {}) => ({
  id,
  kind: "tool" as const,
  toolSlug: tool,
  options,
})

const textInput: FlowInput = { type: "text" }

describe("recipe normalization", () => {
  it("rule 1: turns a v1 tool step into a versioned v2 step", async () => {
    const v1: LegacyRecipe = {
      id: "r1",
      name: "One",
      steps: [step("s1", "json-format", { indent: "4" })],
      createdAt: 1,
    }
    const recipe = await normalizeRecipe(
      v1,
      catalog({ entries: [entry("json-format", { kind: "legacy", impl: "legacy" })] }),
    )
    expect(recipe.schema).toBe(2)
    expect(recipe.steps[0]).toMatchObject({
      id: "s1",
      tool: "json-format",
      impl: "legacy",
      v: 1,
      values: { indent: "4" },
    })
  })

  it("rules 2 and 3: retargets a legacySlug and applies legacyOptions over defaults", async () => {
    const recipe = await normalizeRecipe(
      {
        id: "r2",
        name: "Two",
        steps: [step("s1", "old-slug", { width: "1600", hidden: "yes" })],
      },
      catalog({
        entries: [entry("new-tool", { impl: "new-impl" })],
        targets: { "old-slug": { slug: "new-tool", impl: "new-impl" } },
        metas: {
          "new-impl": {
            version: 3,
            presets: [{ slug: "new-tool", defaults: { width: 800, fit: "inside" } }],
            legacyOptions: (options, legacySlug) => ({
              width: Number(options["width"]),
              legacySlug,
            }),
          },
        },
      }),
    )
    expect(recipe.steps[0]).toMatchObject({
      tool: "new-tool",
      impl: "new-impl",
      v: 3,
      values: { width: 1600, fit: "inside", legacySlug: "old-slug" },
    })
  })

  it("retargets an audio-trimmer step to its own port once the slug is live", async () => {
    const recipe = await normalizeRecipe(
      {
        id: "r-audio",
        name: "Podcast",
        steps: [step("s1", "audio-trimmer", { start: "2", end: "8" })],
      },
      catalog({
        entries: [entry("audio-trimmer", { impl: "audio-trimmer", kind: "workspace" })],
        metas: {
          "audio-trimmer": {
            presets: [{ slug: "audio-trimmer", defaults: { start: 0, end: 0 } }],
            legacyOptions: (options) => ({
              start: Number(options["start"]),
              end: Number(options["end"]),
            }),
          },
        },
      }),
    )
    expect(recipe.steps[0]).toMatchObject({
      tool: "audio-trimmer",
      impl: "audio-trimmer",
      values: { start: 2, end: 8 },
    })
  })

  it("rule 4: migrates values saved with an older implementation version", async () => {
    const current: Recipe = {
      schema: 2,
      id: "r3",
      name: "Three",
      steps: [
        {
          id: "s1",
          tool: "new-tool",
          impl: "new-impl",
          v: 1,
          values: { old: true },
        },
      ],
      output: { naming: "{name}.{ext}", deliver: "auto" },
      origin: "user",
      createdAt: 1,
      updatedAt: 1,
    }
    const recipe = await normalizeRecipe(
      current,
      catalog({
        entries: [entry("new-tool", { impl: "new-impl" })],
        metas: {
          "new-impl": {
            version: 2,
            presets: [{ slug: "new-tool" }],
            migrate: (values, from) => ({ renamed: values["old"], from }),
          },
        },
      }),
    )
    expect(recipe.steps[0]).toMatchObject({ v: 2, values: { renamed: true, from: 1 } })
  })

  it("rule 5: maps a transform to a ported preset, and leaves an unmapped target for the planner", async () => {
    const v1: LegacyRecipe = {
      name: "Five",
      steps: [
        {
          id: "s1",
          kind: "transform",
          toolSlug: "",
          options: { operation: "uppercase" },
        },
      ],
    }
    const unmapped = await normalizeRecipe(
      v1,
      catalog({ entries: [entry("case-converter", { kind: "legacy", impl: "legacy" })] }),
    )
    expect(unmapped.steps[0]).toMatchObject({
      tool: LEGACY_TRANSFORM_TOOL,
      impl: LEGACY_TRANSFORM_IMPL,
      values: { operation: "uppercase" },
    })
    const unmappedPlan = plan(unmapped.steps, () => undefined, textInput)
    expect(unmappedPlan.issues[0]?.code).toBe("unknown-tool")

    const malformed = await normalizeRecipe(
      {
        name: "Five",
        steps: [
          {
            id: "s1",
            kind: "transform",
            toolSlug: "",
            options: { operation: "not-a-transform" },
          },
        ],
      },
      catalog({}),
    )
    expect(malformed.steps[0]).toMatchObject({
      tool: LEGACY_TRANSFORM_TOOL,
      impl: LEGACY_TRANSFORM_IMPL,
    })
    expect(plan(malformed.steps, () => undefined, textInput).issues[0]?.code).toBe("unknown-tool")

    const mapped = await normalizeRecipe(
      v1,
      catalog({
        entries: [entry("case-converter", { impl: "case-converter" })],
        metas: {
          "case-converter": {
            presets: [{ slug: "case-converter", defaults: { mode: "title" } }],
          },
        },
      }),
    )
    expect(mapped.steps[0]).toMatchObject({
      tool: "case-converter",
      impl: "case-converter",
      values: { mode: "upper" },
    })
  })

  it("rule 6: removes an output step into the recipe output and back for the legacy view", async () => {
    const v1: LegacyRecipe = {
      id: "r6",
      name: "Six",
      steps: [
        step("s1", "word-count"),
        { id: "s2", kind: "output", toolSlug: "", options: { filename: "counts.txt" } },
      ],
    }
    const recipe = await normalizeRecipe(
      v1,
      catalog({ entries: [entry("word-count", { kind: "legacy", impl: "legacy" })] }),
    )
    expect(recipe.steps).toHaveLength(1)
    expect(recipe.output).toEqual({ naming: "counts.txt", deliver: "files" })
    expect(recipeToLegacyView(recipe).steps.map((item) => item.kind)).toEqual(["tool", "output"])
    expect(recipeToLegacyView(recipe).steps[1]?.options).toEqual({ filename: "counts.txt" })
  })

  it("rule 7: leaves an unknown slug in place for the planner to report", async () => {
    const recipe = await normalizeRecipe(
      { id: "r7", name: "Seven", steps: [step("s1", "gone")] },
      catalog({}),
    )
    expect(recipe.steps[0]?.tool).toBe("gone")
    expect(plan(recipe.steps, () => undefined, textInput).issues[0]?.code).toBe("unknown-tool")
  })

  it("is idempotent", async () => {
    const v1: LegacyRecipe = {
      id: "r8",
      name: "Eight",
      steps: [
        {
          id: "s1",
          kind: "transform",
          toolSlug: "",
          options: { operation: "replace", find: "cat", replace: "dog" },
        },
        step("s2", "json-format"),
        { id: "s3", kind: "output", toolSlug: "", options: { filename: "out.txt" } },
      ],
      createdAt: 2,
    }
    const deps = catalog({
      entries: [entry("json-format", { kind: "legacy", impl: "legacy" })],
    })
    const once = await normalizeRecipe(v1, deps)
    const twice = await normalizeRecipe(once, deps)
    expect(twice).toEqual(once)
  })

  it("converts v1 steps structurally without loading metas", () => {
    const recipe = legacyRecipeToRecipe(
      {
        id: "r9",
        name: "Nine",
        steps: [step("s1", "json-format", { indent: "2" })],
      },
      () => undefined,
    )
    expect(recipe).toMatchObject({
      schema: 2,
      id: "r9",
      origin: "user",
      output: { naming: "{name}.{ext}", deliver: "auto" },
    })
  })
})

export { entry, catalog }
