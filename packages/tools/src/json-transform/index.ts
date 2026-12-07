import { B, defineCompute, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { isRecord, parseJson } from "../_shared/json.ts"
import { meta } from "./meta.ts"
import {
  evaluateJsonPath,
  flattenJsonToPaths,
  parseJsonPath,
  PathError,
  unflattenJsonPaths,
} from "./paths.ts"
import { escapeJsonString, JsonStringError, unescapeJsonString } from "./strings.ts"
import { inferTypeScript, safeTypeName } from "./typescript.ts"

type JsonValues = ValuesOf<typeof meta.fields>
type JsonIndent = string | number

const PATH_HELP =
  "Supported syntax: $ for the root, .name for a key, [\"name\"] or ['name'] for any key, and [0] for an array index. Wildcards, recursive descent, filters, slices, unions and negative indexes are not supported."

const errorResult = (title: string, body?: string): Result => ({
  blocks: [B.notice("error", title, body)],
})

const indentFor = (indent: JsonValues["indent"]): JsonIndent =>
  indent === "tab" ? "\t" : indent === "4" ? 4 : 2

const renderJson = (value: unknown, indent: JsonIndent = 0): string =>
  JSON.stringify(value, null, indent) ?? "null"

const lineCount = (text: string): number => (text.length === 0 ? 0 : text.split("\n").length)

const valueType = (value: unknown): string => {
  if (value === null) return "null"
  if (Array.isArray(value)) return "array"
  return typeof value
}

type ParsedInput =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly result: Result }

const readJson = (text: string): ParsedInput => {
  if (text.trim().length === 0) return { ok: false, result: errorResult("Paste JSON first.") }
  const parsed = parseJson(text)
  if (!parsed.ok) {
    return { ok: false, result: errorResult("That JSON could not be read.", parsed.message) }
  }
  return { ok: true, value: parsed.value }
}

const sortJsonKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((entry) => sortJsonKeys(entry))
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted((left, right) => (left < right ? -1 : left > right ? 1 : 0))
        .map((key) => [key, sortJsonKeys(value[key])] as const),
    )
  }
  return value
}

const escapeOperation = (values: JsonValues): Result => {
  if (values.text.length === 0) {
    return errorResult("Paste text to escape.")
  }
  const output = escapeJsonString(values.text, values.escapeQuoted)
  return {
    primaryText: output,
    blocks: [
      B.code(values.escapeQuoted ? "json" : "text", output, {
        fileName: values.escapeQuoted ? "escaped-string.json" : "escaped-string.txt",
      }),
      B.stats([
        ["Input characters", String(values.text.length)],
        ["Output characters", String(output.length)],
      ]),
    ],
  }
}

const unescapeOperation = (values: JsonValues): Result => {
  if (values.text.length === 0) {
    return errorResult("Paste escaped text first.")
  }
  try {
    const output = unescapeJsonString(values.text)
    return {
      primaryText: output,
      blocks: [
        B.code("text", output, { fileName: "unescaped.txt" }),
        B.stats([
          ["Input characters", String(values.text.length)],
          ["Output characters", String(output.length)],
        ]),
      ],
    }
  } catch (cause) {
    if (cause instanceof JsonStringError) {
      return errorResult("That string could not be unescaped.", cause.message)
    }
    throw cause
  }
}

const minifyOperation = (values: JsonValues): Result => {
  const input = readJson(values.text)
  if (!input.ok) return input.result
  const output = renderJson(input.value)
  const saved = values.text.length - output.length
  const percent = values.text.length === 0 ? 0 : Math.round((saved / values.text.length) * 100)
  return {
    primaryText: output,
    blocks: [
      B.code("json", output, { fileName: "minified.json" }),
      B.stats([
        ["Input characters", String(values.text.length)],
        ["Output characters", String(output.length)],
        ["Saved", `${saved} characters (${percent}%)`],
      ]),
    ],
  }
}

const sortOperation = (values: JsonValues): Result => {
  const input = readJson(values.text)
  if (!input.ok) return input.result
  const output = renderJson(sortJsonKeys(input.value), indentFor(values.indent))
  return {
    primaryText: output,
    blocks: [
      B.code("json", output, { fileName: "sorted.json" }),
      B.stats([
        ["Lines", String(lineCount(output))],
        ["Characters", String(output.length)],
      ]),
    ],
  }
}

const flattenOperation = (values: JsonValues): Result => {
  const input = readJson(values.text)
  if (!input.ok) return input.result
  const flattened = flattenJsonToPaths(input.value)
  const output = renderJson(flattened.value, indentFor(values.indent))
  return {
    primaryText: output,
    blocks: [
      B.code("json", output, { fileName: "flattened.json" }),
      B.stats([
        ["Flat paths", String(flattened.paths)],
        ["Max depth", String(flattened.depth)],
      ]),
    ],
  }
}

const unflattenOperation = (values: JsonValues): Result => {
  const input = readJson(values.text)
  if (!input.ok) return input.result
  try {
    const nested = unflattenJsonPaths(input.value)
    const output = renderJson(nested, indentFor(values.indent))
    const paths = isRecord(input.value) ? Object.keys(input.value).length : 0
    return {
      primaryText: output,
      blocks: [
        B.code("json", output, { fileName: "unflattened.json" }),
        B.stats([
          ["Flat paths", String(paths)],
          ["Root", valueType(nested)],
        ]),
      ],
    }
  } catch (cause) {
    if (cause instanceof PathError) {
      return errorResult("Those paths could not be unflattened.", cause.message)
    }
    throw cause
  }
}

const typescriptOperation = (values: JsonValues): Result => {
  const input = readJson(values.text)
  if (!input.ok) return input.result
  const safe = safeTypeName(values.typeName)
  const output = inferTypeScript(input.value, safe.name)
  const blocks: Array<Block> = [
    B.code("ts", output, { fileName: "types.ts" }),
    B.stats([
      ["Root", safe.name],
      ["Lines", String(lineCount(output))],
      ["Characters", String(output.length)],
    ]),
  ]
  if (safe.changed) {
    const requested = values.typeName.trim()
    blocks.push(
      B.notice(
        "warn",
        "Type name adjusted.",
        requested.length === 0
          ? `A blank type name cannot be used, so “${safe.name}” was used instead.`
          : `“${requested}” is not a valid TypeScript type name, so “${safe.name}” was used instead.`,
      ),
    )
  }
  return { primaryText: output, blocks }
}

const pathOperation = (values: JsonValues): Result => {
  const query = values.path.trim()
  if (query.length === 0) return errorResult("Enter a JSONPath query.")
  const input = readJson(values.text)
  if (!input.ok) return input.result

  let steps: ReturnType<typeof parseJsonPath>
  try {
    steps = parseJsonPath(query)
  } catch (cause) {
    if (cause instanceof PathError) {
      return errorResult("That JSONPath could not be read.", `${cause.message} ${PATH_HELP}`)
    }
    throw cause
  }

  const match = evaluateJsonPath(input.value, steps)
  if (!match.matched) {
    return {
      blocks: [
        B.notice(
          "warn",
          "No value matched that JSONPath.",
          `The query is valid, but the document has no value at “${query}”. ${PATH_HELP}`,
        ),
      ],
    }
  }

  const output = renderJson(match.value, indentFor(values.indent))
  return {
    primaryText: output,
    blocks: [
      B.code("json", output, { fileName: "jsonpath-result.json" }),
      B.stats([
        ["Query", query],
        ["Type", valueType(match.value)],
        ["Segments", String(steps.length)],
      ]),
    ],
  }
}

const unreachable = (operation: never): never => {
  throw new Error(`Unknown JSON transform operation: ${String(operation)}`)
}

export default defineCompute(meta, {
  compute: (values) => {
    switch (values.operation) {
      case "escape":
        return escapeOperation(values)
      case "flatten":
        return flattenOperation(values)
      case "minify":
        return minifyOperation(values)
      case "path":
        return pathOperation(values)
      case "sort":
        return sortOperation(values)
      case "typescript":
        return typescriptOperation(values)
      case "unescape":
        return unescapeOperation(values)
      case "unflatten":
        return unflattenOperation(values)
      default:
        return unreachable(values.operation)
    }
  },
})
