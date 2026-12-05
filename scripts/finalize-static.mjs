import { copyFile, mkdir, readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { CATEGORIES } from "../packages/domain/src/categories.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = path.join(root, "apps/web/dist")
const index = JSON.parse(
  await readFile(path.join(root, "packages/tools-catalog/src/generated/index.json"), "utf8"),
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
for (const category of CATEGORIES) {
  const source = path.join(dist, "category", `${category.id}.html`)
  const destination = path.join(dist, "category", category.id, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

for (const tool of index) {
  const source = path.join(dist, "tools", `${tool.slug}.html`)
  const destination = path.join(dist, "tools", tool.slug, "index.html")
  if (await copyIfPresent(source, destination)) copied += 1
}

console.log(`[liteutils] finalized ${copied} nested route(s) as index.html`)
