import { describe, expect, it } from "vitest"
import { getTool, TOOL_MANIFESTS } from "@liteutils/tools-catalog"
import { toolFitsFiles, toolsForFiles } from "./toolFit.ts"

describe("Desk stack tool fit", () => {
  it("keeps tools that accept every selected file", () => {
    const merge = getTool("pdf-merge")
    expect(merge).toBeDefined()
    if (merge === undefined) return
    expect(
      toolFitsFiles(merge, [
        { name: "one.pdf", mime: "application/pdf" },
        { name: "two.pdf", mime: "application/pdf" },
      ]),
    ).toBe(true)
    expect(
      toolFitsFiles(merge, [
        { name: "one.pdf", mime: "application/pdf" },
        { name: "two.png", mime: "image/png" },
      ]),
    ).toBe(false)
  })

  it("filters the catalog to image jobs for an image selection", () => {
    const tools = TOOL_MANIFESTS.filter(
      (tool) => tool.slug === "image-compress" || tool.slug === "pdf-merge",
    )
    const result = toolsForFiles(tools, [{ name: "one.png", mime: "image/png" }])
    expect(result.map((tool) => tool.slug)).toEqual(["image-compress"])
  })
})
