import type { AcceptToken } from "@liteutils/toolkit"

/**
 * The subset of a catalog row the home drop needs. The generated index carries
 * `accepts`; legacy rows additionally keep their frozen MIME patterns so the
 * pre-ADR-0009 manifests still route correctly.
 */
export interface MatchableTool {
  readonly slug: string
  readonly accepts: ReadonlyArray<AcceptToken>
  readonly featured: boolean
  readonly kind: string
  readonly acceptMimes?: ReadonlyArray<string> | undefined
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

/** MIME patterns in the frozen manifests are exact, a type wildcard or any file. */
const mimeMatches = (pattern: string, mime: string): boolean => {
  const value = pattern.trim().toLowerCase()
  const candidate = mime.trim().toLowerCase()
  if (value === "*/*") return true
  if (value.endsWith("/*")) return candidate.startsWith(value.slice(0, -1))
  return value === candidate
}

const legacyMimeScore = (tool: MatchableTool, mimes: ReadonlyArray<string>): number => {
  if (tool.kind !== "legacy" || tool.acceptMimes === undefined) return 0
  let score = 0
  for (const pattern of tool.acceptMimes) {
    if (pattern.trim() === "*/*" || pattern.trim() === "") continue
    if (mimes.some((mime) => mimeMatches(pattern, mime))) score += 1
  }
  return score
}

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

  // Legacy manifests predate `accepts`; keep their concrete MIME patterns as
  // a fallback so a file still reaches the old tool that knows it.
  const legacy = legacyMimeScore(tool, mimes)
  if (legacy > 0) return 50 + legacy

  return tool.accepts.includes("any") ? 1 : 0
}

/**
 * Rank the tool pages that can open a dropped file. Matching never loads tool
 * code: it reads only the eager index fields and the legacy MIME fallback.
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
