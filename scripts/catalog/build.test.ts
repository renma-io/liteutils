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
    expect(result.entries[0]?.io).toBeNull()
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
