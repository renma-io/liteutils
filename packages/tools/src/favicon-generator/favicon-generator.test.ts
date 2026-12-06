import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { iconArchiveName, iconGlyph, iconManifest } from "./index.ts"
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
    expect(meta.fields.letter).toMatchObject({ default: "L" })
    expect(meta.fields.background).toMatchObject({ default: "#E4572E" })
    expect(meta.fields.shape).toMatchObject({ default: "rounded" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Generate icons")
    expect(meta.presets[0]).toMatchObject({
      slug: "favicon-generator",
      name: "Favicon Generator",
      category: "images",
      alsoIn: ["design", "developer"],
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ letter: "L", background: "#E4572E", shape: "rounded" })
    expect(values({ letter: "Liteutils", background: "#123456", shape: "circle" })).toEqual({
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
      letter: "L",
      background: "#E4572E",
      shape: "rounded",
    })
    expect(
      legacy({ letter: "ACME", background: "#e4572e", shape: "circle" }, "favicon-generator"),
    ).toEqual({ letter: "ACME", background: "#E4572E", shape: "circle" })
    expect(
      legacy({ letter: "", background: "#abc", shape: "square" }, "favicon-generator"),
    ).toEqual({ letter: "", background: "#AABBCC", shape: "square" })
    expect(legacy({ background: "tomato", shape: "star" }, "favicon-generator")).toEqual({
      letter: "L",
      background: "#E4572E",
      shape: "rounded",
    })
  })
})
