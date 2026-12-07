import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

interface IndexEntry {
  slug: string
  name: string
  description: string
  kind: string
}

const index: IndexEntry[] = JSON.parse(
  readFileSync(path.resolve("packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const dist = path.resolve("apps/web/dist")

const decodeEntities = (value: string): string =>
  value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&nbsp;", " ")

const textOf = (html: string): string =>
  decodeEntities(
    html
      .replaceAll(/<[^>]*>/gu, " ")
      .replaceAll(/\s+/gu, " ")
      .trim(),
  )

const pageFile = (entry: IndexEntry): string =>
  entry.kind === "recipe"
    ? path.join(dist, "recipes", entry.slug, "index.html")
    : path.join(dist, "tools", entry.slug, "index.html")

const routeOf = (entry: IndexEntry): string =>
  entry.kind === "recipe" ? `/recipes/${entry.slug}` : `/tools/${entry.slug}`

test.describe("prerendered page contract", () => {
  for (const entry of index) {
    test(`${entry.kind} / ${entry.slug}`, () => {
      const html = readFileSync(pageFile(entry), "utf8")
      const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/iu.exec(html)?.[1]
      expect(h1, `${entry.slug} has no H1`).toBeDefined()
      expect(textOf(h1 ?? "")).toBe(decodeEntities(entry.name))

      expect(html).toContain(`<link rel="canonical" href="https://liteutils.site${routeOf(entry)}"`)
      const description = /<meta name="description" content="([^"]*)"/iu.exec(html)?.[1]
      expect(description, `${entry.slug} has no description meta`).toBeDefined()
      expect(decodeEntities(description ?? "").trim()).toBe(entry.description)
    })
  }
})
