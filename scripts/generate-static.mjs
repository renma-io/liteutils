import { mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const catalogPath = path.join(root, "packages/tools-catalog/src/catalog.json")
const publicDir = path.join(root, "apps/web/public")
const origin = "https://liteutils.site"

const catalog = JSON.parse(await readFile(catalogPath, "utf8"))

const paths = [
  "/",
  "/desk",
  "/stacks",
  "/recipes",
  ...catalog.categories.map((category) => `/category/${category.id}`),
  ...catalog.tools.map((tool) => `/tools/${tool.slug}`),
  "/404",
]

const urls = paths
  .map((route) => `  <url><loc>${origin}${route}</loc><changefreq>weekly</changefreq></url>`)
  .join("\n")

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`

const robots = `User-agent: *
Allow: /
Disallow: /404.html

Sitemap: ${origin}/sitemap.xml
`

await mkdir(publicDir, { recursive: true })
await writeFile(path.join(publicDir, "sitemap.xml"), sitemap)
await writeFile(path.join(publicDir, "robots.txt"), robots)

console.log(
  `[liteutils] wrote sitemap.xml and robots.txt for ${paths.length} prerender paths (${catalog.tools.length} tools, ${catalog.categories.length} categories)`,
)
