/**
 * Writes the static catalog files (`_redirects`, `sitemap.xml`, `robots.txt`)
 * from the generated index. The new generator owns these files too; this
 * wrapper stays for the `web` package's predev/prebuild scripts and for
 * `pnpm catalog:static`.
 */
import { mkdir, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { CATEGORIES } from "../packages/domain/src/categories.ts"
import { buildCatalog, staticFilesFor } from "./catalog/build.ts"
import { sitemapPaths } from "./catalog/static.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const publicDir = path.join(root, "apps/web/public")

const result = await buildCatalog()
const files = staticFilesFor(result)
await mkdir(publicDir, { recursive: true })
for (const [file, content] of files) {
  await writeFile(path.join(publicDir, file), content)
}

const tools = result.entries.filter((entry) => entry.kind !== "recipe").length
const recipes = result.entries.filter((entry) => entry.kind === "recipe").length
console.log(
  `[liteutils] wrote ${files.size} static files for ${sitemapPaths(result.entries).length} prerender paths ` +
    `(${tools} tools, ${recipes} recipes, ${CATEGORIES.length} categories)`,
)
