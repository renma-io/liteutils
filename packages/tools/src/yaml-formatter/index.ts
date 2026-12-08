import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { formatYaml, parseYaml, YamlError } from "./yaml.ts"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((item) => sortValue(item))
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortValue(item)]),
    )
  }
  return value
}

const errorNotice = (
  title: string,
  body: string,
): { blocks: Array<Block>; primaryText: string } => ({
  blocks: [B.notice("error", title, body)],
  primaryText: `${title} ${body}`,
})

export default defineCompute(meta, {
  compute: (values) => {
    const source = values.text.trim()
    const hasContent = source
      .split("\n")
      .some((line) => line.trim().length > 0 && !line.trim().startsWith("#"))
    if (!hasContent) {
      return {
        blocks: [
          B.notice(
            "info",
            "Paste a document to format",
            "YAML, JSON, comments, lists and block scalars are all accepted. Drop a .yaml, .yml or .json file too.",
          ),
        ],
        primaryText: "Paste a YAML or JSON document to format.",
      }
    }
    const indent = values.indent === "4" ? 4 : 2
    const mode = values.mode
    let parsed: unknown
    try {
      parsed = mode === "from-json" ? (JSON.parse(source) as unknown) : parseYaml(source)
    } catch (cause) {
      if (cause instanceof YamlError) {
        return errorNotice(`YAML error on line ${cause.line}`, cause.message)
      }
      const message = cause instanceof Error ? cause.message : "The document could not be parsed."
      return errorNotice(
        "Could not parse this document",
        mode === "from-json" ? `JSON error: ${message}` : message,
      )
    }
    const sorted = values.sortKeys ? sortValue(parsed) : parsed
    let output: string
    let language: "yaml" | "json"
    if (mode === "to-json") {
      output = `${JSON.stringify(sorted, null, indent)}\n`
      language = "json"
    } else {
      output = formatYaml(sorted, indent, false)
      language = "yaml"
    }
    const inputLines = source.split("\n").length
    const outputLines = output.trimEnd().split("\n").length
    const topLevel = Array.isArray(parsed)
      ? `${parsed.length} items`
      : isRecord(parsed)
        ? `${Object.keys(parsed).length} keys`
        : "scalar"
    return {
      primaryText: output,
      blocks: [
        B.code(language, output, {
          fileName: language === "json" ? "converted.json" : "formatted.yaml",
        }),
        B.stats([
          [
            "Mode",
            mode === "to-json"
              ? "YAML to JSON"
              : mode === "from-json"
                ? "JSON to YAML"
                : "Format YAML",
          ],
          ["Top level", topLevel],
          ["Lines", `${inputLines} → ${outputLines}`],
          ["Indent", `${indent} spaces`],
          ["Keys", values.sortKeys ? "sorted" : "source order"],
        ]),
      ],
    }
  },
})
