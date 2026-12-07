import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { parseJson } from "../_shared/json.ts"
import { inferSchema, isRecord, jsonStats, treeRows } from "./schema.ts"
import { meta } from "./meta.ts"

type JsonValues = ValuesOf<typeof meta.fields>

const failure = (message: string): Result => ({
  blocks: [B.notice("error", "Invalid JSON", message)],
  primaryText: message,
})

const indentOf = (value: string): string => (value === "tab" ? "\t" : value === "4" ? "    " : "  ")

const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortValue)
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key])
    return sorted
  }
  return value
}

const summary = (value: unknown): string => {
  const stats = jsonStats(value)
  return `${stats.type} · ${stats.nodes} node${stats.nodes === 1 ? "" : "s"} · depth ${stats.depth}`
}

const studio = (values: JsonValues, value: unknown): Result => {
  const prepared = values.sortKeys ? sortValue(value) : value
  const text = JSON.stringify(prepared, null, indentOf(values.indent))
  const stats = jsonStats(value)
  return {
    primaryText: text,
    blocks: [
      B.code("json", text, { fileName: "formatted.json" }),
      B.stats([
        ["Root", stats.type],
        ["Nodes", String(stats.nodes)],
        ["Depth", String(stats.depth)],
        ["Objects", String(stats.objects)],
        ["Arrays", String(stats.arrays)],
        ["Leaves", String(stats.leaves)],
      ]),
    ],
  }
}

const tree = (values: JsonValues, value: unknown): Result => {
  const stats = jsonStats(value)
  const rows = treeRows(value)
  const text = JSON.stringify(value, null, indentOf(values.indent))
  return {
    primaryText: text,
    blocks: [
      B.json(value),
      B.stats([
        ["Root", stats.type],
        ["Nodes", String(stats.nodes)],
        ["Depth", String(stats.depth)],
        ["Rows shown", String(rows.length)],
      ]),
      B.table(
        ["Path", "Type", "Value"],
        rows.map((row) => [row.path, row.type, row.value]),
        { title: "Paths", csvName: "json-paths.csv" },
      ),
      ...(stats.nodes > rows.length
        ? [
            B.notice(
              "info",
              "The path table is capped.",
              `The document has ${stats.nodes} nodes; the first ${rows.length} paths are listed.`,
            ),
          ]
        : []),
    ],
  }
}

const schema = (values: JsonValues, value: unknown): Result => {
  const generated = inferSchema(value, {
    title: values.rootName,
    markRequired: values.markRequired,
  })
  const text = JSON.stringify(generated, null, indentOf(values.indent))
  const stats = jsonStats(value)
  return {
    primaryText: text,
    blocks: [
      B.code("json", text, { fileName: "schema.json" }),
      B.stats([
        ["Schema", "Draft 2020-12"],
        ["Root", stats.type],
        ["Properties", String(stats.objects)],
        ["Arrays", String(stats.arrays)],
      ]),
    ],
  }
}

const validate = (value: unknown): Result => {
  const stats = jsonStats(value)
  const text = `Valid JSON: ${summary(value)}.`
  return {
    primaryText: text,
    blocks: [
      B.notice("info", "Valid JSON", `${summary(value)}. The document is syntactically valid.`),
      B.stats([
        ["Root", stats.type],
        ["Nodes", String(stats.nodes)],
        ["Depth", String(stats.depth)],
        ["Objects", String(stats.objects)],
        ["Arrays", String(stats.arrays)],
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const parsed = parseJson(values.text)
    if (!parsed.ok) return failure(parsed.message)
    switch (values.view) {
      case "tree":
        return tree(values, parsed.value)
      case "schema":
        return schema(values, parsed.value)
      case "validate":
        return validate(parsed.value)
      case "studio":
        return studio(values, parsed.value)
    }
  },
})
