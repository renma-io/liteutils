import type { AcceptToken } from "@liteutils/toolkit"

/**
 * The subset of a catalog row the home drop needs. The generated index's
 * `accepts` tokens are the only file contract.
 */
export interface MatchableTool {
  readonly slug: string
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly featured: boolean
}

export const HOME_SUGGESTION_LIMIT = 8

const EXACT_MIMES: ReadonlyArray<readonly [string, ReadonlyArray<AcceptToken>]> = [
  ["application/pdf", ["pdf"]],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ["docx"]],
  ["application/vnd.openxmlformats-officedocument.presentationml.presentation", ["pptx"]],
  ["application/json", ["json", "text"]],
  ["application/ld+json", ["json", "text"]],
  ["application/zip", ["zip"]],
  ["application/x-zip-compressed", ["zip"]],
  ["text/csv", ["csv", "text"]],
  ["text/tab-separated-values", ["csv", "text"]],
  ["text/markdown", ["markdown", "text"]],
  ["image/svg+xml", ["svg", "image"]],
]

const tokensForMime = (mime: string): ReadonlyArray<AcceptToken> => {
  const value = mime.trim().toLowerCase()
  const exact = EXACT_MIMES.find(([candidate]) => candidate === value)
  if (exact !== undefined) return exact[1]
  if (value.startsWith("image/")) return ["image"]
  if (value.startsWith("video/")) return ["video"]
  if (value.startsWith("audio/")) return ["audio"]
  if (value.startsWith("font/")) return ["font"]
  if (value.startsWith("text/")) return ["text"]
  return []
}

/**
 * A suggestion that starts a stack receives every dropped file, so it must
 * accept all of them. A one-file drop keeps the ranking alone because the
 * generated accept tokens are already the contract there.
 */
const toolAcceptsMimes = (tool: MatchableTool, mimes: ReadonlyArray<string>): boolean =>
  mimes.every(
    (mime) =>
      tool.accepts.includes("any") ||
      tokensForMime(mime).some((token) => tool.accepts.includes(token)),
  )

const scoreTool = (
  tool: MatchableTool,
  tokens: ReadonlySet<AcceptToken>,
  mimes: ReadonlyArray<string>,
): number => {
  // `IndexEntry.accepts` is the primary contract: a concrete token beats a
  // wildcard, and several concrete matches beat one.
  let specific = 0
  for (const token of tokens) {
    if (token !== "any" && tool.accepts.includes(token)) specific += 1
  }
  if (specific > 0) return specific * 100

  return tool.accepts.includes("any") ? 1 : 0
}

/**
 * Rank the tool pages that can open a dropped file. Matching never loads tool
 * code: it reads only the eager index fields.
 */
export const suggestToolsForMimes = (
  tools: ReadonlyArray<MatchableTool>,
  mimes: ReadonlyArray<string>,
  limit = HOME_SUGGESTION_LIMIT,
): ReadonlyArray<string> => {
  if (mimes.length === 0) return []
  const tokens = new Set<AcceptToken>()
  for (const mime of mimes) {
    for (const token of tokensForMime(mime)) tokens.add(token)
  }
  // Any tool page advertises a wildcard as a last resort, after every concrete
  // match has had its turn.
  tokens.add("any")

  return tools
    .filter((tool) => mimes.length <= 1 || toolAcceptsMimes(tool, mimes))
    .map((tool, index) => ({
      slug: tool.slug,
      index,
      featured: tool.featured,
      score: scoreTool(tool, tokens, mimes),
    }))
    .filter((entry) => entry.score > 0)
    .toSorted(
      (a, b) => b.score - a.score || Number(b.featured) - Number(a.featured) || a.index - b.index,
    )
    .slice(0, limit)
    .map((entry) => entry.slug)
}
