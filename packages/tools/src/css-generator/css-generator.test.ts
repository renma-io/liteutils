import { describe, expect, it } from "vitest"
import type {
  CodeBlock,
  NoticeBlock,
  Preset,
  Result,
  StatsBlock,
  SwatchesBlock,
} from "@liteutils/toolkit"
import { decodeValues } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { safeClassName } from "./css.ts"
import { noiseDataUriForTest } from "./generators.ts"
import { EXPECTED_PRESET_SLUGS, meta, type CssValues } from "./meta.ts"

type CssPreset = Preset<CssValues>

const presets = meta.presets as ReadonlyArray<CssPreset>

const preset = (slug: string): CssPreset => {
  const found = presets.find((candidate) => candidate.slug === slug)
  if (found === undefined) throw new Error(`missing preset ${slug}`)
  return found
}

const blockOf = <B extends Result["blocks"][number]>(result: Result, kind: B["kind"]): B => {
  const block = result.blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as B
}

const codeOf = (result: Result): CodeBlock => blockOf<CodeBlock>(result, "code")
const statsOf = (result: Result): StatsBlock => blockOf<StatsBlock>(result, "stats")
const swatchesOf = (result: Result): SwatchesBlock => blockOf<SwatchesBlock>(result, "swatches")

const rawDefaults = (slug: string): Record<string, unknown> => {
  const raw = Object.fromEntries(
    Object.entries(meta.fields).map(([key, field]) => [key, field.default]),
  )
  return { ...raw, ...preset(slug).defaults, ...preset(slug).locked }
}

const computePreset = (slug: string, overrides: Partial<CssValues> = {}): Result =>
  computeWith(definition, { ...rawDefaults(slug), ...overrides } as Partial<CssValues>)

const HEX = /^#[0-9A-F]{6}$/u
const RGBA = /^rgba\(\d+, \d+, \d+, (?:0|1|0?\.\d+)\)$/u

describe("css-generator contracts", () => {
  it("ships exactly the seven inventory presets with their original names", () => {
    expect(meta).toMatchObject({
      id: "css-generator",
      kind: "compute",
      layout: "form",
      icon: "palette",
      output: "css",
    })
    expect(presets.map((item) => item.slug)).toEqual([...EXPECTED_PRESET_SLUGS])
    expect(presets.map((item) => item.name)).toEqual([
      "CSS Blob Generator",
      "CSS Button Generator",
      "CSS Noise Generator",
      "Glassmorphism Generator",
      "Neo-Brutalism Generator",
      "Neumorphism Generator",
      "Text Shadow Generator",
    ])
  })

  it("keeps every inventory row in Design with no extra category", () => {
    for (const item of presets) {
      expect(item.category).toBe("design")
      expect(item.alsoIn ?? []).toEqual([])
    }
  })

  it("keeps original, complete copy inside the catalog limits", () => {
    for (const item of presets) {
      expect(item.description.length).toBeGreaterThanOrEqual(20)
      expect(item.description.length).toBeLessThanOrEqual(120)
      expect(item.keywords.length).toBeGreaterThanOrEqual(3)
      expect(item.copy.faq.length).toBeGreaterThanOrEqual(2)
      expect(item.copy.howTo).toHaveLength(3)
      expect(item.copy.example?.length ?? 0).toBeGreaterThan(20)
    }
  })

  it("locks only the generator for every preset", () => {
    const locks: Readonly<Record<string, CssValues["generator"] | undefined>> = {
      "css-blob-generator": "blob",
      "css-button-generator": "button",
      "css-noise-generator": "noise",
      "glassmorphism-generator": "glassmorphism",
      "neo-brutalism-generator": "neo-brutalism",
      "neumorphism-generator": "neumorphism",
      "text-shadow-generator": "text-shadow",
    }
    for (const item of presets) {
      const generator = locks[item.slug]
      if (generator === undefined) throw new Error(`unexpected preset ${item.slug}`)
      expect(item.locked).toEqual({ generator })
    }
  })

  it("pins field defaults and the exact starting values of every preset", () => {
    const defaults = Object.fromEntries(
      Object.entries(meta.fields).map(([key, field]) => [key, field.default]),
    )
    expect(defaults).toEqual({
      generator: "blob",
      className: "css-art",
      baseColor: "#7C3AED",
      inkColor: "#111827",
      radius: 20,
      size: 240,
      paddingX: 24,
      paddingY: 14,
      borderWidth: 2,
      shadowX: 0,
      shadowY: 6,
      shadowBlur: 12,
      opacity: 18,
      blur: 16,
      blobSeed: 7,
      blobVariation: 35,
      noiseFrequency: 0.8,
      noiseOctaves: 3,
      noiseSeed: 4,
      layers: 4,
    })

    expect(preset("css-blob-generator").defaults).toEqual({
      generator: "blob",
      className: "blob",
      baseColor: "#7C3AED",
      size: 240,
      blobSeed: 7,
      blobVariation: 35,
    })
    expect(preset("css-button-generator").defaults).toEqual({
      generator: "button",
      className: "button",
      baseColor: "#F4A261",
      inkColor: "#111111",
      radius: 12,
      paddingX: 24,
      paddingY: 12,
      borderWidth: 2,
      shadowX: 0,
      shadowY: 6,
      shadowBlur: 0,
    })
    expect(preset("css-noise-generator").defaults).toEqual({
      generator: "noise",
      className: "noise",
      baseColor: "#F4F0E8",
      size: 240,
      noiseFrequency: 0.8,
      noiseOctaves: 3,
      noiseSeed: 4,
      opacity: 18,
    })
    expect(preset("glassmorphism-generator").defaults).toEqual({
      generator: "glassmorphism",
      className: "glass-card",
      baseColor: "#FFFFFF",
      inkColor: "#1F2937",
      radius: 24,
      size: 320,
      paddingX: 28,
      paddingY: 24,
      borderWidth: 1,
      shadowY: 18,
      shadowBlur: 40,
      opacity: 18,
      blur: 16,
    })
    expect(preset("neo-brutalism-generator").defaults).toEqual({
      generator: "neo-brutalism",
      className: "brutal-card",
      baseColor: "#FFDE59",
      inkColor: "#111111",
      radius: 0,
      size: 320,
      paddingX: 28,
      paddingY: 24,
      borderWidth: 3,
      shadowX: 8,
      shadowY: 8,
      shadowBlur: 0,
    })
    expect(preset("neumorphism-generator").defaults).toEqual({
      generator: "neumorphism",
      className: "soft-card",
      baseColor: "#E0E5EC",
      inkColor: "#4B5563",
      radius: 24,
      size: 320,
      paddingX: 28,
      paddingY: 24,
      shadowX: 8,
      shadowY: 8,
      shadowBlur: 20,
    })
    expect(preset("text-shadow-generator").defaults).toEqual({
      generator: "text-shadow",
      className: "headline",
      baseColor: "#1F2937",
      inkColor: "#F4A261",
      shadowX: 2,
      shadowY: 2,
      shadowBlur: 0,
      layers: 4,
    })
  })

  it("shows each generator control only for the presets that use it", () => {
    const masks: Readonly<Record<string, ReadonlyArray<string>>> = {
      inkColor: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      radius: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      size: ["blob", "noise", "glassmorphism", "neo-brutalism", "neumorphism"],
      paddingX: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      paddingY: ["button", "glassmorphism", "neo-brutalism", "neumorphism"],
      borderWidth: ["button", "glassmorphism", "neo-brutalism"],
      shadowX: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      shadowY: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      shadowBlur: ["button", "glassmorphism", "neo-brutalism", "neumorphism", "text-shadow"],
      opacity: ["glassmorphism", "noise"],
      blur: ["glassmorphism"],
      blobSeed: ["blob"],
      blobVariation: ["blob"],
      noiseFrequency: ["noise"],
      noiseOctaves: ["noise"],
      noiseSeed: ["noise"],
      layers: ["text-shadow"],
    }
    const fields: Readonly<Record<string, { readonly visibleWhen?: unknown }>> = meta.fields
    for (const [field, generators] of Object.entries(masks)) {
      expect(fields[field]?.visibleWhen).toEqual({ field: "generator", is: generators })
    }
    expect(meta.fields.generator?.visibleWhen).toBeUndefined()
    expect(meta.fields.className?.visibleWhen).toBeUndefined()
    expect(meta.fields.baseColor?.visibleWhen).toBeUndefined()
  })

  it("runs every preset from its defaults without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(7)
    for (const result of results) {
      expect(result.primaryText?.length ?? 0).toBeGreaterThan(20)
      expect(result.blocks[0]?.kind).toBe("code")
    }
  })

  it("rejects out-of-range and malformed field values before compute", () => {
    const raw = rawDefaults("css-button-generator")
    raw["radius"] = 999
    raw["baseColor"] = "not-a-color"
    const { issues } = decodeValues(meta.fields, raw)
    expect(issues).toEqual(
      expect.arrayContaining([
        { field: "radius", message: "Enter a number of at most 120." },
        { field: "baseColor", message: "Enter a valid CSS color." },
      ]),
    )
  })
})

describe("css-generator defaults", () => {
  it("builds the blob border-radius from eight deterministic percentages", () => {
    const result = computePreset("css-blob-generator")
    expect(result.primaryText).toBe(
      [
        ".blob {",
        "  width: 240px;",
        "  height: 240px;",
        "  background: #7C3AED;",
        "  border-radius: 16% 19% 83% 64% / 52% 43% 48% 32%;",
        "}",
      ].join("\n"),
    )
    expect(codeOf(result)).toMatchObject({ language: "css", fileName: "blob.css" })
    expect(swatchesOf(result).colors).toEqual([{ value: "#7C3AED", label: "Blob fill" }])
    expect(statsOf(result).items).toEqual([
      { label: "Seed", value: "7" },
      { label: "Variation", value: "35%" },
      { label: "Size", value: "240px" },
    ])
  })

  it("builds the complete default button ruleset", () => {
    const result = computePreset("css-button-generator")
    expect(result.primaryText).toBe(
      [
        ".button {",
        "  display: inline-flex;",
        "  align-items: center;",
        "  justify-content: center;",
        "  padding: 12px 24px;",
        "  border: 2px solid #111111;",
        "  border-radius: 12px;",
        "  background: #F4A261;",
        "  color: #111111;",
        "  font: inherit;",
        "  font-weight: 600;",
        "  line-height: 1.2;",
        "  box-shadow: 0 6px 0 #111111;",
        "  cursor: pointer;",
        "  transition: transform 120ms ease, box-shadow 120ms ease;",
        "}",
        ".button:hover {",
        "  transform: translateY(-2px);",
        "  box-shadow: 0 8px 0 #111111;",
        "}",
        ".button:active {",
        "  transform: translateY(2px);",
        "  box-shadow: 0 2px 0 #111111;",
        "}",
        ".button:focus-visible {",
        "  outline: 3px solid #111111;",
        "  outline-offset: 3px;",
        "}",
      ].join("\n"),
    )
    expect(codeOf(result).fileName).toBe("button.css")
    expect(statsOf(result).items).toEqual([
      { label: "Radius", value: "12px" },
      { label: "Padding", value: "12px 24px" },
      { label: "Shadow", value: "0px 6px 0px" },
    ])
  })

  it("embeds a deterministic noise SVG data URI instead of an asset", () => {
    const result = computePreset("css-noise-generator")
    const uri = /background-image: url\("([^"]+)"\);/u.exec(result.primaryText ?? "")?.[1]
    expect(uri).toBeDefined()
    expect(uri?.startsWith("data:image/svg+xml,")).toBe(true)
    expect(uri).toContain("%3CfeTurbulence")
    expect(uri).toContain("baseFrequency%3D%220.80%22")
    expect(uri).toContain("numOctaves%3D%223%22")
    expect(uri).toContain("seed%3D%224%22")
    expect(uri).toContain("opacity%3D%220.18%22")
    expect(uri).not.toContain("<")
    expect(uri).not.toContain(">")
    expect(uri).not.toContain('"')
    expect(uri).not.toContain("#")
    expect(result.primaryText).toContain("background-size: 240px 240px;")
    expect(codeOf(result).fileName).toBe("noise.css")
    expect(statsOf(result).items).toEqual([
      { label: "Tile", value: "240px" },
      { label: "Frequency", value: "0.80" },
      { label: "Octaves", value: "3" },
      { label: "Seed", value: "4" },
      { label: "Opacity", value: "18%" },
    ])
  })

  it("builds a frosted glass card with an independent backdrop blur", () => {
    const result = computePreset("glassmorphism-generator")
    expect(result.primaryText).toBe(
      [
        ".glass-card {",
        "  width: 320px;",
        "  max-width: 100%;",
        "  padding: 24px 28px;",
        "  border: 1px solid rgba(255, 255, 255, 0.43);",
        "  border-radius: 24px;",
        "  background: rgba(255, 255, 255, 0.18);",
        "  color: #1F2937;",
        "  box-shadow: 0 18px 40px rgba(31, 41, 55, 0.18);",
        "  backdrop-filter: blur(16px);",
        "  -webkit-backdrop-filter: blur(16px);",
        "}",
      ].join("\n"),
    )
    expect(codeOf(result).fileName).toBe("glassmorphism.css")
    expect(swatchesOf(result).colors.map((color) => color.value)).toEqual([
      "rgba(255, 255, 255, 0.18)",
      "rgba(255, 255, 255, 0.43)",
      "#1F2937",
    ])
    expect(statsOf(result).items).toEqual([
      { label: "Tint", value: "18%" },
      { label: "Backdrop blur", value: "16px" },
      { label: "Shadow", value: "0px 18px 40px" },
    ])
  })

  it("builds a neo-brutalist card with a hard offset shadow", () => {
    const result = computePreset("neo-brutalism-generator")
    expect(result.primaryText).toContain("border: 3px solid #111111;")
    expect(result.primaryText).toContain("border-radius: 0px;")
    expect(result.primaryText).toContain("box-shadow: 8px 8px 0 #111111;")
    expect(result.primaryText).toContain("box-shadow: 10px 10px 0 #111111;")
    expect(codeOf(result).fileName).toBe("neo-brutalism.css")
    expect(statsOf(result).items).toEqual([
      { label: "Border", value: "3px" },
      { label: "Shadow", value: "8px 8px 0px" },
      { label: "Radius", value: "0px" },
    ])
  })

  it("builds paired neumorphic shadows and their pressed state", () => {
    const result = computePreset("neumorphism-generator")
    expect(result.primaryText).toContain(
      "box-shadow: -8px -8px 20px #F4F6F8, 8px 8px 20px #B3B7BD;",
    )
    expect(result.primaryText).toContain(
      "box-shadow: inset -8px -8px 20px #F4F6F8, inset 8px 8px 20px #B3B7BD;",
    )
    expect(codeOf(result).fileName).toBe("neumorphism.css")
    expect(swatchesOf(result).colors).toEqual([
      { value: "#E0E5EC", label: "Surface" },
      { value: "#F4F6F8", label: "Light shadow" },
      { value: "#B3B7BD", label: "Dark shadow" },
    ])
    expect(statsOf(result).items).toEqual([
      { label: "Offset", value: "8px 8px" },
      { label: "Blur", value: "20px" },
      { label: "Light", value: "#F4F6F8" },
      { label: "Dark", value: "#B3B7BD" },
    ])
  })

  it("stacks four fading text shadows by default", () => {
    const result = computePreset("text-shadow-generator")
    expect(result.primaryText).toContain(
      "text-shadow: 2px 2px 0 #F4A261, 4px 4px 0 rgba(244, 162, 97, 0.8), 6px 6px 0 rgba(244, 162, 97, 0.6), 8px 8px 0 rgba(244, 162, 97, 0.4);",
    )
    expect(codeOf(result).fileName).toBe("text-shadow.css")
    expect(statsOf(result).items).toEqual([
      { label: "Layers", value: "4" },
      { label: "Step", value: "2px 2px" },
      { label: "Blur", value: "0px" },
    ])
  })

  it("keeps every default output CSS-only and free of remote assets", () => {
    for (const result of runPresetDefaults(definition)) {
      const css = result.primaryText ?? ""
      expect(css.length).toBeGreaterThan(20)
      expect(css).not.toContain("@import")
      expect(css).not.toContain("url(http")
      expect(css).not.toContain("url(https")
      expect(css).not.toContain("font-family")
      expect(css).not.toContain("<script")
      expect(css).not.toContain("eval(")
    }
  })
})

describe("css-generator safety and edge cases", () => {
  it("sanitizes a hostile class name instead of emitting user CSS", () => {
    const hostile = 'x"; } body { background: url(https://evil.test/a.png) }\n<p>'
    const result = computePreset("css-button-generator", { className: hostile })
    const expected = safeClassName(hostile)
    expect(result.primaryText?.startsWith(`.${expected} {`)).toBe(true)
    expect(result.primaryText).not.toContain(hostile)
    expect(result.primaryText).not.toContain("evil.test")
    expect(result.primaryText).not.toContain("<p>")
    expect(result.primaryText).not.toContain("body {")
  })

  it("falls back to .css-art for an empty or punctuation-only class name", () => {
    for (const className of ["", "   ", "!!!", "😀"]) {
      const result = computePreset("css-blob-generator", { className })
      expect(result.primaryText?.startsWith(".css-art {")).toBe(true)
    }
  })

  it("prefixes a class name that would start with a digit", () => {
    const result = computePreset("css-blob-generator", { className: "9 lives" })
    expect(result.primaryText?.startsWith(".css-9-lives {")).toBe(true)
  })

  it("accepts hex, rgb, hsl, named, oklch and alpha color forms", () => {
    const result = computePreset("css-button-generator", {
      baseColor: "rgb(10, 20, 30)",
      inkColor: "hsl(200 50% 50%)",
      className: "Pill",
    })
    expect(result.primaryText).toContain("background: #0A141E;")
    expect(result.primaryText).toContain("color: #4095BF;")
    expect(result.primaryText).toContain(".Pill {")

    const alpha = computePreset("css-button-generator", {
      baseColor: "rgba(20, 40, 60, .5)",
      inkColor: "hsla(0, 100%, 50%, .4)",
    })
    expect(alpha.primaryText).toContain("background: rgba(20, 40, 60, 0.5);")
    expect(alpha.primaryText).toContain("color: rgba(255, 0, 0, 0.4);")
    expect(swatchesOf(alpha).colors).toEqual([
      { value: "rgba(20, 40, 60, 0.5)", label: "Button" },
      { value: "rgba(255, 0, 0, 0.4)", label: "Ink" },
    ])

    const named = computePreset("css-blob-generator", { baseColor: "rebeccapurple" })
    expect(named.primaryText).toContain("background: #663399;")
    const oklch = computePreset("css-blob-generator", {
      baseColor: "oklch(0.781 0.127 57.9)",
    })
    expect(/background: #[0-9A-F]{6};/u.test(oklch.primaryText ?? "")).toBe(true)
  })

  it("handles zero radii, padding, borders, offsets and blur without NaN", () => {
    const button = computePreset("css-button-generator", {
      radius: 0,
      paddingX: 0,
      paddingY: 0,
      borderWidth: 0,
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
    })
    expect(button.primaryText).toContain("padding: 0px 0px;")
    expect(button.primaryText).toContain("border: 0;")
    expect(button.primaryText).toContain("border-radius: 0px;")
    expect(button.primaryText).toContain("box-shadow: 0 0 0 #111111;")
    expect(button.primaryText).not.toMatch(/NaN|undefined|-0px/u)

    const glass = computePreset("glassmorphism-generator", {
      opacity: 0,
      blur: 0,
      borderWidth: 0,
    })
    expect(glass.primaryText).toContain("background: rgba(255, 255, 255, 0);")
    expect(glass.primaryText).toContain("border: 0;")
    expect(glass.primaryText).toContain("backdrop-filter: blur(0px);")

    const neumorphism = computePreset("neumorphism-generator", {
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
    })
    expect(neumorphism.primaryText).toContain("box-shadow: 0 0 0 #F4F6F8, 0 0 0 #B3B7BD;")
    expect(neumorphism.primaryText).not.toMatch(/-0(?:px)? /u)

    const neo = computePreset("neo-brutalism-generator", {
      borderWidth: 0,
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
    })
    expect(neo.primaryText).toContain("border: 0;")
    expect(neo.primaryText).toContain("box-shadow: 0 0 0 #111111;")
  })

  it("lets blob variation reach both ends while staying a valid percentage", () => {
    const even = computePreset("css-blob-generator", { blobVariation: 0 })
    expect(even.primaryText).toContain("border-radius: 50% 50% 50% 50% / 50% 50% 50% 50%;")

    const wild = computePreset("css-blob-generator", { blobVariation: 50, blobSeed: 9999 })
    const match = /border-radius: ([^;]+);/u.exec(wild.primaryText ?? "")
    expect(match?.[1]).toBeDefined()
    const values = (match?.[1] ?? "").match(/\d+%/gu) ?? []
    expect(values).toHaveLength(8)
    for (const value of values) {
      const numeric = Number.parseInt(value, 10)
      expect(numeric).toBeGreaterThanOrEqual(0)
      expect(numeric).toBeLessThanOrEqual(100)
    }
  })

  it("keeps the same blob for the same seed and changes it for another seed", () => {
    const first = computePreset("css-blob-generator")
    const second = computePreset("css-blob-generator")
    const third = computePreset("css-blob-generator", { blobSeed: 8 })
    expect(first.primaryText).toBe(second.primaryText)
    expect(third.primaryText).not.toBe(first.primaryText)
  })

  it("keeps the noise data deterministic and seed-sensitive", () => {
    const first = computePreset("css-noise-generator")
    const second = computePreset("css-noise-generator")
    expect(first.primaryText).toBe(second.primaryText)

    const changed = computePreset("css-noise-generator", { noiseSeed: 5 })
    expect(changed.primaryText).not.toBe(first.primaryText)

    const sizeChanged = computePreset("css-noise-generator", { size: 128 })
    expect(sizeChanged.primaryText).not.toBe(first.primaryText)
    expect(sizeChanged.primaryText).toContain("background-size: 128px 128px;")
  })

  it("percent-encodes the SVG data URI and leaves no raw markup", () => {
    const uri = noiseDataUriForTest(240, 0.8, 3, 4, 0.18)
    expect(uri.startsWith("data:image/svg+xml,")).toBe(true)
    expect(uri).not.toMatch(/[<>"#\s]/u)
    expect(uri).toBe(noiseDataUriForTest(240, 0.8, 3, 4, 0.18))
    expect(uri).not.toBe(noiseDataUriForTest(240, 0.8, 3, 5, 0.18))
    expect(uri).not.toBe(noiseDataUriForTest(240, 0.85, 3, 4, 0.18))
    const decoded = decodeURIComponent(uri.slice("data:image/svg+xml,".length))
    expect(decoded).toContain('baseFrequency="0.80"')
    expect(decoded).toContain('numOctaves="3"')
    expect(decoded).toContain('seed="4"')
    expect(decoded).toContain('opacity="0.18"')
  })

  it("keeps zero-opacity noise deterministic and still transparent", () => {
    const result = computePreset("css-noise-generator", { opacity: 0 })
    expect(result.primaryText).toContain("opacity%3D%220.00%22")
    expect(result.primaryText).toContain("background-color: #F4F0E8;")
  })

  it("fades text-shadow layers and handles a single layer or zero offsets", () => {
    const one = computePreset("text-shadow-generator", { layers: 1 })
    const oneShadows = /text-shadow: ([^;]+);/u.exec(one.primaryText ?? "")?.[1]
    expect(oneShadows).toBe("2px 2px 0 #F4A261")
    expect(oneShadows?.includes(",")).toBe(false)

    const many = computePreset("text-shadow-generator", { layers: 8 })
    const manyShadows = /text-shadow: ([^;]+);/u.exec(many.primaryText ?? "")?.[1] ?? ""
    expect(manyShadows.split(/, (?=-?\d+px )/u)).toHaveLength(8)
    expect(manyShadows).toContain("rgba(244, 162, 97, 0.4)")

    const zero = computePreset("text-shadow-generator", {
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
      layers: 3,
    })
    expect(zero.primaryText).toContain(
      "text-shadow: 0 0 0 #F4A261, 0 0 0 rgba(244, 162, 97, 0.7), 0 0 0 rgba(244, 162, 97, 0.4);",
    )
  })

  it("keeps every color swatch in a normalized CSS form", () => {
    for (const result of runPresetDefaults(definition)) {
      const swatches = swatchesOf(result)
      expect(swatches.colors.length).toBeGreaterThanOrEqual(1)
      for (const swatch of swatches.colors) {
        expect(swatch.label ?? "").not.toBe("")
        expect(HEX.test(swatch.value) || RGBA.test(swatch.value)).toBe(true)
      }
    }
  })

  it("reports no error notice for every switchable generator", () => {
    for (const generator of [
      "blob",
      "button",
      "noise",
      "glassmorphism",
      "neo-brutalism",
      "neumorphism",
      "text-shadow",
    ] as const) {
      const result = computeWith(definition, { generator })
      const notice = result.blocks.find(
        (block): block is NoticeBlock => block.kind === "notice" && block.tone === "error",
      )
      expect(notice).toBeUndefined()
    }
  })
})
