import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta, PLATFORM_LABELS, PLATFORM_LIMITS, type PlatformKey } from "./meta.ts"

type SocialValues = ValuesOf<typeof meta.fields>

const normalizeLine = (line: string): string =>
  line
    .replace(/[ \t]+/gu, " ")
    .trim()
    .replace(/[ \t]+([,.;:!?])/gu, "$1")

const wrapWords = (text: string, width: number): ReadonlyArray<string> => {
  if (width < 1) return [text]
  const lines: Array<string> = []
  let line = ""
  for (const word of text.split(/\s+/u).filter((part) => part.length > 0)) {
    const candidate = line.length === 0 ? word : `${line} ${word}`
    if (line.length > 0 && Array.from(candidate).length > width) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line.length > 0) lines.push(line)
  return lines
}

/**
 * Trim and collapse each caption line, fix spaces before punctuation and keep
 * paragraph breaks. A positive width reflows each paragraph instead.
 */
export const tidyCaption = (text: string, wrapAt: number): string => {
  const paragraphs = text
    .replace(/\r\n?/gu, "\n")
    .split(/\n{2,}/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
  return paragraphs
    .map((paragraph) => {
      if (wrapAt > 0) {
        return wrapWords(normalizeLine(paragraph.replace(/\n+/gu, " ")), wrapAt).join("\n")
      }
      return paragraph
        .split("\n")
        .map(normalizeLine)
        .filter((line) => line.length > 0)
        .join("\n")
    })
    .join("\n\n")
}

const tagTerms = (text: string): ReadonlyArray<string> => {
  const trimmed = text.trim()
  if (trimmed.length === 0) return []
  if (/[,;\n#]/u.test(trimmed)) {
    return trimmed
      .split(/[,;\n]+/u)
      .flatMap((segment) => (segment.includes("#") ? segment.split(/\s+/u) : [segment]))
  }
  return trimmed.split(/\s+/u)
}

const cleanTerm = (term: string): string =>
  term
    .replace(/^#+/u, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()

const hashtagOf = (term: string, style: "camel" | "lower"): string => {
  const words = cleanTerm(term)
    .split(" ")
    .filter((word) => word.length > 0)
  if (style === "lower") return `#${words.join("").toLowerCase()}`
  return `#${words
    .map((word) => `${Array.from(word)[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join("")}`
}

/** Parse a topic list and return unique hashtags in input order. */
export const formatHashtags = (text: string, style: "camel" | "lower"): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const tags: Array<string> = []
  for (const term of tagTerms(text)) {
    const tag = hashtagOf(term, style)
    if (tag.length <= 1) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
  }
  return tags
}

export interface SocialCounts {
  readonly characters: number
  readonly words: number
  readonly hashtags: number
  readonly mentions: number
  readonly lines: number
}

/** Count Unicode code points, so one emoji is one character. */
export const countPost = (text: string): SocialCounts => ({
  characters: Array.from(text).length,
  words: text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0,
  hashtags: text.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0,
  mentions: text.match(/@[\p{L}\p{N}_]+/gu)?.length ?? 0,
  lines: text.length === 0 ? 0 : text.split(/\r\n?|\n/u).length,
})

const captionResult = (values: SocialValues): Result => {
  const cleaned = tidyCaption(values.text, values.wrapAt)
  if (cleaned.length === 0) {
    return {
      blocks: [
        B.notice(
          "error",
          "Add a caption first.",
          "Paste the caption you want to tidy, or drop a .txt or .md file.",
        ),
      ],
    }
  }
  const counts = countPost(cleaned)
  return {
    primaryText: cleaned,
    blocks: [
      B.text(cleaned, { fileName: "caption.txt" }),
      B.stats([
        ["Characters", String(counts.characters)],
        ["Words", String(counts.words)],
        ["Lines", String(counts.lines)],
      ]),
    ],
  }
}

const hashtagResult = (values: SocialValues): Result => {
  const tags = formatHashtags(values.text, values.hashtagStyle)
  if (tags.length === 0) {
    return {
      blocks: [
        B.notice(
          "error",
          "Add at least one topic.",
          "Paste topics separated by commas, lines or spaces, then choose camel case or lowercase.",
        ),
      ],
    }
  }
  const text = tags.join(" ")
  return {
    primaryText: text,
    blocks: [
      B.code("text", text),
      B.stats([
        ["Hashtags", String(tags.length)],
        ["Longest tag", String(Math.max(...tags.map((tag) => Array.from(tag).length)))],
        ["Characters", String(Array.from(text).length)],
      ]),
    ],
  }
}

const counterResult = (values: SocialValues): Result => {
  const counts = countPost(values.text)
  const platform = values.platform as PlatformKey
  const limit = PLATFORM_LIMITS[platform]
  const label = PLATFORM_LABELS[platform]
  const over = counts.characters > limit
  const tone = !over ? "good" : counts.characters <= limit * 1.25 ? "warn" : "bad"
  const metricCaption = over
    ? `${label} allows ${limit.toLocaleString("en-US")}; shorten by ${(counts.characters - limit).toLocaleString("en-US")}.`
    : `${label} allows ${limit.toLocaleString("en-US")}; ${(limit - counts.characters).toLocaleString("en-US")} left.`
  const rows = (Object.keys(PLATFORM_LIMITS) as ReadonlyArray<PlatformKey>).map((key) => {
    const rowLimit = PLATFORM_LIMITS[key]
    return [
      PLATFORM_LABELS[key],
      rowLimit.toLocaleString("en-US"),
      counts.characters > rowLimit
        ? `over by ${(counts.characters - rowLimit).toLocaleString("en-US")}`
        : `${(rowLimit - counts.characters).toLocaleString("en-US")} left`,
    ]
  })
  const summary = `${counts.characters} characters · ${counts.words} words · ${counts.hashtags} hashtags · ${counts.mentions} mentions · ${label} limit ${limit.toLocaleString("en-US")}.`
  return {
    primaryText: over
      ? `${summary} Over by ${(counts.characters - limit).toLocaleString("en-US")} characters.`
      : summary,
    blocks: [
      B.metric(
        "Characters",
        `${counts.characters.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")}`,
        {
          caption: metricCaption,
          tone,
        },
      ),
      B.stats([
        ["Words", String(counts.words)],
        ["Hashtags", String(counts.hashtags)],
        ["Mentions", String(counts.mentions)],
        ["Lines", String(counts.lines)],
      ]),
      B.table(["Network", "Limit", "Room"], rows),
      ...(over
        ? [
            B.notice(
              "warn",
              `Over the ${label} limit.`,
              `This post is ${(counts.characters - limit).toLocaleString("en-US")} characters too long for ${label}. Shorten it or pick another network above.`,
            ),
          ]
        : []),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.mode === "hashtags") return hashtagResult(values)
    if (values.mode === "counter") return counterResult(values)
    return captionResult(values)
  },
})
