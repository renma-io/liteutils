import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/fileFixtures.ts"
import { comparisonReportLines } from "../_shared/pdfRender.ts"

type CompareValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<CompareValues> = {}): CompareValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const file = (name: string, size: number): File =>
  new File([new Uint8Array(size)], name, { type: "application/pdf" })

describe("pdf-compare", () => {
  it("declares the frozen compare job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.primaryAction).toBe("Compare")
    expect(meta.presets[0]?.slug).toBe("pdf-compare")
  })

  it("writes the frozen text report from page statuses", () => {
    const lines = comparisonReportLines(
      file("before.pdf", 1000),
      file("after.pdf", 2000),
      [{ text: "alpha", itemCount: 1 }],
      [{ text: "beta", itemCount: 1 }],
      [{ page: 1, state: "changed", difference: { added: ["beta"], removed: ["alpha"] } }],
    )
    expect(lines).toContain("Changed: 1")
    expect(lines).toContain("Added: none")
    expect(lines).toContain("Page 1: changed")
    expect(lines).toContain("  + beta")
    expect(lines).toContain("  - alpha")
  })

  it("reports a single-PDF comparison as unchanged", () => {
    const lines = comparisonReportLines(
      file("same.pdf", 10),
      undefined,
      [{ text: "alpha", itemCount: 1 }],
      [{ text: "alpha", itemCount: 1 }],
      [{ page: 1, state: "same", difference: { added: [], removed: [] } }],
    )
    expect(lines).toContain("Only one PDF was staged, so its text was compared with itself.")
    expect(lines).toContain("No page changes were found in the text layer.")
  })

  it("requires a first PDF at run time", async () => {
    await expect(
      definition.run(
        { files: [], values: values({ outputName: "comparison.pdf" }), presetSlug: "pdf-compare" },
        context(),
      ),
    ).rejects.toThrow(/Stage the first PDF/u)
  })

  it("maps the legacy compare options and clamps the DPI", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-compare has no legacyOptions")
    expect(legacy({}, "pdf-compare")).toEqual({
      mode: "summary",
      dpi: 96,
      includeUnchanged: false,
      outputName: "comparison.pdf",
    })
    expect(
      legacy(
        { mode: "difference", dpi: "500", includeUnchanged: "on", outputName: "diff.pdf" },
        "pdf-compare",
      ),
    ).toEqual({
      mode: "difference",
      dpi: 200,
      includeUnchanged: true,
      outputName: "diff.pdf",
    })
    expect(legacy({ mode: "other", dpi: "1" }, "pdf-compare")).toMatchObject({
      mode: "summary",
      dpi: 48,
      includeUnchanged: false,
    })
  })
})
