import { beforeEach, describe, expect, it } from "vitest"
import type { Io, Port } from "@liteutils/toolkit"
import type { RecipeStep } from "./recipe.ts"
import { plan, setPlannerEntries, type FlowInput } from "./plan.ts"
import type { FlowEntry } from "./types.ts"

const text = (formats: ReadonlyArray<string> = []): Port => ({
  type: "text",
  formats: formats as Extract<Port, { type: "text" }>["formats"],
})
const files = (tokens: ReadonlyArray<string>, arity: "one" | "many" = "one"): Port => ({
  type: "files",
  tokens: tokens as Extract<Port, { type: "files" }>["tokens"],
  arity,
})
const none: Port = { type: "none" }
const unknown: Port = { type: "unknown" }

const entry = (slug: string, io: Io | null, options: Partial<FlowEntry> = {}): FlowEntry => ({
  slug,
  name: slug,
  impl: `impl-${slug}`,
  kind: "compute",
  accepts: [],
  featured: false,
  io,
  ...options,
})

const step = (id: string, tool: string, extra: Partial<RecipeStep> = {}): RecipeStep => ({
  id,
  tool,
  impl: `impl-${tool}`,
  v: 1,
  values: {},
  ...extra,
})

const input = (value: FlowInput["type"]): FlowInput =>
  value === "files"
    ? { type: "files", tokens: ["image"], count: 2 }
    : value === "text"
      ? { type: "text" }
      : { type: "none" }

const lookupOf = (entries: ReadonlyArray<FlowEntry>) => {
  const map = new Map(entries.map((candidate) => [candidate.slug, candidate]))
  return (slug: string) => map.get(slug)
}

beforeEach(() => setPlannerEntries([]))

describe("planner connections", () => {
  it("fits text into text when formats are compatible or open", () => {
    const csv = entry("csv", { in: text(["csv"]), out: text(["csv"]) })
    const any = entry("any", { in: text(), out: text(["json"]) })
    const json = entry("json", { in: text(["json"]), out: text(["json"]) })
    const result = plan(
      [step("a", "csv"), step("b", "any"), step("c", "json")],
      lookupOf([csv, any, json]),
      input("text"),
    )
    expect(result.issues).toEqual([])
    expect(result.steps.map((planned) => planned.mode)).toEqual(["each", "each", "each"])
    expect(result.output).toEqual(text(["json"]))
  })

  it("reports a text format mismatch and offers a bridging tool", () => {
    const csv = entry("csv", { in: text(["csv"]), out: text(["csv"]) })
    const jsonOnly = entry("json", { in: text(["json"]), out: text(["json"]) })
    const bridge = entry(
      "csv-to-json",
      { in: text(["csv"]), out: text(["json"]) },
      { featured: true },
    )
    setPlannerEntries([bridge, caveat()])
    const result = plan(
      [step("a", "csv"), step("b", "json")],
      lookupOf([csv, jsonOnly, bridge, caveat()]),
      input("text"),
    )
    expect(result.issues).toHaveLength(1)
    expect(result.issues[0]?.code).toBe("incompatible")
    expect(result.issues[0]?.fixes[0]).toBe("csv-to-json")
  })

  it("adapts text to a file when the format names a token", () => {
    const json = entry("json", { in: text(), out: text(["json"]) })
    const upload = entry("upload", { in: files(["json"]), out: text() })
    const result = plan(
      [step("a", "json"), step("b", "upload")],
      lookupOf([json, upload]),
      input("text"),
    )
    expect(result.issues).toEqual([])
    expect(result.steps[1]?.adapt).toBe("text-to-file")
  })

  it("does not adapt text to a file when no token fits", () => {
    const csv = entry("csv", { in: text(), out: text(["csv"]) })
    const image = entry("image", { in: files(["image"]), out: text() })
    const result = plan(
      [step("a", "csv"), step("b", "image")],
      lookupOf([csv, image]),
      input("text"),
    )
    expect(result.issues[0]?.code).toBe("incompatible")
  })

  it("reads text-like files but refuses binary files for a text step", () => {
    const textStep = entry("text", { in: text(), out: text() })
    const simple = plan([step("a", "text")], lookupOf([textStep]), {
      type: "files",
      tokens: ["text"],
      count: 1,
    })
    expect(simple.steps[0]?.adapt).toBe("file-to-text")
    expect(simple.issues).toEqual([])

    const pdfText = entry("pdf-text", { in: text(), out: text() })
    const badInput: FlowInput = { type: "files", tokens: ["pdf"], count: 1 }
    const incompatible = plan([step("a", "pdf-text")], lookupOf([pdfText]), badInput)
    expect(incompatible.issues[0]?.code).toBe("incompatible")
  })

  it("fits files when tokens intersect or either side accepts any", () => {
    const image = entry("image", { in: files(["image"]), out: files(["image"]) })
    const any = entry("any", { in: files(["image"]), out: files(["any"]) })
    const result = plan([step("a", "image"), step("b", "any")], lookupOf([image, any]), {
      type: "files",
      tokens: ["image"],
      count: 2,
    })
    expect(result.issues).toEqual([])
    expect(result.steps[0]?.mode).toBe("each")
  })

  it("reports a files mismatch and offers a bridging tool", () => {
    const image = entry("resize", { in: files(["image"]), out: files(["image"]) })
    const merge = entry("merge", { in: files(["pdf"]), out: files(["pdf"]) })
    const bridge = entry(
      "images-to-pdf",
      { in: files(["image"]), out: files(["pdf"]) },
      { featured: true },
    )
    setPlannerEntries([bridge])
    const result = plan(
      [step("a", "resize"), step("b", "merge")],
      lookupOf([image, merge, bridge]),
      { type: "files", tokens: ["image"], count: 1 },
    )
    expect(result.issues[0]?.code).toBe("incompatible")
    expect(result.issues[0]?.fixes).toEqual(["images-to-pdf"])
  })

  it("lets unknown ports through, and reports unknown tools", () => {
    const legacy = entry("legacy", { in: text(["csv"]), out: unknown }, { kind: "legacy" })
    const newer = entry("newer", { in: files(["pdf"]), out: text(["text"]) })
    const intoUnknown = plan(
      [step("a", "legacy"), step("b", "newer")],
      lookupOf([legacy, newer]),
      input("text"),
    )
    expect(intoUnknown.issues).toEqual([])
    expect(intoUnknown.steps[1]?.adapt).toBe("none")

    const missing = plan([step("a", "missing")], lookupOf([legacy]), input("text"))
    expect(missing.issues[0]?.code).toBe("unknown-tool")
  })

  it("reports first-only and not-chainable steps", () => {
    const generator = entry("gen", { in: none, out: text(["text"]) })
    const later = plan([step("a", "gen"), step("b", "gen")], lookupOf([generator]), input("none"))
    expect(later.issues[0]?.code).toBe("first-only")

    const studio = entry("studio", null)
    const notChainable = plan([step("a", "studio")], lookupOf([studio]), input("none"))
    expect(notChainable.issues[0]?.code).toBe("not-chainable")
  })

  it("chooses each/all and lets a step override the default", () => {
    const resize = entry("resize", { in: files(["image"]), out: files(["image"]) })
    const merge = entry("merge", { in: files(["pdf"], "many"), out: files(["pdf"]) })
    const pdfify = entry("pdfify", { in: files(["image"], "many"), out: files(["pdf"]) })
    const result = plan(
      [
        step("a", "resize", { mode: "all" }),
        step("b", "pdfify"),
        step("c", "merge", { mode: "each" }),
      ],
      lookupOf([resize, merge, pdfify]),
      { type: "files", tokens: ["image"], count: 3 },
    )
    expect(result.steps.map((planned) => planned.mode)).toEqual(["all", "all", "each"])
  })

  it("reports too-few when an all step's minimum is above the item count", () => {
    const merge = entry(
      "merge",
      { in: files(["pdf"], "many"), out: files(["pdf"], "many") },
      { acceptsMin: 2 },
    )
    const tooFew = plan([step("a", "merge")], lookupOf([merge]), {
      type: "files",
      tokens: ["pdf"],
      count: 1,
    })
    expect(tooFew.issues[0]?.code).toBe("too-few")
    const enough = plan([step("a", "merge")], lookupOf([merge]), {
      type: "files",
      tokens: ["pdf"],
      count: 2,
    })
    expect(enough.issues).toEqual([])
  })

  it("reports needs-input when the flow has no items but the first step takes files", () => {
    const merge = entry("merge", { in: files(["pdf"]), out: files(["pdf"]) })
    const result = plan([step("a", "merge")], lookupOf([merge]), { type: "none" })
    expect(result.issues[0]?.code).toBe("needs-input")
  })

  it("lets a step that takes nothing follow a text or file producer", () => {
    const noneOut = entry("none-out", { in: text(), out: none })
    const afterText = plan([step("a", "none-out")], lookupOf([noneOut]), { type: "text" })
    expect(afterText.issues).toEqual([])
    expect(afterText.steps[0]?.mode).toBe("each")
    expect(afterText.output).toEqual(none)

    const fileProducer = entry("files", { in: files(["pdf"]), out: files(["pdf"]) })
    const afterFiles = plan([step("a", "files")], lookupOf([fileProducer]), {
      type: "files",
      tokens: ["pdf"],
      count: 1,
    })
    expect(afterFiles.issues).toEqual([])
  })

  it("orders fixes featured first and caps them at three", () => {
    const left = entry("left", { in: files(["image"]), out: files(["image"]) })
    const right = entry("right", { in: files(["pdf"]), out: files(["pdf"]) })
    const bridges = [
      entry("bridge-a", { in: files(["image"]), out: files(["pdf"]) }),
      entry("bridge-b", { in: files(["image"]), out: files(["pdf"]) }, { featured: true }),
      entry("bridge-c", { in: files(["image"]), out: files(["pdf"]) }),
      entry("bridge-d", { in: files(["image"]), out: files(["pdf"]) }),
    ]
    setPlannerEntries(bridges)
    const result = plan(
      [step("a", "left"), step("b", "right")],
      lookupOf([left, right, ...bridges]),
      { type: "files", tokens: ["image"], count: 1 },
    )
    expect(result.issues[0]?.fixes).toHaveLength(3)
    expect(result.issues[0]?.fixes[0]).toBe("bridge-b")
  })
})

const caveat = (): FlowEntry => entry("caveat", { in: text(["csv"]), out: text(["json"]) })
