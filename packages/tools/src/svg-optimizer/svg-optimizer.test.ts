import { describe, expect, it } from "vitest"
import { computeWith } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("svg-optimizer", () => {
  it("minifies the preset sample and keeps the animation", () => {
    const result = computeWith(definition, {})
    expect(result.primaryText).toContain('<animate attributeName="r"')
    expect(result.primaryText).not.toContain("<!--")
    expect(result.primaryText).not.toContain("<metadata>")
    expect(result.primaryText).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><title>Sun stamp</title><circle cx="60" cy="60" r="46" fill="#F4A261"><animate attributeName="r" values="46;52;46" dur="3s" repeatCount="indefinite"/></circle></svg>',
    )
  })

  it("keeps metadata and comments when stripping is off", () => {
    const result = computeWith(definition, { stripMetadata: false })
    expect(result.primaryText).toContain("<metadata>made on a laptop</metadata>")
  })

  it("returns a notice for missing or malformed SVG", () => {
    expect(noticeTitle(computeWith(definition, { text: "hello" }))).toBe(
      "That does not look like SVG.",
    )
  })

  it("maps both legacy metadata ids and falls back to true", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("svg-optimizer has no legacyOptions")
    expect(legacy({}, "svg-optimizer")).toEqual({ stripMetadata: true })
    expect(legacy({ stripMetadata: "false" }, "svg-optimizer")).toEqual({ stripMetadata: false })
    expect(legacy({ removeMetadata: "on" }, "svg-optimizer")).toEqual({ stripMetadata: true })
  })
})
