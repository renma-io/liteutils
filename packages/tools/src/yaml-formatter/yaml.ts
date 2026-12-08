export class YamlError extends Error {
  readonly line: number
  constructor(message: string, line = 1) {
    super(message)
    this.name = "YamlError"
    this.line = line
  }
}

interface YLine {
  readonly indent: number
  readonly text: string
  readonly number: number
}

interface Cursor {
  readonly lines: ReadonlyArray<YLine>
  index: number
}

const NUMBER_PATTERN = /^[-+]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/u
const LEADING_DOT_NUMBER = /^[-+]?\.\d+(?:[eE][-+]?\d+)?$/u
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}(?:[Tt ].*)?$/u

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const skipBlank = (cursor: Cursor): void => {
  while (cursor.lines[cursor.index]?.text === "") cursor.index += 1
}

const nextMeaningful = (cursor: Cursor): YLine | undefined => {
  let index = cursor.index
  while (cursor.lines[index]?.text === "") index += 1
  return cursor.lines[index]
}

const isPlainSafe = (value: string): boolean => {
  if (value.length === 0 || value.trim() !== value) return false
  if (/^[-?:,[\]{}#&*!|>'"%@`]/u.test(value)) return false
  if (
    value.includes(": ") ||
    value.includes(" #") ||
    value.includes("\n") ||
    value.includes("\r")
  ) {
    return false
  }
  if (
    value === "---" ||
    value === "..." ||
    value === "null" ||
    value === "true" ||
    value === "false"
  ) {
    return false
  }
  if (value === "~" || NUMBER_PATTERN.test(value) || LEADING_DOT_NUMBER.test(value)) return false
  if (DATE_LIKE.test(value)) return false
  return true
}

const quote = (value: string): string => JSON.stringify(value)

const formatScalar = (value: unknown): string => {
  if (value === null || value === undefined) return "null"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "null"
  if (typeof value === "string") return isPlainSafe(value) ? value : quote(value)
  return quote(JSON.stringify(value) ?? "")
}

const indentOf = (line: string): number => {
  let count = 0
  while (line[count] === " ") count += 1
  return count
}

const prepare = (source: string): ReadonlyArray<YLine> => {
  const normalized = source.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n")
  const lines: Array<YLine> = []
  normalized.split("\n").forEach((raw, index) => {
    const indent = indentOf(raw)
    const text = raw.slice(indent).trimEnd()
    if (raw.startsWith("\t"))
      throw new YamlError("Tabs are not allowed for indentation.", index + 1)
    if (text.startsWith("#")) return
    lines.push({ indent: text.length === 0 ? 0 : indent, text, number: index + 1 })
  })
  return lines
}

const commentStart = (text: string): number => {
  let quoteChar = ""
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoteChar.length > 0) {
      if (character === "\\" && quoteChar === '"') index += 1
      else if (character === quoteChar) quoteChar = ""
      continue
    }
    if (character === '"' || character === "'") {
      quoteChar = character
      continue
    }
    if (character === "#" && (index === 0 || /\s/u.test(text[index - 1] ?? ""))) return index
  }
  return -1
}

const unquote = (text: string, line: number): string => {
  const value = text.trim()
  if (value.startsWith("'")) {
    if (!value.endsWith("'") || value.length < 2)
      throw new YamlError("Unterminated single quote.", line)
    return value.slice(1, -1).replaceAll("''", "'")
  }
  if (value.startsWith('"')) {
    if (!value.endsWith('"') || value.length < 2)
      throw new YamlError("Unterminated double quote.", line)
    try {
      return JSON.parse(value) as string
    } catch {
      throw new YamlError("This double-quoted string has an unsupported escape.", line)
    }
  }
  return value
}

const splitKey = (text: string, line: number): readonly [string, string] => {
  let quoteChar = ""
  let depth = 0
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoteChar.length > 0) {
      if (character === "\\" && quoteChar === '"') index += 1
      else if (character === quoteChar) quoteChar = ""
      continue
    }
    if (character === '"' || character === "'") {
      quoteChar = character
      continue
    }
    if (character === "[" || character === "{") depth += 1
    else if (character === "]" || character === "}") depth -= 1
    else if (character === ":" && depth === 0) {
      const next = text[index + 1]
      if (next === undefined || /\s/u.test(next)) {
        const key = text.slice(0, index).trim()
        if (key.length === 0) throw new YamlError("A mapping key is empty.", line)
        return [unquote(key, line), text.slice(index + 1).trim()]
      }
    }
  }
  throw new YamlError("Expected a key: value pair.", line)
}

const plainScalar = (text: string, line: number): unknown => {
  const comment = commentStart(text)
  const value = (comment === -1 ? text : text.slice(0, comment)).trim()
  if (value.length === 0) return null
  if (value.startsWith("&") || value.startsWith("*") || value.startsWith("!")) {
    throw new YamlError("Anchors, aliases and tags are not supported.", line)
  }
  if (value === "~" || /^null$/iu.test(value)) return null
  if (/^true$/iu.test(value)) return true
  if (/^false$/iu.test(value)) return false
  if (NUMBER_PATTERN.test(value) || LEADING_DOT_NUMBER.test(value)) {
    const number = Number(value)
    if (Number.isFinite(number)) return number
  }
  if (value.startsWith("'") || value.startsWith('"')) return unquote(value, line)
  return value
}

const parseFlow = (text: string, line: number): unknown => {
  let index = 0
  const skip = (): void => {
    while (index < text.length && /\s/u.test(text[index] ?? "")) index += 1
  }
  const readPlain = (): string => {
    const start = index
    while (index < text.length && !",[]{}:".includes(text[index] ?? "")) index += 1
    return text.slice(start, index).trim()
  }
  const parseValue = (): unknown => {
    skip()
    const character = text[index]
    if (character === "[") {
      index += 1
      const values: Array<unknown> = []
      skip()
      if (text[index] === "]") {
        index += 1
        return values
      }
      for (;;) {
        values.push(parseValue())
        skip()
        if (text[index] === ",") {
          index += 1
          continue
        }
        if (text[index] === "]") {
          index += 1
          return values
        }
        throw new YamlError("Unterminated flow sequence.", line)
      }
    }
    if (character === "{") {
      index += 1
      const record: Record<string, unknown> = {}
      skip()
      if (text[index] === "}") {
        index += 1
        return record
      }
      for (;;) {
        skip()
        let key: string
        if (text[index] === '"' || text[index] === "'") {
          const quoteChar = text[index] ?? '"'
          const start = index
          index += 1
          while (index < text.length) {
            if (text[index] === "\\") index += 2
            else if (text[index] === quoteChar) {
              index += 1
              break
            } else index += 1
          }
          key = unquote(text.slice(start, index), line)
        } else {
          key = readPlain()
        }
        skip()
        if (text[index] !== ":") throw new YamlError("Expected a colon in a flow mapping.", line)
        index += 1
        record[key] = parseValue()
        skip()
        if (text[index] === ",") {
          index += 1
          continue
        }
        if (text[index] === "}") {
          index += 1
          return record
        }
        throw new YamlError("Unterminated flow mapping.", line)
      }
    }
    if (character === '"' || character === "'") {
      const quoteChar = character
      const start = index
      index += 1
      while (index < text.length) {
        if (text[index] === "\\") index += 2
        else if (text[index] === quoteChar) {
          index += 1
          break
        } else index += 1
      }
      return unquote(text.slice(start, index), line)
    }
    return plainScalar(readPlain(), line)
  }
  const value = parseValue()
  skip()
  if (index < text.length) throw new YamlError("Unexpected text after the flow value.", line)
  return value
}

const parseInline = (cursor: Cursor, text: string, line: number, parentIndent: number): unknown => {
  if (text.startsWith("|") || text.startsWith(">")) {
    return parseBlockScalar(cursor, text, line, parentIndent)
  }
  if (text.startsWith("[") || text.startsWith("{")) return parseFlow(text, line)
  return plainScalar(text, line)
}

const parseBlockScalar = (
  cursor: Cursor,
  header: string,
  line: number,
  parentIndent: number,
): string => {
  const literal = header.startsWith("|")
  const chomp = header.includes("-") ? "strip" : header.includes("+") ? "keep" : "clip"
  const start = cursor.index
  let end = start
  while (end < cursor.lines.length) {
    const candidate = cursor.lines[end]
    if (candidate === undefined) break
    if (candidate.text !== "" && candidate.indent <= parentIndent) break
    end += 1
  }
  if (start === end) {
    cursor.index = end
    return chomp === "strip" ? "" : "\n"
  }
  const blockIndent = Math.min(
    ...cursor.lines
      .slice(start, end)
      .filter((candidate) => candidate.text !== "")
      .map((candidate) => candidate.indent),
  )
  const raw = cursor.lines
    .slice(start, end)
    .map((candidate) =>
      candidate.text.length === 0
        ? ""
        : `${" ".repeat(Math.max(0, candidate.indent - blockIndent))}${candidate.text}`,
    )
  cursor.index = end
  let value: string
  if (literal) {
    value = raw.join("\n")
  } else {
    const paragraphs: Array<string> = []
    let current: Array<string> = []
    for (const entry of raw) {
      if (entry.length === 0) {
        if (current.length > 0) paragraphs.push(current.join(" "))
        current = []
        paragraphs.push("")
      } else {
        current.push(entry)
      }
    }
    if (current.length > 0) paragraphs.push(current.join(" "))
    value = paragraphs.join("\n")
  }
  if (chomp === "strip") return value.replace(/\n+$/u, "")
  if (chomp === "keep") return `${value}\n`
  return `${value.replace(/\n+$/u, "")}\n`
}

const parseMappingEntry = (
  cursor: Cursor,
  text: string,
  line: number,
  indent: number,
): readonly [string, unknown] => {
  const [key, valueText] = splitKey(text, line)
  if (valueText.length === 0) {
    const next = nextMeaningful(cursor)
    if (next !== undefined && next.indent > indent) {
      return [key, parseBlock(cursor, next.indent)]
    }
    return [key, null]
  }
  return [key, parseInline(cursor, valueText, line, indent)]
}

const parseMapping = (
  cursor: Cursor,
  indent: number,
  first?: { readonly text: string; readonly line: number },
): Record<string, unknown> => {
  const record: Record<string, unknown> = {}
  if (first !== undefined) {
    const [key, value] = parseMappingEntry(cursor, first.text, first.line, indent)
    record[key] = value
  }
  while (cursor.index < cursor.lines.length) {
    skipBlank(cursor)
    const line = cursor.lines[cursor.index]
    if (line === undefined || line.indent < indent) break
    if (line.indent > indent) {
      throw new YamlError("Unexpected indentation; check the spaces before this line.", line.number)
    }
    if (line.text.startsWith("-")) {
      throw new YamlError(
        "A sequence cannot appear inside this mapping without a key.",
        line.number,
      )
    }
    cursor.index += 1
    const [key, value] = parseMappingEntry(cursor, line.text, line.number, indent)
    if (Object.hasOwn(record, key)) throw new YamlError(`Duplicate key "${key}".`, line.number)
    record[key] = value
  }
  return record
}

const looksLikeMapping = (text: string): boolean => {
  try {
    splitKey(text, 1)
    return true
  } catch {
    return false
  }
}

const parseSequence = (cursor: Cursor, indent: number): Array<unknown> => {
  const values: Array<unknown> = []
  while (cursor.index < cursor.lines.length) {
    skipBlank(cursor)
    const line = cursor.lines[cursor.index]
    if (line === undefined || line.indent < indent) break
    if (line.indent > indent) {
      throw new YamlError("Unexpected indentation in this sequence.", line.number)
    }
    if (!line.text.startsWith("-")) break
    if (line.text !== "-" && !line.text.startsWith("- ")) {
      throw new YamlError("A sequence item needs a space after the dash.", line.number)
    }
    const rest = line.text === "-" ? "" : line.text.slice(2).trim()
    cursor.index += 1
    if (rest.length === 0) {
      const next = nextMeaningful(cursor)
      values.push(
        next !== undefined && next.indent > indent ? parseBlock(cursor, next.indent) : null,
      )
      continue
    }
    if (looksLikeMapping(rest)) {
      const next = nextMeaningful(cursor)
      const base = next !== undefined && next.indent > indent ? next.indent : indent + 2
      values.push(parseMapping(cursor, base, { text: rest, line: line.number }))
      continue
    }
    values.push(parseInline(cursor, rest, line.number, indent))
    const next = nextMeaningful(cursor)
    if (next !== undefined && next.indent > indent) {
      throw new YamlError("A scalar sequence item cannot have nested lines.", next.number)
    }
  }
  return values
}

const parseBlock = (cursor: Cursor, indent: number): unknown => {
  skipBlank(cursor)
  const line = cursor.lines[cursor.index]
  if (line === undefined) return null
  if (line.indent !== indent) {
    throw new YamlError("Indentation does not match the surrounding block.", line.number)
  }
  return line.text.startsWith("-") ? parseSequence(cursor, indent) : parseMapping(cursor, indent)
}

/**
 * A deliberately small YAML 1.2 reader: mappings, sequences, quoted and plain
 * scalars, flow collections, comments and block scalars. Anchors, aliases,
 * tags and multi-document streams are rejected with a line-numbered error
 * instead of being guessed at.
 */
export const parseYaml = (source: string): unknown => {
  const lines = prepare(source)
  const cursor: Cursor = { lines, index: 0 }
  skipBlank(cursor)
  if (cursor.index >= lines.length) return null
  if (lines[cursor.index]?.text === "---") cursor.index += 1
  skipBlank(cursor)
  if (cursor.index >= lines.length) return null
  let end = lines.length
  while (end > cursor.index && lines[end - 1]?.text === "") end -= 1
  if (lines[end - 1]?.text === "...") end -= 1
  for (let index = cursor.index + 1; index < end; index += 1) {
    if (lines[index]?.text === "---") {
      throw new YamlError("Multiple YAML documents are not supported.", lines[index]?.number ?? 1)
    }
  }
  const indent = lines[cursor.index]?.indent ?? 0
  const value = parseBlock(cursor, indent)
  skipBlank(cursor)
  if (cursor.index < end) {
    const extra = lines[cursor.index]
    throw new YamlError("Unexpected content after the document.", extra?.number ?? 1)
  }
  return value
}

export const formatYaml = (value: unknown, indent = 2, sortKeys = false): string => {
  const pad = (depth: number): string => " ".repeat(Math.max(0, indent) * depth)
  const emit = (current: unknown, depth: number): ReadonlyArray<string> => {
    if (Array.isArray(current)) {
      if (current.length === 0) return [`${pad(depth)}[]`]
      return current.flatMap((item) => {
        const lines = emit(item, depth + 1)
        if (isRecord(item) || Array.isArray(item)) {
          if (lines.length === 1) return `${pad(depth)}- ${lines[0]?.trim() ?? "{}"}`
          return `${pad(depth)}-` + `\n${lines.join("\n")}`
        }
        return `${pad(depth)}- ${formatScalar(item)}`
      })
    }
    if (isRecord(current)) {
      const entries = Object.entries(current)
      if (sortKeys) entries.sort(([left], [right]) => left.localeCompare(right))
      if (entries.length === 0) return [`${pad(depth)}{}`]
      return entries.flatMap(([key, item]) => {
        const safeKey = /^[A-Za-z0-9_.-]+$/u.test(key) ? key : quote(key)
        if (isRecord(item) || Array.isArray(item)) {
          if (Object.keys(item).length === 0) {
            return `${pad(depth)}${safeKey}: ${Array.isArray(item) ? "[]" : "{}"}`
          }
          return `${pad(depth)}${safeKey}:\n${emit(item, depth + 1).join("\n")}`
        }
        return `${pad(depth)}${safeKey}: ${formatScalar(item)}`
      })
    }
    return [`${pad(depth)}${formatScalar(current)}`]
  }
  return `${emit(value, 0).join("\n")}\n`
}
