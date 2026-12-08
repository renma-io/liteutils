/**
 * A tiny lexer for the code image. It only has to colour a screenshot, so it
 * recognises the common comment, string and number forms and a keyword list per
 * language. There is no parser and no third-party syntax asset.
 */

export type TokenKind = "plain" | "keyword" | "string" | "comment" | "number"

export interface CodeToken {
  readonly kind: TokenKind
  readonly text: string
}

const SHARED_KEYWORDS = [
  "true",
  "false",
  "null",
  "undefined",
  "if",
  "else",
  "for",
  "while",
  "return",
  "function",
  "class",
  "new",
  "import",
  "export",
  "from",
  "in",
  "of",
  "const",
  "let",
  "var",
]

const KEYWORDS: Readonly<Record<string, ReadonlySet<string>>> = {
  plain: new Set(),
  javascript: new Set([
    ...SHARED_KEYWORDS,
    "async",
    "await",
    "break",
    "case",
    "catch",
    "continue",
    "default",
    "delete",
    "do",
    "extends",
    "finally",
    "interface",
    "switch",
    "throw",
    "try",
    "type",
    "typeof",
    "yield",
  ]),
  typescript: new Set([
    ...SHARED_KEYWORDS,
    "as",
    "async",
    "await",
    "break",
    "case",
    "catch",
    "continue",
    "declare",
    "default",
    "enum",
    "implements",
    "interface",
    "keyof",
    "namespace",
    "private",
    "protected",
    "public",
    "readonly",
    "satisfies",
    "switch",
    "throw",
    "try",
    "type",
    "typeof",
    "unknown",
    "yield",
  ]),
  python: new Set([
    "and",
    "as",
    "assert",
    "async",
    "await",
    "break",
    "class",
    "continue",
    "def",
    "del",
    "elif",
    "else",
    "except",
    "False",
    "finally",
    "for",
    "from",
    "global",
    "if",
    "import",
    "in",
    "is",
    "lambda",
    "None",
    "nonlocal",
    "not",
    "or",
    "pass",
    "raise",
    "return",
    "True",
    "try",
    "while",
    "with",
    "yield",
  ]),
  sql: new Set([
    "all",
    "and",
    "as",
    "asc",
    "by",
    "case",
    "create",
    "delete",
    "desc",
    "distinct",
    "else",
    "end",
    "from",
    "group",
    "having",
    "in",
    "inner",
    "insert",
    "into",
    "join",
    "left",
    "limit",
    "not",
    "null",
    "on",
    "or",
    "order",
    "outer",
    "right",
    "select",
    "set",
    "table",
    "then",
    "union",
    "update",
    "values",
    "when",
    "where",
  ]),
  bash: new Set([
    "case",
    "do",
    "done",
    "echo",
    "elif",
    "else",
    "esac",
    "exit",
    "export",
    "fi",
    "for",
    "function",
    "if",
    "in",
    "local",
    "readonly",
    "return",
    "then",
    "while",
  ]),
  json: new Set(["true", "false", "null"]),
  css: new Set(),
  html: new Set(),
  yaml: new Set(["true", "false", "null", "yes", "no", "on", "off"]),
  markdown: new Set(),
}

const COMMENT_TOKENS: Readonly<Record<string, ReadonlyArray<string>>> = {
  plain: [],
  javascript: ["//", "/*"],
  typescript: ["//", "/*"],
  python: ["#"],
  sql: ["--", "/*"],
  bash: ["#"],
  json: [],
  css: ["/*"],
  html: ["<!--"],
  yaml: ["#"],
  markdown: [],
}

const languageKey = (language: string): string =>
  Object.hasOwn(KEYWORDS, language) ? language : "plain"

export const keywordsFor = (language: string): ReadonlySet<string> =>
  KEYWORDS[languageKey(language)] ?? KEYWORDS["plain"] ?? new Set()

export const expandTabs = (line: string, width = 2): string =>
  line.replaceAll("\t", " ".repeat(Math.max(1, width)))

const push = (tokens: Array<CodeToken>, kind: TokenKind, text: string): void => {
  if (text.length === 0) return
  const last = tokens.at(-1)
  if (last !== undefined && last.kind === kind) {
    tokens[tokens.length - 1] = { kind, text: last.text + text }
  } else {
    tokens.push({ kind, text })
  }
}

const startsWithAny = (
  source: string,
  index: number,
  tokens: ReadonlyArray<string>,
): string | undefined => tokens.find((token) => source.startsWith(token, index))

export const tokenizeLine = (line: string, language: string): ReadonlyArray<CodeToken> => {
  const key = languageKey(language)
  const keywords = KEYWORDS[key] ?? new Set<string>()
  const comments = COMMENT_TOKENS[key] ?? []
  const tokens: Array<CodeToken> = []
  let index = 0

  while (index < line.length) {
    const character = line[index] ?? ""
    if (/\s/u.test(character)) {
      let end = index + 1
      while (end < line.length && /\s/u.test(line[end] ?? "")) end += 1
      push(tokens, "plain", line.slice(index, end))
      index = end
      continue
    }

    const comment = startsWithAny(line, index, comments)
    if (comment !== undefined) {
      if (comment === "/*" || comment === "<!--") {
        const close = comment === "/*" ? "*/" : "-->"
        const end = line.indexOf(close, index + comment.length)
        const stop = end === -1 ? line.length : end + close.length
        push(tokens, "comment", line.slice(index, stop))
        index = stop
      } else {
        push(tokens, "comment", line.slice(index))
        index = line.length
      }
      continue
    }

    if (character === '"' || character === "'" || character === "`") {
      const quote = character
      let end = index + 1
      let escaped = false
      while (end < line.length) {
        const current = line[end]
        if (escaped) escaped = false
        else if (current === "\\") escaped = true
        else if (current === quote) {
          end += 1
          break
        }
        end += 1
      }
      push(tokens, "string", line.slice(index, end))
      index = end
      continue
    }

    if (/[0-9]/u.test(character)) {
      const match = /^(?:0x[\da-f]+|\d+(?:\.\d*)?(?:e[+-]?\d+)?)/iu.exec(line.slice(index))
      const value = match?.[0] ?? character
      push(tokens, "number", value)
      index += value.length
      continue
    }

    if (/[A-Za-z_$@#]/u.test(character)) {
      let end = index + 1
      while (end < line.length && /[A-Za-z0-9_$#@-]/u.test(line[end] ?? "")) end += 1
      const word = line.slice(index, end)
      push(tokens, keywords.has(word.toLowerCase()) ? "keyword" : "plain", word)
      index = end
      continue
    }

    push(tokens, "plain", character)
    index += 1
  }

  return tokens
}
