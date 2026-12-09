import { describe, expect, it } from "vitest"
import { buildEntries } from "./build.ts"

type BuildInput = Parameters<typeof buildEntries>[0]
type Implementation = BuildInput["implementations"][number]
type Meta = Implementation["meta"]

const field = { type: "text", label: "Text", default: "" }
const faq = [{ q: "Does it work?", a: "Yes, entirely on this device." }]
const basePreset = {
  slug: "demo",
  name: "Demo Tool",
  description: "A small demo tool that proves the generator rules.",
  category: "utilities",
  keywords: ["demo", "proof", "test"],
  copy: { faq },
}
const baseMeta = {
  id: "demo",
  kind: "compute",
  icon: "sparkles",
  fields: { text: field },
  presets: [basePreset],
}

const asMeta = (value: unknown): Meta => value as Meta

const implementation = (meta: unknown = baseMeta): Implementation => ({
  directory: "demo",
  meta: asMeta(meta),
})

const build = (meta: unknown = baseMeta) =>
  buildEntries({
    implementations: [implementation(meta)],
  })

const presetMeta = (patch: Readonly<Record<string, unknown>>): Meta =>
  asMeta({ ...baseMeta, presets: [{ ...basePreset, ...patch }] })

describe("catalog generator", () => {
  it("builds a sorted index with one entry per preset", () => {
    const result = build()
    expect(result.summary).toEqual({ pages: 1, implementations: 1, legacy: 0 })
    expect(result.entries.map((entry) => entry.slug)).toEqual(["demo"])
    expect(result.registry).toEqual(["demo"])
    expect(result.entries[0]?.io).toEqual({
      in: { type: "none" },
      out: { type: "none" },
    })
  })

  it("registers each implementation once and points every preset at it", () => {
    const other = {
      directory: "other",
      meta: asMeta({
        ...baseMeta,
        id: "other",
        presets: [{ ...basePreset, slug: "other-demo", name: "Other Demo" }],
      }),
    }
    const result = buildEntries({
      implementations: [implementation(), other],
    })

    expect(result.registry).toEqual(["demo", "other"])
    const registered = new Set(result.registry)
    expect(registered.size).toBe(result.registry.length)
    for (const entry of result.entries) {
      if (entry.kind === "legacy") continue
      expect(registered.has(entry.impl)).toBe(true)
    }
  })

  it("records legacySlug redirects", () => {
    const result = build(presetMeta({ legacySlugs: ["older-demo"] }))
    expect(result.redirects.get("older-demo")).toBe("demo")
  })
})

describe("flow ports", () => {
  const primaryMeta = {
    ...baseMeta,
    output: "json",
    accepts: ["json", "csv"],
    fields: { text: { type: "text", label: "Text", default: "", primary: true } },
  }

  it("derives text ports for a compute tool with a primary field", () => {
    const result = build(primaryMeta)
    expect(result.entries[0]?.io).toEqual({
      in: { type: "text", formats: ["json", "csv"] },
      out: { type: "text", formats: ["json"] },
    })
  })

  it("derives a first-only input for a compute tool without a primary field", () => {
    const result = build({ ...baseMeta, output: "text" })
    expect(result.entries[0]?.io).toEqual({
      in: { type: "none" },
      out: { type: "text", formats: ["text"] },
    })
  })

  it("derives job ports and validates produces", () => {
    const jobMeta = {
      ...baseMeta,
      kind: "job",
      primaryAction: "Merge",
      accepts: {
        tokens: ["pdf"],
        mimes: ["application/pdf"],
        extensions: [".pdf"],
        multiple: true,
        min: 2,
      },
      produces: { type: "files", tokens: ["pdf"], arity: "one" },
    }
    const result = build(jobMeta)
    expect(result.entries[0]?.io).toEqual({
      in: { type: "files", tokens: ["pdf"], arity: "many" },
      out: { type: "files", tokens: ["pdf"], arity: "one" },
    })
    expect(result.entries[0]?.acceptsMin).toBe(2)
    expect(result.entries[0]?.primaryAction).toBe("Merge")

    expect(() => build({ ...jobMeta, produces: undefined })).toThrow(/produces/)
    expect(() =>
      build({ ...jobMeta, produces: { type: "files", tokens: [], arity: "one" } }),
    ).toThrow(/at least 1 entries/)
    expect(() => build({ ...jobMeta, produces: { type: "text", format: "not-a-format" } })).toThrow(
      /not a TextFormat/,
    )
  })

  it("keeps workspaces chainable only with a batch produces declaration", () => {
    const workspace = {
      ...baseMeta,
      kind: "workspace",
      accepts: {
        tokens: ["pdf"],
        mimes: ["application/pdf"],
        extensions: [".pdf"],
        multiple: false,
      },
    }
    expect(build(workspace).entries[0]?.io).toBeNull()
    expect(
      build({
        ...workspace,
        produces: { type: "files", tokens: ["pdf"], arity: "one" },
      }).entries[0]?.io,
    ).toEqual({
      in: { type: "files", tokens: ["pdf"], arity: "one" },
      out: { type: "files", tokens: ["pdf"], arity: "one" },
    })
  })

  it("honours chain: false", () => {
    expect(build({ ...baseMeta, chain: false }).entries[0]?.io).toBeNull()
  })
})

describe("generator validation", () => {
  it("rejects short and long descriptions", () => {
    expect(() => build(presetMeta({ description: "Too short." }))).toThrow(/between 20 and 120/)
    expect(() => build(presetMeta({ description: "x".repeat(121) }))).toThrow(/between 20 and 120/)
  })

  it("requires three keywords and one FAQ", () => {
    expect(() => build(presetMeta({ keywords: ["one", "two"] }))).toThrow(/at least 3/)
    expect(() => build(presetMeta({ copy: { faq: [] } }))).toThrow(/at least one/)
  })

  it("rejects placeholder copy outside the lorem tool", () => {
    expect(() =>
      build(presetMeta({ description: "Coming soon: a demo tool for the catalog." })),
    ).toThrow(/placeholder/)
  })

  it("rejects unknown categories and default keys", () => {
    expect(() => build(presetMeta({ category: "nope" }))).toThrow(/not a CategoryId/)
    expect(() => build(presetMeta({ defaults: { nope: 1 } }))).toThrow(/not a field/)
  })

  it("rejects duplicate slugs, names and legacySlug collisions", () => {
    const duplicateSlug = asMeta({
      ...baseMeta,
      presets: [basePreset, { ...basePreset, name: "Other Name" }],
    })
    expect(() => build(duplicateSlug)).toThrow(/collides/)
    const duplicateName = asMeta({
      ...baseMeta,
      presets: [basePreset, { ...basePreset, slug: "other" }],
    })
    expect(() => build(duplicateName)).toThrow(/name "Demo Tool" is also used/)
    expect(() => build(presetMeta({ legacySlugs: ["demo"] }))).toThrow(/collides/)
  })
})

describe("built-in recipe validation", () => {
  const recipe = (patch: Readonly<Record<string, unknown>> = {}) =>
    ({
      slug: "demo-recipe",
      name: "Demo Recipe",
      description: "A small public recipe that proves the generator rules.",
      category: "utilities",
      keywords: ["demo recipe", "catalog proof", "built-in chain"],
      steps: [{ tool: "demo" }],
      copy: {
        howTo: ["Paste a value", "Download the result"],
        faq: [{ q: "Does it run locally?", a: "Yes, every step stays in this browser." }],
      },
      ...patch,
    }) as unknown as NonNullable<BuildInput["recipes"]>[number]

  const recipeBuild = (patch: Readonly<Record<string, unknown>> = {}) =>
    buildEntries({
      implementations: [implementation()],
      recipes: [recipe(patch)],
    })

  it("adds one index entry with no implementation id and the planned ports", () => {
    const result = recipeBuild()
    expect(result.summary).toEqual({ pages: 2, implementations: 1, legacy: 0 })
    expect(result.entries.find((entry) => entry.slug === "demo-recipe")).toMatchObject({
      slug: "demo-recipe",
      kind: "recipe",
      impl: "",
      steps: ["demo"],
      io: {
        in: { type: "none" },
        out: { type: "none" },
      },
    })
  })

  it("rejects unknown tools, values, output modes and unplanned links", () => {
    expect(() => recipeBuild({ steps: [{ tool: "missing" }] })).toThrow(/unknown tool/)
    expect(() => recipeBuild({ steps: [{ tool: "demo", values: { nope: 1 } }] })).toThrow(
      /not a field/,
    )
    expect(() => recipeBuild({ output: { deliver: "ftp" } })).toThrow(/delivery mode/)
    expect(() => recipeBuild({ output: { naming: "{name}.{unknown}" } })).toThrow(
      /unknown placeholder/,
    )

    const jobMeta = {
      ...baseMeta,
      id: "pdf-job",
      kind: "job",
      fields: {},
      primaryAction: "Merge",
      presets: [{ ...basePreset, slug: "pdf-demo", name: "PDF Demo" }],
      accepts: {
        tokens: ["pdf"],
        mimes: ["application/pdf"],
        extensions: [".pdf"],
        multiple: true,
      },
      produces: { type: "files", tokens: ["pdf"], arity: "one" },
    }
    expect(() =>
      buildEntries({
        implementations: [implementation(), { directory: "pdf-job", meta: asMeta(jobMeta) }],
        recipes: [recipe({ steps: [{ tool: "demo" }, { tool: "pdf-demo" }] })],
      }),
    ).toThrow(/does not plan/)
  })

  it("rejects a value that does not decode", () => {
    const meta = {
      ...baseMeta,
      fields: { ...baseMeta.fields, amount: { type: "number", label: "Amount", default: 1 } },
    }
    expect(() =>
      buildEntries({
        implementations: [implementation(meta)],
        recipes: [recipe({ steps: [{ tool: "demo", values: { amount: "many" } }] })],
      }),
    ).toThrow(/do not decode/)
  })

  it("rejects copy that breaks the public page rules", () => {
    expect(() => recipeBuild({ description: "Too short." })).toThrow(/between 20 and 120/)
    expect(() => recipeBuild({ keywords: ["one", "two"] })).toThrow(/at least 3/)
    expect(() => recipeBuild({ copy: { howTo: ["One"], faq: [] } })).toThrow(/between 2 and 5/)
    expect(() => recipeBuild({ copy: { howTo: ["One", "Two"], faq: [] } })).toThrow(
      /at least one entry/,
    )
  })

  it("rejects a recipe slug that collides with a tool page", () => {
    expect(() => recipeBuild({ slug: "demo" })).toThrow(/collides/)
    expect(() => recipeBuild({ slug: "new" })).toThrow(/reserved/)
  })
})
