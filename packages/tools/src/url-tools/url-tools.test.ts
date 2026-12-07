import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import {
  decodeValues,
  type NoticeBlock,
  type TableBlock,
  type ValuesOf,
} from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  TRACKING_PARAMETERS,
  UrlInputError,
  buildQueryUrl,
  buildUtmUrl,
  cleanUrl,
  encodeQueryComponent,
  parseAbsoluteUrl,
  parseQueryInput,
  parseQueryString,
  splitQueryLines,
} from "./url.ts"

type UrlValues = ValuesOf<typeof meta.fields>

const valuesFor = (slug: string, overrides: Partial<UrlValues> = {}): UrlValues => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults, preset.locked, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const computePreset = (slug: string, overrides: Partial<UrlValues> = {}) =>
  definition.compute(valuesFor(slug, overrides), {
    now: new Date("2026-12-08T00:00:00Z"),
    random: () => 0.5,
    presetSlug: slug,
    locale: "en-US",
  })

const tableOf = (result: { blocks: ReadonlyArray<{ kind: string }> }): TableBlock => {
  const table = result.blocks.find((block): block is TableBlock => block.kind === "table")
  if (table === undefined) throw new Error("The result has no table block")
  return table
}

const noticeOf = (result: { blocks: ReadonlyArray<{ kind: string }> }): NoticeBlock | undefined =>
  result.blocks.find((block): block is NoticeBlock => block.kind === "notice")

describe("url-tools metadata", () => {
  it("declares one compute implementation with the exact six inventory presets", () => {
    expect(meta.id).toBe("url-tools")
    expect(meta.kind).toBe("compute")
    expect(meta.layout).toBe("form")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    const rows = meta.presets.map((preset) => ({
      slug: preset.slug,
      name: preset.name,
      category: preset.category,
      alsoIn: preset.alsoIn,
      locked: preset.locked,
    }))
    expect(rows).toEqual([
      {
        slug: "query-string-builder",
        name: "Query String Builder",
        category: "developer",
        alsoIn: [],
        locked: { mode: "query" },
      },
      {
        slug: "query-string-parser",
        name: "Query String Parser",
        category: "developer",
        alsoIn: [],
        locked: { mode: "parse", parseView: "query" },
      },
      {
        slug: "url-cleaner",
        name: "URL Cleaner",
        category: "developer",
        alsoIn: ["security", "social"],
        locked: { mode: "clean", cleanView: "tracking" },
      },
      {
        slug: "url-parser",
        name: "URL Parser",
        category: "developer",
        alsoIn: [],
        locked: { mode: "parse", parseView: "url" },
      },
      {
        slug: "utm-builder",
        name: "UTM Link Builder",
        category: "developer",
        alsoIn: ["business", "social"],
        locked: { mode: "utm" },
      },
      {
        slug: "utm-cleaner",
        name: "UTM Cleaner",
        category: "developer",
        alsoIn: [],
        locked: { mode: "clean", cleanView: "utm" },
      },
    ])
  })

  it("runs every preset from its defaults without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(6)
    for (const result of results) {
      expect(result.primaryText?.trim().length ?? 0).toBeGreaterThan(0)
      expect(noticeOf(result)?.tone).not.toBe("error")
    }
  })

  it("shows only the fields for the locked operation", () => {
    expect(meta.fields["params"]?.visibleWhen).toEqual({ field: "mode", is: ["query"] })
    expect(meta.fields["plusAsSpace"]?.visibleWhen).toEqual({
      field: "parseView",
      is: ["query"],
    })
    expect(meta.fields["removeEmpty"]?.visibleWhen).toEqual({ field: "mode", is: ["clean"] })
    expect(meta.fields["utmSource"]?.visibleWhen).toEqual({ field: "mode", is: ["utm"] })
  })
})

describe("query building and parsing", () => {
  it("builds a query from lines with Unicode, spaces and a preserved fragment", () => {
    const result = computePreset("query-string-builder", {
      input: "https://example.com/search?old=1#top",
      params: "q=café & tea\npage=2\npage=3",
      queryAction: "replace",
      spaceAsPlus: false,
      sortParams: false,
    })
    expect(result.primaryText).toBe(
      "https://example.com/search?q=caf%C3%A9%20%26%20tea&page=2&page=3#top",
    )
    expect(tableOf(result).rows).toEqual([
      ["q", "café & tea"],
      ["page", "2"],
      ["page", "3"],
    ])
  })

  it("appends to an existing query, keeps repetitions and sorts only when asked", () => {
    expect(
      buildQueryUrl(
        "https://example.com/path?a=1&a=2#frag",
        [
          { key: "a", value: "3" },
          { key: "b", value: "4" },
        ],
        { action: "append", spaceAsPlus: false, sort: false },
      ),
    ).toBe("https://example.com/path?a=1&a=2&a=3&b=4#frag")
    expect(
      buildQueryUrl(
        "",
        [
          { key: "b", value: "2" },
          { key: "a", value: "1" },
          { key: "a", value: "3" },
        ],
        { action: "replace", spaceAsPlus: false, sort: true },
      ),
    ).toBe("?a=1&a=3&b=2")
  })

  it("encodes spaces as plus when requested and handles a query-only input", () => {
    const result = computePreset("query-string-builder", {
      input: "",
      params: "q=hello world\nflag",
      spaceAsPlus: true,
    })
    expect(result.primaryText).toBe("?q=hello+world&flag=")
    expect(encodeQueryComponent("café & tea", false)).toBe("caf%C3%A9%20%26%20tea")
    expect(encodeQueryComponent("café & tea", true)).toBe("caf%C3%A9+%26+tea")
  })

  it("splits parameter lines and rejects an empty name", () => {
    expect(splitQueryLines("q=hello world\n\npage=2\nflag")).toEqual([
      { key: "q", value: "hello world" },
      { key: "page", value: "2" },
      { key: "flag", value: "" },
    ])
    expect(() => splitQueryLines("=value")).toThrow(UrlInputError)
  })

  it("parses repeated and Unicode query parameters", () => {
    const result = computePreset("query-string-parser", {
      input: "?q=caf%C3%A9&tag=a&tag=b&plus=a+b&empty=#frag",
      plusAsSpace: true,
    })
    expect(result.primaryText).toBe("q=café&tag=a&tag=b&plus=a b&empty=")
    expect(tableOf(result).rows).toEqual([
      ["q", "café"],
      ["tag", "a"],
      ["tag", "b"],
      ["plus", "a b"],
      ["empty", ""],
    ])
    expect(result.blocks).toContainEqual(
      expect.objectContaining({ kind: "stats", items: expect.arrayContaining([{ label: "Unique keys", value: "4" }]) }),
    )
  })

  it("keeps plus literal when requested and warns about a malformed escape", () => {
    const plus = computePreset("query-string-parser", {
      input: "a+b=c+d",
      plusAsSpace: false,
    })
    expect(plus.primaryText).toBe("a+b=c+d")
    expect(tableOf(plus).rows).toEqual([["a+b", "c+d"]])

    const malformed = computePreset("query-string-parser", {
      input: "bad=%E0%A4%A&ok=1",
    })
    expect(malformed.primaryText).toBe("bad=%E0%A4%A&ok=1")
    expect(noticeOf(malformed)).toMatchObject({
      kind: "notice",
      tone: "warn",
      title: "Some escapes could not be decoded.",
    })
  })

  it("reports a URL without a query and an empty query", () => {
    const none = computePreset("query-string-parser", { input: "https://example.com/page#top" })
    expect(noticeOf(none)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No query string found.",
    })
    const empty = computePreset("query-string-parser", { input: "?" })
    expect(noticeOf(empty)).toMatchObject({
      kind: "notice",
      tone: "warn",
      title: "No parameters found.",
    })
  })

  it("parses a bare query through the shared helper", () => {
    const parsed = parseQueryInput("q=one+two&tag=a&tag=b", true)
    expect(parsed.pairs.map((pair) => [pair.key, pair.value])).toEqual([
      ["q", "one two"],
      ["tag", "a"],
      ["tag", "b"],
    ])
    expect(parsed.malformed).toBe(false)
    expect(parseQueryString("a+b=c+d", false).pairs[0]).toMatchObject({
      key: "a+b",
      value: "c+d",
    })
  })
})

describe("URL parsing and cleaning", () => {
  it("parses an absolute URL with a port, encoded path, repeated query and fragment", () => {
    const result = computePreset("url-parser", {
      input: "https://example.com:8443/caf%C3%A9?q=one+two&tag=a&tag=b#top",
    })
    expect(result.primaryText).toBe(
      "https://example.com:8443/caf%C3%A9?q=one+two&tag=a&tag=b#top",
    )
    expect(tableOf(result).rows).toEqual([
      ["q", "one two"],
      ["tag", "a"],
      ["tag", "b"],
    ])
    expect(result.blocks).toContainEqual(
      expect.objectContaining({
        kind: "stats",
        items: expect.arrayContaining([
          { label: "Scheme", value: "https" },
          { label: "Host", value: "example.com:8443" },
          { label: "Path", value: "/caf%C3%A9" },
          { label: "Fragment", value: "#top" },
        ]),
      }),
    )
  })

  it("shows credentials but never contacts the host", () => {
    const result = computePreset("url-parser", {
      input: "https://user:pass@example.com/private?x=1",
    })
    expect(result.primaryText).toBe("https://user:pass@example.com/private?x=1")
    expect(result.blocks).toContainEqual(
      expect.objectContaining({
        kind: "stats",
        items: expect.arrayContaining([{ label: "Username", value: "user" }]),
      }),
    )
  })

  it("returns a relative-URL notice and rejects malformed or non-web URLs", () => {
    const relative = computePreset("url-parser", { input: "/tools/url-parser?x=1" })
    expect(noticeOf(relative)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "This is a relative URL.",
    })
    expect(() => parseAbsoluteUrl("https://exa mple.com")).toThrow(UrlInputError)
    expect(() => parseAbsoluteUrl("example.com/page")).toThrow(/relative URL/u)
    expect(() => cleanUrl("mailto:person@example.com", {
      utmOnly: false,
      removeEmpty: false,
      removeFragment: false,
      sort: false,
    })).toThrow(/http or https/u)
  })

  it("removes tracking parameters while preserving other repeated parameters and the fragment", () => {
    const result = computePreset("url-cleaner", {
      input:
        "https://example.com/a?utm_source=x&id=42&fbclid=z&id=43&ref=home&empty=#frag",
      sortParams: false,
      removeEmpty: false,
      removeFragment: false,
    })
    expect(result.primaryText).toBe("https://example.com/a?id=42&id=43&ref=home&empty=#frag")
    expect(tableOf(result).rows).toEqual([
      ["utm_source", "x"],
      ["fbclid", "z"],
    ])
    expect(TRACKING_PARAMETERS.has("fbclid")).toBe(true)
  })

  it("removes empty parameters and the fragment only when toggled", () => {
    const result = computePreset("url-cleaner", {
      input: "https://example.com/a?utm_source=x&id=42&empty=#frag",
      removeEmpty: true,
      removeFragment: true,
    })
    expect(result.primaryText).toBe("https://example.com/a?id=42")
    expect(tableOf(result).rows).toEqual([
      ["utm_source", "x"],
      ["empty", ""],
    ])
  })

  it("warns about malformed escapes while still removing tracking", () => {
    const result = computePreset("url-cleaner", {
      input: "https://example.com/a?bad=%E0%A4%A&utm_source=x",
    })
    expect(result.primaryText).toBe("https://example.com/a?bad=%E0%A4%A")
    expect(noticeOf(result)).toMatchObject({ kind: "notice", tone: "warn" })
  })

  it("sorts kept parameters by decoded key when requested", () => {
    const result = computePreset("url-cleaner", {
      input: "https://example.com/?b=2&a=1&a=3&utm_source=x#top",
      sortParams: true,
    })
    expect(result.primaryText).toBe("https://example.com/?a=1&a=3&b=2#top")
  })

  it("shows an info notice when a cleaner has nothing to remove", () => {
    const result = computePreset("url-cleaner", { input: "https://example.com/?id=42#top" })
    expect(result.primaryText).toBe("https://example.com/?id=42#top")
    expect(noticeOf(result)).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Nothing to remove.",
    })
  })
})

describe("UTM builder and cleaner", () => {
  it("builds a complete UTM link, replaces old UTM tags and preserves other parameters", () => {
    const result = computePreset("utm-builder", {
      input: "https://example.com/launch?ref=home&utm_source=old&id=1&id=2#top",
      utmSource: "news letter",
      utmMedium: "email",
      utmCampaign: "Launch & Learn",
      utmTerm: "café",
      utmContent: "",
    })
    expect(result.primaryText).toBe(
      "https://example.com/launch?ref=home&id=1&id=2&utm_source=news%20letter&utm_medium=email&utm_campaign=Launch%20%26%20Learn&utm_term=caf%C3%A9#top",
    )
    expect(tableOf(result).rows).toEqual([
      ["source", "news letter"],
      ["medium", "email"],
      ["campaign", "Launch & Learn"],
      ["term", "café"],
    ])
    expect(result.blocks).toContainEqual(
      expect.objectContaining({
        kind: "stats",
        items: expect.arrayContaining([{ label: "Replaced", value: "1 old UTM tag" }]),
      }),
    )
  })

  it("requires source, medium and campaign", () => {
    const result = computePreset("utm-builder", {
      input: "https://example.com/launch",
      utmSource: "",
      utmMedium: "email",
      utmCampaign: "launch",
    })
    expect(noticeOf(result)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the campaign fields.",
    })
  })

  it("removes only UTM parameters and leaves click ids and repetitions intact", () => {
    const result = computePreset("utm-cleaner", {
      input: "https://example.com/launch?utm_source=x&id=1&utm_medium=y&id=2&fbclid=z#frag",
    })
    expect(result.primaryText).toBe("https://example.com/launch?id=1&id=2&fbclid=z#frag")
    expect(tableOf(result).rows).toEqual([
      ["utm_source", "x"],
      ["utm_medium", "y"],
    ])
  })

  it("builds UTM links through the pure helper with an empty term and content", () => {
    const built = buildUtmUrl(
      "https://example.com/page?a=1&a=2#top",
      { source: "news", medium: "email", campaign: "launch", term: "", content: "" },
      false,
    )
    expect(built.url).toBe(
      "https://example.com/page?a=1&a=2&utm_source=news&utm_medium=email&utm_campaign=launch#top",
    )
    expect(built.parameters).toHaveLength(3)
    expect(built.removed).toEqual([])
  })

  it("cleans a URL through the pure helper without touching the original string", () => {
    const cleaned = cleanUrl("https://example.com/?utm_source=x&a=1&a=2#top", {
      utmOnly: true,
      removeEmpty: false,
      removeFragment: false,
      sort: false,
    })
    expect(cleaned.url).toBe("https://example.com/?a=1&a=2#top")
    expect(cleaned.removed).toEqual([{ key: "utm_source", value: "x", raw: "utm_source=x" }])
    expect(cleaned.kept).toBe(2)
    expect(cleaned.malformed).toBe(false)
  })
})
