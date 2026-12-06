import { describe, expect, it } from "vitest"
import definition, { compareBytes } from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

const run = async (files: ReadonlyArray<File>) =>
  definition.run({ files, values: {}, presetSlug: "file-compare" }, context())

describe("file-compare", () => {
  it("declares a worker comparison job with no fields", () => {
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
    expect(meta.fields).toEqual({})
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Compare")
    expect(meta.presets[0]?.slug).toBe("file-compare")
  })

  it("reports byte-identical files with the same SHA-256", async () => {
    const result = await run([
      textFile("left.txt", "same bytes"),
      textFile("right.txt", "same bytes"),
    ])
    expect(result.primaryText).toContain("File Match · SHA-256")
    expect(result.primaryText).toContain("Identical: yes.")
    expect(result.primaryText).toContain(
      "SHA-256: 58100dc8fc06562ce3e578231dc948e083520ee49c4b4ee5a5a28bb4b4003feb",
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "stats",
      items: [
        { label: "Verdict", value: "Identical", tone: "good" },
        { label: "Left", value: "left.txt · 10 B" },
        { label: "Right", value: "right.txt · 10 B" },
        { label: "SHA-256", value: expect.any(String) },
      ],
    })
  })

  it("finds the first differing byte", async () => {
    const result = await run([
      textFile("left.bin", "abcd"),
      textFile("right.bin", "abXd"),
    ])
    expect(result.primaryText).toContain("Identical: no. First difference at byte 2 (0x2).")
    expect(result.primaryText).toContain("Byte 2 (0x2) differs: left 0x63, right 0x58.")
    expect(result.primaryText).toContain("SHA-256 left:")
    expect(result.blocks[0]).toMatchObject({ kind: "stats" })
  })

  it("reports a matching prefix when one file is shorter", async () => {
    const result = await run([textFile("short.txt", "same"), textFile("long.txt", "same plus")])
    expect(result.primaryText).toContain("Identical: no.")
    expect(result.primaryText).toContain(
      "The shared prefix matches, then short.txt ends. long.txt has 5 more bytes.",
    )
    expect(result.primaryText).toContain("short.txt (end of file)")
  })

  it("ignores extra files and asks for a second file", async () => {
    const extra = await run([
      textFile("a.txt", "x"),
      textFile("b.txt", "x"),
      textFile("c.txt", "y"),
    ])
    expect(extra.primaryText).toContain("Ignoring 1 extra file on the desk.")

    const missing = await run([textFile()])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not compare these files",
      body: "File Match needs two files. Stage a second file and run again.",
    })
  })

  it("keeps the byte comparison helper deterministic", () => {
    expect(compareBytes(Uint8Array.of(1, 2), Uint8Array.of(1, 2))).toEqual({
      identical: true,
      firstDifference: -1,
    })
    expect(compareBytes(Uint8Array.of(1, 2), Uint8Array.of(1, 3))).toEqual({
      identical: false,
      firstDifference: 1,
    })
    expect(compareBytes(Uint8Array.of(1), Uint8Array.of(1, 2))).toEqual({
      identical: false,
      firstDifference: -1,
    })
  })
})
