import { describe, expect, it } from "vitest"
import type { ToolManifest } from "@liteutils/domain"
import { buildEntries, legacyAccepts } from "./build.ts"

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

const build = (
  meta: unknown = baseMeta,
  legacy: BuildInput["legacyCatalog"] = { tools: [] },
  legacyNames: BuildInput["legacyNames"] = {},
) =>
  buildEntries({
    implementations: [implementation(meta)],
    legacyCatalog: legacy,
    legacyNames,
  })

const presetMeta = (patch: Readonly<Record<string, unknown>>): Meta =>
  asMeta({ ...baseMeta, presets: [{ ...basePreset, ...patch }] })

const legacyTool = (patch: Readonly<Record<string, unknown>> = {}): ToolManifest =>
  ({
    slug: "old",
    name: "Old",
    description: "An old tool that still needs a proper plain name.",
    example: "",
    faq: { question: "Old?", answer: "Yes." },
    exampleInput: {},
    primaryCategory: "desk",
    categories: ["desk"],
    keywords: ["old"],
    acceptMimes: [],
    acceptExtensions: [],
    engineId: "native",
    archetype: "file-pipeline",
    inputMode: "none",
    fields: [],
    capabilities: [],
    seoTitle: "",
    seoDescription: "",
    relatedSlugs: [],
    featured: false,
    ...patch,
  }) as unknown as ToolManifest

const legacyManifest = (patch: Readonly<Record<string, unknown>>): ToolManifest => legacyTool(patch)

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
      legacyCatalog: { tools: [] },
      legacyNames: {},
    })

    expect(result.registry).toEqual(["demo", "other"])
    const registered = new Set(result.registry)
    expect(registered.size).toBe(result.registry.length)
    for (const entry of result.entries) {
      if (entry.kind === "legacy") continue
      expect(registered.has(entry.impl)).toBe(true)
    }
  })

  it("keeps a legacy page when no preset replaces its slug, and drops it when one does", () => {
    const legacy = { tools: [legacyTool()] }
    const names = { old: "Old Tool" }
    const kept = build(baseMeta, legacy, names)
    expect(kept.summary).toEqual({ pages: 2, implementations: 1, legacy: 1 })
    expect(kept.entries.map((entry) => entry.kind)).toEqual(["compute", "legacy"])
    expect(kept.entries.find((entry) => entry.slug === "old")?.name).toBe("Old Tool")

    const replacement = presetMeta({ slug: "old" })
    const dropped = build(replacement, legacy, names)
    expect(dropped.summary).toEqual({ pages: 1, implementations: 1, legacy: 0 })
    expect(dropped.entries[0]?.slug).toBe("old")
    expect(dropped.entries[0]?.kind).toBe("compute")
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

  it("honours chain: false and derives legacy ports from the manifest", () => {
    expect(build({ ...baseMeta, chain: false }).entries[0]?.io).toBeNull()

    const legacy = { tools: [legacyTool({ inputMode: "text" })] }
    const names = { old: "Old Tool" }
    const text = build(baseMeta, legacy, names).entries.find((entry) => entry.slug === "old")
    expect(text?.io).toEqual({
      in: { type: "text", formats: [] },
      out: { type: "unknown" },
    })

    const files = build(
      baseMeta,
      {
        tools: [
          legacyTool({
            inputMode: "files",
            acceptMimes: ["image/*"],
            acceptExtensions: [".png"],
          }),
        ],
      },
      names,
    ).entries.find((entry) => entry.slug === "old")
    expect(files?.io).toEqual({
      in: { type: "files", tokens: ["image"], arity: "many" },
      out: { type: "unknown" },
    })

    const none = build(
      baseMeta,
      { tools: [legacyTool({ inputMode: "none" })] },
      names,
    ).entries.find((entry) => entry.slug === "old")
    expect(none?.io).toEqual({
      in: { type: "none" },
      out: { type: "unknown" },
    })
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

  it("requires every frozen legacy slug to have a plain name", () => {
    expect(() => build(baseMeta, { tools: [legacyTool()] }, {})).toThrow(/missing "old"/)
  })
})

describe("legacy accepts", () => {
  const accepts = (patch: Readonly<Record<string, unknown>>) => legacyAccepts(legacyManifest(patch))

  it("maps MIME types and extensions to tokens", () => {
    expect(
      accepts({
        inputMode: "files",
        acceptMimes: ["application/pdf"],
        acceptExtensions: [".pdf"],
        sample: "pdf",
      }),
    ).toEqual(["pdf"])
    expect(
      accepts({
        inputMode: "files",
        acceptMimes: ["image/*"],
        acceptExtensions: [".png", ".gif"],
        sample: "image",
      }),
    ).toEqual(["image"])
    expect(
      accepts({
        inputMode: "files",
        acceptMimes: ["audio/*", "video/*"],
        acceptExtensions: [".mp4", ".mp3", ".gif"],
        sample: "audio",
      }),
    ).toEqual(["video", "audio"])
  })

  it("treats a bare wildcard on a text page as no file drop", () => {
    expect(
      accepts({ inputMode: "text", acceptMimes: ["*/*"], acceptExtensions: [], sample: "text" }),
    ).toEqual([])
    expect(
      accepts({ inputMode: "none", acceptMimes: ["*/*"], acceptExtensions: [], sample: "text" }),
    ).toEqual([])
    expect(
      accepts({
        inputMode: "text",
        acceptMimes: ["text/plain"],
        acceptExtensions: [".txt"],
        sample: "text",
      }),
    ).toEqual(["text"])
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
      legacyCatalog: { tools: [] },
      legacyNames: {},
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
        legacyCatalog: { tools: [] },
        legacyNames: {},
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
        legacyCatalog: { tools: [] },
        legacyNames: {},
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

  it("requires an explicit legacy opt-in and validates the frozen manifest", () => {
    const legacy = legacyTool({
      fields: [
        { id: "search", type: "text", label: "Search", defaultValue: "old" },
        { id: "dpi", type: "number", label: "DPI", defaultValue: "150", min: 72, max: 400 },
      ],
    })
    const base = {
      implementations: [implementation()],
      legacyCatalog: { tools: [legacy] },
      legacyNames: { old: "Old Tool" },
    }
    expect(() =>
      buildEntries({
        ...base,
        recipes: [recipe({ steps: [{ tool: "old", values: { search: "x", dpi: "150" } }] })],
      }),
    ).toThrow(/allowLegacy/)

    expect(() =>
      buildEntries({
        ...base,
        recipes: [
          recipe({
            steps: [{ tool: "old", allowLegacy: true, values: { search: "x", dpi: "900" } }],
          }),
        ],
      }),
    ).toThrow(/above the legacy maximum/)

    expect(() =>
      buildEntries({
        ...base,
        recipes: [recipe({ steps: [{ tool: "demo", allowLegacy: true }] })],
      }),
    ).toThrow(/only valid for a frozen legacy tool/)
  })

  it("rejects a recipe slug that collides with a tool page", () => {
    expect(() => recipeBuild({ slug: "demo" })).toThrow(/collides/)
    expect(() => recipeBuild({ slug: "new" })).toThrow(/reserved/)
  })
})
