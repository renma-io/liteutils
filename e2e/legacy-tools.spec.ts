import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * Phase 7.2 finished the workspace ports, so no frozen page is still served by
 * the legacy workbench. Every old catalog tool now resolves to a native page or
 * one of the explicit renames in `_redirects`. Phase 9 deletes this file with
 * the legacy catalog.
 */

interface Manifest {
  slug: string
}

interface IndexEntry {
  slug: string
  kind: string
}

const catalog: { tools: Array<Manifest> } = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/catalog.json"), "utf8"),
)
const index: IndexEntry[] = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const newHostSlugs = new Set(
  index
    .filter((entry) => entry.kind !== "legacy" && entry.kind !== "recipe")
    .map((entry) => entry.slug),
)
const redirectedToolSlugs = new Set(
  readFileSync(path.resolve("apps/web/public/_redirects"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(" ")[0] ?? "")
    .filter((from) => from.startsWith("/tools/"))
    .map((from) => from.slice("/tools/".length)),
)

test.use({ serviceWorkers: "block" })

test("every frozen page has a native host or an explicit redirect", () => {
  const missing = catalog.tools.filter(
    (tool) => !newHostSlugs.has(tool.slug) && !redirectedToolSlugs.has(tool.slug),
  )
  expect(missing.map((tool) => tool.slug)).toEqual([])
  expect(catalog.tools).toHaveLength(144)
  expect(index.filter((entry) => entry.kind === "legacy")).toEqual([])
})
