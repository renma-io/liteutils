import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * The generated eager index stores one positional row per page to stay inside
 * the startup budget. Browser code decodes it in @liteutils/tools-catalog; the
 * e2e fixtures read the same rows and need the same field names.
 */
export interface GeneratedIndexEntry {
  readonly slug: string
  readonly name: string
  readonly description: string
  readonly category: string
  readonly keywords: ReadonlyArray<string>
  readonly kind: string
  readonly impl: string
  readonly alsoIn: ReadonlyArray<string>
  readonly accepts: ReadonlyArray<string>
  readonly acceptsMin?: number
  readonly legacySlugs: ReadonlyArray<string>
  readonly featured: boolean
  readonly steps: ReadonlyArray<string>
}

const KIND_BY_CODE: Readonly<Record<string, string>> = {
  "": "compute",
  j: "job",
  w: "workspace",
  l: "legacy",
  r: "recipe",
}

const split = (value: unknown, separator: string): ReadonlyArray<string> =>
  typeof value === "string" && value.length > 0 ? value.split(separator) : []

const ACCEPT_FOR_FORMAT: Readonly<Record<string, string>> = {
  text: "text",
  json: "json",
  csv: "csv",
  tsv: "csv",
  markdown: "markdown",
  html: "text",
  xml: "text",
  yaml: "text",
  css: "text",
  js: "text",
  sql: "text",
  svg: "svg",
}

/**
 * The browser decodes `accepts` from the ports when the compact row omits the
 * column. The fixture must do the same or a workspace with a file port looks
 * like a no-input editor in the shell checks.
 */
const acceptsFromIo = (ioField: string, acceptsField: string): ReadonlyArray<string> => {
  if (acceptsField.length > 0) return acceptsField.split(",")
  const input = ioField.split(">")[0] ?? ""
  if (input.startsWith("t:")) {
    const formats = input.slice(2)
    return formats.length === 0
      ? ["text"]
      : formats.split(",").map((format) => ACCEPT_FOR_FORMAT[format] ?? "text")
  }
  if (input.startsWith("f:")) {
    const [, tokens = ""] = input.split(":")
    return tokens.length === 0 ? [] : tokens.split(",")
  }
  return []
}

const rawIndex: ReadonlyArray<unknown> = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)

export const GENERATED_INDEX: ReadonlyArray<GeneratedIndexEntry> = rawIndex.map((row) => {
  if (!Array.isArray(row)) return row as GeneratedIndexEntry
  const slug = typeof row[0] === "string" ? row[0] : ""
  const kind = KIND_BY_CODE[typeof row[5] === "string" ? row[5] : ""] ?? "legacy"
  const storedImpl = typeof row[7] === "string" ? row[7] : ""
  return {
    slug,
    name: typeof row[1] === "string" ? row[1] : "",
    description: typeof row[2] === "string" ? row[2] : "",
    category: typeof row[3] === "string" ? row[3] : "",
    keywords: split(row[4], "|"),
    kind,
    impl: storedImpl.length > 0 ? storedImpl : kind === "recipe" ? "" : slug,
    alsoIn: split(row[8], ","),
    accepts: acceptsFromIo(
      typeof row[10] === "string" ? row[10] : "",
      typeof row[9] === "string" ? row[9] : "",
    ),
    ...(typeof row[12] === "number" ? { acceptsMin: row[12] } : {}),
    legacySlugs: split(row[13], ","),
    featured: row[14] === 1,
    steps: split(row[15], ","),
  }
})
