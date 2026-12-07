import { describe, expect, it } from "vitest"
import type { IndexEntry, IndexKind } from "../../packages/tools-catalog/src/types.ts"
import { CATEGORY_IDS, type CategoryId } from "@liteutils/domain"
import {
  assertCoverageLedger,
  classifyCoverage,
  formatCoverageReport,
  formatCoverageSummary,
  parseGeneratedIndex,
  parseInventoryCsv,
  readCoverage,
} from "./coverage.ts"

const HEADER =
  "slug,name,category,also_in,sources,proposed_kind,proposed_impl,jk_preset,accepts,multiple_files,liteutils_slug,status"

const csv = (...rows: ReadonlyArray<string>): string => [HEADER, ...rows].join("\n")

const inventoryCsv = (): string =>
  csv(
    "alpha,Alpha,images,,bb,compute,alpha,,,no,alpha,exists",
    "beta-desired,Beta,images,,bb,compute,beta,,,no,beta-old,exists-renamed",
    "gamma-desired,Gamma,images,,bb,compute,gamma,,,no,,exists-renamed",
    "delta,Delta,images,,bb,compute,host-impl,,,no,,new",
    "epsilon,Epsilon,images,,bb,compute,future-impl,,,no,,new",
    "zeta,Zeta,images,,bb,compute,gone-impl,,,no,,exists",
    "eta,Eta,pdf,,bb,job,eta-proposed,,,no,eta,liteutils-only",
    "theta,Theta,text,,bb,compute,theta,,,no,theta,exists",
  )

const entry = (
  slug: string,
  kind: IndexKind,
  impl: string,
  category: CategoryId,
  legacySlugs?: ReadonlyArray<string>,
): IndexEntry => ({
  slug,
  name: `Tool ${slug}`,
  description: "A generated entry used by the coverage unit tests.",
  category,
  alsoIn: [],
  keywords: ["coverage", "inventory", "catalog"],
  icon: "sparkles",
  kind,
  impl,
  accepts: [],
  featured: false,
  io: null,
  ...(legacySlugs === undefined ? {} : { legacySlugs }),
})

const generatedIndex = (): ReadonlyArray<IndexEntry> => [
  entry("alpha", "compute", "alpha", "images"),
  entry("beta", "compute", "beta", "images", ["beta-old"]),
  entry("gamma", "compute", "gamma", "images", ["gamma-desired"]),
  entry("host-preset", "job", "host-impl", "images"),
  entry("eta", "compute", "eta", "security"),
  entry("theta", "compute", "theta", "text"),
  entry("extra-tool", "job", "extra-impl", "images"),
  entry("recipe-page", "recipe", "", "images"),
]

const classify = (inventory = parseInventoryCsv(inventoryCsv())) =>
  classifyCoverage(inventory, generatedIndex())

describe("inventory CSV", () => {
  it("parses quoted commas, escaped quotes and space-separated also_in values", () => {
    const rows = parseInventoryCsv(
      csv(
        `a-b,"Name, with comma",images,"social design",bb,compute,date-difference,"{ mode: ""add"" }",,no,old-a,new`,
      ),
    )
    expect(rows).toEqual([
      {
        slug: "a-b",
        name: "Name, with comma",
        category: "images",
        alsoIn: ["social", "design"],
        proposedKind: "compute",
        proposedImpl: "date-difference",
        liteutilsSlug: "old-a",
        inventoryStatus: "new",
      },
    ])
    expect(rows[0]?.name).toBe("Name, with comma")
  })

  it("reads a BOM, CRLF line endings and columns in any order", () => {
    const rows = parseInventoryCsv(
      `\uFEFFstatus,slug,name,category,also_in,sources,proposed_kind,proposed_impl,jk_preset,accepts,multiple_files,liteutils_slug\r\n` +
        `exists,alpha,Alpha,images,,bb,compute,alpha,,,,alpha\r\n`,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]?.slug).toBe("alpha")
  })

  it("rejects missing columns, malformed rows and invalid values", () => {
    expect(() => parseInventoryCsv("slug,name\nalpha,Alpha\n")).toThrow(/missing column/)
    expect(() =>
      parseInventoryCsv(
        csv(
          "alpha,Alpha,images,,bb,compute,alpha,,,no,alpha,exists",
          "alpha,Again,images,,bb,compute,alpha,,,no,alpha,exists",
        ),
      ),
    ).toThrow(/repeats slug/)
    expect(() =>
      parseInventoryCsv(csv("alpha,Alpha,images,,bb,compute,alpha,,,no,alpha,unknown")),
    ).toThrow(/unknown status/)
    expect(() =>
      parseInventoryCsv(csv("alpha,Alpha,nope,,bb,compute,alpha,,,no,alpha,exists")),
    ).toThrow(/not a category/)
    expect(() =>
      parseInventoryCsv(csv("alpha,Alpha,images,,bb,nope,alpha,,,no,alpha,exists")),
    ).toThrow(/unknown proposed_kind/)
    expect(() => parseInventoryCsv(csv("alpha,Alpha,images,,bb,compute,alpha,,,no,alpha"))).toThrow(
      /has 11 fields/,
    )
  })

  it("rejects an unterminated quoted field", () => {
    expect(() =>
      parseInventoryCsv(`${HEADER}\n"alpha,Alpha,images,,bb,compute,alpha,,,no,alpha,exists`),
    ).toThrow(/unterminated/)
  })
})

describe("generated index", () => {
  it("validates the fields coverage reads", () => {
    expect(() => parseGeneratedIndex({})).toThrow(/must be an array/)
    expect(() =>
      parseGeneratedIndex([{ slug: "x", kind: "nope", impl: "x", category: "images" }]),
    ).toThrow(/not an index kind/)
    expect(() =>
      parseGeneratedIndex([{ slug: "x", kind: "compute", impl: "", category: "images" }]),
    ).toThrow(/must not be empty/)
    expect(() =>
      parseGeneratedIndex([{ slug: "x", kind: "recipe", impl: "x", category: "images" }]),
    ).toThrow(/must be empty/)
    expect(() =>
      parseGeneratedIndex([
        { slug: "x", kind: "compute", impl: "x", category: "images" },
        { slug: "x", kind: "job", impl: "x", category: "images" },
      ]),
    ).toThrow(/repeats slug/)
  })
})

describe("coverage classification", () => {
  it("classifies every inventory row exactly once", () => {
    const report = classify()
    expect(report.rows.map((row) => [row.slug, row.status])).toEqual([
      ["alpha", "preset"],
      ["beta-desired", "compatibility"],
      ["gamma-desired", "compatibility"],
      ["delta", "host"],
      ["epsilon", "new"],
      ["zeta", "missing"],
      ["eta", "preset"],
      ["theta", "preset"],
    ])
    expect(report.statuses).toEqual({
      preset: 3,
      compatibility: 2,
      host: 1,
      new: 1,
      missing: 1,
    })
    expect(report.coverage).toEqual({ live: 5, uncovered: 3 })
    expect(report.inventory).toEqual({ pages: 8, implementations: 8, categories: 3 })
    expect(report.catalog).toEqual({
      pages: 8,
      tools: 7,
      implementations: 7,
      legacy: 0,
      recipes: 1,
    })
    expect(report.extraCatalogTools).toEqual(["beta", "extra-tool", "gamma", "host-preset"])
    expect(report.implementations).toEqual({ shared: 5, catalogOnly: 2, inventoryOnly: 3 })
    expect(report.drift).toEqual({ implementation: 1, category: 1, kind: 1 })
  })

  it("records how renamed rows resolve", () => {
    const report = classify()
    expect(report.rows.find((row) => row.slug === "beta-desired")).toMatchObject({
      liveSlug: "beta",
      resolution: "legacy-redirect",
    })
    expect(report.rows.find((row) => row.slug === "gamma-desired")).toMatchObject({
      liveSlug: "gamma",
      resolution: "legacy-redirect",
    })
    expect(report.rows.find((row) => row.slug === "alpha")).toMatchObject({
      liveSlug: "alpha",
      resolution: "slug",
    })
  })

  it("groups uncovered rows by proposed implementation, largest group first", () => {
    const images = classify().categories.find((category) => category.category === "images")
    expect(images).toMatchObject({ inventory: 6, live: 3, uncovered: 3 })
    expect(images?.statuses).toEqual({
      preset: 1,
      compatibility: 2,
      host: 1,
      new: 1,
      missing: 1,
    })
    expect(images?.groups.map((group) => group.impl)).toEqual([
      "future-impl",
      "gone-impl",
      "host-impl",
    ])
    expect(images?.groups.map((group) => group.rows.map((row) => row.slug))).toEqual([
      ["epsilon"],
      ["zeta"],
      ["delta"],
    ])
    expect(
      classify().top.map((group) => [group.impl, group.missing, group.presets, group.host]),
    ).toEqual([
      ["future-impl", 1, 1, false],
      ["gone-impl", 1, 1, false],
      ["host-impl", 1, 1, true],
    ])
  })

  it("keeps the category order and every category in the report", () => {
    const report = classify()
    expect(report.categories.map((category) => category.category)).toEqual([...CATEGORY_IDS])
    expect(report.categories.find((category) => category.category === "pdf")).toMatchObject({
      inventory: 1,
      live: 1,
      uncovered: 0,
    })
    expect(report.categories.find((category) => category.category === "health")).toMatchObject({
      inventory: 0,
      live: 0,
      uncovered: 0,
    })
  })

  it("is deterministic regardless of input order", () => {
    const report = classify()
    const reversed = classifyCoverage(
      parseInventoryCsv(inventoryCsv()).toReversed(),
      generatedIndex().toReversed(),
    )
    expect(formatCoverageReport(reversed)).toBe(formatCoverageReport(report))
    expect(formatCoverageSummary(reversed)).toBe(formatCoverageSummary(report))
  })

  it("fails the ledger when the counts are tampered with", () => {
    const report = classify()
    expect(() => assertCoverageLedger(report)).not.toThrow()
    expect(() =>
      assertCoverageLedger({
        ...report,
        coverage: { ...report.coverage, live: report.coverage.live + 1 },
      }),
    ).toThrow(/unbalanced/)
    expect(() =>
      assertCoverageLedger({
        ...report,
        statuses: { ...report.statuses, preset: report.statuses.preset + 1 },
      }),
    ).toThrow(/unbalanced/)
  })
})

describe("repository inventory", () => {
  it("reads the committed inventory and generated index with a balanced ledger", async () => {
    const report = await readCoverage()
    expect(report.inventory.pages).toBeGreaterThan(0)
    expect(report.catalog.pages).toBeGreaterThan(0)
    expect(report.coverage.live + report.coverage.uncovered).toBe(report.inventory.pages)
    expect(() => assertCoverageLedger(report)).not.toThrow()
  })
})

describe("coverage report", () => {
  it("prints the exact ledger, category sections and actionable group counts", () => {
    const output = formatCoverageReport(classify())
    expect(output).toContain("inventory  8 pages (presets) · 8 implementations · 3 categories")
    expect(output).toContain(
      "catalog    8 pages · 7 tools · 7 implementations · 0 legacy · 1 recipes",
    )
    expect(output).toContain("coverage   5 live · 3 uncovered")
    expect(output).toContain("status     preset 3 · compatibility 2 · host 1 · new 1 · missing 1")
    expect(output).toContain("ledger     8 = 5 live + 3 uncovered; 8 = 7 tools + 1 recipes")
    expect(output).toContain("Images (images) · inventory 6 · live 3 · uncovered 3")
    expect(output).toContain("future-impl · 1/1 missing · new · new host · compute")
    expect(output).toContain("gone-impl · 1/1 missing · missing · new host · compute")
    expect(output).toContain("host-impl · 1/1 missing · host · existing host (job) · compute")
    expect(output).toContain("    epsilon\n")
    expect(output).toContain("PDF (pdf) · inventory 1 · live 1 · uncovered 0")
    expect(output).toContain("  all inventory pages are live")
    expect(output).toContain("totals · inventory 8 · live 5 · uncovered 3")
  })

  it("summarizes without the per-category slug list", () => {
    const output = formatCoverageSummary(classify())
    expect(output).toContain("inventory coverage · Phase 8.1")
    expect(output).not.toContain("future-impl · 1/1 missing")
  })
})
