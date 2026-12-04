import { readdir, readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const sourceRoots = [
  path.join(root, "packages/machines/src"),
  path.join(root, "packages/ui-bridge/src"),
  path.join(root, "apps/web/src"),
]

const walk = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else if (entry.name.endsWith(".ts")) files.push(full)
  }
  return files
}

const violations = []
for (const sourceRoot of sourceRoots) {
  for (const file of await walk(sourceRoot)) {
    const text = await readFile(file, "utf8")
    const lines = text.split("\n")
    lines.forEach((line, index) => {
      if (/\benq(?:ueue)?\.spawn\(\s*createEffect(?:Stream|EventStream)?Logic\(/.test(line)) {
        violations.push(
          `${path.relative(root, file)}:${index + 1}: inline Effect logic in enq.spawn`,
        )
      }
      if (/\benq(?:ueue)?\(\s*\([^)]*\)\s*=>\s*(?:Effect\.|createEffectLogic\()/.test(line)) {
        violations.push(`${path.relative(root, file)}:${index + 1}: inline Effect in enq action`)
      }
    })
  }
}

if (violations.length > 0) {
  console.error("[liteutils] XState/Effect inline-effect guard failed:")
  for (const violation of violations) console.error(`  - ${violation}`)
  console.error(
    "Declare Effect actions in setupEffect({ actions }) and Effect logic in setupEffect({ actors }).",
  )
  process.exitCode = 1
} else {
  console.log("[liteutils] XState/Effect inline-effect guard passed")
}
