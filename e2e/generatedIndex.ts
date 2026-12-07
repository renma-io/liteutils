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
    accepts: split(row[9], ","),
    ...(typeof row[12] === "number" ? { acceptsMin: row[12] } : {}),
    legacySlugs: split(row[13], ","),
    featured: row[14] === 1,
    steps: split(row[15], ","),
  }
})
