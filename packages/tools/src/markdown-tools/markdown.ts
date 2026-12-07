/**
 * Markdown helpers for the markdown-tools implementation.
 *
 * The HTML reader intentionally supports a small, documented subset rather
 * than pretending to be a browser parser: headings, paragraphs, strong/em,
 * inline code, pre blocks, links, images, flat ordered/unordered lists,
 * blockquotes, horizontal rules and line breaks. Script and style contents are
 * dropped, entities are decoded, and unsupported tags are unwrapped while
 * their text is kept. Tables are not converted to Markdown tables.
 */

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
}

export const decodeEntities = (value: string): string =>
  value
    .replace(/&#x([0-9a-f]+);/giu, (match, hex: string) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    })
    .replace(/&#(\d+);/gu, (match, decimal: string) => {
      const code = Number.parseInt(decimal, 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    })
    .replace(
      /&([a-z][a-z0-9]+);/giu,
      (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match,
    )

const safeHref = (value: string): boolean => {
  const href = value.trim().toLowerCase()
  if (href.length === 0) return false
  if (href.startsWith("javascript:") || href.startsWith("vbscript:") || href.startsWith("data:")) {
    return false
  }
  return /^(?:https?:|mailto:|#|\/|\.\.?\/)/u.test(href) || !/^[a-z][a-z0-9+.-]*:/u.test(href)
}

const escapeLinkUrl = (value: string): string =>
  /[\s()<>]/u.test(value) ? `<${value.replaceAll(">", "%3E")}>` : value

interface Stash {
  readonly token: string
  readonly markdown: string
}

const stashHtml = (
  html: string,
): { readonly text: string; readonly stashes: ReadonlyArray<Stash> } => {
  const stashes: Array<Stash> = []
  let text = html
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu, "")
  text = text.replace(
    /<pre\b([^>]*)>([\s\S]*?)<\/pre>/giu,
    (_match, attributes: string, inner: string) => {
      const codeMatch = /<code\b([^>]*)>([\s\S]*?)<\/code>/iu.exec(inner)
      const codeAttributes = codeMatch?.[1] ?? attributes
      const languageMatch = /(?:language-|lang-)([\w#+.-]+)/iu.exec(codeAttributes)
      const language = languageMatch?.[1] ?? ""
      const code = decodeEntities(
        (codeMatch?.[2] ?? inner).replace(/^\s*\n/u, "").replace(/\n\s*$/u, ""),
      )
      const token = `\u0000PRE${stashes.length}\u0000`
      stashes.push({
        token,
        markdown: `\n\n\`\`\`${language}\n${code}\n\`\`\`\n\n`,
      })
      return token
    },
  )
  text = text.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/giu, (_match, inner: string) => {
    const token = `\u0000CODE${stashes.length}\u0000`
    stashes.push({
      token,
      markdown: `\`${decodeEntities(inner).replaceAll("`", "\\`")}\``,
    })
    return token
  })
  return { text, stashes }
}

const ensureBlank = (out: string): string => {
  const trimmed = out.replace(/[ \t]+$/u, "")
  if (trimmed.length === 0) return ""
  if (trimmed.endsWith("\n\n")) return trimmed
  return trimmed.endsWith("\n") ? `${trimmed}\n` : `${trimmed}\n\n`
}

const ensureLine = (out: string): string => {
  const trimmed = out.replace(/[ \t]+$/u, "")
  if (trimmed.length === 0 || trimmed.endsWith("\n")) return trimmed
  return `${trimmed}\n`
}

export const htmlToMarkdown = (html: string, keepImages = true): string => {
  const { text, stashes } = stashHtml(html)
  let out = ""
  let heading = 0
  const lists: Array<"ul" | "ol"> = []
  const counters: Array<number> = []
  const links: Array<{ readonly href: string; readonly keep: boolean }> = []

  const block = (): void => {
    out = ensureBlank(out)
  }

  const tokenize = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/gu
  for (const match of text.matchAll(tokenize)) {
    const raw = match[0]
    if (raw.startsWith("<!--")) continue
    const tag = match[1]?.toLowerCase()
    const attributes = match[2] ?? ""
    const content = match[3]
    if (tag === undefined) {
      if (content !== undefined) {
        const cleaned = decodeEntities(content).replace(/\s+/gu, " ")
        out += cleaned
      }
      continue
    }
    const closing = raw.startsWith("</")
    if (heading > 0) {
      // Heading markers close before inline tags inside the heading are ignored.
      if (closing && tag === `h${heading}`) {
        out = ensureLine(out)
        block()
        heading = 0
        continue
      }
    }
    if (!closing && /^h[1-6]$/u.test(tag)) {
      heading = Number(tag.slice(1))
      block()
      out += `${"#".repeat(heading)} `
      continue
    }
    switch (tag) {
      case "strong":
      case "b":
        out += "**"
        break
      case "em":
      case "i":
        out += "_"
        break
      case "br":
        out += "  \n"
        break
      case "hr":
        block()
        out += "---"
        block()
        break
      case "p":
      case "div":
      case "section":
      case "article":
      case "header":
      case "footer":
      case "main":
      case "aside":
        if (closing) block()
        else block()
        break
      case "blockquote":
        block()
        if (!closing) out += "> "
        else block()
        break
      case "ul":
      case "ol":
        if (!closing) {
          block()
          lists.push(tag)
          counters.push(1)
        } else {
          lists.pop()
          counters.pop()
          block()
        }
        break
      case "li": {
        if (!closing) {
          out = ensureLine(out)
          const depth = Math.max(0, lists.length - 1)
          const marker = lists[lists.length - 1] === "ol" ? `${counters[depth] ?? 1}. ` : "- "
          counters[depth] = (counters[depth] ?? 1) + 1
          out += `${"  ".repeat(depth)}${marker}`
        } else {
          out = ensureLine(out)
        }
        break
      }
      case "a": {
        if (!closing) {
          const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/iu.exec(attributes)
          const value = href?.[1] ?? href?.[2] ?? href?.[3] ?? ""
          const keep = safeHref(value)
          links.push({ href: value, keep })
          if (keep) out += "["
        } else {
          const link = links.pop()
          if (link?.keep === true) out += `](${escapeLinkUrl(link.href)})`
        }
        break
      }
      case "img": {
        const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/iu.exec(attributes)
        const alt = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/iu.exec(attributes)
        const value = src?.[1] ?? src?.[2] ?? src?.[3] ?? ""
        const label = alt?.[1] ?? alt?.[2] ?? alt?.[3] ?? ""
        if (!keepImages) {
          out += decodeEntities(label)
        } else if (value.length > 0 && safeHref(value)) {
          out += `![${decodeEntities(label)}](${escapeLinkUrl(value)})`
        }
        break
      }
      case "pre":
      case "code":
        break
      default:
        break
    }
  }

  let markdown = out
    .replace(/[ \t]+\n/gu, "\n")
    .replace(/[ \t]{2,}/gu, " ")
    .replace(/\n{3,}/gu, "\n\n")
    .replace(/^\n+/u, "")
    .replace(/\n+$/u, "")
  for (const stash of stashes) markdown = markdown.replaceAll(stash.token, stash.markdown)
  return `${markdown.trim()}\n`
}

export const formatMarkdown = (source: string): string => {
  const lines = source.replace(/\r\n?/gu, "\n").split("\n")
  const result: Array<string> = []
  let fence: string | null = null
  let blank = false
  const pushBlank = (): void => {
    if (result.length > 0 && !blank) {
      result.push("")
      blank = true
    }
  }
  const push = (line: string): void => {
    result.push(line)
    blank = line.trim().length === 0
  }
  for (const raw of lines) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/u.exec(raw)
    if (fence !== null) {
      push(raw)
      if (fenceMatch !== null && raw.trim().startsWith(fence)) fence = null
      continue
    }
    if (fenceMatch !== null) {
      pushBlank()
      fence = fenceMatch[1] ?? "```"
      push(raw.trimEnd())
      continue
    }
    const hardBreak = / {2}$/u.test(raw)
    const trimmed = raw.replace(/[ \t]+$/u, "")
    if (trimmed.length === 0) {
      pushBlank()
      continue
    }
    let line = hardBreak ? `${trimmed}  ` : trimmed
    const heading = /^(#{1,6})\s*(.*?)\s*#*\s*$/u.exec(line)
    if (heading !== null) {
      const text = heading[2] ?? ""
      line = text.length === 0 ? (heading[1] ?? "#") : `${heading[1] ?? "#"} ${text}`
      push(line)
      pushBlank()
      continue
    }
    line = line.replace(/^(\s*)[*+]\s+/u, "$1- ")
    push(line)
  }
  const text = result
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .replace(/\n+$/u, "")
  return `${text}\n`
}

export type LinkKind = "link" | "image" | "reference" | "autolink" | "bare"

export interface ExtractedLink {
  readonly kind: LinkKind
  readonly text: string
  readonly url: string
}

const addLink = (found: Array<ExtractedLink>, seen: Set<string>, link: ExtractedLink): void => {
  if (link.url.length === 0 || seen.has(link.url)) return
  seen.add(link.url)
  found.push(link)
}

export const extractMarkdownLinks = (source: string, cap = 500): ReadonlyArray<ExtractedLink> => {
  const found: Array<ExtractedLink> = []
  const seen = new Set<string>()
  let fence: string | null = null
  for (const line of source.replace(/\r\n?/gu, "\n").split("\n")) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/u.exec(line)
    if (fence !== null) {
      if (fenceMatch !== null && line.trim().startsWith(fence)) fence = null
      continue
    }
    if (fenceMatch !== null) {
      fence = fenceMatch[1] ?? "```"
      continue
    }
    for (const match of line.matchAll(/(!?)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu)) {
      addLink(found, seen, {
        kind: match[1] === "!" ? "image" : "link",
        text: match[2] ?? "",
        url: match[3] ?? "",
      })
    }
    for (const match of line.matchAll(/^\s{0,3}\[([^\]]+)\]:\s*(\S+)/gu)) {
      addLink(found, seen, { kind: "reference", text: match[1] ?? "", url: match[2] ?? "" })
    }
    for (const match of line.matchAll(/<((?:https?|mailto):[^>\s]+)>/gu)) {
      addLink(found, seen, { kind: "autolink", text: match[1] ?? "", url: match[1] ?? "" })
    }
    const withoutAngle = line.replace(/<((?:https?|mailto):[^>\s]+)>/gu, " ")
    for (const match of withoutAngle.matchAll(/https?:\/\/[^\s<>)\]]+/gu)) {
      const url = (match[0] ?? "").replace(/[.,;:!?]+$/u, "")
      addLink(found, seen, { kind: "bare", text: url, url })
    }
    if (found.length >= cap) break
  }
  return found.slice(0, cap)
}

export const slugifyHeading = (value: string): string => {
  const text = value
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
    .replace(/[`*_~]/gu, "")
    .replace(/<[^>]+>/gu, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
  return text.length === 0 ? "section" : text
}

export interface TocEntry {
  readonly level: number
  readonly text: string
  readonly slug: string
}

export const markdownToc = (source: string, maxDepth = 3): ReadonlyArray<TocEntry> => {
  const entries: Array<TocEntry> = []
  const seen = new Map<string, number>()
  let fence: string | null = null
  for (const line of source.replace(/\r\n?/gu, "\n").split("\n")) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/u.exec(line)
    if (fence !== null) {
      if (fenceMatch !== null && line.trim().startsWith(fence)) fence = null
      continue
    }
    if (fenceMatch !== null) {
      fence = fenceMatch[1] ?? "```"
      continue
    }
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(line)
    if (match === null) continue
    const level = (match[1] ?? "#").length
    if (level > maxDepth) continue
    const text = (match[2] ?? "").trim()
    const base = slugifyHeading(text)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    entries.push({ level, text, slug: count === 0 ? base : `${base}-${count}` })
  }
  return entries
}
