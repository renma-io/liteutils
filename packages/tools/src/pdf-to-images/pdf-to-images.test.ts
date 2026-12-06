import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"
import { parsePageList } from "../_shared/pdf.ts"

type RenderValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<RenderValues> = {}): RenderValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<RenderValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-to-images" }, context())

describe("pdf-to-images", () => {
  it("declares the frozen render job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.primaryAction).toBe("Render")
    expect(meta.presets[0]?.slug).toBe("pdf-to-images")
  })

  it("parses the frozen page list", () => {
    expect(parsePageList("all", 4, true)).toEqual([0, 1, 2, 3])
    expect(parsePageList("2, 4-5, 2", 5, false)).toEqual([1, 3, 4])
    expect(parsePageList("odd", 5, true)).toEqual([0, 2, 4])
    expect(parsePageList("even", 5, true)).toEqual([1, 3])
    expect(parsePageList("", 3, true)).toEqual([0, 1, 2])
    expect(() => parsePageList("9", 3, true)).toThrow(/outside this 3-page PDF/u)
  })

  it("requires a PDF", async () => {
    await expect(run([])).rejects.toThrow(/Stage a PDF/u)
    await expect(run([textFile("notes.txt", "hello")])).rejects.toThrow(/not a PDF/u)
  })

  it("maps the legacy render options and clamps ranges", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-to-images has no legacyOptions")
    expect(legacy({}, "pdf-to-images")).toEqual({
      format: "png",
      dpi: 150,
      pages: "all",
      quality: 90,
      prefix: "page",
    })
    expect(
      legacy(
        { format: "jpeg", dpi: "999", pages: "2-3", quality: "1", prefix: "slide" },
        "pdf-to-images",
      ),
    ).toEqual({
      format: "jpeg",
      dpi: 600,
      pages: "2-3",
      quality: 10,
      prefix: "slide",
    })
    expect(legacy({ format: "webp", dpi: "10" }, "pdf-to-images")).toMatchObject({
      format: "png",
      dpi: 36,
    })
  })
})
