import { describe, expect, it } from "vitest"
import { runPresetDefaults, computeWith } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { barcodeSvg, CODE128_MAX_CHARACTERS, encodeBarcode } from "./encode.ts"

describe("barcode-generator", () => {
  it("covers the three inventory rows with the exact names and locked symbologies", () => {
    expect(meta.id).toBe("barcode-generator")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("svg")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "barcode-generator",
      "ean-barcode",
      "upc-barcode",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Barcode Generator",
      "EAN-13 Barcode",
      "UPC-A Barcode",
    ])
    expect(meta.presets.map((preset) => preset.category)).toEqual([
      "utilities",
      "utilities",
      "utilities",
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["business"])
    expect(meta.presets[1]?.locked?.format).toBe("ean13")
    expect(meta.presets[2]?.locked?.format).toBe("upca")
  })

  it("renders a first SVG block for every preset", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(result.blocks[0]?.kind).toBe("svg")
      if (result.blocks[0]?.kind === "svg") {
        expect(result.blocks[0].svg).toContain("<svg")
        expect(result.blocks[0].svg).toContain("<path")
        expect(result.blocks[0].alt).toContain("barcode for")
      }
      expect(result.primaryText).toContain("<svg")
    }
  })

  it("calculates and verifies the EAN-13 check digit", () => {
    const twelve = encodeBarcode({ format: "ean13", data: "400638133393" })
    expect(twelve.ok).toBe(true)
    if (!twelve.ok) return
    expect(twelve.value.checkDigit).toBe("1")
    expect(twelve.value.human).toBe("4006381333931")
    expect(twelve.value.modules).toHaveLength(95)
    expect(twelve.value.modules.startsWith("101")).toBe(true)
    expect(twelve.value.modules.slice(45, 50)).toBe("01010")
    expect(twelve.value.modules.endsWith("101")).toBe(true)

    const wrong = encodeBarcode({ format: "ean13", data: "4006381333932" })
    expect(wrong.ok).toBe(false)
    if (!wrong.ok) expect(wrong.error).toContain("should be 1")
  })

  it("calculates and verifies the UPC-A check digit", () => {
    const eleven = encodeBarcode({ format: "upca", data: "03600029145" })
    expect(eleven.ok).toBe(true)
    if (!eleven.ok) return
    expect(eleven.value.checkDigit).toBe("2")
    expect(eleven.value.human).toBe("036000291452")
    expect(eleven.value.modules).toHaveLength(95)

    const wrong = encodeBarcode({ format: "upca", data: "036000291453" })
    expect(wrong.ok).toBe(false)
    if (!wrong.ok) expect(wrong.error).toContain("should be 2")
  })

  it("encodes Code 128 subset B with the published start, checksum and stop symbols", () => {
    const encoded = encodeBarcode({ format: "code128", data: "AB" })
    expect(encoded.ok).toBe(true)
    if (!encoded.ok) return
    // Start B = 211214, A = 33, B = 34, checksum (104 + 33 + 68) % 103 = 102.
    expect(encoded.value.checkDigit).toBe("102")
    expect(encoded.value.modules).toHaveLength(57)
    expect(encoded.value.modules.startsWith("11010010000")).toBe(true)
    expect(encoded.value.modules.endsWith("1100011101011")).toBe(true)
  })

  it("returns a notice for empty, too long or malformed data", () => {
    for (const [format, data] of [
      ["code128", ""],
      ["code128", "x".repeat(CODE128_MAX_CHARACTERS + 1)],
      ["code128", "café"],
      ["ean13", "123"],
      ["ean13", "40063813339a"],
      ["upca", "123"],
    ] as const) {
      const result = computeWith(definition, { format, data })
      expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    }
  })

  it("makes a crisp SVG with the requested size and quiet zone", () => {
    const encoded = encodeBarcode({ format: "ean13", data: "4006381333931" })
    if (!encoded.ok) throw new Error("the fixture must encode")
    const svg = barcodeSvg(encoded.value, {
      moduleWidth: 2,
      height: 80,
      quietZone: 10,
      showText: true,
    })
    expect(svg).toContain('width="230"')
    expect(svg).toContain('height="102"')
    expect(svg).toContain("4006381333931")
    expect(svg).toContain('fill="#fff"')
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })
})
