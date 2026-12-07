import { CATEGORIES, type CategoryId } from "@liteutils/domain"
import type { IndexEntry } from "../../packages/tools-catalog/src/types.ts"

/** Canonical origin used by the sitemap, robots and metadata. */
export const SITE_ORIGIN = "https://liteutils.site"

export interface RedirectPair {
  readonly from: string
  readonly to: string
}

/**
 * Category aliases that predate the ADR 0005 taxonomy but are not drawer ids.
 * Every real category id is served directly; only these five old aliases need
 * a 301 to the category that replaced them.
 */
export const LEGACY_CATEGORY_ALIASES: Readonly<Record<string, CategoryId>> = {
  image: "images",
  video: "media",
  audio: "media",
  student: "text",
  crypto: "security",
}

/** Tool slugs from the pre-catalog generator that never existed as pages. */
export const LEGACY_TOOL_ALIASES: Readonly<Record<string, string>> = {
  "audio-convert": "audio-converter",
  "color-contrast": "contrast-checker",
  "qr-code": "qr-generator",
}

/**
 * The drawer redirects from ADR 0005. A drawer whose id is also a new category
 * (`kitchen`) is served directly instead of redirecting to itself.
 */
export const categoryRedirects = (): ReadonlyArray<RedirectPair> => {
  const pairs: Array<RedirectPair> = []
  for (const category of CATEGORIES) {
    for (const drawer of category.legacyIds) {
      if (drawer !== category.id) {
        pairs.push({ from: `/category/${drawer}`, to: `/category/${category.id}` })
      }
    }
  }
  for (const [alias, category] of Object.entries(LEGACY_CATEGORY_ALIASES)) {
    pairs.push({ from: `/category/${alias}`, to: `/category/${category}` })
  }
  return pairs
}

/** Old tool slugs first, then any `legacySlugs` a new preset declares. */
export const toolRedirects = (
  legacySlugs: ReadonlyMap<string, string>,
): ReadonlyArray<RedirectPair> => {
  const merged = new Map<string, string>(Object.entries(LEGACY_TOOL_ALIASES))
  for (const [from, to] of legacySlugs) merged.set(from, to)
  return [...merged.entries()]
    .filter(([from, to]) => from !== to)
    .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([from, to]) => ({ from: `/tools/${from}`, to: `/tools/${to}` }))
}

export const sitemapPaths = (entries: ReadonlyArray<IndexEntry>): ReadonlyArray<string> => {
  const tools = entries.filter((entry) => entry.kind !== "recipe")
  const recipes = entries.filter((entry) => entry.kind === "recipe")
  return [
    "/",
    "/tools",
    "/favorites",
    "/recent",
    "/privacy",
    "/desk",
    "/stacks",
    "/recipes",
    ...CATEGORIES.map((category) => `/category/${category.id}`),
    ...tools.map((entry) => `/tools/${entry.slug}`),
    ...recipes.map((entry) => `/recipes/${entry.slug}`),
    "/404",
  ]
}

export const renderSitemap = (entries: ReadonlyArray<IndexEntry>): string => {
  const urls = sitemapPaths(entries)
    .map((route) => `  <url><loc>${SITE_ORIGIN}${route}</loc><changefreq>weekly</changefreq></url>`)
    .join("\n")
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

export const renderRobots = (): string => `User-agent: *
Allow: /
Disallow: /404.html

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`

export const renderRedirects = (
  categories: ReadonlyArray<RedirectPair>,
  tools: ReadonlyArray<RedirectPair>,
): string =>
  `${[...categories, ...tools].map((pair) => `${pair.from} ${pair.to} 301`).join("\n")}\n`

/**
 * The static files owned by the catalog generator. `pnpm run catalog` and
 * `catalog:check` cover them, so `_redirects` and the sitemap are never
 * hand-edited (REARCHITECTURE §1).
 */
export const staticFilesFor = (
  entries: ReadonlyArray<IndexEntry>,
  legacySlugs: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> =>
  new Map([
    ["_redirects", renderRedirects(categoryRedirects(), toolRedirects(legacySlugs))],
    ["sitemap.xml", renderSitemap(entries)],
    ["robots.txt", renderRobots()],
  ])
