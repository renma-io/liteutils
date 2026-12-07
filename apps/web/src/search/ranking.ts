import type { Category, CategoryId } from "@liteutils/domain"
import { CATEGORIES, TOOL_INDEX, type IndexEntry } from "@liteutils/tools-catalog"
import type { RecipeSearchEntry } from "../recipes/types.ts"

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

/**
 * The index fields ranking reads. Keeping this a subset means the benchmark
 * can build a synthetic catalog without inventing icons, loaders or copy.
 */
export type SearchEntry = Pick<
  IndexEntry,
  "slug" | "name" | "description" | "category" | "alsoIn" | "keywords" | "featured"
>

interface ToolDocument<Tool extends SearchEntry> {
  readonly tool: Tool
  readonly slug: string
  readonly name: string
  readonly nameWords: ReadonlyArray<string>
  readonly keywordWords: ReadonlyArray<string>
  readonly description: string
  readonly categories: ReadonlyArray<string>
}

/**
 * One scoring tier per UI_SPEC §2 result class. Token scores add, so a
 * multi-word query rewards pages that satisfy both words. Synonyms borrow the
 * literal tier at 75%, and a typo always sits below a description match.
 */
const SCORE = {
  exactName: 10_000,
  namePrefix: 8_000,
  nameWord: 7_000,
  nameWordPrefix: 6_000,
  keyword: 5_000,
  keywordPrefix: 4_500,
  keywordPart: 4_000,
  namePart: 3_600,
  description: 3_000,
  category: 2_000,
  slug: 1_500,
  typo: 1_000,
  synonymFactor: 0.75,
} as const

const wordsOf = (value: string): ReadonlyArray<string> =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0)

/** Code-unit order, not the host locale, so ties cannot move between machines. */
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const documentOf = <Tool extends SearchEntry>(tool: Tool): ToolDocument<Tool> => {
  const name = tool.name.toLowerCase()
  const keywordWords = tool.keywords.flatMap(wordsOf)
  return {
    tool,
    slug: tool.slug.toLowerCase(),
    name,
    nameWords: wordsOf(tool.name),
    keywordWords,
    description: tool.description.toLowerCase(),
    categories: [tool.category, ...tool.alsoIn].map((category) => category.toLowerCase()),
  }
}

const synonymsFor = (token: string): ReadonlyArray<string> =>
  Object.hasOwn(SYNONYMS, token) ? (SYNONYMS[token] ?? []) : []

/**
 * Levenshtein distance at most one, checked in one pass. Equal-length words
 * allow one substitution; a one-character length difference allows one
 * insertion or deletion. Transpositions count as two edits, as Levenshtein
 * defines them.
 */
const atMostOneEdit = (a: string, b: string): boolean => {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let index = 0
  while (index < a.length && index < b.length && a[index] === b[index]) index += 1

  const sameSuffix = (left: number, right: number): boolean => {
    while (left < a.length && right < b.length && a[left] === b[right]) {
      left += 1
      right += 1
    }
    return left === a.length && right === b.length
  }

  if (a.length === b.length) return sameSuffix(index + 1, index + 1)
  if (a.length > b.length) return sameSuffix(index + 1, index)
  return sameSuffix(index, index + 1)
}

/** The literal tiers from UI_SPEC §2, without synonyms or typo matching. */
const literalScore = <Tool extends SearchEntry>(
  document: ToolDocument<Tool>,
  token: string,
): number => {
  if (document.name === token) return SCORE.exactName

  if (document.name.startsWith(token)) return SCORE.namePrefix

  if (document.nameWords.some((word) => word === token)) return SCORE.nameWord

  if (document.nameWords.some((word) => word.startsWith(token))) return SCORE.nameWordPrefix

  if (document.keywordWords.some((word) => word === token)) return SCORE.keyword

  if (document.keywordWords.some((word) => word.startsWith(token))) return SCORE.keywordPrefix

  if (document.keywordWords.some((word) => word.includes(token))) return SCORE.keywordPart

  if (document.name.includes(token)) return SCORE.namePart

  if (document.description.includes(token)) return SCORE.description

  if (document.categories.some((category) => category.includes(token))) return SCORE.category

  if (document.slug.includes(token)) return SCORE.slug

  return 0
}

const typoScore = <Tool extends SearchEntry>(
  document: ToolDocument<Tool>,
  token: string,
): number => {
  if (token.length < 4) return 0
  for (const word of document.nameWords) {
    if (word.length >= 4 && atMostOneEdit(token, word)) return SCORE.typo
  }
  for (const word of document.keywordWords) {
    if (word.length >= 4 && atMostOneEdit(token, word)) return SCORE.typo
  }
  return 0
}

const tokenScore = <Tool extends SearchEntry>(
  document: ToolDocument<Tool>,
  token: string,
): number => {
  const literal = literalScore(document, token)
  if (literal > 0) return literal

  let synonym = 0
  for (const candidate of synonymsFor(token)) {
    synonym = Math.max(synonym, literalScore(document, candidate))
  }
  if (synonym > 0) return Math.round(synonym * SCORE.synonymFactor)

  return typoScore(document, token)
}

/** Featured breaks ties; name and slug then make the order total and stable. */
const compareDocuments = <Tool extends SearchEntry>(
  a: ToolDocument<Tool>,
  b: ToolDocument<Tool>,
): number =>
  Number(b.tool.featured) - Number(a.tool.featured) ||
  compareText(a.name, b.name) ||
  compareText(a.slug, b.slug)

/**
 * Build a synchronous, self-contained ranker over the eager index fields.
 * A pure factory: the same entries and query always produce the same order,
 * and no global catalog state is read after construction.
 */
export const createToolSearch = <Tool extends SearchEntry>(
  entries: ReadonlyArray<Tool>,
): ((query: string, limit?: number) => ReadonlyArray<Tool>) => {
  const documents = entries.map(documentOf)
  const featured = documents.toSorted(compareDocuments)

  return (query, limit = 14) => {
    const count = Math.max(0, Math.trunc(limit))
    const tokens = wordsOf(query)
    if (tokens.length === 0) return featured.slice(0, count).map((document) => document.tool)

    const scored: Array<{ readonly document: ToolDocument<Tool>; readonly score: number }> = []
    for (const document of documents) {
      let total = 0
      let matched = true
      for (const token of tokens) {
        const score = tokenScore(document, token)
        if (score === 0) {
          matched = false
          break
        }
        total += score
      }
      if (matched) scored.push({ document, score: total })
    }

    return scored
      .toSorted((a, b) => b.score - a.score || compareDocuments(a.document, b.document))
      .slice(0, count)
      .map(({ document }) => document.tool)
  }
}

/** The live catalog ranker used by the ⌘K palette and App search routing. */
export const rankTools = createToolSearch(TOOL_INDEX)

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
    .toSorted(
      (a, b) =>
        b.score - a.score ||
        compareText(a.category.name.toLowerCase(), b.category.name.toLowerCase()) ||
        compareText(a.category.id, b.category.id),
    )
    .slice(0, Math.max(0, Math.trunc(limit)))
    .map((entry) => entry.category)
}

export const categoryIdOf = (category: Category): CategoryId => category.id

/**
 * The Recipes group in ⌘K. Recipe rows are local, so they arrive after
 * hydration. Matching is a simple token substring check over the recipe name
 * and its preset slugs; user rows come first because that is the store order.
 */
export const rankRecipes = (
  query: string,
  recipes: ReadonlyArray<RecipeSearchEntry>,
  limit = 5,
): ReadonlyArray<RecipeSearchEntry> => {
  const tokens = wordsOf(query)
  return recipes
    .filter((recipe) => {
      const haystack = `${recipe.name} ${recipe.steps.join(" ")}`.toLowerCase()
      return tokens.every((token) => haystack.includes(token))
    })
    .slice(0, Math.max(0, Math.trunc(limit)))
}
