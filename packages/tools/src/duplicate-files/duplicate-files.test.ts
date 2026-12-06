import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type DuplicateValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<DuplicateValues> = {}): DuplicateValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<DuplicateValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "duplicate-files" }, context())

describe("duplicate-files", () => {
  it("declares a worker text job with the legacy hash choices", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: ["*/*"],
      extensions: [],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.fields.algorithm).toMatchObject({ default: "SHA-256" })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Find duplicates")
    expect(meta.presets[0]?.slug).toBe("duplicate-files")
  })

  it("groups identical bytes even when the names differ", async () => {
    const result = await run([
      textFile("first.txt", "same bytes"),
      textFile("copy.txt", "same bytes"),
      textFile("other.txt", "different"),
    ])
    expect(result.primaryText).toContain("Duplicate Hunt · SHA-256")
    expect(result.primaryText).toContain("3 files checked · names never compared")
    expect(result.primaryText).toContain(
      "Found 1 duplicate group · 1 extra copy · 10 B recoverable.",
    )
    expect(result.primaryText).toContain("first.txt")
    expect(result.primaryText).toContain("copy.txt")
    const table = result.blocks[1]
    expect(table).toMatchObject({ kind: "table" })
    if (table?.kind === "table") {
      expect(table.rows[0]).toEqual(["1", expect.any(String), "10 B", "first.txt\ncopy.txt"])
    }
  })

  it("reports unique content and honours SHA-512", async () => {
    const result = await run([textFile("a.txt", "a"), textFile("b.txt", "b")], {
      algorithm: "SHA-512",
    })
    expect(result.primaryText).toContain("Duplicate Hunt · SHA-512")
    expect(result.primaryText).toContain("No duplicate content found. All 2 readable files")
    expect(result.blocks[1]).toMatchObject({ kind: "notice", tone: "info" })
  })

  it("asks for at least two files", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Not enough files to compare",
      body: "Stage at least two files. One file cannot form a duplicate group.",
    })
  })

  it("maps every legacy algorithm", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("duplicate-files must map legacy options")
    expect(legacy({}, "duplicate-files")).toEqual({ algorithm: "SHA-256" })
    expect(legacy({ algorithm: "SHA-512" }, "duplicate-files")).toEqual({ algorithm: "SHA-512" })
    expect(legacy({ algorithm: "sha-1" }, "duplicate-files")).toEqual({ algorithm: "SHA-1" })
    expect(legacy({ algorithm: "MD5" }, "duplicate-files")).toEqual({ algorithm: "SHA-256" })
  })
})
