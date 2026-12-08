/**
 * Text, Markdown and HTML arrive as three source types but share one plain
 * layout document. HTML is reduced to a small Markdown-shaped line list, so
 * the renderer and the preview never disagree about where paragraphs go.
 * Nothing here renders HTML or CSS: the PDF is a clean text document, which
 * is the honest local-only contract of this compute page.
 */

export type LineStyle = "body" | "heading1" | "heading2" | "heading3" | "mono"

export interface DocumentLine {
  readonly text: string
  readonly style: LineStyle
}

export interface ParsedDocument {
  readonly lines: ReadonlyArray<DocumentLine>
  readonly characters: number
  readonly words: number
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  copy: "©",
  reg: "®",
  trade: "™",
}

export const decodeEntities = (value: string): string =>
  value.replace(/&(#x?[0-9a-f]+|[a-z]+);/giu, (match, name: string) => {
    const lower = name.toLowerCase()
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16)
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match
    }
    return ENTITIES[lower] ?? match
  })

/** A deliberately small tag pass: block boundaries and list markers survive. */
export const htmlToMarkdownLines = (html: string): string =>
  decodeEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/giu, "")
      .replace(/<style\b[\s\S]*?<\/style>/giu, "")
      .replace(/<!--[\s\S]*?-->/gu, "")
      .replace(/<br\s*\/?>/giu, "\n")
      .replace(/<\/(?:p|div|section|article|blockquote|pre|tr)>/giu, "\n\n")
      .replace(/<\/(?:h[1-6])>/giu, "\n\n")
      .replace(/<h([1-6])\b[^>]*>/giu, (_match, level: string) => `${"#".repeat(Number(level))} `)
      .replace(/<li\b[^>]*>/giu, "- ")
      .replace(/<[^>]+>/gu, "")
      .replace(/\r\n?/gu, "\n")
      .replace(/\n{3,}/gu, "\n\n")
      .trim(),
  )

const inlineMarkdown = (value: string): string =>
  value
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gu, "$1 ($2)")
    .replace(/[*_~`]+/gu, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/gu, "$1")
    .trim()

const markdownLines = (markdown: string): ReadonlyArray<DocumentLine> => {
  const lines: Array<DocumentLine> = []
  let fenced = false
  for (const raw of markdown.replace(/\r\n?/gu, "\n").split("\n")) {
    const line = raw.trimEnd()
    if (/^\s*```/u.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) {
      lines.push({ text: line, style: "mono" })
      continue
    }
    if (line.trim().length === 0) {
      lines.push({ text: "", style: "body" })
      continue
    }
    const heading = /^\s*(#{1,6})\s+(.*)$/u.exec(line)
    if (heading !== null) {
      const level = heading[1]?.length ?? 1
      lines.push({
        text: inlineMarkdown(heading[2] ?? ""),
        style: level <= 1 ? "heading1" : level === 2 ? "heading2" : "heading3",
      })
      continue
    }
    const bullet = /^\s*[-*+]\s+(.*)$/u.exec(line)
    if (bullet !== null) {
      lines.push({ text: `• ${inlineMarkdown(bullet[1] ?? "")}`, style: "body" })
      continue
    }
    const ordered = /^\s*(\d+)[.)]\s+(.*)$/u.exec(line)
    if (ordered !== null) {
      lines.push({ text: `${ordered[1]}. ${inlineMarkdown(ordered[2] ?? "")}`, style: "body" })
      continue
    }
    const quote = /^\s*>\s?(.*)$/u.exec(line)
    if (quote !== null) {
      lines.push({ text: inlineMarkdown(quote[1] ?? ""), style: "body" })
      continue
    }
    lines.push({ text: inlineMarkdown(line), style: "body" })
  }
  return lines
}

const trimBlankEdges = (lines: ReadonlyArray<DocumentLine>): ReadonlyArray<DocumentLine> => {
  let start = 0
  let end = lines.length
  while (start < end && (lines[start]?.text ?? "").trim().length === 0) start += 1
  while (end > start && (lines[end - 1]?.text ?? "").trim().length === 0) end -= 1
  return lines.slice(start, end)
}

export const parseDocument = (
  source: "text" | "markdown" | "html",
  input: string,
): ParsedDocument => {
  const normalized = input.replace(/\r\n?/gu, "\n")
  const lines =
    source === "html"
      ? markdownLines(htmlToMarkdownLines(normalized))
      : source === "markdown"
        ? markdownLines(normalized)
        : normalized.split("\n").map((line) => ({ text: line.trimEnd(), style: "body" as const }))
  const kept = trimBlankEdges(lines)
  const text = kept.map((line) => line.text).join("\n")
  return {
    lines: kept,
    characters: text.length,
    words: text.split(/\s+/u).filter((word) => word.length > 0).length,
  }
}

export const documentText = (document: ParsedDocument): string =>
  document.lines.map((line) => line.text).join("\n")

/** Approximate page count for the live preview; the PDF action measures real glyphs. */
export const estimatedPages = (
  document: ParsedDocument,
  charactersPerLine: number,
  linesPerPage: number,
): number => {
  let used = 0
  for (const line of document.lines) {
    const units = line.style === "mono" ? 1 : line.style.startsWith("heading") ? 1.4 : 1
    used += Math.max(1, Math.ceil((line.text.length * units) / Math.max(1, charactersPerLine)))
    if (line.text.length === 0) used += 0.5
  }
  return Math.max(1, Math.ceil(used / Math.max(1, linesPerPage)))
}
