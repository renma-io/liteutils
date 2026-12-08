import { describe, expect, it } from "vitest"
import { TOOL_MANIFESTS } from "@liteutils/tools-catalog"
import { HOME_SUGGESTION_LIMIT, suggestToolsForMimes, type MatchableTool } from "./matching.ts"

const tool = (
  slug: string,
  accepts: MatchableTool["accepts"],
  extras: Partial<MatchableTool> = {},
): MatchableTool => ({
  slug,
  accepts,
  featured: false,
  kind: "compute",
  ...extras,
})

describe("home drop matching", () => {
  it("routes a PDF to Merge PDF among the concrete PDF tools", () => {
    const suggestions = suggestToolsForMimes(TOOL_MANIFESTS, ["application/pdf"])

    expect(suggestions).toContain("pdf-merge")
    expect(suggestions.length).toBeLessThanOrEqual(HOME_SUGGESTION_LIMIT)
    for (const slug of suggestions) {
      const candidate = TOOL_MANIFESTS.find((entry) => entry.slug === slug)
      expect(
        candidate?.accepts.includes("pdf") || candidate?.accepts.includes("any"),
        `${slug} should accept a PDF`,
      ).toBe(true)
    }
  })

  it("routes a Word or PowerPoint package to the local Office converter", () => {
    const docx = suggestToolsForMimes(TOOL_MANIFESTS, [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ])
    expect(docx[0]).toBe("docx-to-pdf")
    const pptx = suggestToolsForMimes(TOOL_MANIFESTS, [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ])
    expect(pptx).toContain("docx-to-pdf")
    expect(pptx).toContain("pptx-to-pdf")
  })

  it("routes an image and keeps the wildcard tools behind concrete matches", () => {
    const suggestions = suggestToolsForMimes(TOOL_MANIFESTS, ["image/png"])

    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions.length).toBeLessThanOrEqual(HOME_SUGGESTION_LIMIT)
    expect(suggestions).toContain("image-resize")
    const accepted = suggestions.flatMap((slug) => {
      const candidate = TOOL_MANIFESTS.find((entry) => entry.slug === slug)
      return candidate === undefined ? [] : [candidate]
    })
    expect(accepted[0]?.accepts.includes("image")).toBe(true)
  })

  it("prefers accepts, then a legacy MIME pattern, then the wildcard", () => {
    const tools = [
      tool("wildcard", ["any"], { featured: true }),
      tool("legacy-pdf", ["any"], {
        kind: "legacy",
        acceptMimes: ["application/pdf", "*/*"],
      }),
      tool("modern-pdf", ["pdf"]),
      tool("image-only", ["image"]),
    ]

    expect(suggestToolsForMimes(tools, ["application/pdf"])).toEqual([
      "modern-pdf",
      "legacy-pdf",
      "wildcard",
    ])
  })

  it("ignores files without a MIME and tools that accept no file kind", () => {
    expect(suggestToolsForMimes(TOOL_MANIFESTS, [])).toEqual([])
    expect(
      suggestToolsForMimes(
        [tool("text-only", []), tool("any", ["any"])],
        ["application/octet-stream"],
      ),
    ).toEqual(["any"])
  })

  it("keeps only tools that accept every dropped file", () => {
    const tools = [
      tool("image-only", ["image"]),
      tool("pdf-only", ["pdf"]),
      tool("both", ["image", "pdf"]),
      tool("wildcard", ["any"]),
    ]
    expect(suggestToolsForMimes(tools, ["image/png", "application/pdf"])).toEqual([
      "both",
      "wildcard",
    ])
  })

  it("is deterministic when scores tie", () => {
    const tools = [tool("b", ["pdf"]), tool("a", ["pdf"], { featured: true }), tool("c", ["pdf"])]
    expect(suggestToolsForMimes(tools, ["application/pdf"], 2)).toEqual(["a", "b"])
    expect(suggestToolsForMimes(tools, ["application/pdf"], 2)).toEqual(["a", "b"])
  })
})
