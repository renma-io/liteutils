import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context, textFile, withRelativePath } from "../_shared/fileFixtures.ts"

type FolderValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<FolderValues> = {}): FolderValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<FolderValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "folder-inspector" }, context())

const nested = (): ReadonlyArray<File> => [
  withRelativePath(textFile("index.html", "hello"), "project/index.html"),
  withRelativePath(
    bytesFile("a.png", new TextEncoder().encode("abc"), "image/png"),
    "project/img/a.png",
  ),
  withRelativePath(
    bytesFile("b.png", new TextEncoder().encode("abcdefg"), "image/png"),
    "project/img/b.png",
  ),
]

describe("folder-inspector", () => {
  it("declares a main-thread folder job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: ["*/*"],
      extensions: [],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Map folder")
    expect(meta.fields.view).toMatchObject({ type: "choice", default: "types" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["folder-inspector", "Folder Overview", "files"],
      ["file-size-analyzer", "File Size Analyzer", "files"],
    ])
    expect(meta.presets[0]?.locked).toEqual({ view: "types" })
    expect(meta.presets[1]?.locked).toEqual({ view: "files", sortBy: "size" })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("counts files, folders, types and shares from relative paths", async () => {
    const result = await run(nested())
    expect(result.primaryText).toContain("Folder Map · project")
    expect(result.primaryText).toContain("3 files · 2 folders · 15 B")
    expect(result.primaryText).toContain(".png")
    expect(result.primaryText).toContain("image/png")
    expect(result.primaryText).toContain("66.7%")
    expect(result.primaryText).toContain("No file contents were read.")
  })

  it("sorts by size and by name", async () => {
    const bySize = await run(nested(), { sortBy: "size" })
    expect(bySize.primaryText?.indexOf(".png") ?? -1).toBeLessThan(
      bySize.primaryText?.indexOf(".html") ?? -1,
    )
    const byName = await run(nested(), { sortBy: "name" })
    expect(byName.primaryText?.indexOf(".html") ?? -1).toBeLessThan(
      byName.primaryText?.indexOf(".png") ?? -1,
    )
  })

  it("explains a loose-file drop without reading anything", async () => {
    const result = await run([textFile("loose.txt", "x")])
    expect(result.primaryText).toContain("Folder Map needs a folder, not loose files.")
    expect(result.primaryText).toContain("no file contents were read")
  })

  it("explains an empty run", async () => {
    const result = await run([])
    expect(result.primaryText).toContain("Folder Map needs a folder drop.")
  })

  it("lists loose files by size with totals and shares", async () => {
    const result = await run(
      [
        bytesFile("small.txt", new TextEncoder().encode("abc"), "text/plain"),
        bytesFile("large.bin", new TextEncoder().encode("abcdefghij"), "application/octet-stream"),
      ],
      { view: "files" },
    )
    expect(result.primaryText).toContain("File Size Analyzer")
    expect(result.primaryText?.indexOf("large.bin") ?? -1).toBeLessThan(
      result.primaryText?.indexOf("small.txt") ?? -1,
    )
    expect(result.primaryText).toContain("13 B total")
    expect(result.primaryText).toContain("76.9%")
    expect(result.blocks[0]).toMatchObject({ kind: "stats" })

    const empty = await run([], { view: "files" })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps the legacy sort option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("folder-inspector has no legacyOptions")
    expect(legacy({}, "folder-inspector")).toEqual({ view: "types", sortBy: "count" })
    expect(legacy({ sortBy: "size" }, "folder-inspector")).toEqual({
      view: "types",
      sortBy: "size",
    })
    expect(legacy({ sortBy: "name" }, "folder-inspector")).toEqual({
      view: "types",
      sortBy: "name",
    })
    expect(legacy({ sortBy: "other" }, "folder-inspector")).toEqual({
      view: "types",
      sortBy: "count",
    })
  })
})
