import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { unzipSync } from "fflate"
import definition, {
  isEntrySelected,
  matchesEntryPattern,
  parseEntrySelection,
  zipToolOutputName,
} from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile, zipFile } from "../_shared/fileFixtures.ts"

type ZipToolValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ZipToolValues> = {}): ZipToolValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<ZipToolValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "zip-tool" }, context())

const makeArchive = async (): Promise<File> =>
  zipFile("archive.zip", [
    { name: "notes/readme.txt", bytes: new TextEncoder().encode("read me") },
    { name: "photos/a.jpg", bytes: Uint8Array.of(1) },
    { name: "photos/b.jpg", bytes: Uint8Array.of(2) },
    { name: "data.csv", bytes: new TextEncoder().encode("a,b\n1,2\n") },
  ])

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("zip-tool", () => {
  it("declares a worker ZIP-selection job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["zip"],
      mimes: ["application/zip"],
      extensions: [".zip"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["zip"], arity: "one" })
    expect(meta.fields.entries).toMatchObject({ default: "", multiline: true })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Extract")
    expect(meta.presets[0]?.slug).toBe("zip-tool")
  })

  it("extracts every entry when the field is blank", async () => {
    const result = await run([await makeArchive()])
    const block = fileBlockOf(result)
    expect(block.name).toBe("archive-selected.zip")
    expect(result.primaryText).toContain("Zip Open · archive.zip")
    expect(result.primaryText).toContain("4 files · 2 folders")
    expect(result.primaryText).toContain("Selection: every entry.")

    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual([
      "data.csv",
      "notes/readme.txt",
      "photos/a.jpg",
      "photos/b.jpg",
    ])
  })

  it("keeps only checkbox and wildcard matches", async () => {
    const archive = await makeArchive()
    const picked = await run([archive], {
      entries: "[x] notes/readme.txt\n[ ] photos/a.jpg\n[x] data.csv",
    })
    expect(
      Object.keys(
        unzipSync(new Uint8Array(await fileBlockOf(picked).data.arrayBuffer())),
      ).toSorted(),
    ).toEqual(["data.csv", "notes/readme.txt"])
    expect(picked.primaryText).toContain("Selected 2 of 4 entries")

    const wildcard = await run([archive], { entries: "photos/*.jpg" })
    expect(
      Object.keys(
        unzipSync(new Uint8Array(await fileBlockOf(wildcard).data.arrayBuffer())),
      ).toSorted(),
    ).toEqual(["photos/a.jpg", "photos/b.jpg"])
  })

  it("explains an empty selection without writing a ZIP", async () => {
    const result = await run([await makeArchive()], { entries: "nowhere/*.txt" })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "No entries matched",
    })
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
    expect(result.primaryText).toContain("No ZIP was created.")
  })

  it("rejects a non-ZIP and explains the selection grammar", async () => {
    const result = await run([textFile("notes.txt", "not a zip")])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not open this ZIP",
      body: "notes.txt does not have a ZIP signature. Stage a real .zip archive.",
    })

    const boxes = parseEntrySelection("[x] a.txt\n[ ] b.txt")
    expect(boxes.includeAll).toBe(false)
    expect(isEntrySelected("a.txt", boxes)).toBe(true)
    expect(isEntrySelected("b.txt", boxes)).toBe(false)
    expect(isEntrySelected("c.txt", boxes)).toBe(false)
    expect(isEntrySelected("photos/a.jpg", parseEntrySelection("photos/*.jpg"))).toBe(true)
    expect(matchesEntryPattern("*.jpg", "photos/a.jpg")).toBe(true)
    expect(matchesEntryPattern("photos/*.jpg", "a.jpg")).toBe(false)
    expect(parseEntrySelection("").includeAll).toBe(true)
    expect(parseEntrySelection("all").includeAll).toBe(true)
    expect(zipToolOutputName("release.ZIP")).toBe("release-selected.zip")
  })

  it("maps the legacy Entries option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("zip-tool must map legacy options")
    expect(legacy({}, "zip-tool")).toEqual({ entries: "" })
    expect(legacy({ entries: "[x] notes/readme.txt" }, "zip-tool")).toEqual({
      entries: "[x] notes/readme.txt",
    })
  })
})
