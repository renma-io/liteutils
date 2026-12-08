import { describe, expect, it } from "vitest"
import { rankTools } from "./data.ts"
import { createToolSearch, rankCategories, type SearchEntry } from "./ranking.ts"

const tool = (values: Partial<SearchEntry> & Pick<SearchEntry, "slug" | "name">): SearchEntry => ({
  category: "files",
  alsoIn: [],
  description: "",
  featured: false,
  keywords: [],
  ...values,
})

const slugs = (query: string): ReadonlyArray<string> =>
  rankTools(query, 20).map((entry) => entry.slug)

const syntheticSlugs = (
  entries: ReadonlyArray<SearchEntry>,
  query: string,
  limit = 20,
): ReadonlyArray<string> => createToolSearch(entries)(query, limit).map((entry) => entry.slug)

describe("search ranking", () => {
  it("puts an exact name first, then a name prefix", () => {
    expect(slugs("JSON Formatter")[0]).toBe("json-formatter")
    expect(slugs("JSON")).toContain("json-formatter")
    expect(slugs("JSON")).toContain("json-to-csv")
    expect(slugs("js")[0]).toBe("json-formatter")
  })

  it("matches keywords and descriptions below names", () => {
    expect(slugs("hash")).toContain("hash-generate")
    expect(slugs("sheet")).toContain("csv-to-json")
  })

  it("tolerates one edit in a token of four or more characters", () => {
    expect(slugs("passwod")).toContain("password-generator")
    expect(slugs("jsoh")).toContain("json-formatter")
  })

  it("expands the UI spec synonyms", () => {
    expect(slugs("photo").some((slug) => slug.includes("image"))).toBe(true)
    expect(slugs("shrink").some((slug) => slug.includes("compress"))).toBe(true)
    expect(slugs("join").some((slug) => slug.includes("merge"))).toBe(true)
    expect(slugs("combine").some((slug) => slug.includes("merge"))).toBe(true)
    expect(slugs("mp4").some((slug) => slug.includes("video"))).toBe(true)
  })

  it("requires every token to match and ranks categories after tools", () => {
    const onlyJson = [tool({ slug: "json-formatter", name: "JSON Formatter" })]
    expect(syntheticSlugs(onlyJson, "json pdf")).toEqual([])
    expect(rankCategories("pdf")[0]?.id).toBe("pdf")
    expect(rankCategories("")).toEqual([])
  })

  it("returns a stable featured list for an empty query", () => {
    const first = rankTools("", 5)
    const second = rankTools("", 5)
    expect(first.map((entry) => entry.slug)).toEqual(second.map((entry) => entry.slug))
    expect(first.length).toBe(5)
  })
})

describe("pure tool ranking", () => {
  it("orders exact, prefix, word, keyword, description and typo matches", () => {
    const entries = [
      tool({ slug: "description", name: "Bookkeeping", description: "A ledger for the month." }),
      tool({ slug: "keyword", name: "Accounts", keywords: ["ledger"] }),
      tool({ slug: "word", name: "Local Ledger" }),
      tool({ slug: "prefix", name: "Ledgerly" }),
      tool({ slug: "exact", name: "Ledger" }),
      tool({ slug: "typo", name: "Ledgr" }),
    ]

    expect(syntheticSlugs(entries, "ledger")).toEqual([
      "exact",
      "prefix",
      "word",
      "keyword",
      "description",
      "typo",
    ])
  })

  it("accepts one typo and rejects two", () => {
    const entries = [
      tool({ slug: "password-generator", name: "Password Generator" }),
      tool({ slug: "ledger", name: "Ledger" }),
    ]

    expect(syntheticSlugs(entries, "passwod")).toEqual(["password-generator"])
    expect(syntheticSlugs(entries, "ledgr")).toEqual(["ledger"])
    expect(syntheticSlugs(entries, "paswrd")).toEqual([])
  })

  it("expands synonyms below the literal word", () => {
    const entries = [
      tool({ slug: "compress", name: "File Reducer", keywords: ["compress"] }),
      tool({ slug: "merge", name: "Pages Together", keywords: ["merge"] }),
      tool({ slug: "image", name: "Pixel Farm", keywords: ["image"] }),
      tool({ slug: "video", name: "Clip Yard", keywords: ["video"] }),
      tool({ slug: "literal-shrink", name: "Shrink Wrap" }),
      tool({ slug: "literal-join", name: "Join Helper" }),
      tool({ slug: "literal-combine", name: "Combine Notes" }),
      tool({ slug: "literal-photo", name: "Photo Album" }),
      tool({ slug: "literal-pic", name: "Pic Frame" }),
      tool({ slug: "literal-mp4", name: "MP4 Player" }),
    ]

    expect(syntheticSlugs(entries, "shrink")).toEqual(["literal-shrink", "compress"])
    expect(syntheticSlugs(entries, "join")).toEqual(["literal-join", "merge"])
    expect(syntheticSlugs(entries, "combine")).toEqual(["literal-combine", "merge"])
    expect(syntheticSlugs(entries, "photo")).toEqual(["literal-photo", "image"])
    expect(syntheticSlugs(entries, "pic")).toEqual(["literal-pic", "image"])
    expect(syntheticSlugs(entries, "mp4")).toEqual(["literal-mp4", "video"])
  })

  it("breaks score ties by featured, then name and slug, deterministically", () => {
    const entries = [
      tool({ slug: "z-plain", name: "Ledger" }),
      tool({ slug: "a-plain", name: "Ledger" }),
      tool({ slug: "m-featured", name: "Ledger", featured: true }),
    ]

    const ordered = ["m-featured", "a-plain", "z-plain"]
    expect(syntheticSlugs(entries, "ledger")).toEqual(ordered)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(syntheticSlugs(entries, "ledger")).toEqual(ordered)
    }

    expect(
      syntheticSlugs(
        [
          tool({ slug: "beta", name: "Beta" }),
          tool({ slug: "zulu", name: "Zulu", featured: true }),
          tool({ slug: "alpha", name: "Alpha" }),
        ],
        "",
      ),
    ).toEqual(["zulu", "alpha", "beta"])
  })

  it("does not treat inherited object keys as synonyms", () => {
    const entries = [tool({ slug: "plain", name: "Plain Entry" })]

    expect(syntheticSlugs(entries, "constructor")).toEqual([])
    expect(syntheticSlugs(entries, "toString")).toEqual([])
  })
})
