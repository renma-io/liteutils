import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("unit-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(6)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("1 m = 3.28084 ft")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Converted",
      value: "1 m = 3.28084 ft",
      caption: "Metre to Foot · length",
    })
    const table = tableOf(result.blocks)
    expect(table.rows).toHaveLength(9)
    expect(table.rows[2]).toEqual(["Metre", "1 m"])
    expect(table.rows[5]).toEqual(["Foot", "3.28084 ft"])

    const [length, weight, area, volume, speed] = results.slice(1)
    expect(length?.primaryText).toBe("1 m = 3.28084 ft")
    expect(weight?.primaryText).toBe("1 kg = 2.204623 lb")
    expect(area?.primaryText).toBe("1 m² = 10.76391 ft²")
    expect(volume?.primaryText).toBe("1 L = 0.264172 gal")
    expect(speed?.primaryText).toBe("1 km/h = 0.621371 mph")
  })

  it("matches known mass and temperature conversions", () => {
    expect(
      computeWith(definition, {
        category: "mass",
        value: 1,
        fromUnit: "kg",
        toUnit: "lb",
      }).primaryText,
    ).toBe("1 kg = 2.204623 lb")
    expect(
      computeWith(definition, {
        category: "temperature",
        value: 100,
        fromUnit: "c",
        toUnit: "f",
      }).primaryText,
    ).toBe("100 °C = 212 °F")
    expect(
      computeWith(definition, {
        category: "temperature",
        value: 32,
        fromUnit: "f",
        toUnit: "c",
      }).primaryText,
    ).toBe("32 °F = 0 °C")
  })

  it("matches known area, volume and speed conversions", () => {
    expect(
      computeWith(definition, {
        category: "area",
        value: 1,
        fromUnit: "acre",
        toUnit: "m2",
      }).primaryText,
    ).toBe("1 acre = 4046.856422 m²")
    expect(
      computeWith(definition, {
        category: "volume",
        value: 1,
        fromUnit: "cup",
        toUnit: "ml",
      }).primaryText,
    ).toBe("1 cup = 236.588236 ml")
    expect(
      computeWith(definition, {
        category: "speed",
        value: 100,
        fromUnit: "kmh",
        toUnit: "mph",
      }).primaryText,
    ).toBe("100 km/h = 62.137119 mph")
  })

  it("matches known pressure, energy, power and data conversions", () => {
    expect(
      computeWith(definition, {
        category: "pressure",
        value: 1,
        fromUnit: "bar",
        toUnit: "psi",
      }).primaryText,
    ).toBe("1 bar = 14.503774 psi")
    expect(
      computeWith(definition, {
        category: "energy",
        value: 1,
        fromUnit: "kwh",
        toUnit: "kcal",
      }).primaryText,
    ).toBe("1 kWh = 860.42065 kcal")
    expect(
      computeWith(definition, {
        category: "power",
        value: 1,
        fromUnit: "hp",
        toUnit: "w",
      }).primaryText,
    ).toBe("1 hp = 745.699872 W")
    expect(
      computeWith(definition, {
        category: "data",
        value: 1,
        fromUnit: "gb",
        toUnit: "mb",
      }).primaryText,
    ).toBe("1 GB = 1000 MB")
  })

  it("uses scientific notation for very small results", () => {
    const result = computeWith(definition, {
      category: "data",
      value: 1,
      fromUnit: "bit",
      toUnit: "tib",
    })

    expect(result.primaryText).toBe("1 bit = 1.136868e-13 TiB")
  })

  it("returns a notice when a unit does not belong to the category", () => {
    const result = computeWith(definition, {
      category: "length",
      value: 1,
      fromUnit: "kg",
      toUnit: "ft",
    })

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the units.",
      body: "The from and to units must belong to the selected category.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("unit-converter has no legacyOptions")

    expect(legacyOptions({}, "unit-converter")).toEqual({
      category: "length",
      value: 1,
      fromUnit: "m",
      toUnit: "ft",
    })
    expect(
      legacyOptions(
        { category: "mass", value: "2.5", fromUnit: "kg", toUnit: "lb" },
        "unit-converter",
      ),
    ).toEqual({ category: "mass", value: 2.5, fromUnit: "kg", toUnit: "lb" })
    expect(legacyOptions({ value: "2,500" }, "unit-converter")).toMatchObject({ value: 2500 })
    expect(
      legacyOptions(
        { category: "bogus", value: "heavy", fromUnit: "", toUnit: "" },
        "unit-converter",
      ),
    ).toEqual({ category: "length", value: 1, fromUnit: "", toUnit: "" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "unit-converter",
      name: "Unit Converter",
      category: "utilities",
      featured: true,
    })
    for (const item of meta.presets) {
      expect(item.description.length).toBeGreaterThanOrEqual(20)
      expect(item.description.length).toBeLessThanOrEqual(120)
      expect(item.keywords.length).toBeGreaterThanOrEqual(3)
      expect(item.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(item.copy.howTo).toHaveLength(3)
    }
    const expected = [
      ["length-converter", "Length Converter", "length", "m", "ft"],
      ["weight-converter", "Weight Converter", "mass", "kg", "lb"],
      ["area-converter", "Area Converter", "area", "m2", "ft2"],
      ["volume-converter", "Volume Converter", "volume", "l", "gallon"],
      ["speed-converter", "Speed Converter", "speed", "kmh", "mph"],
    ] as const
    for (const [index, row] of expected.entries()) {
      const [slug, name, category, fromUnit, toUnit] = row
      expect(meta.presets[index + 1]).toMatchObject({
        slug,
        name,
        category: "utilities",
        alsoIn: [],
        locked: { category },
        defaults: { value: 1, fromUnit, toUnit },
      })
    }
    expect(meta.output).toBe("text")
    expect(meta.fields.category).toMatchObject({ type: "choice", default: "length" })
    expect(meta.fields.value).toMatchObject({ type: "number", default: 1 })
    expect(meta.fields.fromUnit).toMatchObject({ type: "choice", default: "m" })
    expect(meta.fields.toUnit).toMatchObject({ type: "choice", default: "ft" })
  })
})
