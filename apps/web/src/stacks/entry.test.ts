import { describe, expect, it } from "vitest"
import {
  normalizeStackPath,
  stackNameFor,
  stackPathFor,
  stackStepFor,
  suggestionLabel,
} from "./entry.ts"

describe("stack entry paths", () => {
  it("keeps a folder pick's relative path and normalizes separators", () => {
    expect(
      stackPathFor({
        name: "one.png",
        webkitRelativePath: "photos\\raw\\one.png",
      }),
    ).toBe("photos/raw/one.png")
    expect(stackPathFor({ name: "loose.pdf", webkitRelativePath: "" })).toBe("loose.pdf")
    expect(stackPathFor({ name: "empty.png" })).toBe("empty.png")
  })

  it("drops parent and current directory segments without escaping the folder", () => {
    expect(normalizeStackPath("./photos/../one.png")).toBe("photos/one.png")
    expect(normalizeStackPath("/photos//one.png")).toBe("photos/one.png")
    expect(normalizeStackPath("", "fallback.png")).toBe("fallback.png")
  })

  it("names a stack from its tool and item count", () => {
    expect(stackNameFor("Image Compressor", 1)).toBe("Image Compressor · 1 file")
    expect(stackNameFor("Image Compressor", 12)).toBe("Image Compressor · 12 files")
  })

  it("snapshots the tool step and keeps the requested mode", () => {
    const step = stackStepFor({
      tool: "pdf-merge",
      impl: "pdf-merge",
      version: 2,
      values: { outputName: "merge.pdf" },
      mode: "each",
    })
    expect(step).toMatchObject({
      tool: "pdf-merge",
      impl: "pdf-merge",
      v: 2,
      values: { outputName: "merge.pdf" },
      mode: "each",
    })
    expect(step.id.length).toBeGreaterThan(0)
  })

  it("reads suggestions as actions for several files", () => {
    expect(
      suggestionLabel({ name: "Image Compressor", primaryAction: "Compress", accepts: ["image"] }, 12),
    ).toBe("Compress 12 images")
    expect(
      suggestionLabel({ name: "Merge PDF", primaryAction: "Merge", accepts: ["pdf"] }, 1),
    ).toBe("Merge PDF")
    expect(
      suggestionLabel({ name: "PDF Word Counter", primaryAction: "Count words", accepts: ["pdf"] }, 3),
    ).toBe("Count words · 3 PDFs")
    expect(suggestionLabel({ name: "Text Tool", accepts: ["text"] }, 3)).toBe(
      "Text Tool · 3 files",
    )
  })
})
