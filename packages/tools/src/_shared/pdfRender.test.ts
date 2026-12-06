import { describe, expect, it } from "vitest"
import { comparePdfPages, diffPdfLines, normalizedPdfLines } from "./pdfRender.ts"

describe("pdf render helpers", () => {
  it("normalizes whitespace and drops blank lines", () => {
    expect(normalizedPdfLines("  one \t two \n\n three\u00a0four ")).toEqual([
      "one two",
      "three four",
    ])
  })

  it("reports added and removed lines in first-seen order", () => {
    expect(diffPdfLines("alpha\nbeta\ngamma", "beta\ndelta\ngamma")).toEqual({
      added: ["delta"],
      removed: ["alpha"],
    })
  })

  it("classifies same, changed, added, removed and textless pages", () => {
    const first = [
      { text: "one", itemCount: 1 },
      { text: "before", itemCount: 1 },
      { text: "", itemCount: 0 },
    ]
    const second = [
      { text: "one", itemCount: 1 },
      { text: "after", itemCount: 1 },
      { text: "", itemCount: 0 },
      { text: "new", itemCount: 1 },
    ]
    const statuses = comparePdfPages(first, second)
    expect(statuses.map((status) => [status.page, status.state])).toEqual([
      [1, "same"],
      [2, "changed"],
      [3, "no-text"],
      [4, "added"],
    ])

    const removed = comparePdfPages(second, first)
    expect(removed.at(-1)).toMatchObject({ page: 4, state: "removed" })
  })
})
