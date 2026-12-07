import { CATALOG_INDEX, RECIPE_INDEX, TOOL_INDEX } from "./index.ts"
import type { IndexEntry } from "./types.ts"
import rawSearch from "./generated/search.json"

/**
 * The lazy keyword index. `generated/index.json` keeps the keyword column
 * empty so the eager shell stays small; this module pairs the keyword rows
 * back to their slugs and is loaded only by the ⌘K palette and the recipe
 * editor's step picker.
 */
const KEYWORDS_BY_SLUG = new Map<string, ReadonlyArray<string>>()
for (const row of rawSearch as unknown as ReadonlyArray<readonly [string, string]>) {
  const [slug, keywords] = row
  KEYWORDS_BY_SLUG.set(
    slug,
    keywords.length === 0 ? [] : keywords.split("|"),
  )
}

const withKeywords = (entry: IndexEntry): IndexEntry => ({
  ...entry,
  keywords: KEYWORDS_BY_SLUG.get(entry.slug) ?? [],
})

export const CATALOG_SEARCH: ReadonlyArray<IndexEntry> = CATALOG_INDEX.map(withKeywords)
export const TOOL_SEARCH: ReadonlyArray<IndexEntry> = TOOL_INDEX.map(withKeywords)
export const RECIPE_SEARCH: ReadonlyArray<IndexEntry> = RECIPE_INDEX.map(withKeywords)

const SEARCH_BY_SLUG: ReadonlyMap<string, IndexEntry> = new Map(
  CATALOG_SEARCH.map((entry) => [entry.slug, entry]),
)

/** The search view of one page, or `undefined` when the slug is unknown. */
export const getSearchEntry = (slug: string): IndexEntry | undefined =>
  SEARCH_BY_SLUG.get(slug)

/** Every keyword row must name a real catalog page exactly once. */
export const searchIndexIssues = (): ReadonlyArray<string> => {
  const issues: Array<string> = []
  const known = new Set(CATALOG_INDEX.map((entry) => entry.slug))
  for (const slug of KEYWORDS_BY_SLUG.keys()) {
    if (!known.has(slug)) issues.push(`unknown search slug "${slug}"`)
  }
  for (const entry of CATALOG_INDEX) {
    if (!KEYWORDS_BY_SLUG.has(entry.slug)) {
      issues.push(`missing search keywords for "${entry.slug}"`)
    }
  }
  return issues
}
