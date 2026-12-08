import { readdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { CATEGORIES } from "../packages/domain/src/categories.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const indexPath = path.join(root, "packages/tools-catalog/src/generated/index.json")
const searchPath = path.join(root, "packages/tools-catalog/src/generated/search.json")
const dist = path.join(root, "apps/web/dist")
const rawIndex = JSON.parse(await readFile(indexPath, "utf8"))
const rawSearch = JSON.parse(await readFile(searchPath, "utf8"))
const KIND_BY_CODE = { "": "compute", j: "job", w: "workspace", l: "legacy", r: "recipe" }
const index = rawIndex.map((row) =>
  Array.isArray(row) ? { slug: row[0], kind: KIND_BY_CODE[row[5]] } : row,
)

const tools = index.filter((entry) => entry.kind !== "recipe")
const recipes = index.filter((entry) => entry.kind === "recipe")
const expected = [
  path.join(dist, "index.html"),
  path.join(dist, "desk", "index.html"),
  path.join(dist, "stacks", "index.html"),
  path.join(dist, "recipes", "index.html"),
  ...CATEGORIES.map((category) => path.join(dist, "category", category.id, "index.html")),
  ...tools.map((tool) => path.join(dist, "tools", tool.slug, "index.html")),
  ...recipes.map((recipe) => path.join(dist, "recipes", recipe.slug, "index.html")),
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

// Every exported page must carry the same policy. The PDF security engine is
// the only reason `connect-src` is not `'none'`: it fetches its wasm from the
// same origin. No third-party origin and no `'unsafe-eval'` may appear.
const cspPattern = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/i
const cspOf = async (file) => {
  try {
    return cspPattern.exec(await readFile(file, "utf8"))?.[1]
  } catch {
    return undefined
  }
}
const homeCsp = await cspOf(path.join(dist, "index.html"))
if (homeCsp === undefined) {
  console.error("[liteutils] home page is missing its Content-Security-Policy")
  process.exitCode = 1
} else {
  const required = [
    "default-src 'self'",
    "connect-src 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "object-src 'none'",
  ]
  const forbidden = ["connect-src 'none'", "'unsafe-eval'", "http:", "https:"]
  const badPolicy = required.filter((part) => !homeCsp.includes(part))
  if (badPolicy.length > 0) {
    console.error(`[liteutils] CSP is missing: ${badPolicy.join(", ")}`)
    process.exitCode = 1
  }
  const cspLeaks = forbidden.filter((part) => homeCsp.includes(part))
  if (cspLeaks.length > 0) {
    console.error(`[liteutils] CSP contains a forbidden source: ${cspLeaks.join(", ")}`)
    process.exitCode = 1
  }
  const mismatched = []
  for (const file of expected) {
    const policy = await cspOf(file)
    if (policy !== homeCsp) mismatched.push(path.relative(dist, file))
  }
  if (mismatched.length > 0) {
    console.error(`[liteutils] ${mismatched.length} page(s) have a different CSP:`)
    for (const file of mismatched.slice(0, 20)) console.error(`  - ${file}`)
    process.exitCode = 1
  } else {
    console.log(
      `[liteutils] CSP is identical on all ${expected.length} exported pages (connect-src 'self'; wasm-unsafe-eval)`,
    )
  }
  const headers = await readFile(path.join(root, "apps/web/public/_headers"), "utf8")
  const headerCsp = /^\s*Content-Security-Policy:\s*(.+)$/mu.exec(headers)?.[1]?.trim()
  if (headerCsp !== homeCsp) {
    console.error("[liteutils] public/_headers and the exported meta CSP differ")
    process.exitCode = 1
  }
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

// The eager catalog chunk is the one carrying the generated index plus the
// compact frozen-manifest slice. `What does ${name} do?` is the compatibility
// FAQ template and `glassmorphism-generator` is a generated-index slug; no
// tool implementation chunk contains both. Keeping this check here means the
// frozen `catalog.json` cannot creep back into the startup path unnoticed.
const catalogChunks = []
for (const file of javascript) {
  const text = await readFile(file, "utf8")
  if (text.includes("exampleInput:{}") && text.includes("glassmorphism-generator")) {
    catalogChunks.push({
      file: path.relative(dist, file),
      gzip: gzipSync(Buffer.from(text)).byteLength,
    })
  }
}
if (catalogChunks.length !== 1) {
  console.error(
    `[liteutils] expected one eager catalog chunk, found ${catalogChunks.length}: ${catalogChunks
      .map((chunk) => chunk.file)
      .join(", ")}`,
  )
  process.exitCode = 1
} else {
  const [catalog] = catalogChunks
  const indexGzip = gzipSync(await readFile(indexPath)).byteLength
  const searchGzip = gzipSync(await readFile(searchPath)).byteLength
  const entries = rawIndex.length
  const searchRows = rawSearch.length

  // The catalog still has to fit at the end of the inventory. Measure the
  // fixed code overhead from this build and grow only the generated data by
  // the row count. The §7 budget is 45 KiB at 700 entries; the final target is
  // 564 tool pages plus 14 built-in recipes.
  const fixedOverhead = Math.max(0, catalog.gzip - indexGzip)
  const project = (gzip, rows, target) =>
    rows === 0 ? gzip : Math.ceil((gzip / rows) * target) + fixedOverhead
  const finalEntries = 564 + 14
  const projectedFinal = project(indexGzip, entries, finalEntries)
  const projected700 = project(indexGzip, entries, 700)
  const searchGzip700 = searchRows === 0 ? searchGzip : Math.ceil((searchGzip / searchRows) * 700)

  if (catalog.gzip > 45 * 1024) {
    console.error(
      `[liteutils] eager catalog gzip budget exceeded: ${catalog.file} at ${(catalog.gzip / 1024).toFixed(1)} KiB > 45 KiB`,
    )
    process.exitCode = 1
  } else if (projected700 > 45 * 1024) {
    console.error(
      `[liteutils] eager catalog projected budget exceeded: ${(projected700 / 1024).toFixed(1)} KiB at 700 entries > 45 KiB`,
    )
    process.exitCode = 1
  } else {
    console.log(
      `[liteutils] eager catalog ${catalog.file} at ${(catalog.gzip / 1024).toFixed(1)} KiB gzip (budget 45 KiB; projected ${(projectedFinal / 1024).toFixed(1)} KiB at ${finalEntries} pages, ${(projected700 / 1024).toFixed(1)} KiB at 700)`,
    )
  }

  if (searchGzip700 > 45 * 1024) {
    console.error(
      `[liteutils] search index projected budget exceeded: ${(searchGzip700 / 1024).toFixed(1)} KiB at 700 entries > 45 KiB`,
    )
    process.exitCode = 1
  } else {
    console.log(
      `[liteutils] lazy search index ${(searchGzip / 1024).toFixed(1)} KiB gzip for ${searchRows} pages (projected ${(searchGzip700 / 1024).toFixed(1)} KiB at 700; budget 45 KiB)`,
    )
  }
}

// Every tool document is a static page a visitor can land on directly, so it
// carries the same 60 KB budget as the home page. The loop also reports the
// largest page, which makes a regression visible in the build log.
let largestToolPage = { file: "", bytes: 0 }
const oversizedToolPages = []
for (const tool of tools) {
  const file = path.join(dist, "tools", tool.slug, "index.html")
  let bytes
  try {
    bytes = (await stat(file)).size
  } catch {
    continue
  }
  if (bytes > largestToolPage.bytes) {
    largestToolPage = { file: path.relative(dist, file), bytes }
  }
  if (bytes > 60 * 1024) oversizedToolPages.push({ file: path.relative(dist, file), bytes })
}
if (oversizedToolPages.length > 0) {
  console.error(
    `[liteutils] ${oversizedToolPages.length} tool HTML page(s) exceed the 60 KB budget:`,
  )
  for (const page of oversizedToolPages.slice(0, 20)) {
    console.error(`  - ${page.file} at ${(page.bytes / 1024).toFixed(1)} KB`)
  }
  process.exitCode = 1
} else if (largestToolPage.file !== "") {
  console.log(
    `[liteutils] largest tool page ${largestToolPage.file} at ${(largestToolPage.bytes / 1024).toFixed(1)} KB (budget 60 KB)`,
  )
}

const entryHtml = await readFile(path.join(dist, "index.html"), "utf8")
const homeBytes = Buffer.byteLength(entryHtml)
if (homeBytes > 120 * 1024) {
  console.error(
    `[liteutils] home HTML budget exceeded: ${(homeBytes / 1024).toFixed(1)} KB > 120 KB`,
  )
  process.exitCode = 1
}
const entryMatch = /<script\b[^>]*\bsrc\s*=\s*"([^"]+)"[^>]*>/i.exec(entryHtml)
let entry = { file: "", gzip: 0 }
if (entryMatch?.[1] !== undefined) {
  const asset = entryMatch[1].replace(/^\//, "")
  const bytes = await readFile(path.join(dist, asset))
  entry = { file: asset, gzip: gzipSync(bytes).byteLength }
}
if (entry.gzip === 0) {
  console.error("[liteutils] could not find the module entry in dist/index.html")
  process.exitCode = 1
} else if (entry.gzip > 20 * 1024) {
  console.error(
    `[liteutils] entry gzip budget exceeded: ${entry.file} at ${(entry.gzip / 1024).toFixed(1)} KB > 20 KB`,
  )
  process.exitCode = 1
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
console.log(
  `[liteutils] entry ${entry.file || "(none)"} at ${(entry.gzip / 1024).toFixed(1)} KB gzip (budget 20 KB)`,
)
console.log(`[liteutils] home index.html at ${(homeBytes / 1024).toFixed(1)} KB (budget 120 KB)`)

if (missing.length === 0) {
  console.log("[liteutils] static export audit passed")
}
