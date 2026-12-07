/**
 * Inventory coverage (REARCHITECTURE Phase 8.1).
 *
 * Joins `docs/plan/tool-inventory.csv` to the committed generated catalog and
 * reports, per category, how many inventory pages are live and which slugs are
 * still missing. Every inventory row is one proposed preset, so the report
 * keeps slug, implementation, category and preset counts exact:
 *
 *   inventory pages = live inventory pages + uncovered inventory pages
 *   catalog pages   = tool pages + built-in recipe pages
 *
 * The classifier is deliberately stricter than a simple slug lookup, because
 * the inventory's `proposed_impl` is a heuristic. A missing row is `host` when
 * that proposed implementation already has a live page (so a preset can be
 * added without a new implementation) and `new` when it has no host yet.
 * `compatibility` marks a renamed inventory page that is live through its old
 * slug/redirect. `missing` is reserved for an existing inventory row with
 * neither a live page nor a live host.
 *
 * Run with `pnpm catalog:coverage` (full report), `--summary` (counts only), or
 * `--check` (validate the ledger and print the summary; used by CI).
 */
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { CATEGORIES, CATEGORY_LABELS, isCategoryId, type CategoryId } from "@liteutils/domain"
import type { IndexEntry, IndexKind } from "../../packages/tools-catalog/src/types.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
export const INVENTORY_PATH = path.join(root, "docs/plan/tool-inventory.csv")
export const GENERATED_INDEX_PATH = path.join(
  root,
  "packages/tools-catalog/src/generated/index.json",
)

const REQUIRED_INVENTORY_COLUMNS = [
  "slug",
  "name",
  "category",
  "also_in",
  "sources",
  "proposed_kind",
  "proposed_impl",
  "jk_preset",
  "accepts",
  "multiple_files",
  "liteutils_slug",
  "status",
] as const

type InventoryColumn = (typeof REQUIRED_INVENTORY_COLUMNS)[number]

export const INVENTORY_STATUSES = ["exists", "exists-renamed", "liteutils-only", "new"] as const
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number]

export const PROPOSED_KINDS = ["compute", "job", "workspace"] as const
export type ProposedKind = (typeof PROPOSED_KINDS)[number]

/**
 * The five explicit coverage states:
 *
 * - `preset`: the inventory slug is live as its own preset.
 * - `compatibility`: a renamed inventory page is live through its old slug or
 *   a generated `legacySlugs` redirect.
 * - `host`: not live, but the proposed implementation already has a page.
 * - `new`: not live, the inventory row is `new`, and no host exists yet.
 * - `missing`: not live, the inventory row already existed, and no host exists.
 */
export const COVERAGE_STATUSES = ["preset", "compatibility", "host", "new", "missing"] as const
export type CoverageStatus = (typeof COVERAGE_STATUSES)[number]

export interface InventoryRow {
  readonly slug: string
  readonly name: string
  readonly category: CategoryId
  readonly alsoIn: ReadonlyArray<CategoryId>
  readonly proposedKind: ProposedKind
  readonly proposedImpl: string
  readonly liteutilsSlug: string
  readonly inventoryStatus: InventoryStatus
}

export interface CoverageRow {
  readonly slug: string
  readonly name: string
  readonly category: CategoryId
  readonly proposedImpl: string
  readonly proposedKind: ProposedKind
  readonly inventoryStatus: InventoryStatus
  readonly status: CoverageStatus
  /** Canonical generated slug when the row resolves to a live page. */
  readonly liveSlug?: string
  /** Generated kind/implementation/category when the row resolves. */
  readonly liveKind?: IndexKind
  readonly liveImpl?: string
  readonly liveCategory?: CategoryId
  /** How the live page was reached: direct slug, old live slug or redirect. */
  readonly resolution?: "slug" | "legacy-slug" | "legacy-redirect"
}

export interface ImplementationCoverage {
  readonly impl: string
  readonly categories: ReadonlyArray<CategoryId>
  readonly proposedKinds: ReadonlyArray<ProposedKind>
  readonly statuses: ReadonlyArray<CoverageStatus>
  readonly presets: number
  readonly live: number
  readonly missing: number
  readonly host: boolean
  readonly hostKinds: ReadonlyArray<IndexKind>
}

export interface CategoryCoverage {
  readonly category: CategoryId
  readonly inventory: number
  readonly live: number
  readonly uncovered: number
  readonly statuses: Readonly<Record<CoverageStatus, number>>
  /** Uncovered rows grouped by `proposed_impl`, largest group first. */
  readonly groups: ReadonlyArray<
    ImplementationCoverage & { readonly rows: ReadonlyArray<CoverageRow> }
  >
}

export interface CoverageReport {
  readonly inventory: {
    readonly pages: number
    readonly implementations: number
    readonly categories: number
  }
  readonly catalog: {
    readonly pages: number
    readonly tools: number
    readonly implementations: number
    readonly legacy: number
    readonly recipes: number
  }
  readonly coverage: {
    readonly live: number
    readonly uncovered: number
  }
  readonly statuses: Readonly<Record<CoverageStatus, number>>
  readonly categories: ReadonlyArray<CategoryCoverage>
  readonly implementations: {
    readonly shared: number
    readonly catalogOnly: number
    readonly inventoryOnly: number
  }
  readonly drift: {
    readonly implementation: number
    readonly category: number
    readonly kind: number
  }
  /** Live tool slugs with no inventory row, e.g. a deliberate companion page. */
  readonly extraCatalogTools: ReadonlyArray<string>
  /** Largest uncovered implementations across all categories. */
  readonly top: ReadonlyArray<ImplementationCoverage>
  readonly rows: ReadonlyArray<CoverageRow>
}

const fail = (message: string): never => {
  throw new Error(message)
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const unique = <T extends string>(values: ReadonlyArray<T>): ReadonlyArray<T> => [
  ...new Set(values),
]

const toSortedStrings = (values: ReadonlyArray<string>): ReadonlyArray<string> =>
  [...values].toSorted((left, right) => (left < right ? -1 : left > right ? 1 : 0))

const parseCsvRecords = (source: string): ReadonlyArray<ReadonlyArray<string>> => {
  const records: Array<Array<string>> = []
  let record: Array<string> = []
  let field = ""
  let quoted = false
  let index = source.charCodeAt(0) === 0xfeff ? 1 : 0

  while (index < source.length) {
    const character = source[index] ?? ""
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"'
          index += 2
          continue
        }
        quoted = false
        index += 1
        continue
      }
      field += character
      index += 1
      continue
    }
    if (character === '"') {
      if (field.length > 0) {
        fail(`inventory CSV has a quote inside an unquoted field at character ${index}.`)
      }
      quoted = true
      index += 1
      continue
    }
    if (character === ",") {
      record.push(field)
      field = ""
      index += 1
      continue
    }
    if (character === "\r" || character === "\n") {
      record.push(field)
      records.push(record)
      record = []
      field = ""
      if (character === "\r" && source[index + 1] === "\n") index += 1
      index += 1
      continue
    }
    field += character
    index += 1
  }

  if (quoted) fail("inventory CSV has an unterminated quoted field.")
  if (field.length > 0 || record.length > 0) {
    record.push(field)
    records.push(record)
  }
  return records.filter((row) => !(row.length === 1 && row[0] === ""))
}

const categoryList = (value: string, where: string): ReadonlyArray<CategoryId> => {
  const categories = value
    .split(/[\s,]+/u)
    .map((category) => category.trim())
    .filter((category) => category.length > 0)
  for (const category of categories) {
    if (!isCategoryId(category)) fail(`${where} has unknown category "${category}".`)
  }
  return unique(categories.filter(isCategoryId))
}

const requireString = (value: string | undefined, where: string): string => {
  if (value === undefined || value.trim().length === 0) {
    fail(`${where} must be a non-empty string.`)
  }
  return value
}

const requireSlug = (value: string | undefined, where: string): string => {
  const slug = requireString(value, where)
  if (!SLUG_PATTERN.test(slug)) fail(`${where} "${slug}" must be a lowercase kebab-case slug.`)
  return slug
}

const requireCategory = (value: string | undefined, where: string): CategoryId => {
  const category = requireString(value, where)
  if (!isCategoryId(category)) fail(`${where} "${category}" is not a category id.`)
  return category
}

const isInventoryStatus = (value: string): value is InventoryStatus =>
  (INVENTORY_STATUSES as ReadonlyArray<string>).includes(value)

const requireInventoryStatus = (value: string | undefined, where: string): InventoryStatus => {
  const status = requireString(value, where)
  if (!isInventoryStatus(status)) fail(`${where} has unknown status "${status}".`)
  return status
}

const isProposedKind = (value: string): value is ProposedKind =>
  (PROPOSED_KINDS as ReadonlyArray<string>).includes(value)

const requireProposedKind = (value: string | undefined, where: string): ProposedKind => {
  const kind = requireString(value, where)
  if (!isProposedKind(kind)) fail(`${where} has unknown proposed_kind "${kind}".`)
  return kind
}

/**
 * Parse the inventory CSV with RFC 4180 quoting. The header may be in any
 * order and may carry extra columns; every column this report reads is
 * required, and duplicate or missing headers fail with the column name.
 */
export const parseInventoryCsv = (source: string): ReadonlyArray<InventoryRow> => {
  const records = parseCsvRecords(source)
  const header = records[0]
  if (header === undefined) fail("inventory CSV is empty.")
  const columns = new Map<string, number>()
  for (const [position, name] of header.entries()) {
    if (name.trim().length === 0) fail(`inventory CSV header[${position}] is empty.`)
    if (columns.has(name)) fail(`inventory CSV header repeats "${name}".`)
    columns.set(name, position)
  }
  const missing = REQUIRED_INVENTORY_COLUMNS.filter((name) => !columns.has(name))
  if (missing.length > 0) {
    fail(`inventory CSV is missing column(s): ${missing.join(", ")}.`)
  }
  const column = (name: InventoryColumn): number => {
    const position = columns.get(name)
    return position === undefined ? fail(`inventory CSV is missing column "${name}".`) : position
  }
  const positions = new Map<InventoryColumn, number>()
  for (const name of REQUIRED_INVENTORY_COLUMNS) positions.set(name, column(name))

  const rows: Array<InventoryRow> = []
  const seen = new Set<string>()
  for (const [offset, record] of records.slice(1).entries()) {
    const line = offset + 2
    if (record.length !== header.length) {
      fail(
        `inventory CSV row ${line} has ${record.length} fields; the header has ${header.length}.`,
      )
    }
    const value = (name: InventoryColumn): string => record[positions.get(name) ?? 0] ?? ""
    const slug = requireSlug(value("slug"), `inventory CSV row ${line}.slug`)
    if (seen.has(slug)) fail(`inventory CSV repeats slug "${slug}" at row ${line}.`)
    seen.add(slug)
    const liteutilsSlug = value("liteutils_slug").trim()
    if (liteutilsSlug.length > 0)
      requireSlug(liteutilsSlug, `inventory CSV row ${line}.liteutils_slug`)
    rows.push({
      slug,
      name: requireString(value("name"), `inventory CSV row ${line}.name`),
      category: requireCategory(value("category"), `inventory CSV row ${line}.category`),
      alsoIn: categoryList(value("also_in"), `inventory CSV row ${line}.also_in`),
      proposedKind: requireProposedKind(
        value("proposed_kind"),
        `inventory CSV row ${line}.proposed_kind`,
      ),
      proposedImpl: requireSlug(value("proposed_impl"), `inventory CSV row ${line}.proposed_impl`),
      liteutilsSlug,
      inventoryStatus: requireInventoryStatus(value("status"), `inventory CSV row ${line}.status`),
    })
  }
  if (rows.length === 0) fail("inventory CSV has no data rows.")
  return rows
}

const INDEX_KINDS: ReadonlySet<string> = new Set([
  "compute",
  "job",
  "workspace",
  "legacy",
  "recipe",
])

const ROW_KINDS: Readonly<Record<string, string>> = {
  "": "compute",
  j: "job",
  w: "workspace",
  l: "legacy",
  r: "recipe",
}

const rowText = (row: ReadonlyArray<unknown>, index: number): string =>
  typeof row[index] === "string" ? (row[index] as string) : ""

const generatedRow = (row: ReadonlyArray<unknown>, where: string): IndexEntry => {
  const slug = requireSlug(rowText(row, 0) || undefined, `${where}.slug`)
  const kind = ROW_KINDS[rowText(row, 5)]
  if (kind === undefined) fail(`${where}.kind "${rowText(row, 5)}" is not an index kind.`)
  const category = requireCategory(rowText(row, 3) || undefined, `${where}.category`)
  const storedImpl = rowText(row, 7)
  const impl = storedImpl.length > 0 ? storedImpl : kind === "recipe" ? "" : slug
  if (kind === "recipe" && impl.length > 0) {
    fail(`${where}.impl must be empty for a recipe.`)
  }
  if (kind !== "recipe" && impl.length === 0) {
    fail(`${where}.impl must not be empty for a tool page.`)
  }
  const legacyText = rowText(row, 13)
  const legacySlugs =
    legacyText.length === 0
      ? undefined
      : legacyText
          .split(",")
          .map((legacySlug, position) =>
            requireSlug(legacySlug, `${where}.legacySlugs[${position}]`),
          )
  return {
    slug,
    kind,
    impl,
    category,
    ...(legacySlugs === undefined ? {} : { legacySlugs }),
  } as unknown as IndexEntry
}

/** Validate the fields coverage reads from the generated index. */
export const parseGeneratedIndex = (value: unknown): ReadonlyArray<IndexEntry> => {
  if (!Array.isArray(value)) fail("generated index must be an array.")
  const entries: Array<IndexEntry> = []
  const slugs = new Set<string>()
  for (const [index, raw] of value.entries()) {
    const where = `generated index[${index}]`
    if (Array.isArray(raw)) {
      const entry = generatedRow(raw, where)
      if (slugs.has(entry.slug)) fail(`generated index repeats slug "${entry.slug}".`)
      slugs.add(entry.slug)
      entries.push(entry)
      continue
    }
    if (!isRecord(raw)) fail(`${where} must be an object or a positional row.`)
    const slug = requireSlug(
      typeof raw["slug"] === "string" ? raw["slug"] : undefined,
      `${where}.slug`,
    )
    if (slugs.has(slug)) fail(`generated index repeats slug "${slug}".`)
    slugs.add(slug)
    const kind = requireString(
      typeof raw["kind"] === "string" ? raw["kind"] : undefined,
      `${where}.kind`,
    )
    if (!INDEX_KINDS.has(kind)) fail(`${where}.kind "${kind}" is not an index kind.`)
    const impl =
      typeof raw["impl"] === "string"
        ? raw["impl"]
        : kind === "recipe"
          ? fail(`${where}.impl must be a string.`)
          : slug
    if (kind === "recipe" && impl.length > 0) {
      fail(`${where}.impl must be empty for a recipe.`)
    }
    if (kind !== "recipe" && impl.length === 0) {
      fail(`${where}.impl must not be empty for a tool page.`)
    }
    requireCategory(
      typeof raw["category"] === "string" ? raw["category"] : undefined,
      `${where}.category`,
    )
    const legacySlugs = raw["legacySlugs"]
    if (legacySlugs !== undefined) {
      if (!Array.isArray(legacySlugs)) fail(`${where}.legacySlugs must be an array.`)
      for (const [position, legacySlug] of legacySlugs.entries()) {
        requireSlug(
          typeof legacySlug === "string" ? legacySlug : undefined,
          `${where}.legacySlugs[${position}]`,
        )
      }
    }
    entries.push({ ...raw, impl } as unknown as IndexEntry)
  }
  return entries
}

interface ResolvedPage {
  readonly entry: IndexEntry
  readonly resolution: "slug" | "legacy-slug" | "legacy-redirect"
}

const resolvePage = (
  row: InventoryRow,
  bySlug: ReadonlyMap<string, IndexEntry>,
  byLegacySlug: ReadonlyMap<string, IndexEntry>,
): ResolvedPage | undefined => {
  const direct = bySlug.get(row.slug)
  if (direct !== undefined) return { entry: direct, resolution: "slug" }
  const redirect = byLegacySlug.get(row.slug)
  if (redirect !== undefined) return { entry: redirect, resolution: "legacy-redirect" }
  if (row.liteutilsSlug.length > 0) {
    const oldPage = bySlug.get(row.liteutilsSlug)
    if (oldPage !== undefined) return { entry: oldPage, resolution: "legacy-slug" }
    const oldRedirect = byLegacySlug.get(row.liteutilsSlug)
    if (oldRedirect !== undefined) return { entry: oldRedirect, resolution: "legacy-redirect" }
  }
  return undefined
}

const emptyStatusCounts = (): Record<CoverageStatus, number> => ({
  preset: 0,
  compatibility: 0,
  host: 0,
  new: 0,
  missing: 0,
})

const sortImplementationCoverage = (
  left: ImplementationCoverage,
  right: ImplementationCoverage,
): number => {
  if (left.missing !== right.missing) return right.missing - left.missing
  if (left.presets !== right.presets) return right.presets - left.presets
  return left.impl < right.impl ? -1 : left.impl > right.impl ? 1 : 0
}

const implementationCoverage = (
  impl: string,
  rows: ReadonlyArray<CoverageRow>,
  liveImpls: ReadonlyMap<string, ReadonlyArray<IndexEntry>>,
): ImplementationCoverage & { readonly rows: ReadonlyArray<CoverageRow> } => {
  const implementationRows = rows.filter((row) => row.proposedImpl === impl)
  const uncovered = implementationRows.filter(
    (row) => row.status !== "preset" && row.status !== "compatibility",
  )
  const hostEntries = liveImpls.get(impl) ?? []
  return {
    impl,
    categories: unique(implementationRows.map((row) => row.category)).toSorted(
      (left, right) =>
        (CATEGORIES.findIndex((category) => category.id === left) ?? 0) -
        (CATEGORIES.findIndex((category) => category.id === right) ?? 0),
    ),
    proposedKinds: unique(uncovered.map((row) => row.proposedKind)).toSorted(),
    statuses: unique(uncovered.map((row) => row.status)).toSorted(),
    presets: implementationRows.length,
    live: implementationRows.filter((row) => row.liveSlug !== undefined).length,
    missing: uncovered.length,
    host: hostEntries.length > 0,
    hostKinds: unique(hostEntries.map((entry) => entry.kind)).toSorted(),
    rows: uncovered,
  }
}

export const assertCoverageLedger = (report: CoverageReport): void => {
  const statusTotal = COVERAGE_STATUSES.reduce(
    (total, status) => total + report.statuses[status],
    0,
  )
  if (statusTotal !== report.inventory.pages) {
    fail(
      `coverage ledger is unbalanced: statuses total ${statusTotal}, inventory pages ${report.inventory.pages}.`,
    )
  }
  const live = report.statuses.preset + report.statuses.compatibility
  if (live !== report.coverage.live) {
    fail(
      `coverage ledger is unbalanced: preset + compatibility is ${live}, live is ${report.coverage.live}.`,
    )
  }
  if (report.coverage.live + report.coverage.uncovered !== report.inventory.pages) {
    fail(
      `coverage ledger is unbalanced: live ${report.coverage.live} + uncovered ${report.coverage.uncovered} is not inventory ${report.inventory.pages}.`,
    )
  }
  if (report.catalog.tools + report.catalog.recipes !== report.catalog.pages) {
    fail(
      `catalog ledger is unbalanced: ${report.catalog.tools} tools + ${report.catalog.recipes} recipes is not ${report.catalog.pages} pages.`,
    )
  }
  const categoryInventory = report.categories.reduce(
    (total, category) => total + category.inventory,
    0,
  )
  const categoryLive = report.categories.reduce((total, category) => total + category.live, 0)
  const categoryUncovered = report.categories.reduce(
    (total, category) => total + category.uncovered,
    0,
  )
  if (
    categoryInventory !== report.inventory.pages ||
    categoryLive !== report.coverage.live ||
    categoryUncovered !== report.coverage.uncovered
  ) {
    fail("coverage ledger is unbalanced: category totals do not match the inventory totals.")
  }
  for (const category of report.categories) {
    const categoryStatusTotal = COVERAGE_STATUSES.reduce(
      (total, status) => total + category.statuses[status],
      0,
    )
    if (
      categoryStatusTotal !== category.inventory ||
      category.live + category.uncovered !== category.inventory
    ) {
      fail(`coverage ledger is unbalanced for category "${category.category}".`)
    }
  }
}

/** Join the inventory to the generated index. Pure and deterministic. */
export const classifyCoverage = (
  inventory: ReadonlyArray<InventoryRow>,
  entries: ReadonlyArray<IndexEntry>,
): CoverageReport => {
  const bySlug = new Map<string, IndexEntry>()
  const byLegacySlug = new Map<string, IndexEntry>()
  const liveImpls = new Map<string, Array<IndexEntry>>()
  for (const entry of entries) {
    if (bySlug.has(entry.slug)) fail(`generated index repeats slug "${entry.slug}".`)
    bySlug.set(entry.slug, entry)
    if (entry.kind !== "recipe") {
      for (const legacySlug of entry.legacySlugs ?? []) {
        const existing = byLegacySlug.get(legacySlug)
        if (existing !== undefined) {
          fail(
            `generated index maps legacy slug "${legacySlug}" to both "${existing.slug}" and "${entry.slug}".`,
          )
        }
        byLegacySlug.set(legacySlug, entry)
      }
      if (entry.kind !== "legacy") {
        const list = liveImpls.get(entry.impl)
        if (list === undefined) liveImpls.set(entry.impl, [entry])
        else list.push(entry)
      }
    }
  }

  const rows: Array<CoverageRow> = []
  const statuses = emptyStatusCounts()
  for (const row of inventory) {
    const resolved = resolvePage(row, bySlug, byLegacySlug)
    let status: CoverageStatus
    if (resolved !== undefined) {
      status =
        row.inventoryStatus === "exists-renamed" || resolved.resolution !== "slug"
          ? "compatibility"
          : "preset"
    } else if (liveImpls.has(row.proposedImpl)) {
      status = "host"
    } else if (row.inventoryStatus === "new") {
      status = "new"
    } else {
      status = "missing"
    }
    statuses[status] += 1
    rows.push({
      slug: row.slug,
      name: row.name,
      category: row.category,
      proposedImpl: row.proposedImpl,
      proposedKind: row.proposedKind,
      inventoryStatus: row.inventoryStatus,
      status,
      ...(resolved === undefined
        ? {}
        : {
            liveSlug: resolved.entry.slug,
            liveKind: resolved.entry.kind,
            liveImpl: resolved.entry.impl,
            liveCategory: resolved.entry.category,
            resolution: resolved.resolution,
          }),
    })
  }

  const inventorySlugs = new Set(inventory.map((row) => row.slug))
  const extraCatalogTools = toSortedStrings(
    entries
      .filter((entry) => entry.kind !== "recipe" && !inventorySlugs.has(entry.slug))
      .map((entry) => entry.slug),
  )
  const inventoryImplementations = new Set(inventory.map((row) => row.proposedImpl))
  const catalogImplementations = new Set(
    entries
      .filter((entry) => entry.kind !== "recipe" && entry.kind !== "legacy")
      .map((entry) => entry.impl),
  )
  const categories = CATEGORIES.map((category) => {
    const categoryRows = rows.filter((row) => row.category === category.id)
    const categoryStatuses = emptyStatusCounts()
    for (const row of categoryRows) categoryStatuses[row.status] += 1
    const groupImpls = unique(
      categoryRows
        .filter((row) => row.status !== "preset" && row.status !== "compatibility")
        .map((row) => row.proposedImpl),
    )
    const groups = groupImpls
      .map((impl) => implementationCoverage(impl, categoryRows, liveImpls))
      .toSorted(sortImplementationCoverage)
    return {
      category: category.id,
      inventory: categoryRows.length,
      live: categoryRows.filter((row) => row.liveSlug !== undefined).length,
      uncovered: categoryRows.filter(
        (row) => row.status !== "preset" && row.status !== "compatibility",
      ).length,
      statuses: categoryStatuses,
      groups,
    }
  })

  const top = unique(
    rows
      .filter((row) => row.status !== "preset" && row.status !== "compatibility")
      .map((row) => row.proposedImpl),
  )
    .map((impl) => implementationCoverage(impl, rows, liveImpls))
    .toSorted(sortImplementationCoverage)

  const liveRows = rows.filter((row) => row.liveSlug !== undefined)
  const drift = {
    implementation: liveRows.filter((row) => row.liveImpl !== row.proposedImpl).length,
    category: liveRows.filter((row) => row.liveCategory !== row.category).length,
    kind: liveRows.filter((row) => row.liveKind !== row.proposedKind).length,
  }
  const report: CoverageReport = {
    inventory: {
      pages: rows.length,
      implementations: inventoryImplementations.size,
      categories: categories.filter((category) => category.inventory > 0).length,
    },
    catalog: {
      pages: entries.length,
      tools: entries.filter((entry) => entry.kind !== "recipe").length,
      implementations: catalogImplementations.size,
      legacy: entries.filter((entry) => entry.kind === "legacy").length,
      recipes: entries.filter((entry) => entry.kind === "recipe").length,
    },
    coverage: {
      live: statuses.preset + statuses.compatibility,
      uncovered: statuses.host + statuses.new + statuses.missing,
    },
    statuses,
    categories,
    implementations: {
      shared: [...inventoryImplementations].filter((impl) => catalogImplementations.has(impl))
        .length,
      catalogOnly: [...catalogImplementations].filter((impl) => !inventoryImplementations.has(impl))
        .length,
      inventoryOnly: [...inventoryImplementations].filter(
        (impl) => !catalogImplementations.has(impl),
      ).length,
    },
    drift,
    extraCatalogTools,
    top,
    rows,
  }
  assertCoverageLedger(report)
  return report
}

const statusCounts = (counts: Readonly<Record<CoverageStatus, number>>): string =>
  COVERAGE_STATUSES.map((status) => `${status} ${counts[status]}`).join(" · ")

const implementationLine = (
  implementation: ImplementationCoverage,
  options: { readonly withCategories: boolean },
): string => {
  const live = implementation.live > 0 ? ` · ${implementation.live} live` : ""
  const host = implementation.host
    ? `existing host${implementation.hostKinds.length > 0 ? ` (${implementation.hostKinds.join(", ")})` : ""}`
    : "new host"
  const categories = options.withCategories
    ? ` · ${implementation.categories.map((category) => CATEGORY_LABELS[category]).join(", ")}`
    : ""
  const kinds = implementation.proposedKinds.join(", ")
  return `${implementation.impl} · ${implementation.missing}/${implementation.presets} missing${live} · ${implementation.statuses.join(", ")} · ${host} · ${kinds}${categories}`
}

export const formatCoverageSummary = (report: CoverageReport): string => {
  const extras =
    report.extraCatalogTools.length === 0
      ? "none"
      : `${report.extraCatalogTools.length} (${report.extraCatalogTools.join(", ")})`
  return [
    "inventory coverage · Phase 8.1",
    `source  docs/plan/tool-inventory.csv → packages/tools-catalog/src/generated/index.json`,
    "",
    `inventory  ${report.inventory.pages} pages (presets) · ${report.inventory.implementations} implementations · ${report.inventory.categories} categories`,
    `catalog    ${report.catalog.pages} pages · ${report.catalog.tools} tools · ${report.catalog.implementations} implementations · ${report.catalog.legacy} legacy · ${report.catalog.recipes} recipes`,
    `coverage   ${report.coverage.live} live · ${report.coverage.uncovered} uncovered`,
    `status     ${statusCounts(report.statuses)}`,
    `ledger     ${report.inventory.pages} = ${report.coverage.live} live + ${report.coverage.uncovered} uncovered; ${report.catalog.pages} = ${report.catalog.tools} tools + ${report.catalog.recipes} recipes`,
    `impls      shared ${report.implementations.shared} · catalog-only ${report.implementations.catalogOnly} · inventory-only ${report.implementations.inventoryOnly}`,
    `drift      implementation ${report.drift.implementation} · category ${report.drift.category} · kind ${report.drift.kind} · extra catalog tools ${extras}`,
    "",
    "status legend: preset = live at its slug · compatibility = renamed page live through its old slug/redirect · host = missing but the proposed implementation has a live page · new = planned row with no host · missing = existing row with no live page or host",
  ].join("\n")
}

export const formatCoverageReport = (report: CoverageReport): string => {
  const lines: Array<string> = [formatCoverageSummary(report), "", "top uncovered implementations"]
  if (report.top.length === 0) lines.push("  none")
  for (const implementation of report.top.slice(0, 12)) {
    lines.push(`  ${implementationLine(implementation, { withCategories: true })}`)
  }
  if (report.top.length > 12) {
    lines.push(`  … ${report.top.length - 12} more implementations in the category list`)
  }

  for (const category of report.categories) {
    lines.push(
      "",
      `${CATEGORY_LABELS[category.category]} (${category.category}) · inventory ${category.inventory} · live ${category.live} · uncovered ${category.uncovered} · ${statusCounts(category.statuses)}`,
    )
    if (category.groups.length === 0) {
      lines.push("  all inventory pages are live")
      continue
    }
    for (const group of category.groups) {
      lines.push(`  ${implementationLine(group, { withCategories: false })}`)
      for (const row of [...group.rows].toSorted((left, right) =>
        left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0,
      )) {
        lines.push(`    ${row.slug}`)
      }
    }
  }

  lines.push(
    "",
    `totals · inventory ${report.inventory.pages} · live ${report.coverage.live} · uncovered ${report.coverage.uncovered} · ${statusCounts(report.statuses)}`,
    `uncovered implementations · ${report.top.length}`,
  )
  return lines.join("\n")
}

export const readCoverage = async (): Promise<CoverageReport> => {
  const inventory = parseInventoryCsv(await readFile(INVENTORY_PATH, "utf8"))
  let generated: unknown
  try {
    generated = JSON.parse(await readFile(GENERATED_INDEX_PATH, "utf8"))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    return fail(`cannot read ${GENERATED_INDEX_PATH}: ${message}`)
  }
  return classifyCoverage(inventory, parseGeneratedIndex(generated))
}

const main = async (): Promise<void> => {
  const flags = new Set<string>(process.argv.slice(2))
  for (const flag of flags) {
    if (flag !== "--summary" && flag !== "--check") {
      fail(`unknown argument "${flag}"; use --summary or --check.`)
    }
  }
  const report = await readCoverage()
  if (flags.has("--check")) {
    console.log(formatCoverageSummary(report))
    console.log(
      `coverage: ledger balanced · ${report.inventory.pages} inventory pages · ${report.coverage.live} live · ${report.coverage.uncovered} uncovered`,
    )
  } else if (flags.has("--summary")) {
    console.log(formatCoverageSummary(report))
  } else {
    console.log(formatCoverageReport(report))
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url

if (isMain) {
  main().catch((cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause)
    console.error(`coverage: ${message}`)
    process.exitCode = 1
  })
}
