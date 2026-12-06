/**
 * Frozen copy of the v1 `applyTransform` (apps/web/src/recipeTransforms.ts).
 * Transform pseudo-steps that no ported preset replaces yet run through this
 * exact implementation until Phase 4.5 maps them. The legacy file stays
 * untouched.
 */
const OPERATIONS = new Set([
  "trim",
  "uppercase",
  "lowercase",
  "collapse-spaces",
  "remove-blank-lines",
  "dedupe-lines",
  "sort-lines",
  "replace",
])

const operationOf = (options: Readonly<Record<string, unknown>>): string => {
  const value = options["operation"] ?? "trim"
  return typeof value === "string" && OPERATIONS.has(value) ? value : "trim"
}

const stringOf = (options: Readonly<Record<string, unknown>>, key: string): string => {
  const value = options[key]
  return typeof value === "string" ? value : ""
}

export const applyFrozenTransform = (
  options: Readonly<Record<string, unknown>>,
  text: string,
): string => {
  switch (operationOf(options)) {
    case "trim":
      return text.trim()
    case "uppercase":
      return text.toUpperCase()
    case "lowercase":
      return text.toLowerCase()
    case "collapse-spaces":
      return text.replace(/[ \t]+/g, " ")
    case "remove-blank-lines":
      return text
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .join("\n")
    case "dedupe-lines": {
      const seen = new Set<string>()
      return text
        .split("\n")
        .filter((line) => {
          if (seen.has(line)) return false
          seen.add(line)
          return true
        })
        .join("\n")
    }
    case "sort-lines":
      return text
        .split("\n")
        .toSorted((left, right) => left.localeCompare(right))
        .join("\n")
    case "replace": {
      const find = stringOf(options, "find")
      return find.length === 0 ? text : text.replaceAll(find, stringOf(options, "replace"))
    }
    default:
      return text
  }
}
