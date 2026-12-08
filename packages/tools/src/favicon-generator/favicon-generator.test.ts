import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, {
  appIconArchiveName,
  iconArchiveName,
  iconGlyph,
  iconManifest,
  iconSizesFor,
} from "./index.ts"
import { meta } from "./meta.ts"

type FaviconValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<FaviconValues> = {}): FaviconValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("favicon-generator", () => {
  it("declares the legacy icon fields and an optional image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 0,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["zip"], arity: "one" })
    expect(meta.fields.source).toMatchObject({ default: "auto" })
    expect(meta.fields.output).toMatchObject({ default: "all" })
    expect(meta.fields.letter).toMatchObject({ default: "L" })
    expect(meta.fields.background).toMatchObject({ default: "#E4572E" })
    expect(meta.fields.shape).toMatchObject({ default: "rounded" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Generate icons")
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["favicon-generator", "Favicon Generator", "images", ["design", "developer"]],
      ["app-icon-generator", "App Icon Generator", "images", ["developer"]],
      ["image-to-ico", "Image to ICO", "images", []],
      ["text-favicon", "Letter / Emoji Favicon", "images", ["design"]],
    ])
    expect(meta.presets.find((preset) => preset.slug === "app-icon-generator")).toMatchObject({
      locked: { output: "app" },
    })
    expect(meta.presets.find((preset) => preset.slug === "image-to-ico")).toMatchObject({
      locked: { source: "image", output: "ico" },
    })
    expect(meta.presets.find((preset) => preset.slug === "text-favicon")).toMatchObject({
      locked: { source: "letter", output: "all" },
    })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("decodes the implementation defaults", () => {
    expect(values()).toEqual({
      source: "auto",
      output: "all",
      letter: "L",
      background: "#E4572E",
      shape: "rounded",
    })
    expect(
      values({
        source: "letter",
        output: "app",
        letter: "Liteutils",
        background: "#123456",
        shape: "circle",
      }),
    ).toEqual({
      source: "letter",
      output: "app",
      letter: "Liteutils",
      background: "#123456",
      shape: "circle",
    })
  })

  it("keeps the frozen archive name and manifest", () => {
    expect(iconGlyph(" Liteutils ")).toBe("L")
    expect(iconGlyph("")).toBe("L")
    expect(iconGlyph("🚀 Rocket")).toBe("🚀")
    expect(iconArchiveName("logo.svg", "L")).toBe("logo-icons.zip")
    expect(iconArchiveName(undefined, "Liteutils")).toBe("letter-L-icons.zip")
    expect(appIconArchiveName("logo.svg", "L")).toBe("logo-app-icons.zip")
    expect(appIconArchiveName(undefined, "Liteutils")).toBe("letter-L-app-icons.zip")
    expect(iconSizesFor("all")).toEqual([16, 32, 48, 192, 512])
    expect(iconSizesFor("app")).toEqual([180, 192, 512, 1024])
    expect(iconSizesFor("ico")).toEqual([16, 32, 48])
    expect(iconManifest()).toBe(
      JSON.stringify(
        {
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        },
        null,
        2,
      ),
    )
  })

  it("maps every legacy option, normalizes colors and rejects bad shapes", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("favicon-generator must map legacy options")
    expect(legacy({}, "favicon-generator")).toEqual({
      source: "auto",
      output: "all",
      letter: "L",
      background: "#E4572E",
      shape: "rounded",
    })
    expect(
      legacy({ letter: "ACME", background: "#e4572e", shape: "circle" }, "favicon-generator"),
    ).toEqual({
      source: "auto",
      output: "all",
      letter: "ACME",
      background: "#E4572E",
      shape: "circle",
    })
    expect(
      legacy({ letter: "", background: "#abc", shape: "square" }, "favicon-generator"),
    ).toEqual({
      source: "auto",
      output: "all",
      letter: "",
      background: "#AABBCC",
      shape: "square",
    })
    expect(legacy({ background: "tomato", shape: "star" }, "favicon-generator")).toEqual({
      source: "auto",
      output: "all",
      letter: "L",
      background: "#E4572E",
      shape: "rounded",
    })
  })
})
