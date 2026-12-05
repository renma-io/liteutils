import { Schema } from "effect"
import type {
  LegacyDrawerId,
  ToolError,
  ToolManifest,
  ToolRunInput,
  ToolStreamEvent,
} from "@liteutils/domain"
import { Catalog } from "@liteutils/domain"
import rawCatalog from "./catalog.json"

export const CATALOG: Catalog = Schema.decodeUnknownSync(Catalog)(rawCatalog)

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

validateCatalog(CATALOG)

/**
 * Legacy drawer metadata decoded from `catalog.json`. These ids are
 * `LegacyDrawerId`s, not the ADR 0005 categories; Phase 2.4 replaces this
 * surface with the generated index.
 */
export const CATEGORIES = CATALOG.categories
export const TOOL_MANIFESTS = CATALOG.tools

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]))
export const TOOL_BY_SLUG = new Map(TOOL_MANIFESTS.map((tool) => [tool.slug, tool]))

export const ALL_CATEGORY_SLUGS: ReadonlyArray<LegacyDrawerId> = CATEGORIES.map(
  (category) => category.id,
)
export const ALL_TOOL_SLUGS: ReadonlyArray<string> = TOOL_MANIFESTS.map((tool) => tool.slug)

export const categoryHref = (category: LegacyDrawerId): string => `/category/${category}`
export const toolHref = (slug: string): string => `/tools/${slug}`

export const getCategory = (id: LegacyDrawerId): Catalog["categories"][number] | undefined =>
  CATEGORY_BY_ID.get(id)

export const getTool = (slug: string): ToolManifest | undefined => TOOL_BY_SLUG.get(slug)

export const toolsByCategory = (category: LegacyDrawerId): ReadonlyArray<ToolManifest> =>
  TOOL_MANIFESTS.filter((tool) => tool.categories.includes(category))

export const relatedTools = (slug: string): ReadonlyArray<ToolManifest> => {
  const tool = getTool(slug)
  if (tool === undefined) return []
  return tool.relatedSlugs.flatMap((related) => {
    const candidate = getTool(related)
    return candidate === undefined ? [] : [candidate]
  })
}

const searchable = TOOL_MANIFESTS.map((tool) => ({
  tool,
  haystack: [
    tool.name,
    tool.slug,
    tool.description,
    tool.primaryCategory,
    ...tool.categories,
    ...tool.keywords,
  ]
    .join(" ")
    .toLowerCase(),
}))

/**
 * The ⌘K palette searches the eager metadata index only. This is intentionally
 * synchronous: no chunk is fetched until the user picks a tool.
 */
export const searchTools = (query: string, limit = 20): ReadonlyArray<ToolManifest> => {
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

export type { CategoryId, FileArtifact, LegacyDrawerId, ToolManifest } from "@liteutils/domain"

export interface ToolModule {
  readonly slug: string
  readonly run: (input: ToolRunInput) => import("effect").Stream.Stream<ToolStreamEvent, ToolError>
}
