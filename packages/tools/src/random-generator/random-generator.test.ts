import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { randomBelow } from "./index.ts"

const textOf = (result: ReturnType<typeof computeWith>): string => result.primaryText ?? ""
const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("random-generator", () => {
  it("declares the four inventory presets, locks and nondeterminism", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["dice-roller", "Dice Roller & Coin Flip", "utilities"],
      ["random-color", "Random Color Generator", "utilities"],
      ["random-name", "Random Name Generator", "utilities"],
      ["random-number", "Random Number Generator", "utilities"],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { mode: "dice" },
      { mode: "color" },
      { mode: "name" },
      { mode: "number" },
    ])
    expect(meta.nondeterministic).toBe(true)
    expect(meta.accepts).toEqual([])
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("runs every preset default with a deterministic source", () => {
    const results = runPresetDefaults(definition, { random: () => 0.42 })
    expect(results).toHaveLength(4)
    expect(textOf(results[0] ?? { blocks: [] }).split(", ")).toHaveLength(6)
    expect(textOf(results[1] ?? { blocks: [] }).split("\n")).toHaveLength(8)
    expect(textOf(results[2] ?? { blocks: [] }).split("\n")).toHaveLength(8)
    expect(textOf(results[3] ?? { blocks: [] }).split("\n")).toHaveLength(10)
  })

  it("draws below a bound without a modulo shortcut and never calls Math.random", () => {
    const random = () => 0.5
    expect(randomBelow(1, random)).toBe(0)
    for (const max of [2, 3, 6, 10, 100, 0x1_000_000]) {
      const value = randomBelow(max, random)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(max)
    }
    const original = Math.random
    Math.random = () => {
      throw new Error("Math.random must not be used")
    }
    try {
      const result = computeWith(
        definition,
        { mode: "number", min: 1, max: 6, count: 6 },
        { random: () => 0.75 },
      )
      expect(textOf(result).split("\n")).toHaveLength(6)
    } finally {
      Math.random = original
    }
  })

  it("rolls dice and flips coins with independent draws", () => {
    const source = () => 0.5
    const first = computeWith(
      definition,
      { mode: "dice", dice: "d20", count: 5 },
      { random: source },
    )
    const second = computeWith(
      definition,
      { mode: "dice", dice: "d20", count: 5 },
      { random: source },
    )
    expect(textOf(first)).toBe(textOf(second))
    expect(textOf(first).split(", ")).toHaveLength(5)
    const coin = computeWith(
      definition,
      { mode: "dice", dice: "coin", count: 8, unique: false },
      { random: source },
    )
    expect(
      textOf(coin)
        .split("\n")
        .every((line) => line === "Heads" || line === "Tails"),
    ).toBe(true)
    expect(
      noticeOf(computeWith(definition, { mode: "dice", dice: "d6", count: 7, unique: true }))
        ?.title,
    ).toBe("Not enough faces.")
  })

  it("draws unique numbers, keeps the inclusive range and explains impossible requests", () => {
    const result = computeWith(
      definition,
      { mode: "number", min: 1, max: 5, count: 5, unique: true },
      { random: () => 0.37 },
    )
    expect(new Set(textOf(result).split("\n"))).toEqual(new Set(["1", "2", "3", "4", "5"]))
    expect(
      noticeOf(computeWith(definition, { mode: "number", min: 3, max: 3, count: 2, unique: true }))
        ?.title,
    ).toBe("Not enough distinct numbers.")
    expect(noticeOf(computeWith(definition, { mode: "number", min: 10, max: 1 }))?.title).toBe(
      "The range is backwards.",
    )
  })

  it("draws hex and RGB colors and people or project names", () => {
    const colors = computeWith(
      definition,
      { mode: "color", count: 4, colorFormat: "hex" },
      { random: () => 0.25 },
    )
    expect(textOf(colors).split("\n")).toHaveLength(4)
    for (const value of textOf(colors).split("\n")) expect(value).toMatch(/^#[0-9A-F]{6}$/u)
    const rgb = computeWith(
      definition,
      { mode: "color", count: 1, colorFormat: "rgb" },
      { random: () => 0.25 },
    )
    expect(textOf(rgb)).toMatch(/^rgb\(\d+, \d+, \d+\)$/u)
    const people = computeWith(
      definition,
      { mode: "name", nameStyle: "person", count: 6, unique: true },
      { random: () => 0.61 },
    )
    expect(new Set(textOf(people).split("\n")).size).toBe(6)
    const projects = computeWith(
      definition,
      { mode: "name", nameStyle: "project", count: 4, unique: true },
      { random: () => 0.61 },
    )
    expect(textOf(projects).split("\n")).toHaveLength(4)
    expect(
      noticeOf(computeWith(definition, { mode: "name", count: 100, unique: false })),
    ).toBeUndefined()
  })
})
