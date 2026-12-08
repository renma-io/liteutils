import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

interface Token {
  readonly text: string
  readonly normalized: string
  readonly position: number
}

const tokensOf = (text: string, ignoreCase: boolean): ReadonlyArray<Token> => {
  const tokens: Array<Token> = []
  for (const match of text.matchAll(WORD_PATTERN)) {
    const word = match[0]
    tokens.push({
      text: word,
      normalized: ignoreCase ? word.toLowerCase() : word,
      position: match.index ?? 0,
    })
  }
  return tokens
}

const emptyNotice = (): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [
    B.notice(
      "error",
      "Add text to check.",
      "Paste the text, or drop a .txt or .md file. Nothing is uploaded.",
    ),
  ],
})

const plural = (count: number, singular: string): string =>
  `${count} ${singular}${count === 1 ? "" : "s"}`

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) return emptyNotice()
    const tokens = tokensOf(values.text, values.ignoreCase)
    const minimum = Math.max(2, Math.round(values.minCount))

    if (values.mode === "words") {
      const groups = new Map<
        string,
        { display: string; count: number; first: number; adjacent: number }
      >()
      tokens.forEach((token, index) => {
        const current = groups.get(token.normalized)
        const previous = tokens[index - 1]
        const adjacent = previous !== undefined && previous.normalized === token.normalized
        if (current === undefined) {
          groups.set(token.normalized, {
            display: token.text,
            count: 1,
            first: token.position,
            adjacent: adjacent ? 1 : 0,
          })
          return
        }
        current.count += 1
        if (adjacent) current.adjacent += 1
      })
      const repeated = [...groups.values()]
        .filter((group) => group.count >= minimum)
        .sort((left, right) => right.count - left.count || left.first - right.first)
      const occurrences = repeated.reduce((sum, group) => sum + group.count, 0)
      const rows = repeated.map((group) => [
        group.display,
        String(group.count),
        String(group.first),
        group.adjacent > 0 ? String(group.adjacent) : "—",
      ])
      return {
        primaryText:
          repeated.length === 0
            ? "No repeated words at this threshold."
            : repeated
                .map((group) => `${group.display}\t× ${group.count}\tfirst at ${group.first}`)
                .join("\n"),
        blocks: [
          B.metric("Repeated words", String(repeated.length), {
            caption: `${plural(occurrences, "occurrence")} · showing words used ${minimum}+ times`,
          }),
          ...(repeated.length === 0
            ? [
                B.notice(
                  "info",
                  "No word meets the threshold.",
                  "Lower Show at least to two, turn off Ignore case, or check that the text is long enough.",
                ),
              ]
            : [
                B.table(
                  [
                    "Word",
                    { label: "Count", align: "end" },
                    { label: "First at", align: "end" },
                    { label: "Adjacent", align: "end" },
                  ],
                  rows,
                  {
                    title: "Repeated words, most frequent first",
                    csvName: "repeated-words.csv",
                  },
                ),
              ]),
        ],
      }
    }

    const length = Math.min(8, Math.max(2, Math.round(values.phraseLength)))
    const groups = new Map<string, { display: string; count: number; first: number }>()
    for (let start = 0; start + length <= tokens.length; start += 1) {
      const window = tokens.slice(start, start + length)
      const firstToken = window[0]
      if (firstToken === undefined) continue
      const key = window.map((token) => token.normalized).join("\u0001")
      const display = window.map((token) => token.text).join(" ")
      const current = groups.get(key)
      if (current === undefined) {
        groups.set(key, { display, count: 1, first: firstToken.position })
      } else {
        current.count += 1
      }
    }
    const repeated = [...groups.values()]
      .filter((group) => group.count >= minimum)
      .sort((left, right) => right.count - left.count || left.first - right.first)
    const occurrences = repeated.reduce((sum, group) => sum + group.count, 0)
    return {
      primaryText:
        repeated.length === 0
          ? "No repeated phrases at this threshold."
          : repeated
              .map((group) => `${group.display}\t× ${group.count}\tfirst at ${group.first}`)
              .join("\n"),
      blocks: [
        B.metric("Repeated phrases", String(repeated.length), {
          caption: `${plural(occurrences, "occurrence")} · ${length}-word phrases · ${plural(tokens.length, "word")}`,
        }),
        ...(repeated.length === 0
          ? [
              B.notice(
                "info",
                "No phrase meets the threshold.",
                "A longer phrase is less likely to repeat. Lower Words per phrase or Show at least and try again.",
              ),
            ]
          : [
              B.table(
                [
                  "Phrase",
                  { label: "Count", align: "end" },
                  { label: "First at", align: "end" },
                  { label: "Words", align: "end" },
                ],
                repeated.map((group) => [
                  group.display,
                  String(group.count),
                  String(group.first),
                  String(length),
                ]),
                {
                  title: `Repeated ${length}-word phrases, most frequent first`,
                  csvName: "repeated-phrases.csv",
                },
              ),
            ]),
      ],
    }
  },
})
