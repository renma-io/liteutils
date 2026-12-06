import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile, zipFile } from "../_shared/fileFixtures.ts"
import { zipAtLevel } from "../_shared/zip.ts"

type ZipBrowserValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ZipBrowserValues> = {}): ZipBrowserValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<ZipBrowserValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "zip-browser" }, context())

const archiveWithNested = async (): Promise<File> => {
  const inner = await zipAtLevel(
    [
      { name: "inner/one.txt", bytes: new TextEncoder().encode("one") },
      { name: "inner/two.txt", bytes: new TextEncoder().encode("two") },
    ],
    6,
  )
  return zipFile("assets.zip", [
    { name: "notes/readme.txt", bytes: new TextEncoder().encode("read me") },
    { name: "photos/a.jpg", bytes: Uint8Array.of(1) },
    { name: "bundles/inner.zip", bytes: inner },
  ])
}

describe("zip-browser", () => {
  it("declares a worker text job with the legacy entry cap", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["zip"],
      mimes: ["application/zip"],
      extensions: [".zip"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.fields.maxEntries).toMatchObject({ default: 200, min: 10, max: 2000 })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Browse")
    expect(meta.presets[0]?.slug).toBe("zip-browser")
  })

  it("renders a folder tree and opens one level of nested ZIP", async () => {
    const result = await run([await archiveWithNested()])
    expect(result.primaryText).toContain("Archive Look · assets.zip")
    expect(result.primaryText).toContain("3 files · 3 folders")
    expect(result.primaryText).toContain("notes/")
    expect(result.primaryText).toContain("readme.txt")
    expect(result.primaryText).toContain("bundles/")
    expect(result.primaryText).toContain("inner.zip")
    expect(result.primaryText).toContain("[nested ZIP, one level]")
    expect(result.primaryText).toContain("inner/one.txt")
    expect(result.primaryText).toContain("inner/two.txt")
    expect(result.blocks[0]).toMatchObject({ kind: "stats" })
    expect(result.blocks[1]).toMatchObject({ kind: "table" })
  })

  it("stops the tree at the requested entry count", async () => {
    const many = await zipFile(
      "many.zip",
      Array.from({ length: 30 }, (_, index) => ({
        name: `folder/file-${index}.txt`,
        bytes: new TextEncoder().encode(String(index)),
      })),
    )
    const result = await run([many], { maxEntries: 10 })
    expect(result.primaryText).toContain("more entries are hidden")
    expect(result.primaryText).not.toContain("file-29.txt")

    const full = await run([await archiveWithNested()], { maxEntries: 200 })
    expect(full.primaryText).not.toContain("more entries are hidden")
  })

  it("reports an invalid ZIP without throwing", async () => {
    const result = await run([textFile("notes.txt", "not a zip")])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not browse this ZIP",
      body: "notes.txt does not have a ZIP signature. Stage a real .zip archive.",
    })
  })

  it("inspects a staged file's signature", async () => {
    const inspect = definition.inspect
    if (inspect === undefined) throw new Error("zip-browser must declare inspect facts")
    expect(await inspect(await archiveWithNested())).toEqual([
      { label: "Signature", value: "ZIP" },
    ])
    expect(await inspect(textFile())).toEqual([{ label: "Signature", value: "not a ZIP" }])
  })

  it("clamps the legacy maxEntries option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("zip-browser must map legacy options")
    expect(legacy({}, "zip-browser")).toEqual({ maxEntries: 200 })
    expect(legacy({ maxEntries: "10" }, "zip-browser")).toEqual({ maxEntries: 10 })
    expect(legacy({ maxEntries: "9999" }, "zip-browser")).toEqual({ maxEntries: 2000 })
    expect(legacy({ maxEntries: "2" }, "zip-browser")).toEqual({ maxEntries: 10 })
  })
})
