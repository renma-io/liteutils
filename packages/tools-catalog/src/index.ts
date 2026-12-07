import type {
  Category,
  CategoryId,
  LegacyDrawerId,
  ToolError,
  ToolManifest,
  ToolRunInput,
  ToolStreamEvent,
} from "@liteutils/domain"
import { CATEGORIES } from "@liteutils/domain"
import type { AcceptToken, Io, Port, TextFormat } from "@liteutils/toolkit"
import type { IndexEntry, IndexKind } from "./types.ts"
import rawIndex from "./generated/index.json"
import rawLegacyCompat from "./generated/legacy-compat.json"
import { TOOL_REGISTRY } from "./generated/registry.ts"
import type { ImplementationId } from "./generated/registry.ts"

interface LegacyCompatTool {
  readonly faq: ToolManifest["faq"]
  readonly relatedSlugs: ReadonlyArray<string>
  readonly fields: ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>
}

/**
 * The compact frozen-manifest slice generated from `catalog.json`. The full
 * source is behind `@liteutils/tools-catalog/legacy`; this record keeps the
 * exact FAQ and related copy in the eager shell while the raw file stays out
 * of the startup chunk.
 */
const LEGACY_COMPAT = rawLegacyCompat as unknown as {
  readonly tools: Readonly<Record<string, LegacyCompatTool>>
  readonly loaders: Readonly<Record<string, LegacyDrawerId>>
}

/** The ADR 0005 category list, in display order. */
export { CATEGORIES }
export const CATEGORY_BY_ID: ReadonlyMap<CategoryId, Category> = new Map(
  CATEGORIES.map((category) => [category.id, category]),
)

/**
 * The raw generated index omits fields whose value is the runtime default
 * (`alsoIn: []`, `accepts: []`, `featured: false`, `acceptsMin: 1`). Expanding
 * them here keeps every public row a complete IndexEntry while saving about a
 * kilobyte in the eager startup chunk.
 */
interface RawIndexEntry
  extends Omit<
    IndexEntry,
    "alsoIn" | "accepts" | "featured" | "impl" | "icon" | "io" | "keywords"
  > {
  readonly alsoIn?: IndexEntry["alsoIn"]
  readonly accepts?: IndexEntry["accepts"]
  readonly featured?: IndexEntry["featured"]
  readonly impl?: IndexEntry["impl"]
  readonly icon?: IndexEntry["icon"]
  readonly io?: IndexEntry["io"] | string
  readonly keywords: ReadonlyArray<string> | string
}

const DEFAULT_COMPUTE_IO: Io = {
  in: { type: "none" },
  out: { type: "text", formats: ["text"] },
}

const TEXT_FORMAT_BY_TOKEN: Readonly<Record<AcceptToken, TextFormat | null>> = {
  image: null,
  pdf: null,
  video: null,
  audio: null,
  zip: null,
  font: null,
  svg: "svg",
  csv: "csv",
  json: "json",
  text: "text",
  markdown: "markdown",
  any: null,
}

const decodePort = (value: string): Port => {
  if (value === "n") return { type: "none" }
  if (value === "u") return { type: "unknown" }
  if (value.startsWith("t:")) {
    return {
      type: "text",
      formats: value.slice(2).length === 0 ? [] : (value.slice(2).split(",") as Array<TextFormat>),
    }
  }
  if (value.startsWith("f:")) {
    const [, tokens = "", arity = "one"] = value.split(":")
    return {
      type: "files",
      tokens: tokens.length === 0 ? [] : (tokens.split(",") as Array<AcceptToken>),
      arity: arity === "many" ? "many" : "one",
    }
  }
  return { type: "unknown" }
}

const decodeIo = (value: string): Io | null => {
  const [input, output, extra] = value.split(">")
  if (input === undefined || output === undefined || extra !== undefined) return null
  return { in: decodePort(input), out: decodePort(output) }
}

const ioFor = (entry: RawIndexEntry): Io | null => {
  if (typeof entry.io === "string") return decodeIo(entry.io)
  if (entry.io !== undefined) return entry.io
  if (entry.kind !== "compute") return null
  const accepts = entry.accepts ?? []
  if (accepts.length === 0) return DEFAULT_COMPUTE_IO
  const formats = [
    ...new Set(
      accepts
        .map((token) => TEXT_FORMAT_BY_TOKEN[token])
        .filter((format): format is TextFormat => format !== null),
    ),
  ]
  return { in: { type: "text", formats }, out: { type: "text", formats: ["text"] } }
}

/**
 * The generated eager index (CONTRACTS §7). It is the single source of truth
 * for slugs, names, categories, search and the planner. Recipes share the file
 * but never enter tool lookup, counts, ranking or the planner.
 */
export const CATALOG_INDEX: ReadonlyArray<IndexEntry> = (
  rawIndex as ReadonlyArray<RawIndexEntry>
).map((entry) => ({
  ...entry,
  alsoIn: entry.alsoIn ?? [],
  accepts: entry.accepts ?? [],
  featured: entry.featured ?? false,
  impl: entry.impl ?? entry.slug,
  icon:
    entry.icon ??
    (CATEGORY_BY_ID.get(entry.category)?.icon as IndexEntry["icon"] | undefined) ??
    "grid",
  keywords: typeof entry.keywords === "string" ? entry.keywords.split("|") : entry.keywords,
  io: ioFor(entry),
}))
export const RECIPE_INDEX: ReadonlyArray<IndexEntry> = CATALOG_INDEX.filter(
  (entry) => entry.kind === "recipe",
)
export const TOOL_INDEX: ReadonlyArray<IndexEntry> = CATALOG_INDEX.filter(
  (entry) => entry.kind !== "recipe",
)
const RECIPE_BY_SLUG: ReadonlyMap<string, IndexEntry> = new Map(
  RECIPE_INDEX.map((entry) => [entry.slug, entry]),
)

/**
 * Old slug -> current slug for every implementation that declares a rename.
 * Legacy manifests can still mention an old slug in their related list, so the
 * compatibility rows below resolve those references instead of dropping them.
 */
const LEGACY_SLUG_TARGETS: ReadonlyMap<string, string> = new Map(
  TOOL_INDEX.flatMap((entry) =>
    (entry.legacySlugs ?? []).map((legacySlug) => [legacySlug, entry.slug] as const),
  ),
)

/**
 * A catalog row that keeps the legacy manifest fields beside the generated
 * index fields while both hosts coexist (ADR 0009). New entries that have no
 * frozen manifest get a small compatibility shell so the old pages and recipe
 * editor keep compiling; `legacyManifest` tells a host which case it has.
 */
export type CatalogTool = IndexEntry &
  ToolManifest & {
    readonly legacyManifest?: ToolManifest
  }

const legacyDrawerFor = (category: CategoryId): LegacyDrawerId => {
  const definition = CATEGORIES.find((candidate) => candidate.id === category)
  return definition?.legacyIds[0] ?? "paperwork"
}

const archetypeFor = (kind: IndexKind): ToolManifest["archetype"] => {
  switch (kind) {
    case "job":
      return "file-pipeline"
    case "workspace":
      return "studio"
    case "compute":
      return "calculator-generator"
    default:
      return "lookup"
  }
}

const inputModeFor = (entry: IndexEntry): ToolManifest["inputMode"] => {
  if (entry.kind === "job" || entry.kind === "workspace") return "files"
  return entry.accepts.length > 0 ? "text" : "none"
}

/**
 * A legacy-compatible shell for a new definition that no frozen manifest
 * covers yet. It is only a bridge for old callers; the real host reads the
 * generated implementation from the registry.
 */
const compatibilityManifest = (entry: IndexEntry): ToolManifest => {
  const drawer = legacyDrawerFor(entry.category)
  return {
    slug: entry.slug,
    name: entry.name,
    description: entry.description,
    example: entry.description,
    faq: { question: `What does ${entry.name} do?`, answer: entry.description },
    exampleInput: {},
    primaryCategory: drawer,
    categories: [drawer],
    keywords: [...entry.keywords],
    acceptMimes: [],
    acceptExtensions: [],
    engineId: "native",
    archetype: archetypeFor(entry.kind),
    inputMode: inputModeFor(entry),
    fields: [],
    capabilities: ["local-only"],
    seoTitle: `${entry.name} — Liteutils`,
    seoDescription: entry.description,
    relatedSlugs: [],
    featured: entry.featured,
  }
}

const legacyCompatFor = (entry: IndexEntry): LegacyCompatTool | undefined => {
  const direct = LEGACY_COMPAT.tools[entry.slug]
  if (direct !== undefined) return direct
  const renamed = (entry.legacySlugs ?? []).find(
    (legacySlug) => LEGACY_COMPAT.tools[legacySlug] !== undefined,
  )
  return renamed === undefined ? undefined : LEGACY_COMPAT.tools[renamed]
}

const toCatalogTool = (entry: IndexEntry): CatalogTool => {
  const compat = legacyCompatFor(entry)
  const manifest = compatibilityManifest(entry)
  if (compat === undefined) return { ...manifest, ...entry }

  // The compact record carries the copy and field types the live pages use.
  // Keep the compatibility shell for the remaining manifest fields until
  // Phase 9 deletes the legacy path; no legacy-kind page is live.
  const fields = compat.fields.map(([id, type]) => ({ id, type, label: id }))
  const relatedSlugs = compat.relatedSlugs.map(
    (related) => LEGACY_SLUG_TARGETS.get(related) ?? related,
  )
  return {
    ...manifest,
    ...entry,
    faq: compat.faq,
    relatedSlugs,
    fields,
  }
}

/** Index-backed catalog rows. The name is kept for the existing web app. */
export const TOOL_MANIFESTS: ReadonlyArray<CatalogTool> = TOOL_INDEX.map(toCatalogTool)
export const TOOL_BY_SLUG: ReadonlyMap<string, CatalogTool> = new Map(
  TOOL_MANIFESTS.map((tool) => [tool.slug, tool]),
)
const TOOL_BY_LEGACY_SLUG: ReadonlyMap<string, CatalogTool> = new Map(
  TOOL_INDEX.flatMap((entry) => {
    const tool = TOOL_BY_SLUG.get(entry.slug)
    if (tool === undefined) return []
    return (entry.legacySlugs ?? []).map((legacySlug) => [legacySlug, tool] as const)
  }),
)

export const ALL_CATEGORY_SLUGS: ReadonlyArray<CategoryId> = CATEGORIES.map(
  (category) => category.id,
)
export const ALL_TOOL_SLUGS: ReadonlyArray<string> = TOOL_INDEX.map((entry) => entry.slug)
export const ALL_RECIPE_SLUGS: ReadonlyArray<string> = RECIPE_INDEX.map((entry) => entry.slug)

export const categoryHref = (category: CategoryId): string => `/category/${category}`
export const toolHref = (slug: string): string => `/tools/${slug}`
export const recipeHref = (slug: string): string => `/recipes/${slug}`

export const getCategory = (id: CategoryId): Category | undefined => CATEGORY_BY_ID.get(id)

export const getTool = (slug: string): CatalogTool | undefined =>
  TOOL_BY_SLUG.get(slug) ?? TOOL_BY_LEGACY_SLUG.get(slug)
export const getToolBySlug = getTool

/** A public built-in recipe from the eager index; never a tool lookup. */
export const getRecipe = (slug: string): IndexEntry | undefined => RECIPE_BY_SLUG.get(slug)

export const toolsByCategory = (category: CategoryId): ReadonlyArray<CatalogTool> =>
  TOOL_MANIFESTS.filter((tool) => tool.category === category || tool.alsoIn.includes(category))

export const relatedTools = (slug: string): ReadonlyArray<CatalogTool> => {
  const tool = getTool(slug)
  if (tool === undefined) return []
  if (tool.relatedSlugs.length > 0) {
    return tool.relatedSlugs.flatMap((related) => {
      const candidate = getTool(related)
      return candidate === undefined ? [] : [candidate]
    })
  }
  return TOOL_MANIFESTS.filter(
    (candidate) =>
      candidate.slug !== slug &&
      (candidate.category === tool.category || candidate.alsoIn.includes(tool.category)),
  ).slice(0, 3)
}

const searchable = TOOL_MANIFESTS.map((tool) => ({
  tool,
  haystack: [
    tool.name,
    tool.slug,
    tool.description,
    tool.category,
    ...tool.alsoIn,
    ...tool.keywords,
  ]
    .join(" ")
    .toLowerCase(),
}))

/**
 * The ⌘K palette searches the eager metadata index only. This is intentionally
 * synchronous: no chunk is fetched until the user picks a tool.
 */
export const searchTools = (query: string, limit = 20): ReadonlyArray<CatalogTool> => {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0)

  const matches =
    tokens.length === 0
      ? TOOL_MANIFESTS
      : searchable
          .filter(({ haystack }) => tokens.every((token) => haystack.includes(token)))
          .map(({ tool }) => tool)

  return [...matches]
    .toSorted((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
    .slice(0, limit)
}

const isImplementationId = (value: string): value is ImplementationId => value in TOOL_REGISTRY

/** Load a generated implementation through `generated/registry.ts`. */
export const loadImplementation = async (implementation: ImplementationId): Promise<unknown> => {
  const module = await TOOL_REGISTRY[implementation].load()
  return module.default
}

/** Load a non-legacy entry's implementation, or `undefined` for legacy tools. */
export const loadToolDefinition = async (slug: string): Promise<unknown> => {
  const entry = getTool(slug)
  if (entry === undefined || entry.kind === "legacy" || !isImplementationId(entry.impl)) {
    return undefined
  }
  return loadImplementation(entry.impl)
}

export { TOOL_REGISTRY }
export type { ImplementationId, IndexEntry, IndexKind }

export type {
  Category,
  CategoryId,
  FileArtifact,
  LegacyDrawerId,
  ToolManifest,
} from "@liteutils/domain"

export interface ToolModule {
  readonly slug: string
  readonly run: (input: ToolRunInput) => import("effect").Stream.Stream<ToolStreamEvent, ToolError>
}
