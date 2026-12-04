import { copyFile, mkdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = path.join(root, "apps/web/dist")
const catalog = JSON.parse(
  await readFile(path.join(root, "packages/tools-catalog/src/catalog.json"), "utf8"),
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
for (const route of ["desk", "stacks", "recipes"]) {
  const source = path.join(dist, `${route}.html`)
  const destination = path.join(dist, route, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}
for (const category of catalog.categories) {
  const source = path.join(dist, "category", `${category.id}.html`)
  const destination = path.join(dist, "category", category.id, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

for (const tool of catalog.tools) {
  const source = path.join(dist, "tools", `${tool.slug}.html`)
  const destination = path.join(dist, "tools", tool.slug, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

console.log(`[liteutils] finalized ${copied} nested route(s) as index.html`)
