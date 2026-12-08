import { B, defineCompute, fmt, type Block, type Result } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { formatXml, minifyXml, parseXml, type XmlIssue, type XmlParseResult } from "./xml.ts"

const INDENTS: Readonly<Record<string, string>> = {
  "2": "  ",
  "4": "    ",
  tab: "\t",
}

const emptyNotice = (): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [
    B.notice(
      "error",
      "Add XML to check.",
      "Paste an XML document, or drop an .xml file. Nothing is uploaded or sent to a validator.",
    ),
  ],
})

const issueRows = (issues: ReadonlyArray<XmlIssue>): ReadonlyArray<ReadonlyArray<string>> =>
  issues.slice(0, 50).map((issue) => [String(issue.line), String(issue.column), issue.message])

const issueText = (issues: ReadonlyArray<XmlIssue>): string =>
  issues.map((issue) => `Line ${issue.line}, column ${issue.column}: ${issue.message}`).join("\n")

const invalid = (parsed: XmlParseResult): Result => {
  const first = parsed.issues[0]
  return {
    primaryText: issueText(parsed.issues),
    blocks: [
      B.notice(
        "error",
        "That XML is not well-formed.",
        first === undefined
          ? "The document could not be parsed."
          : `Line ${first.line}, column ${first.column}: ${first.message}`,
      ),
      B.table(
        [{ label: "Line", align: "end" }, { label: "Column", align: "end" }, "Issue"],
        issueRows(parsed.issues),
        { title: `Issues (${parsed.issues.length})`, csvName: "xml-issues.csv" },
      ),
    ],
  }
}

const statsBlocks = (parsed: XmlParseResult) => {
  const stats = parsed.stats
  return [
    B.stats([
      ["Elements", String(stats.elements)],
      ["Attributes", String(stats.attributes)],
      ["Max depth", String(stats.maxDepth)],
      ["Comments", String(stats.comments)],
      ["CDATA", String(stats.cdata)],
      ["Text characters", String(stats.textCharacters)],
    ]),
  ]
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) return emptyNotice()
    const parsed = parseXml(values.text)
    if (!parsed.ok || parsed.document === undefined) return invalid(parsed)

    if (values.mode === "validate") {
      return {
        primaryText: `Well-formed XML: ${parsed.stats.elements} elements, maximum depth ${parsed.stats.maxDepth}.`,
        blocks: [
          B.metric("Well-formed XML", `${parsed.stats.elements} elements`, {
            caption: `${parsed.stats.attributes} attributes · depth ${parsed.stats.maxDepth} · ${parsed.stats.comments} comments`,
            tone: "good",
          }),
          ...statsBlocks(parsed),
          B.notice(
            "info",
            "Well-formed is not the same as valid.",
            "This checks XML syntax, not a DTD or XSD vocabulary. Element names, attribute combinations and business rules are outside its scope.",
          ),
        ],
      }
    }

    const indent = INDENTS[values.indent] ?? "  "
    const output =
      values.mode === "minify"
        ? minifyXml(parsed.document, values.keepComments)
        : formatXml(parsed.document, { indent, keepComments: values.keepComments })
    if (output.length === 0) return emptyNotice()
    const saved = values.text.length - output.length
    return {
      primaryText: output,
      blocks: [
        B.code("xml", output, {
          fileName: values.mode === "minify" ? "minified.xml" : "formatted.xml",
        }),
        B.stats([
          ["Input", fmt.bytes(new TextEncoder().encode(values.text).byteLength)],
          ["Output", fmt.bytes(new TextEncoder().encode(output).byteLength)],
          ["Difference", `${saved >= 0 ? "−" : "+"}${fmt.bytes(Math.abs(saved))}`],
          ["Elements", String(parsed.stats.elements)],
          ["Depth", String(parsed.stats.maxDepth)],
          ["Comments", values.keepComments ? String(parsed.stats.comments) : "removed"],
        ]),
        B.notice(
          "info",
          values.mode === "minify" ? "Whitespace-only text was removed." : "Indentation was added.",
          "Text inside mixed content is preserved, so inline wording is not joined or split. Schema rules are not checked; use XML Validator for the syntax report.",
        ),
      ],
    }
  },
})
