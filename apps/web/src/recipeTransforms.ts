export const TRANSFORM_OPERATIONS = [
  {
    id: "trim",
    label: "Trim whitespace",
    description: "Remove spaces and line breaks from the start and end.",
  },
  {
    id: "uppercase",
    label: "Uppercase",
    description: "Convert every letter to upper case.",
  },
  {
    id: "lowercase",
    label: "Lowercase",
    description: "Convert every letter to lower case.",
  },
  {
    id: "collapse-spaces",
    label: "Collapse spaces",
    description: "Turn runs of spaces and tabs into one space.",
  },
  {
    id: "remove-blank-lines",
    label: "Remove blank lines",
    description: "Drop lines that contain only whitespace.",
  },
  {
    id: "dedupe-lines",
    label: "Remove duplicate lines",
    description: "Keep the first copy of each line, in order.",
  },
  {
    id: "sort-lines",
    label: "Sort lines",
    description: "Sort lines alphabetically without changing the text around them.",
  },
  {
    id: "replace",
    label: "Find and replace",
    description: "Replace every literal match. Regular expressions are not executed.",
  },
] as const

export type TransformOperation = (typeof TRANSFORM_OPERATIONS)[number]["id"]

const OPERATION_IDS = new Set<string>(TRANSFORM_OPERATIONS.map((operation) => operation.id))

export const isTransformOperation = (value: string): value is TransformOperation =>
  OPERATION_IDS.has(value)

export const transformLabel = (operation: string): string =>
  TRANSFORM_OPERATIONS.find((candidate) => candidate.id === operation)?.label ?? "Transform"

export const defaultTransformOptions = (
  operation: TransformOperation,
): Readonly<Record<string, string>> =>
  operation === "replace" ? { operation, find: "", replace: "" } : { operation }

const operationOf = (options: Readonly<Record<string, string>>): TransformOperation => {
  const value = options["operation"] ?? "trim"
  return isTransformOperation(value) ? value : "trim"
}

/**
 * Transform steps are deliberately tiny and deterministic. They only touch
 * text already in the tab, never evaluate user input, and never create a file
 * unless the recipe adds an output step after them.
 */
export const applyTransform = (options: Readonly<Record<string, string>>, text: string): string => {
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
      const find = options["find"] ?? ""
      return find.length === 0 ? text : text.replaceAll(find, options["replace"] ?? "")
    }
    default:
      return text
  }
}
