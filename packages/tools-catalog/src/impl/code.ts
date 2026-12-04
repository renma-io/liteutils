import type { ToolRunInput } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import {
  base64FromBytes,
  bytesFromBase64,
  defineGeneratorTool,
  defineTextTool,
  fail,
  optionBoolean,
  optionString,
  requireFile,
  requireText,
} from "./core.ts"

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "Unknown error"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const textBytes = (value: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(value)

const bytesText = (value: Uint8Array): string => new TextDecoder("utf-8", { fatal: true }).decode(value)

const hexOf = (value: Uint8Array): string =>
  [...value].map((byte) => byte.toString(16).padStart(2, "0")).join("")

const lineColumnAt = (source: string, index: number): { readonly line: number; readonly column: number } => {
  const prefix = source.slice(0, index)
  const lastBreak = prefix.lastIndexOf("\n")
  return {
    line: prefix.split("\n").length,
    column: index - lastBreak,
  }
}

const excerpt = (value: string, max = 140): string => {
  const clipped = value.length <= max ? value : `${value.slice(0, max)}…`
  return JSON.stringify(clipped) ?? '""'
}

const jsonFailure = (source: string, cause: unknown): never => {
  const raw = messageOf(cause)
  const lineColumn = /line\s+(\d+)\s+column\s+(\d+)/i.exec(raw)
  const positionMatch = /position\s+(\d+)/i.exec(raw)
  const detail = raw
    .replace(/\s+\(line\s+\d+\s+column\s+\d+\)/i, "")
    .replace(/\s+in JSON at position\s+\d+/i, "")
    .replace(/\s+at position\s+\d+/i, "")
  if (lineColumn !== null) {
    return fail(`Invalid JSON at line ${lineColumn[1]}, column ${lineColumn[2]}. ${detail}`)
  }
  if (positionMatch !== null) {
    const position = Number(positionMatch[1])
    const location = lineColumnAt(source, Number.isFinite(position) ? position : 0)
    return fail(`Invalid JSON at line ${location.line}, column ${location.column}. ${detail}`)
  }
  return fail(`Invalid JSON. ${detail}`)
}

const parseJson = (source: string): unknown => {
  try {
    return JSON.parse(source) as unknown
  } catch (cause) {
    return jsonFailure(source, cause)
  }
}

const indentFor = (input: ToolRunInput): number | string => {
  const choice = optionString(input, "indent", "2")
  if (choice === "tab" || choice === "\\t") return "\t"
  return choice === "4" ? 4 : 2
}

const jsonFormat = defineTextTool(
  "json-format",
  (text, input) => {
    const source = requireText(input, "Paste JSON first.")
    const value = parseJson(source)
    if (optionBoolean(input, "minify", false)) return JSON.stringify(value)
    return JSON.stringify(value, null, indentFor(input))
  },
  "Formatted",
)

const scalarText = (value: unknown): string => {
  if (value === null || value === undefined) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value)
  }
  return JSON.stringify(value) ?? ""
}

const flattenJson = (
  value: unknown,
  path: string,
  cells: Map<string, string>,
): void => {
  if (Array.isArray(value)) {
    if (value.length === 0) return
    value.forEach((entry, index) => {
      flattenJson(entry, path.length === 0 ? String(index) : `${path}.${index}`, cells)
    })
    return
  }
  if (isRecord(value)) {
    const entries = Object.entries(value)
    if (entries.length === 0) return
    for (const [key, child] of entries) {
      flattenJson(child, path.length === 0 ? key : `${path}.${key}`, cells)
    }
    return
  }
  cells.set(path.length === 0 ? "value" : path, scalarText(value))
}

const delimiterOf = (input: ToolRunInput, key = "delimiter"): string => {
  const choice = optionString(input, key, ",")
  if (choice === "tab" || choice === "\\t") return "\t"
  if (choice === "semicolon" || choice === ";") return ";"
  if (choice === "comma") return ","
  return choice.length === 1 ? choice : ","
}

const csvCell = (value: string, delimiter: string): string =>
  /[",\r\n]/.test(value) ||
  value.includes(delimiter) ||
  /^\s|\s$/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value

const toCsv = (rows: ReadonlyArray<ReadonlyArray<string>>, delimiter: string): string =>
  rows.map((row) => row.map((cell) => csvCell(cell, delimiter)).join(delimiter)).join("\n")

const parseDelimited = (source: string, delimiter: string): Array<Array<string>> => {
  const rows: Array<Array<string>> = []
  let row: Array<string> = []
  let field = ""
  let quoted = false
  const text = source.startsWith("\uFEFF") ? source.slice(1) : source

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] ?? ""
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }
    if (character === '"') {
      quoted = true
    } else if (character === delimiter) {
      row.push(field)
      field = ""
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else {
      field += character
    }
  }
  if (quoted) fail("The CSV has an unclosed quoted field. Add the closing quote.")
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const rowIsBlank = (row: ReadonlyArray<string>): boolean =>
  row.every((cell) => cell.trim().length === 0)

const uniqueHeaders = (headers: ReadonlyArray<string>, minimum: number): Array<string> => {
  const result: Array<string> = []
  const seen = new Map<string, number>()
  const count = Math.max(minimum, headers.length)
  for (let index = 0; index < count; index += 1) {
    const raw = headers[index]?.trim() ?? ""
    const base = raw.length > 0 ? raw : `column${index + 1}`
    const previous = seen.get(base) ?? 0
    seen.set(base, previous + 1)
    result.push(previous === 0 ? base : `${base}_${previous + 1}`)
  }
  return result
}

const jsonToCsv = defineGeneratorTool(
  "json-to-csv",
  (input) => {
    const source = requireText(input, "Paste a JSON array first.")
    const parsed = parseJson(source)
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    if (rows.length === 0) fail("The JSON array is empty. Add at least one row.")
    const delimiter = delimiterOf(input)
    const flattened = rows.map((row) => {
      const cells = new Map<string, string>()
      flattenJson(row, "", cells)
      return cells
    })
    const columns: Array<string> = []
    const seen = new Set<string>()
    for (const row of flattened) {
      for (const key of row.keys()) {
        if (!seen.has(key)) {
          seen.add(key)
          columns.push(key)
        }
      }
    }
    if (columns.length === 0) fail("No columns were found in this JSON.")
    const output = [columns, ...flattened.map((row) => columns.map((column) => row.get(column) ?? ""))]
    return toCsv(output, delimiter)
  },
  "Converted to CSV",
)

const inferCsvValue = (raw: string): string | number | boolean | null => {
  const value = raw.trim()
  if (value === "") return raw
  if (/^true$/i.test(value)) return true
  if (/^false$/i.test(value)) return false
  if (/^null$/i.test(value)) return null
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)) return Number(value)
  return raw
}

const csvToJson = defineGeneratorTool(
  "csv-to-json",
  (input) => {
    const source = requireText(input, "Paste CSV rows first.")
    const parsed = parseDelimited(source, delimiterOf(input)).filter((row) => !rowIsBlank(row))
    if (parsed.length === 0) fail("No CSV rows were found.")
    const headerRow = parsed[0] ?? fail("The CSV needs a header row.")
    const width = Math.max(...parsed.map((row) => row.length))
    const headers = uniqueHeaders(headerRow, width)
    const infer = optionBoolean(input, "inferTypes", false)
    const records = parsed.slice(1).map((row) => {
      const record: Record<string, unknown> = {}
      headers.forEach((header, index) => {
        const raw = row[index] ?? ""
        record[header] = infer ? inferCsvValue(raw) : raw
      })
      return record
    })
    return JSON.stringify(records, null, 2)
  },
  "Converted to JSON",
)

const splitList = (value: string): Array<string> =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

const csvCleaner = defineGeneratorTool(
  "csv-cleaner",
  (input) => {
    const source = requireText(input, "Paste CSV rows first.")
    const delimiter = delimiterOf(input)
    const trim = optionBoolean(input, "trim", true)
    const parsed = parseDelimited(source, delimiter).filter((row) => !rowIsBlank(row))
    if (parsed.length === 0) fail("No CSV rows were found.")
    const headerRow = parsed[0] ?? fail("The CSV needs a header row.")
    const width = Math.max(...parsed.map((row) => row.length))
    const clean = (value: string): string => (trim ? value.trim() : value)
    let headers = uniqueHeaders(headerRow.map(clean), width)
    let rows = parsed.slice(1).map((row) =>
      Array.from({ length: width }, (_, index) => clean(row[index] ?? "")),
    )

    const renames = splitList(optionString(input, "rename", ""))
    if (renames.length > 0) {
      headers = headers.map((header, index) => renames[index] ?? header)
      headers = uniqueHeaders(headers, headers.length)
    }

    const splitColumns = new Set(splitList(optionString(input, "splitColumns", "")))
    const splitDelimiter = optionString(input, "splitDelimiter", "|")
    if (splitColumns.size > 0 && splitDelimiter.length > 0) {
      const splitIndexes = new Set<number>()
      headers.forEach((header, index) => {
        if (splitColumns.has(header)) splitIndexes.add(index)
      })
      const widths = new Map<number, number>()
      for (const index of splitIndexes) {
        let maximum = 1
        for (const row of rows) {
          maximum = Math.max(maximum, (row[index] ?? "").split(splitDelimiter).length)
        }
        widths.set(index, maximum)
      }
      const nextHeaders: Array<string> = []
      headers.forEach((header, index) => {
        const splitWidth = widths.get(index)
        if (splitWidth === undefined) {
          nextHeaders.push(header)
        } else {
          for (let part = 0; part < splitWidth; part += 1) {
            nextHeaders.push(`${header} ${part + 1}`)
          }
        }
      })
      rows = rows.map((row) => {
        const next: Array<string> = []
        headers.forEach((_, index) => {
          const splitWidth = widths.get(index)
          if (splitWidth === undefined) {
            next.push(row[index] ?? "")
          } else {
            const parts = (row[index] ?? "").split(splitDelimiter)
            for (let part = 0; part < splitWidth; part += 1) next.push(parts[part] ?? "")
          }
        })
        return next
      })
      headers = uniqueHeaders(nextHeaders, nextHeaders.length)
    }

    if (optionBoolean(input, "dropEmpty", true)) {
      rows = rows.filter((row) => !rowIsBlank(row))
    }
    if (optionBoolean(input, "dedupe", true)) {
      const seen = new Set<string>()
      rows = rows.filter((row) => {
        const key = JSON.stringify(row)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    }

    return toCsv([headers, ...rows], delimiter)
  },
  "Cleaned CSV",
)

const regexFrom = (pattern: string, rawFlags: string, forceGlobal: boolean): RegExp => {
  const normalized = Array.from(rawFlags.trim())
  const allowed = "dgimsuvy"
  const invalid = [...new Set(normalized.filter((flag) => !allowed.includes(flag)))]
  if (invalid.length > 0) fail(`Unknown regular expression flag${invalid.length === 1 ? "" : "s"}: ${invalid.join(", ")}`)
  const unique = [...new Set(normalized)].join("")
  const flags = forceGlobal && !unique.includes("g") ? `${unique}g` : unique
  try {
    return new RegExp(pattern, flags)
  } catch (cause) {
    return fail(`Invalid regular expression: ${messageOf(cause)}`)
  }
}

const regexTester = defineTextTool(
  "regex-tester",
  (text, input) => {
    const pattern = optionString(input, "pattern", "")
    const rawFlags = optionString(input, "flags", "g")
    const replacement = optionString(input, "replacement", "")
    const matcher = regexFrom(pattern, rawFlags, true)
    const matches: Array<RegExpExecArray> = []
    let match: RegExpExecArray | null = matcher.exec(text)
    while (match !== null) {
      matches.push(match)
      if (match[0].length === 0) matcher.lastIndex += 1
      match = matcher.exec(text)
    }

    const lines = [
      `Pattern /${pattern}/${matcher.flags}`,
      `${matches.length} match${matches.length === 1 ? "" : "es"} in ${text.length} character${text.length === 1 ? "" : "s"}`,
      "",
    ]
    if (matches.length === 0) {
      lines.push("No matches.")
    } else {
      matches.forEach((entry, index) => {
        const location = lineColumnAt(text, entry.index)
        lines.push(
          `Match ${index + 1} · index ${entry.index}–${entry.index + entry[0].length} · line ${location.line}, column ${location.column} · ${excerpt(entry[0])}`,
        )
        entry.slice(1).forEach((group, groupIndex) => {
          lines.push(`  Group ${groupIndex + 1}: ${group === undefined ? "(unmatched)" : excerpt(group)}`)
        })
        if (entry.groups !== undefined) {
          for (const [name, group] of Object.entries(entry.groups)) {
            lines.push(`  Group ${name}: ${group === undefined ? "(unmatched)" : excerpt(group)}`)
          }
        }
      })
    }
    if (replacement.length > 0) {
      const replaced = text.replace(matcher, replacement)
      lines.push("", "Replaced text:", replaced)
    }
    return lines.join("\n")
  },
  "Matched",
)

type DiffKind = "equal" | "delete" | "insert"

interface DiffOperation {
  readonly kind: DiffKind
  readonly line: string
}

const splitLines = (value: string): Array<string> =>
  value.length === 0 ? [] : value.replace(/\r\n?/g, "\n").split("\n")

const diffLines = (
  before: ReadonlyArray<string>,
  after: ReadonlyArray<string>,
  ignoreWhitespace: boolean,
): Array<DiffOperation> => {
  if (before.length * after.length > 4_000_000) {
    fail("These versions are too large for a line diff. Try fewer than 2,000 lines per side.")
  }
  const normalize = (line: string): string =>
    ignoreWhitespace ? line.trim().replace(/\s+/g, " ") : line
  const beforeKeys = before.map(normalize)
  const afterKeys = after.map(normalize)
  const width = after.length + 1
  const table: Array<Uint32Array> = Array.from(
    { length: before.length + 1 },
    () => new Uint32Array(width),
  )
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      const current = table[row]
      const next = table[row + 1]
      if (current === undefined || next === undefined) continue
      current[column] =
        beforeKeys[row] === afterKeys[column]
          ? (next[column + 1] ?? 0) + 1
          : Math.max(next[column] ?? 0, current[column + 1] ?? 0)
    }
  }

  const operations: Array<DiffOperation> = []
  let row = 0
  let column = 0
  while (row < before.length && column < after.length) {
    if (beforeKeys[row] === afterKeys[column]) {
      operations.push({ kind: "equal", line: before[row] ?? "" })
      row += 1
      column += 1
    } else if ((table[row + 1]?.[column] ?? 0) >= (table[row]?.[column + 1] ?? 0)) {
      operations.push({ kind: "delete", line: before[row] ?? "" })
      row += 1
    } else {
      operations.push({ kind: "insert", line: after[column] ?? "" })
      column += 1
    }
  }
  while (row < before.length) {
    operations.push({ kind: "delete", line: before[row] ?? "" })
    row += 1
  }
  while (column < after.length) {
    operations.push({ kind: "insert", line: after[column] ?? "" })
    column += 1
  }
  return operations
}

interface HunkRange {
  start: number
  end: number
}

const textDiff = defineGeneratorTool(
  "text-diff",
  (input) => {
    const before = splitLines(optionString(input, "before", ""))
    const after = splitLines(optionString(input, "after", ""))
    const ignoreWhitespace = optionBoolean(input, "ignoreWhitespace", false)
    if (before.length === 0 && after.length === 0) fail("Add an original and a revised version to compare.")
    const operations = diffLines(before, after, ignoreWhitespace)
    const additions = operations.filter((operation) => operation.kind === "insert").length
    const deletions = operations.filter((operation) => operation.kind === "delete").length
    if (additions === 0 && deletions === 0) {
      return `No differences${ignoreWhitespace ? " after ignoring whitespace" : ""}. ${before.length} line${before.length === 1 ? "" : "s"} compared.`
    }

    const context = 3
    const ranges: Array<HunkRange> = []
    operations.forEach((operation, index) => {
      if (operation.kind === "equal") return
      const start = Math.max(0, index - context)
      const end = Math.min(operations.length, index + context + 1)
      const previous = ranges[ranges.length - 1]
      if (previous !== undefined && start <= previous.end) {
        previous.end = Math.max(previous.end, end)
      } else {
        ranges.push({ start, end })
      }
    })

    const oldBefore = Array.from({ length: operations.length }, () => 0)
    const newBefore = Array.from({ length: operations.length }, () => 0)
    let oldLine = 1
    let newLine = 1
    operations.forEach((operation, index) => {
      oldBefore[index] = oldLine
      newBefore[index] = newLine
      if (operation.kind !== "insert") oldLine += 1
      if (operation.kind !== "delete") newLine += 1
    })

    const lines = [
      `+${additions} -${deletions} · ${ranges.length} hunk${ranges.length === 1 ? "" : "s"} · ${before.length} → ${after.length} lines${ignoreWhitespace ? " · whitespace ignored" : ""}`,
      "",
      "--- original",
      "+++ revised",
    ]
    for (const range of ranges) {
      const slice = operations.slice(range.start, range.end)
      const oldCount = slice.filter((operation) => operation.kind !== "insert").length
      const newCount = slice.filter((operation) => operation.kind !== "delete").length
      lines.push(
        `@@ -${oldBefore[range.start] ?? 1},${oldCount} +${newBefore[range.start] ?? 1},${newCount} @@`,
      )
      for (const operation of slice) {
        if (operation.kind === "equal") lines.push(` ${operation.line}`)
        else if (operation.kind === "delete") lines.push(`-${operation.line}`)
        else lines.push(`+${operation.line}`)
      }
    }
    return lines.join("\n")
  },
  "Compared",
)

const HASH_ALGORITHMS: Readonly<Record<string, "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512">> = {
  "SHA-1": "SHA-1",
  SHA1: "SHA-1",
  "SHA-256": "SHA-256",
  SHA256: "SHA-256",
  "SHA-384": "SHA-384",
  SHA384: "SHA-384",
  "SHA-512": "SHA-512",
  SHA512: "SHA-512",
}

const hashAlgorithm = (input: ToolRunInput): "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512" =>
  HASH_ALGORITHMS[optionString(input, "algorithm", "SHA-256").toUpperCase()] ??
  fail("Choose SHA-1, SHA-256, SHA-384, or SHA-512.")

const hashGenerate = defineGeneratorTool(
  "hash-generate",
  async (input) => {
    const algorithm = hashAlgorithm(input)
    const source = optionString(input, "source", "auto")
    let data: ArrayBuffer | Uint8Array<ArrayBuffer>
    let label: string
    if (source === "file" || (source === "auto" && input.files.length > 0)) {
      const file = requireFile(input, "Stage a file to hash, or switch the input to text.")
      data = await file.arrayBuffer()
      label = `${file.name} · ${file.size} bytes`
    } else {
      const text = requireText(input, "Paste text to hash, or switch the input to a file.")
      data = textBytes(text)
      label = `text · ${data.byteLength} bytes`
    }
    const secret = optionString(input, "secret", "")
    let digest: Uint8Array
    if (secret.length > 0) {
      const key = await crypto.subtle.importKey(
        "raw",
        textBytes(secret),
        { name: "HMAC", hash: algorithm },
        false,
        ["sign"],
      )
      const signature = await crypto.subtle.sign("HMAC", key, data)
      digest = new Uint8Array(signature)
    } else {
      digest = new Uint8Array(await crypto.subtle.digest(algorithm, data))
    }
    return `${secret.length > 0 ? "HMAC-" : ""}${algorithm} · ${label}\n${hexOf(digest)}`
  },
  "Hashed",
)

const BASE64_URL = /^[A-Za-z0-9+/_-]*={0,2}$/

const normalizeBase64 = (value: string): string => {
  const compact = value.replace(/\s+/g, "")
  if (!BASE64_URL.test(compact)) fail("This is not valid Base64. Check for characters outside A–Z, a–z, 0–9, +, /, -, _ and =.")
  const standard = compact.replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/, "")
  if (standard.length % 4 === 1) fail("This Base64 string has an impossible length.")
  return standard.padEnd(standard.length + ((4 - (standard.length % 4)) % 4), "=")
}

const decodeBase64Text = (value: string): string => {
  let payload = value.trim()
  if (payload.toLowerCase().startsWith("data:")) {
    const comma = payload.indexOf(",")
    if (comma === -1) fail("This data URL has no comma before its payload.")
    const metadata = payload.slice(5, comma)
    payload = payload.slice(comma + 1)
    if (!metadata.toLowerCase().includes(";base64")) {
      try {
        return decodeURIComponent(payload)
      } catch {
        return payload
      }
    }
  }
  let bytes: Uint8Array
  try {
    bytes = bytesFromBase64(normalizeBase64(payload))
  } catch (cause) {
    return fail(`This is not valid Base64. ${messageOf(cause)}`)
  }
  try {
    return bytesText(bytes)
  } catch {
    return fail(`The Base64 decoded to ${bytes.byteLength} bytes, but those bytes are not valid UTF-8 text.`)
  }
}

const base64 = defineTextTool(
  "base64",
  (text, input) => {
    const source = requireText(input, "Paste text to encode or decode.")
    const mode = optionString(input, "mode", "encode")
    const urlSafe = optionBoolean(input, "urlSafe", false)
    if (mode === "decode") return decodeBase64Text(source)
    const bytes = textBytes(source)
    const standard = base64FromBytes(bytes)
    if (optionBoolean(input, "dataUrl", false)) {
      return `data:text/plain;charset=utf-8;base64,${standard}`
    }
    return urlSafe ? standard.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : standard
  },
  "Encoded",
)

interface QueryPair {
  readonly key: string
  readonly value: string
  readonly raw: string
}

const decodePercent = (value: string, plusAsSpace: boolean): string => {
  const prepared = plusAsSpace ? value.replaceAll("+", " ") : value
  try {
    return decodeURIComponent(prepared)
  } catch {
    return value
  }
}

const queryStringOf = (value: string): string | null => {
  const question = value.indexOf("?")
  if (question >= 0) {
    const fragment = value.indexOf("#", question + 1)
    return value.slice(question + 1, fragment === -1 ? undefined : fragment)
  }
  if (value.startsWith("?")) return value.slice(1)
  if (value.includes("=")) return value
  return null
}

const queryPairs = (query: string, plusAsSpace: boolean): Array<QueryPair> =>
  query
    .split("&")
    .filter((part) => part.length > 0)
    .map((part) => {
      const equals = part.indexOf("=")
      const rawKey = equals === -1 ? part : part.slice(0, equals)
      const rawValue = equals === -1 ? "" : part.slice(equals + 1)
      return {
        key: decodePercent(rawKey, plusAsSpace),
        value: decodePercent(rawValue, plusAsSpace),
        raw: part,
      }
    })

const queryReceipt = (pairs: ReadonlyArray<QueryPair>): Array<string> => {
  if (pairs.length === 0) return []
  const lines = [`Query parameters (${pairs.length})`]
  for (const [index, pair] of pairs.entries()) {
    lines.push(`  ${index + 1}. ${pair.key} = ${pair.value}`)
  }
  return ["", ...lines]
}

const encodeSpaces = (value: string, plus: boolean): string =>
  plus ? value.replaceAll("%20", "+") : value

const urlEncoder = defineTextTool(
  "url-encoder",
  (text, input) => {
    const source = requireText(input, "Paste text or a URL to encode.")
    const full = optionString(input, "mode", "component") === "full"
    const spaceAsPlus = optionBoolean(input, "spaceAsPlus", false)
    let encoded: string
    try {
      encoded = full ? encodeURI(source) : encodeURIComponent(source)
    } catch {
      return fail("This text contains a character that cannot be percent-encoded.")
    }
    encoded = encodeSpaces(encoded, spaceAsPlus)
    const query = queryStringOf(source)
    const lines = [encoded, "", `Encoded ${source.length} → ${encoded.length} characters`]
    if (query !== null) lines.push(...queryReceipt(queryPairs(query, true)))
    return lines.join("\n")
  },
  "Encoded",
)

const decodeFullUrl = (value: string, plusAsSpace: boolean): string => {
  const hashIndex = value.indexOf("#")
  const beforeHash = hashIndex === -1 ? value : value.slice(0, hashIndex)
  const hash = hashIndex === -1 ? null : decodePercent(value.slice(hashIndex + 1), plusAsSpace)
  const question = beforeHash.indexOf("?")
  const base = question === -1 ? beforeHash : beforeHash.slice(0, question)
  const query = question === -1 ? null : beforeHash.slice(question + 1)
  let decodedBase: string
  try {
    decodedBase = decodeURI(base)
  } catch {
    decodedBase = base
  }
  const decodedQuery =
    query === null
      ? null
      : queryPairs(query, plusAsSpace)
          .map((pair) => {
            const equals = pair.raw.indexOf("=")
            return equals === -1 ? pair.key : `${pair.key}=${pair.value}`
          })
          .join("&")
  return `${decodedBase}${decodedQuery === null ? "" : `?${decodedQuery}`}${hash === null ? "" : `#${hash}`}`
}

const urlDecoder = defineTextTool(
  "url-decoder",
  (text, input) => {
    const source = requireText(input, "Paste an encoded URL or value first.")
    const full = optionString(input, "mode", "component") === "full"
    const plusAsSpace = optionBoolean(input, "plusAsSpace", true)
    let decoded: string
    try {
      decoded = full ? decodeFullUrl(source, plusAsSpace) : decodePercent(source, plusAsSpace)
    } catch (cause) {
      return fail(`This URL could not be decoded. ${messageOf(cause)}`)
    }
    const query = queryStringOf(source)
    const lines = [decoded]
    if (query !== null) lines.push(...queryReceipt(queryPairs(query, plusAsSpace)))
    return lines.join("\n")
  },
  "Decoded",
)

type SqlTokenKind = "word" | "string" | "quoted" | "number" | "comment" | "punct" | "operator"

interface SqlToken {
  readonly kind: SqlTokenKind
  readonly value: string
}

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "BY", "ORDER", "HAVING", "LIMIT", "OFFSET",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "RETURNING", "JOIN", "LEFT",
  "RIGHT", "FULL", "INNER", "OUTER", "CROSS", "ON", "AND", "OR", "NOT", "UNION", "ALL",
  "DISTINCT", "AS", "ASC", "DESC", "NULLS", "FIRST", "LAST", "CASE", "WHEN", "THEN",
  "ELSE", "END", "WITH", "RECURSIVE", "CREATE", "TABLE", "VIEW", "INDEX", "DROP", "ALTER",
  "ADD", "COLUMN", "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "DEFAULT", "CONSTRAINT",
  "UNIQUE", "CHECK", "BEGIN", "COMMIT", "ROLLBACK", "TRANSACTION", "IF", "EXISTS", "IN",
  "IS", "LIKE", "BETWEEN", "TRUE", "FALSE", "NULL", "CAST", "COALESCE", "USING", "EXPLAIN",
  "ANALYZE", "TRUNCATE", "REPLACE", "CONFLICT", "DO", "NOTHING", "RETURNING", "OVER",
  "PARTITION", "WINDOW", "FETCH", "NEXT", "ROWS", "ONLY",
])

const SQL_CLAUSES = new Set([
  "SELECT", "FROM", "WHERE", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "OFFSET",
  "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE FROM", "RETURNING", "UNION", "UNION ALL",
  "EXCEPT", "INTERSECT", "LEFT JOIN", "RIGHT JOIN", "FULL JOIN", "INNER JOIN", "CROSS JOIN",
  "LEFT OUTER JOIN", "RIGHT OUTER JOIN", "FULL OUTER JOIN", "ON", "WITH",
])

const SQL_PHRASES: ReadonlyArray<ReadonlyArray<string>> = [
  ["LEFT", "OUTER", "JOIN"],
  ["RIGHT", "OUTER", "JOIN"],
  ["FULL", "OUTER", "JOIN"],
  ["LEFT", "JOIN"],
  ["RIGHT", "JOIN"],
  ["FULL", "JOIN"],
  ["INNER", "JOIN"],
  ["CROSS", "JOIN"],
  ["OUTER", "JOIN"],
  ["GROUP", "BY"],
  ["ORDER", "BY"],
  ["PARTITION", "BY"],
  ["INSERT", "INTO"],
  ["DELETE", "FROM"],
  ["UNION", "ALL"],
]

const tokenizeSql = (source: string): Array<SqlToken> => {
  const tokens: Array<SqlToken> = []
  let index = 0
  const isWordStart = (character: string): boolean => /[A-Za-z_@#:$]/.test(character)
  const isWordPart = (character: string): boolean => /[A-Za-z0-9_$#@]/.test(character)

  while (index < source.length) {
    const character = source[index] ?? ""
    if (/\s/.test(character)) {
      index += 1
      continue
    }
    if (character === "-" && source[index + 1] === "-") {
      const end = source.indexOf("\n", index)
      tokens.push({ kind: "comment", value: source.slice(index, end === -1 ? undefined : end) })
      index = end === -1 ? source.length : end
      continue
    }
    if (character === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2)
      const stop = end === -1 ? source.length : end + 2
      tokens.push({ kind: "comment", value: source.slice(index, stop) })
      index = stop
      continue
    }
    if (character === "'" || character === '"' || character === "`") {
      const quote = character
      let value = quote
      index += 1
      while (index < source.length) {
        const current = source[index] ?? ""
        value += current
        index += 1
        if (current === quote) {
          if (source[index] === quote) {
            value += quote
            index += 1
          } else {
            break
          }
        }
      }
      tokens.push({ kind: quote === "'" ? "string" : "quoted", value })
      continue
    }
    if (character === "[") {
      const end = source.indexOf("]", index + 1)
      const stop = end === -1 ? source.length : end + 1
      tokens.push({ kind: "quoted", value: source.slice(index, stop) })
      index = stop
      continue
    }
    if (character === ":" && source[index + 1] === ":") {
      tokens.push({ kind: "operator", value: "::" })
      index += 2
      continue
    }
    if (/[0-9]/.test(character) || (character === "." && /[0-9]/.test(source[index + 1] ?? ""))) {
      const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(index))
      const value = match?.[0] ?? character
      tokens.push({ kind: "number", value })
      index += value.length
      continue
    }
    if (isWordStart(character)) {
      let end = index + 1
      while (end < source.length && isWordPart(source[end] ?? "")) end += 1
      tokens.push({ kind: "word", value: source.slice(index, end) })
      index = end
      continue
    }
    const triple = source.slice(index, index + 3)
    const double = source.slice(index, index + 2)
    if (triple === "->>") {
      tokens.push({ kind: "operator", value: triple })
      index += 3
      continue
    }
    if (["<>", "!=", "<=", ">=", "::", "||", "->"].includes(double)) {
      tokens.push({ kind: "operator", value: double })
      index += 2
      continue
    }
    if ("=<>+-*/%".includes(character)) {
      tokens.push({ kind: "operator", value: character })
      index += 1
      continue
    }
    tokens.push({ kind: "punct", value: character })
    index += 1
  }
  return tokens
}

const collapseSqlPhrases = (tokens: ReadonlyArray<SqlToken>): Array<SqlToken> => {
  const collapsed: Array<SqlToken> = []
  let index = 0
  while (index < tokens.length) {
    let matched = false
    for (const phrase of SQL_PHRASES) {
      if (index + phrase.length > tokens.length) continue
      let same = true
      for (let offset = 0; offset < phrase.length; offset += 1) {
        const token = tokens[index + offset]
        const expected = phrase[offset]
        if (
          token === undefined ||
          expected === undefined ||
          token.kind !== "word" ||
          token.value.toUpperCase() !== expected
        ) {
          same = false
          break
        }
      }
      if (!same) continue
      collapsed.push({ kind: "word", value: phrase.join(" ") })
      index += phrase.length
      matched = true
      break
    }
    if (matched) continue
    const token = tokens[index]
    if (token !== undefined) collapsed.push(token)
    index += 1
  }
  return collapsed
}

interface SqlParenFrame {
  subquery: boolean
  readonly clause: string
  readonly clauseIndent: number
  readonly clauseDepth: number
}

class SqlWriter {
  private readonly lines: Array<string> = []
  private current = ""
  private indent = 0

  public hasContent(): boolean {
    return this.current.trim().length > 0
  }

  public write(value: string, spaceBefore = true): void {
    if (this.current.length === 0) this.current = " ".repeat(this.indent)
    if (this.current.trim().length > 0 && spaceBefore && !this.current.endsWith(" ")) {
      this.current += " "
    }
    this.current += value
  }

  public raw(value: string): void {
    if (this.current.length === 0) this.current = " ".repeat(this.indent)
    this.current += value
  }

  public newline(indent = this.indent): void {
    const clean = this.current.trimEnd()
    if (clean.trim().length > 0) this.lines.push(clean)
    this.current = ""
    this.indent = indent
  }

  public finish(): string {
    this.newline(0)
    return this.lines.join("\n")
  }
}

const formatSql = (source: string): string => {
  const tokens = collapseSqlPhrases(tokenizeSql(source))
  if (tokens.length === 0) fail("Paste a SQL statement first.")
  const writer = new SqlWriter()
  const parenStack: Array<SqlParenFrame> = []
  let clause = ""
  let clauseIndent = 0
  let clauseDepth = 0
  let previous: SqlToken | null = null

  const baseIndent = (): number => parenStack.length * 2

  const startClause = (text: string, breakAfter: boolean): void => {
    const base = baseIndent()
    writer.newline(base)
    writer.write(text, false)
    clauseDepth = parenStack.length
    if (breakAfter) {
      writer.newline(base + 2)
      clauseIndent = base + 2
    }
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === undefined) continue

    if (token.kind === "comment") {
      if (token.value.startsWith("--")) {
        writer.newline(clauseIndent)
        writer.write(token.value, false)
        writer.newline(clauseIndent)
      } else {
        writer.write(token.value, true)
      }
      previous = token
      continue
    }

    if (token.kind === "word") {
      const upper = token.value.toUpperCase()
      if (SQL_CLAUSES.has(upper)) {
        if (upper === "SELECT") {
          const base = baseIndent()
          writer.newline(base)
          writer.write("SELECT", false)
          const modifier = tokens[index + 1]
          if (
            modifier !== undefined &&
            modifier.kind === "word" &&
            ["DISTINCT", "ALL"].includes(modifier.value.toUpperCase())
          ) {
            writer.write(modifier.value.toUpperCase())
            index += 1
          }
          writer.newline(base + 2)
          clause = "select"
          clauseIndent = base + 2
          clauseDepth = parenStack.length
          if (parenStack.length > 0) {
            const frame = parenStack[parenStack.length - 1]
            if (frame !== undefined) frame.subquery = true
          }
        } else if (upper === "FROM" || upper === "WHERE" || upper === "HAVING" || upper === "GROUP BY" || upper === "ORDER BY" || upper === "RETURNING" || upper === "SET" || upper === "VALUES") {
          startClause(upper, true)
          clause = upper.toLowerCase()
        } else if (upper === "LIMIT" || upper === "OFFSET") {
          startClause(upper, false)
          clause = upper.toLowerCase()
          clauseIndent = 2
        } else if (upper === "INSERT INTO" || upper === "UPDATE" || upper === "DELETE FROM") {
          startClause(upper, false)
          clause = upper.toLowerCase()
          clauseIndent = 2
        } else if (upper === "WITH") {
          startClause(upper, false)
          clause = "with"
          clauseIndent = 2
        } else if (upper.endsWith("JOIN")) {
          writer.newline(baseIndent() + 2)
          writer.write(upper, false)
          clause = "join"
          clauseIndent = baseIndent() + 2
          clauseDepth = parenStack.length
        } else if (upper === "ON") {
          writer.newline(baseIndent() + 4)
          writer.write("ON", false)
          clause = "on"
          clauseIndent = baseIndent() + 4
          clauseDepth = parenStack.length
        } else {
          writer.newline(baseIndent())
          writer.write(upper, false)
          writer.newline(baseIndent())
          clause = ""
          clauseIndent = baseIndent()
          clauseDepth = parenStack.length
        }
      } else if (upper === "AND" || upper === "OR") {
        if (clause !== "select" && clause !== "values" && clause !== "insert into") {
          writer.newline(clause === "on" ? baseIndent() + 4 : baseIndent() + 2)
          writer.write(upper, false)
        } else {
          writer.write(upper, true)
        }
      } else {
        const word = SQL_KEYWORDS.has(upper) ? upper : token.value
        const noSpace =
          previous !== null &&
          (previous.value === "(" || previous.value === "." || previous.value === "::")
        writer.write(word, !noSpace)
      }
      previous = token
      continue
    }

    if (token.kind === "string" || token.kind === "quoted" || token.kind === "number") {
      const noSpace =
        previous !== null &&
        (previous.value === "(" || previous.value === "." || previous.value === "::")
      writer.write(token.value, !noSpace)
      previous = token
      continue
    }

    if (token.kind === "operator") {
      if (token.value === "::") {
        writer.raw("::")
      } else if (
        token.value === "*" &&
        (previous === null || previous.value === "(" || previous.value === ".")
      ) {
        writer.raw("*")
      } else {
        writer.write(token.value, previous !== null && previous.value !== "(")
      }
      previous = token
      continue
    }

    switch (token.value) {
      case ",": {
        writer.raw(",")
        const breakAfterComma = ["select", "from", "set", "values", "group by", "order by", "returning"].includes(clause)
        if (breakAfterComma && parenStack.length === clauseDepth) writer.newline(clauseIndent)
        break
      }
      case ";":
        writer.raw(";")
        writer.newline(0)
        clause = ""
        clauseIndent = 0
        break
      case ".":
        writer.raw(".")
        break
      case "(": {
        const previousWord = previous?.kind === "word" ? previous.value.toUpperCase() : ""
        const needsSpace =
          previous !== null &&
          previous.kind === "word" &&
          ["IN", "VALUES", "EXISTS", "ON", "AND", "OR", "NOT", "AS", "FROM", "WHERE", "SELECT", "USING"].includes(previousWord)
        if (previous !== null && previous.value !== "(" && previous.value !== ".") {
          writer.write("(", needsSpace)
        } else {
          writer.raw("(")
        }
        parenStack.push({ subquery: false, clause, clauseIndent, clauseDepth })
        break
      }
      case ")": {
        const frame = parenStack.pop()
        if (frame?.subquery === true) {
          writer.newline(2 * (parenStack.length + 1))
          writer.raw(")")
          clause = frame.clause
          clauseIndent = frame.clauseIndent
          clauseDepth = frame.clauseDepth
        } else {
          writer.raw(")")
        }
        break
      }
      default:
        writer.write(token.value, true)
        break
    }
    previous = token
  }
  return writer.finish()
}

const sqlFormatter = defineTextTool(
  "sql-formatter",
  (text) => formatSql(text),
  "Formatted",
)

const JWT_ALGORITHMS: Readonly<Record<string, "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512">> = {
  HS256: "SHA-256",
  HS384: "SHA-384",
  HS512: "SHA-512",
}

const base64UrlBytes = (value: string): Uint8Array<ArrayBuffer> => {
  const standard = value.replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/, "")
  const padded = standard.padEnd(standard.length + ((4 - (standard.length % 4)) % 4), "=")
  try {
    return Uint8Array.from(bytesFromBase64(padded))
  } catch (cause) {
    return fail(`The token contains invalid Base64URL data. ${messageOf(cause)}`)
  }
}

const jwtJsonPart = (value: string, label: string): Record<string, unknown> => {
  let decoded: string
  try {
    decoded = bytesText(base64UrlBytes(value))
  } catch (cause) {
    if (cause instanceof Error && cause.message.startsWith("The token")) throw cause
    return fail(`The JWT ${label} is not valid UTF-8.`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(decoded) as unknown
  } catch (cause) {
    return fail(`The JWT ${label} is not valid JSON. ${messageOf(cause)}`)
  }
  if (!isRecord(parsed)) fail(`The JWT ${label} must be a JSON object.`)
  return parsed as Record<string, unknown>
}

const dateFromClaim = (value: unknown): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const date = new Date(value * 1000)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const claimLine = (name: string, value: unknown, nowSeconds: number): string | null => {
  const date = dateFromClaim(value)
  if (date === null) return null
  let note = ""
  if (name === "exp" && typeof value === "number") {
    note = value <= nowSeconds ? " · expired" : " · still valid"
  } else if (name === "nbf" && typeof value === "number") {
    note = value > nowSeconds ? " · not active yet" : " · active"
  } else if (name === "iat" && typeof value === "number") {
    note = value > nowSeconds ? " · issued in the future" : ""
  }
  return `  ${name}  ${String(value)} · ${date}${note}`
}

const verifyJwtSignature = async (
  header: Record<string, unknown>,
  token: string,
  secret: string,
): Promise<string> => {
  const algorithm = typeof header["alg"] === "string" ? header["alg"] : ""
  const hash = JWT_ALGORITHMS[algorithm]
  if (hash === undefined) {
    return `not checked · ${algorithm.length > 0 ? algorithm : "missing alg"} is not an HMAC algorithm`
  }
  const parts = token.split(".")
  const signaturePart = parts[2] ?? ""
  const [headerPart, payloadPart] = parts
  if (headerPart === undefined || payloadPart === undefined) return "not checked · malformed token"
  const key = await crypto.subtle.importKey(
    "raw",
    textBytes(secret),
    { name: "HMAC", hash },
    false,
    ["verify"],
  )
  let valid = false
  try {
    valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlBytes(signaturePart),
      textBytes(`${headerPart}.${payloadPart}`),
    )
  } catch (cause) {
    return `not checked · ${messageOf(cause)}`
  }
  return valid ? `valid · HMAC-${algorithm}` : "invalid · the signature does not match the secret"
}

const jwtDecoder = defineTextTool(
  "jwt-decoder",
  async (text, input) => {
    const raw = requireText(input, "Paste a JWT first.").trim()
    const token = (raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : raw).replace(/\s+/g, "")
    const parts = token.split(".")
    if (parts.length !== 3) {
      fail(`A JWT needs three dot-separated parts; this one has ${parts.length}.`)
    }
    const headerPart = parts[0] ?? fail("The JWT is missing its header.")
    const payloadPart = parts[1] ?? fail("The JWT is missing its payload.")
    const header = jwtJsonPart(headerPart, "header")
    const payload = jwtJsonPart(payloadPart, "payload")
    const secret = optionString(input, "secret", "")
    const now = Math.floor(Date.now() / 1000)
    const claims = ["exp", "iat", "nbf"]
      .map((name) => claimLine(name, payload[name], now))
      .filter((line): line is string => line !== null)
    const signature =
      secret.length > 0
        ? await verifyJwtSignature(header, token, secret)
        : "not checked · add an HMAC secret to verify"
    return [
      `JWT · ${typeof header["alg"] === "string" ? header["alg"] : "no alg"}`,
      "",
      "Header",
      JSON.stringify(header, null, 2),
      "",
      "Payload",
      JSON.stringify(payload, null, 2),
      ...(claims.length > 0 ? ["", "Claims", ...claims] : []),
      "",
      "Signature",
      `  ${signature}`,
    ].join("\n")
  },
  "Decoded",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "json-format": jsonFormat,
  "json-to-csv": jsonToCsv,
  "csv-to-json": csvToJson,
  "csv-cleaner": csvCleaner,
  "regex-tester": regexTester,
  "text-diff": textDiff,
  "hash-generate": hashGenerate,
  "jwt-decoder": jwtDecoder,
  base64,
  "url-encoder": urlEncoder,
  "url-decoder": urlDecoder,
  "sql-formatter": sqlFormatter,
}
