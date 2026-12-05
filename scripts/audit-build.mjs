import { readdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { gzipSync } from "node:zlib"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const catalogPath = path.join(root, "packages/tools-catalog/src/catalog.json")
const dist = path.join(root, "apps/web/dist")
const catalog = JSON.parse(await readFile(catalogPath, "utf8"))

const expected = [
  path.join(dist, "index.html"),
  path.join(dist, "desk", "index.html"),
  path.join(dist, "stacks", "index.html"),
  path.join(dist, "recipes", "index.html"),
  ...catalog.categories.map((category) => path.join(dist, "category", category.id, "index.html")),
  ...catalog.tools.map((tool) => path.join(dist, "tools", tool.slug, "index.html")),
  path.join(dist, "404.html"),
]

const missing = []
for (const file of expected) {
  try {
    await stat(file)
  } catch {
    missing.push(path.relative(dist, file))
  }
}

if (missing.length > 0) {
  console.error(`[liteutils] static export is missing ${missing.length} page(s):`)
  for (const file of missing.slice(0, 20)) console.error(`  - ${file}`)
  process.exitCode = 1
}

const walk = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }
  return files
}

const files = await walk(dist)
const javascript = files.filter((file) => file.endsWith(".js"))

let largest = { file: "", gzip: 0 }
for (const file of javascript) {
  const bytes = await readFile(file)
  const gzip = gzipSync(bytes).byteLength
  if (gzip > largest.gzip) largest = { file: path.relative(dist, file), gzip }
}

const entry = javascript.find((file) => path.basename(file).startsWith("entry-client"))
if (entry !== undefined) {
  const gzip = gzipSync(await readFile(entry)).byteLength
  if (gzip > 90 * 1024) {
    console.error(`[liteutils] entry gzip budget exceeded: ${(gzip / 1024).toFixed(1)} KB > 90 KB`)
    process.exitCode = 1
  }
}

const leaks = []
for (const file of javascript) {
  const text = await readFile(file, "utf8")
  if (text.includes('from"node:') || text.includes("from 'node:")) {
    leaks.push(path.relative(dist, file))
  }
}

if (leaks.length > 0) {
  console.error(`[liteutils] server-only imports leaked into ${leaks.length} client chunk(s):`)
  for (const file of leaks.slice(0, 10)) console.error(`  - ${file}`)
  process.exitCode = 1
}

// Only real resource tags are audited. Canonical, Open Graph and JSON-LD URLs
// are metadata, not requests, so they must not make a local-only page fail.
const allowedHosts = new Set([
  "liteutils.site",
  "www.liteutils.site",
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
])
const htmlFiles = files.filter((file) => file.endsWith(".html"))
const htmlTag = /<(script|link|img|iframe)\b[^>]*>/gi
const attributeValue = (tag, attribute) => {
  const match = new RegExp(`\\s${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(
    tag,
  )
  return match?.[1] ?? match?.[2] ?? match?.[3]
}
const externalAssets = []
const auditUrl = (file, tagName, rawUrl) => {
  if (rawUrl === undefined) return
  const value = rawUrl.trim()
  if (value === "" || value.startsWith("#") || value.startsWith("/")) return
  if (/^(data|blob|mailto|tel|javascript):/i.test(value)) return
  const absolute = value.startsWith("//") ? `https:${value}` : value
  if (!/^https?:/i.test(absolute)) return
  let parsed
  try {
    parsed = new URL(absolute)
  } catch {
    externalAssets.push({ file, tagName, value })
    return
  }
  if (allowedHosts.has(parsed.hostname)) return
  externalAssets.push({ file, tagName, value })
}

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8")
  for (const match of html.matchAll(htmlTag)) {
    const tag = match[0]
    const tagName = match[1].toLowerCase()
    auditUrl(file, tagName, attributeValue(tag, tagName === "link" ? "href" : "src"))
  }
}

if (externalAssets.length > 0) {
  console.error(
    `[liteutils] ${externalAssets.length} HTML resource(s) point at an external origin:`,
  )
  for (const asset of externalAssets.slice(0, 20)) {
    console.error(`  - ${path.relative(dist, asset.file)}: <${asset.tagName}> ${asset.value}`)
  }
  process.exitCode = 1
}

console.log(
  `[liteutils] audited ${javascript.length} JS chunks and ${htmlFiles.length} HTML pages for local-only resources`,
)
console.log(
  `[liteutils] largest chunk ${largest.file || "(none)"} at ${(largest.gzip / 1024).toFixed(1)} KB gzip`,
)

if (missing.length === 0) {
  console.log("[liteutils] static export audit passed")
}
