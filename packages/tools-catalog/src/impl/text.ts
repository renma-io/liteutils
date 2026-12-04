import {
  defineGeneratorTool,
  defineTextTool,
  escapeHtml,
  fail,
  optionBoolean,
  optionNumber,
  optionString,
} from "./core.ts"
import type { ToolModule } from "../index.ts"

/* -------------------------------------------------------------------------- */
/* Shared text helpers                                                        */
/* -------------------------------------------------------------------------- */

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

const wordList = (text: string): ReadonlyArray<string> => text.match(WORD_PATTERN) ?? []

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

const sentenceTotal = (text: string): number => {
  const normalized = text.replace(/\s+/gu, " ").trim()
  if (normalized.length === 0) return 0
  const parts = normalized.split(/(?<=[.!?…])\s+/u).filter((part) => /[\p{L}\p{N}]/u.test(part))
  return parts.length === 0 ? (wordList(normalized).length > 0 ? 1 : 0) : parts.length
}

const paragraphTotal = (text: string): number =>
  text
    .replace(/\r\n?/gu, "\n")
    .split(/\n[ \t]*\n/)
    .filter((paragraph) => paragraph.trim().length > 0).length

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min"
  const total = Math.max(1, Math.round(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${total} sec`
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`
}

const asciiFold = (value: string): string => {
  const replacements: ReadonlyArray<readonly [RegExp, string]> = [
    [/ß/g, "ss"],
    [/Æ/g, "AE"],
    [/æ/g, "ae"],
    [/Œ/g, "OE"],
    [/œ/g, "oe"],
    [/Ø/g, "O"],
    [/ø/g, "o"],
    [/Ł/g, "L"],
    [/ł/g, "l"],
    [/Đ/g, "D"],
    [/đ/g, "d"],
    [/Ð/g, "D"],
    [/ð/g, "d"],
    [/Þ/g, "Th"],
    [/þ/g, "th"],
  ]
  let folded = value
  for (const [pattern, replacement] of replacements) {
    folded = folded.replace(pattern, replacement)
  }
  return folded.normalize("NFKD").replace(/\p{M}/gu, "")
}

const capitalizeWord = (word: string): string => {
  const characters = Array.from(word)
  const first = characters[0]
  return first === undefined ? word : first.toLocaleUpperCase() + characters.slice(1).join("")
}

const titleCase = (value: string): string =>
  value.replace(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu, (word) =>
    capitalizeWord(word.toLocaleLowerCase()),
  )

const sentenceCase = (value: string): string =>
  value
    .toLocaleLowerCase()
    .replace(
      /(^|[.!?…]["'”’)]?\s+|\n+)(\p{L})/gu,
      (_match: string, lead: string, letter: string) => `${lead}${letter.toLocaleUpperCase()}`,
    )

const codeWords = (value: string): ReadonlyArray<string> =>
  asciiFold(value)
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/['’]/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .map((word) => word.toLocaleLowerCase())

const codeCase = (value: string, mode: string): string => {
  const words = codeWords(value)
  switch (mode) {
    case "camel":
      return words.map((word, index) => (index === 0 ? word : capitalizeWord(word))).join("")
    case "snake":
      return words.join("_")
    case "kebab":
      return words.join("-")
    case "constant":
      return words.map((word) => word.toLocaleUpperCase()).join("_")
    default:
      return words.join("")
  }
}

/* -------------------------------------------------------------------------- */
/* Word Tally                                                                 */
/* -------------------------------------------------------------------------- */

const wordCount = defineTextTool(
  "word-count",
  (text, input) => {
    const wpm = Math.max(1, optionNumber(input, "wpm", 200))
    const normalized = text.replace(/\r\n?/gu, "\n")
    const words = wordList(normalized).length
    const characters = graphemes(normalized).length
    const charactersWithoutSpaces = graphemes(normalized.replace(/\s/gu, "")).length
    return [
      `Words: ${words}`,
      `Characters (with spaces): ${characters}`,
      `Characters (without spaces): ${charactersWithoutSpaces}`,
      `Sentences: ${sentenceTotal(normalized)}`,
      `Paragraphs: ${paragraphTotal(normalized)}`,
      `Reading time: ${formatDuration((words / wpm) * 60)} at ${wpm} wpm`,
    ].join("\n")
  },
  "Counted",
)

/* -------------------------------------------------------------------------- */
/* Case Shift                                                                 */
/* -------------------------------------------------------------------------- */

const caseConverter = defineTextTool(
  "case-converter",
  (text, input) => {
    switch (optionString(input, "mode", "title")) {
      case "upper":
        return text.toLocaleUpperCase()
      case "lower":
        return text.toLocaleLowerCase()
      case "sentence":
        return sentenceCase(text)
      case "camel":
      case "snake":
      case "kebab":
      case "constant":
        return codeCase(text, optionString(input, "mode", "title"))
      default:
        return titleCase(text)
    }
  },
  "Converted",
)

/* -------------------------------------------------------------------------- */
/* Find & Replace                                                             */
/* -------------------------------------------------------------------------- */

const sanitizeFlags = (raw: string, all: boolean): string => {
  const flags = [...new Set(raw.replace(/[^dgimsuvy]/gu, "").split(""))]
  if (all) {
    if (!flags.includes("g")) flags.push("g")
    return flags.join("")
  }
  return flags.filter((flag) => flag !== "g").join("")
}

const findReplace = defineTextTool(
  "find-replace",
  (text, input) => {
    const search = optionString(input, "search", "")
    const replacement = optionString(input, "replace", "")
    const all = optionBoolean(input, "all", true)
    if (search.length === 0) return fail("Add the text you want to find first.")

    let result = text
    let count = 0

    if (optionString(input, "mode", "plain") === "regex") {
      let pattern: RegExp
      try {
        pattern = new RegExp(search, sanitizeFlags(optionString(input, "flags", "gi"), all))
      } catch (cause) {
        const detail = cause instanceof Error ? ` ${cause.message}` : ""
        return fail(`That regular expression could not be read.${detail}`)
      }
      const matches = text.match(pattern)
      count = matches === null ? 0 : matches.length
      result = text.replace(pattern, replacement)
    } else if (all) {
      count = text.split(search).length - 1
      result = text.split(search).join(replacement)
    } else {
      const index = text.indexOf(search)
      if (index !== -1) {
        count = 1
        result = text.slice(0, index) + replacement + text.slice(index + search.length)
      }
    }

    return [result, "", `Replaced ${count} ${count === 1 ? "occurrence" : "occurrences"}.`].join(
      "\n",
    )
  },
  "Replaced",
)

/* -------------------------------------------------------------------------- */
/* Line Dedupe                                                                */
/* -------------------------------------------------------------------------- */

const removeDuplicateLines = defineTextTool(
  "remove-duplicate-lines",
  (text, input) => {
    const trim = optionBoolean(input, "trim", false)
    const ignoreCase = optionBoolean(input, "ignoreCase", false)
    const seen = new Set<string>()
    const kept: string[] = []
    for (const rawLine of text.split(/\r?\n/)) {
      const line = trim ? rawLine.trim() : rawLine
      const key = ignoreCase ? line.toLocaleLowerCase() : line
      if (seen.has(key)) continue
      seen.add(key)
      kept.push(line)
    }
    return kept.join("\n")
  },
  "Deduped",
)

/* -------------------------------------------------------------------------- */
/* Line Sort                                                                  */
/* -------------------------------------------------------------------------- */

const firstNumber = (line: string): number => {
  const match = line.match(/[-+]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)/u)
  if (match === null) return Number.POSITIVE_INFINITY
  const value = Number.parseFloat(match[0].replaceAll(",", ""))
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY
}

const sortLines = defineTextTool(
  "sort-lines",
  (text, input) => {
    const order = optionString(input, "order", "alphabetical")
    const direction = optionString(input, "direction", "asc")
    const ignoreCase = optionBoolean(input, "ignoreCase", false)
    const collator = new Intl.Collator("en", {
      numeric: order === "natural",
      sensitivity: ignoreCase ? "base" : "variant",
    })
    const lines = text.split(/\r?\n/)
    const sorted = lines
      .map((line, index) => ({ line, index }))
      .sort((left, right) => {
        let comparison: number
        switch (order) {
          case "natural":
            comparison = collator.compare(left.line, right.line)
            break
          case "length":
            comparison =
              graphemes(left.line).length - graphemes(right.line).length ||
              collator.compare(left.line, right.line)
            break
          case "numeric":
            comparison = firstNumber(left.line) - firstNumber(right.line)
            if (comparison === 0) comparison = collator.compare(left.line, right.line)
            break
          default:
            comparison = collator.compare(left.line, right.line)
        }
        if (comparison === 0) comparison = left.index - right.index
        return direction === "desc" ? -comparison : comparison
      })
      .map((entry) => entry.line)
    return sorted.join("\n")
  },
  "Sorted",
)

/* -------------------------------------------------------------------------- */
/* Markdown                                                                   */
/* -------------------------------------------------------------------------- */

const HR_PATTERN = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/u

const isBlank = (line: string): boolean => line.trim().length === 0

const splitTableRow = (line: string): ReadonlyArray<string> => {
  const trimmed = line.trim()
  const withoutEdges = trimmed.replace(/^\|/u, "").replace(/\|$/u, "")
  return withoutEdges.split("|").map((cell) => cell.trim())
}

const isTableSeparator = (line: string): boolean =>
  /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/u.test(line)

const alignmentOf = (cell: string): "left" | "center" | "right" | "none" => {
  const trimmed = cell.trim()
  const left = trimmed.startsWith(":")
  const right = trimmed.endsWith(":")
  if (left && right) return "center"
  if (right) return "right"
  if (left) return "left"
  return "none"
}

const alignmentAttribute = (alignment: "left" | "center" | "right" | "none"): string =>
  alignment === "none" ? "" : ` style="text-align: ${alignment}"`

const sanitizeUrl = (value: string): string | null => {
  const url = value.trim()
  const lower = url.toLowerCase()
  if (lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("#")) {
    return url
  }
  return null
}

interface InlineStash {
  readonly token: string
  readonly html: string
}

const restoreStashes = (value: string, stashes: ReadonlyArray<InlineStash>): string =>
  stashes.reduce((current, stash) => current.replaceAll(stash.token, stash.html), value)

const inlineMarkdown = (raw: string): string => {
  const codeStashes: InlineStash[] = []
  const linkStashes: InlineStash[] = []
  let value = escapeHtml(raw)

  value = value.replace(/`([^`\n]+)`/gu, (_match: string, code: string) => {
    const token = `\u0000c${codeStashes.length}\u0000`
    codeStashes.push({ token, html: `<code>${code}</code>` })
    return token
  })

  value = value.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/gu,
    (_match: string, label: string, rawUrl: string) => {
      const url = sanitizeUrl(rawUrl)
      if (url === null) return label
      const token = `\u0000l${linkStashes.length}\u0000`
      const external = url.startsWith("#") ? "" : ' target="_blank" rel="noopener noreferrer"'
      linkStashes.push({ token, html: `<a href="${url}"${external}>${label}</a>` })
      return token
    },
  )

  value = value
    .replace(/\*\*([^*]+)\*\*/gu, "<strong>$1</strong>")
    .replace(/__([^_]+)__/gu, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/gu, "<em>$1</em>")
    .replace(/_([^_\n]+)_/gu, "<em>$1</em>")

  value = restoreStashes(value, linkStashes)
  value = restoreStashes(value, codeStashes)
  return value
}

const indentOf = (line: string): number => {
  const match = line.match(/^[ \t]*/u)
  if (match === null) return 0
  return match[0].replaceAll("\t", "    ").length
}

const lineStartsBlock = (line: string, next: string | undefined): boolean => {
  if (isBlank(line)) return true
  if (/^\s{0,3}#{1,6}\s+/u.test(line)) return true
  if (/^\s{0,3}(`{3,}|~{3,})/u.test(line)) return true
  if (HR_PATTERN.test(line)) return true
  if (/^\s{0,3}>/u.test(line)) return true
  if (/^\s*(?:[-*+]|\d+[.)])\s+/u.test(line)) return true
  if (line.includes("|") && next !== undefined && isTableSeparator(next)) return true
  return false
}

interface RenderedList {
  readonly html: string
  readonly next: number
}

const renderList = (
  lines: ReadonlyArray<string>,
  start: number,
  ordered: boolean,
): RenderedList => {
  const first = lines[start] ?? ""
  const baseIndent = indentOf(first)
  const itemPattern = ordered ? /^(\s*)\d+[.)]\s+(.*)$/u : /^(\s*)[-*+]\s+(.*)$/u
  const items: string[] = []
  let index = start

  while (index < lines.length) {
    const line = lines[index] ?? ""
    const match = itemPattern.exec(line)
    if (match === null || indentOf(line) !== baseIndent) break
    const content = match[2] ?? ""
    index += 1
    const continuation: string[] = []

    while (index < lines.length) {
      const nextLine = lines[index] ?? ""
      if (isBlank(nextLine)) {
        const following = lines[index + 1]
        if (following === undefined || indentOf(following) <= baseIndent) break
        continuation.push("")
        index += 1
        continue
      }
      if (indentOf(nextLine) <= baseIndent) break
      continuation.push(nextLine.slice(Math.min(baseIndent + 2, nextLine.length)))
      index += 1
    }

    let item = inlineMarkdown(content)
    if (continuation.length > 0) {
      const extra = renderBlocks(continuation).trim()
      if (extra.length > 0) item += `\n${extra}`
    }
    items.push(`<li>${item}</li>`)
  }

  const tag = ordered ? "ol" : "ul"
  return { html: `<${tag}>\n${items.join("\n")}\n</${tag}>`, next: index }
}

function renderBlocks(lines: ReadonlyArray<string>): string {
  const blocks: string[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index] ?? ""
    if (isBlank(line)) {
      index += 1
      continue
    }

    const fence = /^\s{0,3}(`{3,}|~{3,})\s*(\S*)\s*$/u.exec(line)
    if (fence !== null) {
      const marker = fence[1] ?? "```"
      const language = fence[2] ?? ""
      const fenceCharacter = marker.charAt(0)
      const closing = new RegExp(
        `^\\s{0,3}${fenceCharacter === "`" ? "`" : "~"}{${marker.length},}\\s*$`,
        "u",
      )
      const code: string[] = []
      index += 1
      while (index < lines.length && !closing.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "")
        index += 1
      }
      if (index < lines.length) index += 1
      const safeLanguage = /^[A-Za-z0-9_+-]+$/u.test(language) ? language : ""
      const languageClass = safeLanguage.length > 0 ? ` class="language-${safeLanguage}"` : ""
      blocks.push(`<pre><code${languageClass}>${escapeHtml(code.join("\n"))}</code></pre>`)
      continue
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*)$/u.exec(line)
    if (heading !== null) {
      const level = heading[1]?.length ?? 1
      const content = (heading[2] ?? "").replace(/\s+#+\s*$/u, "")
      blocks.push(`<h${level}>${inlineMarkdown(content)}</h${level}>`)
      index += 1
      continue
    }

    if (HR_PATTERN.test(line)) {
      blocks.push("<hr />")
      index += 1
      continue
    }

    const nextLine = lines[index + 1]
    if (line.includes("|") && nextLine !== undefined && isTableSeparator(nextLine)) {
      const headerCells = splitTableRow(line)
      const separatorCells = splitTableRow(nextLine)
      const alignments = separatorCells.map(alignmentOf)
      const columnCount = Math.max(headerCells.length, separatorCells.length)
      const header = Array.from({ length: columnCount }, (_, column) => {
        const cell = headerCells[column] ?? ""
        const alignment = alignments[column] ?? "none"
        return `<th${alignmentAttribute(alignment)}>${inlineMarkdown(cell)}</th>`
      }).join("")
      const rows: string[] = []
      index += 2
      while (index < lines.length) {
        const rowLine = lines[index] ?? ""
        if (isBlank(rowLine) || !rowLine.includes("|")) break
        const cells = splitTableRow(rowLine)
        const row = Array.from({ length: columnCount }, (_, column) => {
          const alignment = alignments[column] ?? "none"
          return `<td${alignmentAttribute(alignment)}>${inlineMarkdown(cells[column] ?? "")}</td>`
        }).join("")
        rows.push(`<tr>${row}</tr>`)
        index += 1
      }
      blocks.push(
        `<table>\n<thead>\n<tr>${header}</tr>\n</thead>\n<tbody>\n${rows.join("\n")}\n</tbody>\n</table>`,
      )
      continue
    }

    if (/^\s{0,3}>/u.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^\s{0,3}>/u.test(lines[index] ?? "")) {
        quote.push((lines[index] ?? "").replace(/^\s{0,3}>\s?/u, ""))
        index += 1
      }
      blocks.push(`<blockquote>\n${renderBlocks(quote)}\n</blockquote>`)
      continue
    }

    const unordered = /^\s*[-*+]\s+/u.test(line)
    const ordered = /^\s*\d+[.)]\s+/u.test(line)
    if (unordered || ordered) {
      const list = renderList(lines, index, ordered)
      blocks.push(list.html)
      index = list.next
      continue
    }

    const paragraph: string[] = [line]
    index += 1
    while (index < lines.length) {
      const continuation = lines[index] ?? ""
      if (lineStartsBlock(continuation, lines[index + 1])) break
      paragraph.push(continuation)
      index += 1
    }
    blocks.push(`<p>${paragraph.map(inlineMarkdown).join("\n")}</p>`)
  }

  return blocks.join("\n")
}

const renderMarkdown = (source: string): string =>
  renderBlocks(source.replace(/\r\n?/gu, "\n").split("\n"))

const markdownPreview = defineTextTool(
  "markdown-preview",
  (text) => renderMarkdown(text),
  "Rendered",
)

const markdownToHtml = defineTextTool(
  "markdown-to-html",
  (text, input) => {
    const title = optionString(input, "title", "").trim() || "Markdown document"
    const body = renderMarkdown(text)
    return [
      "<!doctype html>",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8" />',
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      `<title>${escapeHtml(title)}</title>`,
      "<style>",
      "  :root { color-scheme: light dark; }",
      "  body { max-width: 44rem; margin: 3rem auto; padding: 0 1.25rem; background: #f4f0e8; color: #211d17; font: 16px/1.65 system-ui, sans-serif; }",
      "  h1, h2, h3, h4, h5, h6 { line-height: 1.2; margin: 1.6em 0 0.5em; }",
      "  a { color: #2a7f78; }",
      "  code { background: #ede6d8; border-radius: 3px; padding: 0.1em 0.3em; font-family: ui-monospace, monospace; }",
      "  pre { overflow-x: auto; background: #ede6d8; border-radius: 6px; padding: 1rem; }",
      "  pre code { background: transparent; padding: 0; }",
      "  blockquote { border-left: 3px solid #c9bfae; margin-left: 0; padding-left: 1rem; color: #5c554a; }",
      "  table { border-collapse: collapse; width: 100%; }",
      "  th, td { border: 1px solid #c9bfae; padding: 0.4rem 0.6rem; text-align: left; }",
      "  hr { border: 0; border-top: 1px solid #c9bfae; }",
      "</style>",
      "</head>",
      "<body>",
      "<main>",
      body,
      "</main>",
      "</body>",
      "</html>",
    ].join("\n")
  },
  "Converted",
)

/* -------------------------------------------------------------------------- */
/* Slug Maker                                                                 */
/* -------------------------------------------------------------------------- */

const slugGenerator = defineTextTool(
  "slug-generator",
  (text, input) => {
    const separator = optionString(input, "separator", "-") === "_" ? "_" : "-"
    const slug = asciiFold(text)
      .toLocaleLowerCase()
      .replace(/&/gu, " and ")
      .replace(/['’]/gu, "")
      .replace(/[^a-z0-9]+/gu, separator)
      .split(separator)
      .filter((part) => part.length > 0)
      .join(separator)
    return slug.length > 0 ? slug : "Add a title or phrase to make a slug."
  },
  "Slugged",
)

/* -------------------------------------------------------------------------- */
/* Reading Time                                                               */
/* -------------------------------------------------------------------------- */

const readingTime = defineTextTool(
  "reading-time",
  (text, input) => {
    const wpm = Math.max(1, optionNumber(input, "wpm", 200))
    const speakingWpm = Math.max(1, optionNumber(input, "speakingWpm", 130))
    const words = wordList(text).length
    return [
      `Words: ${words}`,
      `Reading: ${formatDuration((words / wpm) * 60)} (${wpm} wpm)`,
      `Speaking: ${formatDuration((words / speakingWpm) * 60)} (${speakingWpm} wpm)`,
    ].join("\n")
  },
  "Estimated",
)

/* -------------------------------------------------------------------------- */
/* Study Cards                                                                */
/* -------------------------------------------------------------------------- */

interface Flashcard {
  readonly question: string
  readonly answer: string
}

const flashcards = defineTextTool(
  "flashcards",
  (text, input) => {
    const separator = optionString(input, "separator", "|") || "|"
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    const cards: Flashcard[] = []
    for (const line of lines) {
      const splitAt = line.indexOf(separator)
      if (splitAt === -1) continue
      const question = line.slice(0, splitAt).trim()
      const answer = line.slice(splitAt + separator.length).trim()
      if (question.length === 0) continue
      cards.push({ question, answer })
    }
    const skipped = lines.length - cards.length
    if (cards.length === 0) {
      return "Add one card per line as: question | answer"
    }
    const preview = cards
      .map((card, index) => `${index + 1}. ${card.question}\n   ${card.answer || "—"}`)
      .join("\n\n")
    const note = skipped > 0 ? ` · ${skipped} line${skipped === 1 ? "" : "s"} skipped` : ""
    return [
      `Deck preview: ${cards.length} card${cards.length === 1 ? "" : "s"}${note}`,
      "",
      preview,
      "",
      "Preview only. Copy the cards if you want to keep them.",
    ].join("\n")
  },
  "Parsed",
)

/* -------------------------------------------------------------------------- */
/* Placeholder Text                                                           */
/* -------------------------------------------------------------------------- */

const LOREM_SENTENCES: ReadonlyArray<string> = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Cras mattis consectetur purus sit amet fermentum.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Maecenas faucibus mollis interdum.",
  "Vestibulum id ligula porta felis euismod semper.",
]

const loremIpsum = defineGeneratorTool(
  "lorem-ipsum",
  (input) => {
    const paragraphs = Math.min(50, Math.max(1, Math.floor(optionNumber(input, "paragraphs", 3))))
    const sentences = Math.min(
      20,
      Math.max(1, Math.floor(optionNumber(input, "sentencesPerParagraph", 4))),
    )
    const fillerCount = LOREM_SENTENCES.length - 1
    const blocks: string[] = []
    for (let paragraph = 0; paragraph < paragraphs; paragraph += 1) {
      const block: string[] = []
      for (let sentence = 0; sentence < sentences; sentence += 1) {
        if (paragraph === 0 && sentence === 0) {
          block.push(LOREM_SENTENCES[0] ?? "")
          continue
        }
        const offset = (paragraph * sentences + sentence) % fillerCount
        block.push(LOREM_SENTENCES[1 + offset] ?? "")
      }
      blocks.push(block.join(" "))
    }
    return blocks.join("\n\n")
  },
  "Generated",
)

/* -------------------------------------------------------------------------- */
/* Text Cleaner                                                               */
/* -------------------------------------------------------------------------- */

const cleanPunctuation = (line: string): string =>
  line
    .replace(/[\u2018\u2019\u201A\u201B]/gu, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/gu, '"')
    .replace(/[\u2013\u2014\u2015]/gu, "-")
    .replace(/\u2026/gu, "...")
    .replace(/\u00A0/gu, " ")
    .replace(/[\u200B-\u200D\uFEFF]/gu, "")

const textCleaner = defineTextTool(
  "text-cleaner",
  (text, input) => {
    const trimLines = optionBoolean(input, "trim", true)
    const removeEmpty = optionBoolean(input, "removeEmpty", true)
    const punctuation = optionBoolean(input, "punctuation", true)
    const collapseSpaces = optionBoolean(input, "collapseSpaces", true)
    const dedupe = optionBoolean(input, "dedupe", true)
    const sort = optionBoolean(input, "sort", false)

    let lines = text.replace(/\r\n?/gu, "\n").split("\n")
    if (trimLines) lines = lines.map((line) => line.trim())
    if (punctuation) lines = lines.map(cleanPunctuation)
    if (collapseSpaces) lines = lines.map((line) => line.replace(/[ \t]+/gu, " "))
    if (removeEmpty) lines = lines.filter((line) => line.length > 0)
    if (dedupe) lines = [...new Set(lines)]
    if (sort) lines = [...lines].sort((left, right) => left.localeCompare(right, "en"))
    return lines.join("\n")
  },
  "Cleaned",
)

/* -------------------------------------------------------------------------- */
/* Modules                                                                    */
/* -------------------------------------------------------------------------- */

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "word-count": wordCount,
  "case-converter": caseConverter,
  "find-replace": findReplace,
  "remove-duplicate-lines": removeDuplicateLines,
  "sort-lines": sortLines,
  "markdown-preview": markdownPreview,
  "markdown-to-html": markdownToHtml,
  "slug-generator": slugGenerator,
  "reading-time": readingTime,
  flashcards,
  "lorem-ipsum": loremIpsum,
  "text-cleaner": textCleaner,
}
