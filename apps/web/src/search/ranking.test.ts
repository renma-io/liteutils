import { describe, expect, it } from "vitest"
import { rankCategories, rankTools } from "./ranking.ts"

const slugs = (query: string): ReadonlyArray<string> =>
  rankTools(query, 20).map((tool) => tool.slug)

describe("search ranking", () => {
  it("puts an exact name first, then a name prefix", () => {
    expect(slugs("JSON Formatter")[0]).toBe("json-format")
    expect(slugs("JSON")).toContain("json-format")
    expect(slugs("JSON")).toContain("json-to-csv")
    expect(slugs("js")[0]).toBe("json-format")
  })

  it("matches keywords and descriptions below names", () => {
    expect(slugs("hash")).toContain("hash-generate")
    expect(slugs("sheet")).toContain("csv-to-json")
  })

  it("tolerates one edit in a token of four or more characters", () => {
    expect(slugs("passwod")).toContain("password-generator")
    expect(slugs("jsoh")).toContain("json-format")
  })

  it("expands the UI spec synonyms", () => {
    expect(slugs("photo").some((slug) => slug.includes("image"))).toBe(true)
    expect(slugs("shrink").some((slug) => slug.includes("compress"))).toBe(true)
    expect(slugs("join").some((slug) => slug.includes("merge"))).toBe(true)
    expect(slugs("combine").some((slug) => slug.includes("merge"))).toBe(true)
    expect(slugs("mp4").some((slug) => slug.includes("video"))).toBe(true)
  })

  it("requires every token to match and ranks categories after tools", () => {
    expect(slugs("json pdf").length).toBe(0)
    expect(rankCategories("pdf")[0]?.id).toBe("pdf")
    expect(rankCategories("")).toEqual([])
  })

  it("returns a stable featured list for an empty query", () => {
    const first = rankTools("", 5)
    const second = rankTools("", 5)
    expect(first.map((tool) => tool.slug)).toEqual(second.map((tool) => tool.slug))
    expect(first.length).toBe(5)
  })
})
