import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { unzipSync } from "fflate"
import definition, { batchRenameEntryPath, renamedName } from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile, withRelativePath } from "../_shared/fileFixtures.ts"

type BatchRenameValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<BatchRenameValues> = {}): BatchRenameValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<BatchRenameValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "batch-rename" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("batch-rename", () => {
  it("declares a main-thread, capped rename ZIP job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: ["*/*"],
      extensions: [],
      multiple: true,
      min: 1,
      max: 500,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["zip"], arity: "one" })
    expect(meta.fields.pattern).toMatchObject({ default: "{name}-{index}.{ext}" })
    expect(meta.fields.start).toMatchObject({ default: 1, min: 1 })
    expect(meta.fields.padding).toMatchObject({ default: 3, min: 1, max: 8 })
    expect(meta.fields.archiveName).toMatchObject({ default: "renamed.zip" })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Rename")
    expect(meta.presets[0]?.slug).toBe("batch-rename")
  })

  it("expands the pattern, preserves folders and pads the index", async () => {
    const photo = withRelativePath(
      new File([Uint8Array.of(1)], "IMG_001.JPG", { type: "image/jpeg" }),
      "photos/IMG_001.JPG",
    )
    const result = await run([photo, textFile("notes.txt", "hello")], { start: 7, padding: 2 })
    expect(result.primaryText).toContain("Batch Rename · 2 files")
    expect(result.primaryText).toContain("photos/IMG_001-07.jpg")
    expect(result.primaryText).toContain("notes-08.txt")

    const block = fileBlockOf(result)
    expect(block.name).toBe("renamed.zip")
    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual([
      "notes-08.txt",
      "photos/IMG_001-07.jpg",
    ])
  })

  it("adds a suffix for collisions and appends a missing extension token", async () => {
    const result = await run(
      [
        textFile("same.txt", "one"),
        textFile("same.txt", "two"),
        textFile("report.md", "three"),
      ],
      { pattern: "trip", padding: 1 },
    )
    const archive = unzipSync(new Uint8Array(await fileBlockOf(result).data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual([
      "trip-2.txt",
      "trip.md",
      "trip.txt",
    ])
  })

  it("keeps helper naming rules deterministic", () => {
    expect(renamedName("photo.png", "{name}-{index}.{ext}", 12, 3)).toBe("photo-012.png")
    expect(renamedName("photo.png", "{index}-{name}", 4, 2)).toBe("04-photo.png")
    expect(renamedName("README", "{name}", 1, 3)).toBe("README")
    expect(renamedName("bad/name.txt", "{name}.{ext}", 1, 3)).toBe("bad-name.txt")
    expect(
      batchRenameEntryPath(withRelativePath(textFile("a.txt"), "x/y/a.txt"), "b-{index}", 1, 2),
    ).toBe("x/y/b-01.txt")
  })

  it("returns a notice for missing files", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not rename these files",
      body: "Stage the files you want to rename.",
    })
  })

  it("maps the legacy options and clamps the width", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("batch-rename must map legacy options")
    expect(legacy({}, "batch-rename")).toEqual({
      pattern: "{name}-{index}.{ext}",
      start: 1,
      padding: 3,
      archiveName: "renamed.zip",
    })
    expect(
      legacy(
        { pattern: "trip-{index}.{ext}", start: "5", padding: "2", archiveName: "trip" },
        "batch-rename",
      ),
    ).toEqual({ pattern: "trip-{index}.{ext}", start: 5, padding: 2, archiveName: "trip" })
    expect(legacy({ start: "0", padding: "99" }, "batch-rename")).toMatchObject({
      start: 1,
      padding: 8,
    })
  })
})
