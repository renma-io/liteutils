/**
 * Turn invisible whitespace into visible markers without changing the number
 * of lines. The markers are presentation only; the original text is untouched.
 */

export interface WhitespaceOptions {
  readonly showSpaces: boolean
  readonly showTabs: boolean
  readonly showLineEndings: boolean
  readonly highlightTrailing: boolean
}

export interface WhitespaceStats {
  readonly lines: number
  readonly spaces: number
  readonly tabs: number
  readonly trailingLines: number
  readonly crlf: number
  readonly nonBreaking: number
}

export interface WhitespaceResult {
  readonly text: string
  readonly stats: WhitespaceStats
}

const SPACE = "·"
const TAB = "→"
const TRAILING_SPACE = "␠"
const TRAILING_TAB = "⇥"
const NON_BREAKING = "⍽"
const LF = "␊"
const CR = "␍"

const markerForCodePoint = (character: string): string =>
  `⟦U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}⟧`

export const visualizeWhitespace = (
  source: string,
  options: WhitespaceOptions,
): WhitespaceResult => {
  const endsWithNewline = source.endsWith("\n")
  const rawLines = source.split("\n")
  const lines = endsWithNewline ? rawLines.slice(0, -1) : rawLines
  let spaces = 0
  let tabs = 0
  let trailingLines = 0
  let crlf = 0
  let nonBreaking = 0

  const rendered = lines.map((raw, index) => {
    let line = raw
    let carriageReturn = false
    if (line.endsWith("\r")) {
      line = line.slice(0, -1)
      carriageReturn = true
      crlf += 1
    }
    const stripped = line.replace(/[ \t]+$/u, "")
    const trailingStart = stripped.length
    if (trailingStart < line.length) trailingLines += 1
    let output = ""
    for (let position = 0; position < line.length; position += 1) {
      const character = line[position] ?? ""
      const trailing = position >= trailingStart
      if (character === " ") {
        spaces += 1
        output +=
          options.highlightTrailing && trailing ? TRAILING_SPACE : options.showSpaces ? SPACE : " "
      } else if (character === "\t") {
        tabs += 1
        output +=
          options.highlightTrailing && trailing ? TRAILING_TAB : options.showTabs ? TAB : "\t"
      } else if (character === "\u00a0") {
        nonBreaking += 1
        output += NON_BREAKING
      } else if (character === "\r") {
        if (options.showLineEndings) output += CR
      } else if (/\s/u.test(character)) {
        output += markerForCodePoint(character)
      } else {
        output += character
      }
    }
    const hasNewline = index < lines.length - 1 || endsWithNewline
    if (hasNewline && options.showLineEndings) {
      output += carriageReturn ? `${CR}${LF}` : LF
    }
    return output
  })

  return {
    text: rendered.join("\n"),
    stats: {
      lines: source.length === 0 ? 0 : rawLines.length,
      spaces,
      tabs,
      trailingLines,
      crlf,
      nonBreaking,
    },
  }
}
