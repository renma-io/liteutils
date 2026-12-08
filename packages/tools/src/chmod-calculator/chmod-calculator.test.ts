import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { octalOf, parsePermissions, permissionClasses, specialLabels, symbolicOf } from "./chmod.ts"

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

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("chmod-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Permissions",
      value: "rw-r--r--",
      caption: "644 · 420 decimal",
    })
    expect(result.primaryText).toContain("chmod 644 <path>")
    expect(codeOf(result.blocks).code).toBe("chmod 644 <path>")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Owner", "Yes", "Yes", "No"],
      ["Group", "Yes", "No", "No"],
      ["Other", "Yes", "No", "No"],
    ])
  })

  it("converts the usual octal modes", () => {
    expect(parsePermissions("755")).toEqual({ bits: 0o755, octal: "755", symbolic: "rwxr-xr-x" })
    expect(parsePermissions("600")).toEqual({ bits: 0o600, octal: "600", symbolic: "rw-------" })
    expect(parsePermissions("4755")).toEqual({ bits: 0o4755, octal: "4755", symbolic: "rwsr-xr-x" })
    expect(parsePermissions("1777")).toEqual({ bits: 0o1777, octal: "1777", symbolic: "rwxrwxrwt" })
    expect(parsePermissions("000")).toEqual({ bits: 0, octal: "000", symbolic: "---------" })
    expect(parsePermissions("7777")).toEqual({ bits: 0o7777, octal: "7777", symbolic: "rwsrwsrwt" })
    expect(parsePermissions("7")).toEqual({ bits: 0o7, octal: "007", symbolic: "------rwx" })
  })

  it("accepts symbolic modes, including a leading file type", () => {
    expect(parsePermissions("rwxr-xr-x")).toEqual({
      bits: 0o755,
      octal: "755",
      symbolic: "rwxr-xr-x",
    })
    expect(parsePermissions("drwxr-x---").octal).toBe("750")
    expect(parsePermissions("-rw-r--r--").octal).toBe("644")
    expect(parsePermissions("rwSr-xr-x").symbolic).toBe("rwSr-xr-x")
    expect(specialLabels(0o4644)).toEqual(["setuid"])
  })

  it("describes classes and special bits", () => {
    expect(
      permissionClasses(0o640).map((entry) => [
        entry.className,
        entry.read,
        entry.write,
        entry.execute,
      ]),
    ).toEqual([
      ["Owner", true, true, false],
      ["Group", true, false, false],
      ["Other", false, false, false],
    ])
    expect(specialLabels(0o7000)).toEqual(["setuid", "setgid", "sticky"])
    expect(specialLabels(0o755)).toEqual([])
    expect(octalOf(0o644)).toBe("644")
    expect(symbolicOf(0o755)).toBe("rwxr-xr-x")
  })

  it("returns a notice for an impossible mode, never a throw", () => {
    for (const value of ["", "888", "rwx", "rwxr-xr-xz", "99"]) {
      const result = computeWith(definition, { permissions: value })
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "That permission mode could not be read.",
      })
    }
  })

  it("ships the calculator preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "chmod-calculator",
      name: "chmod Calculator",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.permissions).toMatchObject({ type: "text", default: "644" })
  })
})
