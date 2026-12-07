/** Dependency-free HTML formatter and minifier with raw-content preservation. */

const VOID_TAGS: ReadonlySet<string> = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
])

const BLOCK_TAGS: ReadonlySet<string> = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hr",
  "html",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "style",
  "script",
  "table",
  "tbody",
  "td",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "ul",
])

const RAW_TAGS = ["pre", "textarea", "script", "style"] as const

type HtmlToken =
  | {
      readonly kind: "tag"
      readonly value: string
      readonly name: string
      readonly closing: boolean
      readonly selfClosing: boolean
    }
  | { readonly kind: "raw"; readonly value: string; readonly name: string }
  | { readonly kind: "comment"; readonly value: string }
  | { readonly kind: "doctype"; readonly value: string }
  | { readonly kind: "text"; readonly value: string }

const TOKEN_PATTERN = new RegExp(
  `<!--[\\s\\S]*?-->|<!doctype[^>]*>|<(${RAW_TAGS.join("|")})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>|<\\/?([a-zA-Z][\\w:-]*)(?:"[^"]*"|'[^']*'|[^'">])*>`,
  "giu",
)

const tokenize = (source: string): ReadonlyArray<HtmlToken> => {
  const tokens: Array<HtmlToken> = []
  let last = 0
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ kind: "text", value: source.slice(last, index) })
    const raw = match[0]
    if (raw.startsWith("<!--")) {
      tokens.push({ kind: "comment", value: raw })
    } else if (/^<!doctype/iu.test(raw)) {
      tokens.push({ kind: "doctype", value: raw })
    } else if (match[1] !== undefined) {
      tokens.push({ kind: "raw", value: raw, name: match[1].toLowerCase() })
    } else {
      const name = (match[2] ?? "").toLowerCase()
      const closing = raw.startsWith("</")
      const selfClosing = /\/\s*>$/u.test(raw) || VOID_TAGS.has(name)
      tokens.push({ kind: "tag", value: raw, name, closing, selfClosing })
    }
    last = index + raw.length
  }
  if (last < source.length) tokens.push({ kind: "text", value: source.slice(last) })
  return tokens
}

const isBlock = (token: HtmlToken | undefined): boolean => {
  if (token === undefined) return true
  if (token.kind === "raw") return true
  if (token.kind !== "tag") return false
  return BLOCK_TAGS.has(token.name)
}

const collapse = (value: string): string => value.replace(/\s+/gu, " ")

export const minifyHtml = (source: string): string => {
  const tokens = tokenize(source)
  let out = ""
  tokens.forEach((token, index) => {
    switch (token.kind) {
      case "doctype":
        out += token.value
        break
      case "raw":
      case "tag":
        out += token.value
        break
      case "comment":
        if (/^<!--\[if|^<!--<!\[endif/iu.test(token.value)) out += token.value
        break
      case "text": {
        let text = collapse(token.value)
        if (isBlock(tokens[index - 1])) text = text.trimStart()
        if (isBlock(tokens[index + 1])) text = text.trimEnd()
        out += text
        break
      }
    }
  })
  return out
}

export const formatHtml = (source: string, indentValue = 2): string => {
  const indentUnit = " ".repeat(Math.max(1, Math.min(8, Math.trunc(indentValue))))
  const tokens = tokenize(source)
  const lines: Array<string> = []
  let depth = 0
  let line = ""

  const flush = (): void => {
    const trimmed = line.replace(/[ \t]+$/u, "")
    if (trimmed.trim().length > 0) lines.push(`${indentUnit.repeat(depth)}${trimmed.trimStart()}`)
    line = ""
  }
  const pushBlock = (value: string, level = depth): void => {
    flush()
    lines.push(`${indentUnit.repeat(level)}${value}`)
  }

  for (const token of tokens) {
    switch (token.kind) {
      case "doctype":
        pushBlock(token.value)
        break
      case "comment":
        pushBlock(token.value)
        break
      case "raw":
        flush()
        lines.push(`${indentUnit.repeat(depth)}${token.value}`)
        break
      case "tag":
        if (token.closing) {
          if (isBlock(token)) {
            flush()
            depth = Math.max(0, depth - 1)
            lines.push(`${indentUnit.repeat(depth)}${token.value}`)
          } else {
            if (line.length === 0) line = `${indentUnit.repeat(depth)}`
            line += token.value
          }
        } else if (isBlock(token)) {
          pushBlock(token.value)
          if (!token.selfClosing) depth += 1
        } else {
          line += token.value
        }
        break
      case "text": {
        const text = collapse(token.value)
        if (text.trim().length === 0) {
          if (line.length > 0 && !line.endsWith(" ")) line += " "
          break
        }
        line += text
        break
      }
    }
  }
  flush()
  return `${lines.join("\n").trim()}\n`
}
