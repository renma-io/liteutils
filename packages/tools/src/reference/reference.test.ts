import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { filterEntries, referenceSet } from "./reference.ts"

describe("reference", () => {
  it("covers the three inventory rows with locked reference sets", () => {
    expect(meta.id).toBe("reference")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "ascii-table",
      "git-commands",
      "http-headers-reference",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "ASCII Table",
      "Git Command Reference",
      "HTTP Headers Reference",
    ])
    expect(meta.presets.map((preset) => preset.locked?.set)).toEqual([
      "ascii",
      "git",
      "http-headers",
    ])
  })

  it("renders a first table block for every preset", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(result.blocks[0]?.kind).toBe("table")
      expect(result.primaryText).toContain(" | ")
    }
    const ascii = results[0]?.blocks[0]
    if (ascii?.kind !== "table") throw new Error("missing ASCII table")
    expect(ascii.rows).toHaveLength(128)
    expect(ascii.columns.map((column) => column.label)).toEqual([
      "Code",
      "Hex",
      "Binary",
      "Char",
      "Name",
    ])
    const stats = results[0]?.blocks.find((block) => block.kind === "stats")
    if (stats?.kind !== "stats") throw new Error("missing ASCII stats")
    expect(stats.items).toContainEqual({ label: "Entries", value: "128" })
  })

  it("finds the exact ASCII row for 65", () => {
    const result = computeWith(definition, { set: "ascii", query: "0x41", limit: 32 })
    const table = result.blocks[0]
    if (table?.kind !== "table") throw new Error("missing table")
    expect(filterEntries(referenceSet("ascii").entries, "0x41")).toHaveLength(1)
    expect(table.rows).toEqual([["65", "0x41", "01000001", "A", "Latin capital letter A"]])
  })

  it("finds a Git command and an HTTP header by phrase", () => {
    const git = computeWith(definition, { set: "git", query: "commit", limit: 40 })
    expect(git.primaryText).toContain("git commit -m <msg>")
    const header = computeWith(definition, {
      set: "http-headers",
      query: "content-type",
      limit: 40,
    })
    expect(header.primaryText).toContain("Content-Type")
  })

  it("returns a notice when no row matches every word", () => {
    const result = computeWith(definition, { set: "git", query: "commit zzz", limit: 40 })
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "info" })
    expect(result.primaryText).toBe("Command | What it does | Example")
  })

  it("shows the requested number of rows and reports the remainder", () => {
    const first = computeWith(definition, { set: "ascii", query: "", limit: 32 })
    const table = first.blocks[0]
    if (table?.kind !== "table") throw new Error("missing table")
    expect(table.rows).toHaveLength(32)
    expect(first.blocks.some((block) => block.kind === "notice" && block.tone === "info")).toBe(
      true,
    )

    const all = computeWith(definition, { set: "ascii", query: "", limit: 128 })
    const full = all.blocks[0]
    if (full?.kind !== "table") throw new Error("missing full table")
    expect(full.rows).toHaveLength(128)
    expect(all.blocks.some((block) => block.kind === "notice" && block.tone === "info")).toBe(false)
  })

  it("lists every ASCII control code with its abbreviation", () => {
    const result = computeWith(definition, { set: "ascii", query: "nul", limit: 32 })
    expect(result.primaryText).toContain("0 | 0x00 | 00000000 | NUL | Null")
    const deleteRow = computeWith(definition, { set: "ascii", query: "delete", limit: 32 })
    expect(deleteRow.primaryText).toContain("127 | 0x7F | 01111111 | DEL | Delete")
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
