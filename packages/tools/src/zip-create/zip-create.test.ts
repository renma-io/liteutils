import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { unzipSync } from "fflate"
import definition, { zipCreateArchiveName, zipCreateEntryPath } from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile, withRelativePath } from "../_shared/fileFixtures.ts"

type ZipCreateValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ZipCreateValues> = {}): ZipCreateValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<ZipCreateValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "zip-create" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("zip-create", () => {
  it("declares a main-thread, capped ZIP job", () => {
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
    expect(meta.fields.archiveName).toMatchObject({ default: "archive.zip" })
    expect(meta.fields.level).toMatchObject({ default: "6" })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Create ZIP")
    expect(meta.presets[0]?.slug).toBe("zip-create")
  })

  it("writes staged files and folder paths into the archive", async () => {
    const photo = withRelativePath(
      new File([Uint8Array.of(1, 2, 3)], "photo.png", { type: "image/png" }),
      "trip/photo.png",
    )
    const result = await run([photo, textFile("notes.txt", "hello")])
    const block = fileBlockOf(result)
    expect(block.name).toBe("archive.zip")
    expect(block.mime).toBe("application/zip")
    expect(result.primaryText).toContain("Zip Box · 2 files")
    expect(result.primaryText).toContain("trip/photo.png")
    expect(result.primaryText).toContain("notes.txt")

    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual(["notes.txt", "trip/photo.png"])
    expect(new TextDecoder().decode(archive["notes.txt"])).toBe("hello")
    expect(archive["trip/photo.png"]).toEqual(Uint8Array.of(1, 2, 3))
  })

  it("forces one ZIP suffix and removes unsafe path segments", async () => {
    expect(zipCreateArchiveName("  desk bundle ")).toBe("desk bundle.zip")
    expect(zipCreateArchiveName("report.ZIP")).toBe("report.ZIP")
    expect(zipCreateArchiveName("bad/name")).toBe("bad-name.zip")

    const unsafe = withRelativePath(
      textFile("secret.txt", "x"),
      "../../etc/secret.txt",
    )
    expect(zipCreateEntryPath(unsafe)).toBe("etc/secret.txt")
  })

  it("returns a notice for a missing file", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not create this ZIP",
      body: "Stage at least one file to bundle.",
    })
  })

  it("maps the legacy archive name and compression level", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("zip-create must map legacy options")
    expect(legacy({}, "zip-create")).toEqual({
      archiveName: "archive.zip",
      level: "6",
    })
    expect(legacy({ archiveName: "bundle", level: "9" }, "zip-create")).toEqual({
      archiveName: "bundle",
      level: "9",
    })
    expect(legacy({ archiveName: "bundle.zip", level: "2" }, "zip-create")).toEqual({
      archiveName: "bundle.zip",
      level: "6",
    })
  })
})
