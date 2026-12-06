/**
 * The frozen legacy Markdown renderer from `impl/text.ts`.
 *
 * It escapes all HTML first, then recognises the small GitHub-flavoured
 * subset the old preview supported: headings, fences, lists, quotes, rules,
 * tables, emphasis, inline code and http(s) links. It stays synchronous and
 * free of a Markdown dependency so the preview works during prerender.
 */

const HR_PATTERN = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/u

const isBlank = (line: string): boolean => line.trim().length === 0

export const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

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
  const codeStashes: Array<InlineStash> = []
  const linkStashes: Array<InlineStash> = []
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
  const items: Array<string> = []
  let index = start

  while (index < lines.length) {
    const line = lines[index] ?? ""
    const match = itemPattern.exec(line)
    if (match === null || indentOf(line) !== baseIndent) break
    const content = match[2] ?? ""
    index += 1
    const continuation: Array<string> = []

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
  const rendered: Array<string> = []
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
      const code: Array<string> = []
      index += 1
      while (index < lines.length && !closing.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "")
        index += 1
      }
      if (index < lines.length) index += 1
      const safeLanguage = /^[A-Za-z0-9_+-]+$/u.test(language) ? language : ""
      const languageClass = safeLanguage.length > 0 ? ` class="language-${safeLanguage}"` : ""
      rendered.push(`<pre><code${languageClass}>${escapeHtml(code.join("\n"))}</code></pre>`)
      continue
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*)$/u.exec(line)
    if (heading !== null) {
      const level = heading[1]?.length ?? 1
      const content = (heading[2] ?? "").replace(/\s+#+\s*$/u, "")
      rendered.push(`<h${level}>${inlineMarkdown(content)}</h${level}>`)
      index += 1
      continue
    }

    if (HR_PATTERN.test(line)) {
      rendered.push("<hr />")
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
      const rows: Array<string> = []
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
      rendered.push(
        `<table>\n<thead>\n<tr>${header}</tr>\n</thead>\n<tbody>\n${rows.join("\n")}\n</tbody>\n</table>`,
      )
      continue
    }

    if (/^\s{0,3}>/u.test(line)) {
      const quote: Array<string> = []
      while (index < lines.length && /^\s{0,3}>/u.test(lines[index] ?? "")) {
        quote.push((lines[index] ?? "").replace(/^\s{0,3}>\s?/u, ""))
        index += 1
      }
      rendered.push(`<blockquote>\n${renderBlocks(quote)}\n</blockquote>`)
      continue
    }

    const unordered = /^\s*[-*+]\s+/u.test(line)
    const ordered = /^\s*\d+[.)]\s+/u.test(line)
    if (unordered || ordered) {
      const list = renderList(lines, index, ordered)
      rendered.push(list.html)
      index = list.next
      continue
    }

    const paragraph: Array<string> = [line]
    index += 1
    while (index < lines.length) {
      const continuation = lines[index] ?? ""
      if (lineStartsBlock(continuation, lines[index + 1])) break
      paragraph.push(continuation)
      index += 1
    }
    rendered.push(`<p>${paragraph.map(inlineMarkdown).join("\n")}</p>`)
  }

  return rendered.join("\n")
}

export const renderMarkdown = (source: string): string =>
  renderBlocks(source.replace(/\r\n?/gu, "\n").split("\n"))
