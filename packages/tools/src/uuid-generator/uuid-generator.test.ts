import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u

const seededRandom = (): (() => number) => {
  let state = 0x12345678
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("uuid-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { random: seededRandom() })
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    const ids = (result.primaryText ?? "").split("\n")
    expect(ids).toHaveLength(5)
    for (const id of ids) expect(id).toMatch(UUID_V4)
    expect(new Set(ids).size).toBe(5)
    expect(codeOf(result.blocks)).toMatchObject({
      language: "text",
      code: ids.join("\n"),
      fileName: "uuids.txt",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Count", value: "5 UUIDs" },
      { label: "Version", value: "v4 (random)" },
      { label: "Variant", value: "RFC 9562" },
    ])
    expect(result.blocks.at(-1)).toMatchObject({ kind: "notice", tone: "info" })
  })

  it("ships the Nano ID preset with a URL-safe default and no UUID fields", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "nanoid-generator")
    expect(preset).toMatchObject({
      name: "Nano ID Generator",
      category: "developer",
      locked: { format: "nanoid" },
      defaults: { format: "nanoid", length: 21, alphabet: "url", count: 5 },
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    expect(meta.fields.version).toMatchObject({ visibleWhen: { field: "format", is: ["uuid"] } })
    expect(meta.fields.length).toMatchObject({ visibleWhen: { field: "format", is: ["nanoid"] } })

    const results = runPresetDefaults(definition, { random: seededRandom() })
    const nanoid = results[1]
    if (nanoid === undefined) throw new Error("the Nano ID preset produced no result")
    const ids = (nanoid.primaryText ?? "").split("\n")
    expect(ids).toHaveLength(5)
    for (const id of ids) {
      expect(id).toHaveLength(21)
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/u)
    }
    expect(new Set(ids).size).toBe(5)
    expect(statsOf(nanoid.blocks).items).toEqual([
      { label: "Count", value: "5 IDs" },
      { label: "Format", value: "Nano ID · 21 characters" },
      { label: "Alphabet", value: "URL-safe" },
    ])
  })

  it("honours the Nano ID length and alphabet fields", () => {
    const hex = computeWith(
      definition,
      { format: "nanoid", count: 3, length: 8, alphabet: "hex" },
      { random: seededRandom() },
    )
    const ids = (hex.primaryText ?? "").split("\n")
    expect(ids).toHaveLength(3)
    for (const id of ids) {
      expect(id).toHaveLength(8)
      expect(id).toMatch(/^[0-9a-f]+$/u)
    }
    const edge = computeWith(
      definition,
      { format: "nanoid", count: 1, length: 1, alphabet: "lower" },
      { random: seededRandom() },
    )
    expect(edge.primaryText).toMatch(/^[a-z0-9]$/u)
    expect(statsOf(edge.blocks).items[0]).toEqual({ label: "Count", value: "1 ID" })
    expect(statsOf(edge.blocks).items[2]).toEqual({
      label: "Alphabet",
      value: "lowercase letters and digits",
    })
  })

  it("generates time-ordered v7 UUIDs from the context clock", () => {
    const now = new Date(0x0123_4567_89ab)
    const result = computeWith(
      definition,
      { version: "v7", count: 3 },
      { now, random: seededRandom() },
    )
    const ids = (result.primaryText ?? "").split("\n")
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(3)
    const expectedTimestamp = now.getTime().toString(16).padStart(12, "0")
    for (const id of ids) {
      const value = id.replaceAll("-", "")
      expect(value.slice(0, 12)).toBe(expectedTimestamp)
      expect(value[12]).toBe("7")
      expect("89ab").toContain(value[16])
    }
    expect(statsOf(result.blocks).items[1]).toEqual({
      label: "Version",
      value: "v7 (time-ordered)",
    })
  })

  it("clamps the count to the legacy range", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("uuid-generator has no legacyOptions")

    expect(legacyOptions({}, "uuid-generator")).toEqual({ version: "v4", count: 5 })
    expect(legacyOptions({ version: "v7", count: "12" }, "uuid-generator")).toEqual({
      version: "v7",
      count: 12,
    })
    expect(legacyOptions({ version: "bogus", count: "0" }, "uuid-generator")).toEqual({
      version: "v4",
      count: 1,
    })
    expect(legacyOptions({ count: "500" }, "uuid-generator")).toEqual({ version: "v4", count: 100 })
    expect(legacyOptions({ count: "many" }, "uuid-generator")).toEqual({ version: "v4", count: 5 })
  })

  it("uses a single UUID for a count of one", () => {
    const result = computeWith(definition, { count: 1 }, { random: seededRandom() })
    expect(result.primaryText?.split("\n")).toHaveLength(1)
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Count", value: "1 UUID" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "uuid-generator",
      name: "UUID Generator",
      category: "developer",
      alsoIn: ["security"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.fields.version).toMatchObject({ type: "choice", default: "v4" })
    expect(meta.fields.count).toMatchObject({ type: "number", default: 5, min: 1, max: 100 })
  })
})
