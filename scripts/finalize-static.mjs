import { appendFile, copyFile, mkdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { CATEGORIES } from "../packages/domain/src/categories.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = path.join(root, "apps/web/dist")
const rawIndex = JSON.parse(
  await readFile(path.join(root, "packages/tools-catalog/src/generated/index.json"), "utf8"),
)
const KIND_BY_CODE = { "": "compute", j: "job", w: "workspace", l: "legacy", r: "recipe" }
const index = rawIndex.map((row) =>
  Array.isArray(row) ? { slug: row[0], kind: KIND_BY_CODE[row[5]] } : row,
)

const copyIfPresent = async (from, to) => {
  try {
    await stat(from)
  } catch {
    return false
  }
  await mkdir(path.dirname(to), { recursive: true })
  await copyFile(from, to)
  return true
}

let copied = 0
for (const route of ["desk", "stacks", "recipes", "recipes/new", "dev/stacks"]) {
  const source = path.join(dist, `${route}.html`)
  const destination = path.join(dist, route, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}
for (const category of CATEGORIES) {
  const source = path.join(dist, "category", `${category.id}.html`)
  const destination = path.join(dist, "category", category.id, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

for (const tool of index) {
  if (tool.kind === "recipe") continue
  const source = path.join(dist, "tools", `${tool.slug}.html`)
  const destination = path.join(dist, "tools", tool.slug, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

for (const recipe of index) {
  if (recipe.kind !== "recipe") continue
  const source = path.join(dist, "recipes", `${recipe.slug}.html`)
  const destination = path.join(dist, "recipes", recipe.slug, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

console.log(`[liteutils] finalized ${copied} nested route(s) as index.html`)

// A stack id or recipe id is not known at build time. The shell reads the id
// from the address bar, so every detail URL gets that shell rather than a 404.
// The stacks rule uses `:id` rather than `*`: Cloudflare rejects a wildcard
// rule whose target is an index file (`/stacks/* /stacks/index.html`) as an
// infinite loop, because `/stacks/index.html` redirects back to `/stacks/`.
await appendFile(
  path.join(dist, "_redirects"),
  [
    "/stacks/:id /stacks/index.html 200",
    "/stacks/:id/ /stacks/ 200",
    "/recipes/mine/:id /recipes/index.html 200",
    "/recipes/edit/:id /recipes/new/index.html 200",
    "/recipes/mine/:id/edit /recipes/new/index.html 200",
    "",
  ].join("\n"),
)
