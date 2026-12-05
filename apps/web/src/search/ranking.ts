import type { Category, CategoryId } from "@liteutils/domain"
import { CATEGORIES, TOOL_MANIFESTS, type CatalogTool } from "@liteutils/tools-catalog"

/**
 * The small synonym table from UI_SPEC §2. The left side is what people type;
 * the right side is the catalog's plain vocabulary.
 */
const SYNONYMS: Readonly<Record<string, ReadonlyArray<string>>> = {
  shrink: ["compress"],
  join: ["merge"],
  combine: ["merge"],
  photo: ["image"],
  pic: ["image"],
  mp4: ["video"],
}

interface ToolDocument {
  readonly tool: CatalogTool
  readonly name: string
  readonly nameWords: ReadonlyArray<string>
  readonly keywords: ReadonlyArray<string>
  readonly description: string
  readonly haystack: string
}

const wordsOf = (value: string): ReadonlyArray<string> =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0)

const documents: ReadonlyArray<ToolDocument> = TOOL_MANIFESTS.map((tool) => {
  const name = tool.name.toLowerCase()
  const keywords = tool.keywords.map((keyword) => keyword.toLowerCase())
  const description = tool.description.toLowerCase()
  return {
    tool,
    name,
    nameWords: wordsOf(tool.name),
    keywords,
    description,
    haystack: [name, tool.slug, description, tool.category, ...tool.alsoIn, ...keywords].join(" "),
  }
})

/** Bounded Levenshtein distance: enough for tokens one edit away. */
const editDistanceAtMost = (a: string, b: string, limit: number): number => {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row]
    let rowMinimum = row
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1
      const value = Math.min(
        (current[column - 1] ?? 0) + 1,
        (previous[column] ?? 0) + 1,
        (previous[column - 1] ?? 0) + cost,
      )
      current[column] = value
      rowMinimum = Math.min(rowMinimum, value)
    }
    if (rowMinimum > limit) return limit + 1
    previous = current
  }
  return previous[b.length] ?? limit + 1
}

const occurrence = (text: string, token: string): number => text.indexOf(token)

const scoreToken = (document: ToolDocument, rawToken: string): number => {
  const token = rawToken.toLowerCase()
  if (token.length === 0) return 0

  if (document.name === token) return 1_200
  if (document.name.startsWith(token)) return 1_000
  if (document.nameWords.some((word) => word === token)) return 900
  if (document.nameWords.some((word) => word.startsWith(token))) return 800
  if (document.keywords.some((keyword) => keyword === token)) return 700
  if (document.keywords.some((keyword) => keyword.startsWith(token))) return 650
  if (document.nameWords.some((word) => occurrence(word, token) >= 0)) return 560
  if (document.keywords.some((keyword) => occurrence(keyword, token) >= 0)) return 520
  if (occurrence(document.description, token) >= 0) return 360
  if (occurrence(document.haystack, token) >= 0) return 260

  // Synonyms rank below the literal word, above a typo.
  for (const synonym of SYNONYMS[token] ?? []) {
    const synonymScore = scoreToken(document, synonym)
    if (synonymScore > 0) return Math.round(synonymScore * 0.75)
  }

  // A single edit on a token of four characters or more.
  if (token.length >= 4) {
    const candidates = [...document.nameWords, ...document.keywords]
    for (const candidate of candidates) {
      if (candidate.length < 4) continue
      if (editDistanceAtMost(token, candidate, 1) <= 1) return 180
    }
  }

  return 0
}

/**
 * Rank tool pages for the ⌘K palette and any future search surface.
 *
 * Each query token must match; scores add so a two-word query rewards pages
 * that satisfy both words. Exact name beats prefix beats a keyword, then the
 * description, then a one-edit typo. Featured pages break ties.
 */
export const rankTools = (query: string, limit = 14): ReadonlyArray<CatalogTool> => {
  const tokens = wordsOf(query)
  if (tokens.length === 0) {
    return [...TOOL_MANIFESTS]
      .toSorted((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
      .slice(0, limit)
  }

  const scored: Array<{ readonly tool: CatalogTool; readonly score: number }> = []
  for (const document of documents) {
    let total = 0
    let matched = true
    for (const token of tokens) {
      const score = scoreToken(document, token)
      if (score === 0) {
        matched = false
        break
      }
      total += score
    }
    if (matched) scored.push({ tool: document.tool, score: total })
  }

  return scored
    .toSorted(
      (a, b) =>
        b.score - a.score ||
        Number(b.tool.featured) - Number(a.tool.featured) ||
        a.tool.name.localeCompare(b.tool.name),
    )
    .slice(0, limit)
    .map((entry) => entry.tool)
}

const scoreCategory = (category: Category, tokens: ReadonlyArray<string>): number => {
  const name = category.name.toLowerCase()
  const tagline = category.tagline.toLowerCase()
  const description = category.description.toLowerCase()
  let total = 0
  for (const token of tokens) {
    if (name === token) total += 1_000
    else if (name.startsWith(token)) total += 800
    else if (wordsOf(category.name).some((word) => word.startsWith(token))) total += 600
    else if (tagline.includes(token)) total += 300
    else if (description.includes(token)) total += 200
    else return 0
  }
  return total
}

/** Categories for the second group in the palette, after the tool results. */
export const rankCategories = (query: string, limit = 4): ReadonlyArray<Category> => {
  const tokens = wordsOf(query)
  if (tokens.length === 0) return []
  return CATEGORIES.map((category) => ({
    category,
    score: scoreCategory(category, tokens),
  }))
    .filter((entry) => entry.score > 0)
    .toSorted((a, b) => b.score - a.score || a.category.name.localeCompare(b.category.name))
    .slice(0, limit)
    .map((entry) => entry.category)
}

export const categoryIdOf = (category: Category): CategoryId => category.id
