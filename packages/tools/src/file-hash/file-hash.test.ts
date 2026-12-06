import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type FileHashValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<FileHashValues> = {}): FileHashValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<FileHashValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "file-hash" }, context())

describe("file-hash", () => {
  it("declares a worker checksum job", () => {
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
    expect(meta.fields.uppercase).toMatchObject({ default: false })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Hash")
    expect(meta.presets[0]?.slug).toBe("file-hash")
  })

  it("hashes every file with the chosen algorithm", async () => {
    const result = await run([textFile("a.txt", "abc"), textFile("b.txt", "abc")], {
      algorithm: "SHA-1",
    })
    expect(result.primaryText).toContain("Checksum · SHA-1")
    expect(result.primaryText).toContain("2 files · hex output")
    expect(result.primaryText).toContain("a9993e364706816aba3e25717850c26c9cd0d89d")
    expect(result.primaryText).toContain("b.txt · 3 B")
    expect(result.blocks[1]).toMatchObject({ kind: "table" })
  })

  it("supports SHA-384, SHA-512 and uppercase hex", async () => {
    const sha384 = await run([textFile("a.txt", "abc")], { algorithm: "SHA-384" })
    expect(sha384.primaryText).toContain(
      "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
    )

    const sha512 = await run([textFile("a.txt", "abc")], {
      algorithm: "SHA-512",
      uppercase: true,
    })
    expect(sha512.primaryText).toContain(
      "DDAF35A193617ABACC417349AE20413112E6FA4E89A97EA20A9EEEE64B55D39A2192992A274FC1A836BA3C23A3FEEBBD454D4423643CE80E2A9AC94FA54CA49F",
    )
  })

  it("returns a notice when no file is staged", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not hash these files",
      body: "Stage files to hash.",
    })
  })

  it("maps every legacy option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("file-hash must map legacy options")
    expect(legacy({}, "file-hash")).toEqual({ algorithm: "SHA-256", uppercase: false })
    expect(legacy({ algorithm: "SHA-512", uppercase: "true" }, "file-hash")).toEqual({
      algorithm: "SHA-512",
      uppercase: true,
    })
    expect(legacy({ algorithm: "md5", uppercase: "off" }, "file-hash")).toEqual({
      algorithm: "SHA-256",
      uppercase: false,
    })
  })
})
