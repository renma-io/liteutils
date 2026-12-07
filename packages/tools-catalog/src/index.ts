import { Schema } from "effect"
import type {
  Category,
  CategoryId,
  LegacyDrawerId,
  ToolError,
  ToolManifest,
  ToolRunInput,
  ToolStreamEvent,
} from "@liteutils/domain"
import { CATEGORIES, Catalog } from "@liteutils/domain"
import type { IndexEntry, IndexKind } from "./types.ts"
import rawCatalog from "./catalog.json"
import rawIndex from "./generated/index.json"
import { TOOL_REGISTRY } from "./generated/registry.ts"
import type { ImplementationId } from "./generated/registry.ts"

/**
 * The frozen pre-ADR-0005 catalog. It stays decodable until Phase 9 so the
 * legacy workbench and old recipe steps keep running.
 */
export const LEGACY_CATALOG: Catalog = Schema.decodeUnknownSync(Catalog)(rawCatalog)

const validateCatalog = (catalog: Catalog): void => {
  const slugs = new Set<string>()
  for (const tool of catalog.tools) {
    if (slugs.has(tool.slug)) {
      throw new Error(`Duplicate tool slug in catalog: ${tool.slug}`)
    }
    slugs.add(tool.slug)
    if (!tool.categories.includes(tool.primaryCategory)) {
      throw new Error(
        `Tool ${tool.slug} has primaryCategory "${tool.primaryCategory}" outside its categories array.`,
      )
    }
  }
}

validateCatalog(LEGACY_CATALOG)

/** @deprecated Use `LEGACY_CATALOG`; the generated index is the catalog now. */
export const CATALOG = LEGACY_CATALOG

/** The legacy manifests in `catalog.json`, keyed by their stable slug. */
export const LEGACY_MANIFESTS: ReadonlyArray<ToolManifest> = LEGACY_CATALOG.tools
export const LEGACY_MANIFEST_BY_SLUG: ReadonlyMap<string, ToolManifest> = new Map(
  LEGACY_MANIFESTS.map((tool) => [tool.slug, tool]),
)

/** The ADR 0005 category list, in display order. */
export { CATEGORIES }
export const CATEGORY_BY_ID: ReadonlyMap<CategoryId, Category> = new Map(
  CATEGORIES.map((category) => [category.id, category]),
)

/**
 * The generated eager index (CONTRACTS §7). It is the single source of truth
 * for slugs, names, categories, search and the planner. Recipes share the file
 * but never enter tool lookup, counts, ranking or the planner.
 */
export const CATALOG_INDEX: ReadonlyArray<IndexEntry> = rawIndex as ReadonlyArray<IndexEntry>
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

const toCatalogTool = (entry: IndexEntry): CatalogTool => {
  const renamedManifest = (entry.legacySlugs ?? [])
    .map((legacySlug) => LEGACY_MANIFEST_BY_SLUG.get(legacySlug))
    .find((manifest) => manifest !== undefined)
  const legacyManifest = LEGACY_MANIFEST_BY_SLUG.get(entry.slug) ?? renamedManifest
  const manifest = legacyManifest ?? compatibilityManifest(entry)
  if (legacyManifest === undefined) {
    return { ...manifest, ...entry }
  }
  const relatedSlugs = legacyManifest.relatedSlugs.map(
    (related) => LEGACY_SLUG_TARGETS.get(related) ?? related,
  )
  return {
    ...manifest,
    ...entry,
    relatedSlugs,
    legacyManifest: { ...legacyManifest, relatedSlugs },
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

/** The frozen fields, input mode, example and sample for a legacy page. */
export const getLegacyManifest = (slug: string): ToolManifest | undefined =>
  LEGACY_MANIFEST_BY_SLUG.get(slug)

export const toolsByCategory = (category: CategoryId): ReadonlyArray<CatalogTool> =>
  TOOL_MANIFESTS.filter((tool) => tool.category === category || tool.alsoIn.includes(category))

export const relatedTools = (slug: string): ReadonlyArray<CatalogTool> => {
  const tool = getTool(slug)
  if (tool === undefined) return []
  if (tool.legacyManifest !== undefined) {
    return tool.legacyManifest.relatedSlugs.flatMap((related) => {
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
