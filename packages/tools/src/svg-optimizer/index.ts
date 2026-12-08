import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { minifySvg } from "../_shared/svg.ts"
import { inspectSvg } from "./inspect.ts"
import { meta } from "./meta.ts"

const TEXT_ENCODER = new TextEncoder()

const bytesOf = (value: string): number => TEXT_ENCODER.encode(value).byteLength

export default defineCompute(meta, {
  compute: (values) => {
    const source = values.text.trim()
    if (!/<svg[\s>]/iu.test(source)) {
      return {
        blocks: [
          B.notice(
            "error",
            "That does not look like SVG.",
            "Include a root <svg> element, or drop an .svg file.",
          ),
        ],
      }
    }
    if (values.mode === "inspect" || values.mode === "view") {
      const inspection = inspectSvg(source)
      const size = `${inspection.width} × ${inspection.height}`
      const stats = B.stats([
        ["File", fmt.bytes(inspection.bytes)],
        ["Size", size],
        ["viewBox", inspection.viewBox],
        ["Elements", String(inspection.elements)],
        ["Paths", String(inspection.paths)],
        ["Groups", String(inspection.groups)],
        ["Text", String(inspection.text)],
        ...(inspection.title.length > 0 ? ([["Title", inspection.title]] as const) : []),
      ])
      const table = B.table(
        ["Tag", { label: "Count", align: "end" }],
        inspection.tags.map((entry) => [entry.tag, String(entry.count)]),
        { title: "Elements by tag", csvName: "svg-elements.csv" },
      )
      const risk =
        inspection.hasScript || inspection.hasForeignObject || inspection.eventAttributes > 0
      const safety = B.notice(
        risk ? "warn" : "info",
        risk ? "Active content found" : "No active content found",
        risk
          ? [
              inspection.hasScript ? "a <script> element" : "",
              inspection.hasForeignObject ? "a foreignObject block" : "",
              inspection.eventAttributes > 0
                ? `${inspection.eventAttributes} event attribute${inspection.eventAttributes === 1 ? "" : "s"}`
                : "",
            ]
              .filter((part) => part.length > 0)
              .join(", ") + ". Remove these before sharing the SVG in a page."
          : "No scripts, foreignObject blocks or event attributes were seen in the source.",
      )
      if (values.mode === "view") {
        return {
          primaryText: source,
          blocks: [
            B.svg(source, inspection.title.length > 0 ? inspection.title : "SVG preview", {
              fileName: "preview.svg",
            }),
            stats,
            table,
            safety,
          ],
        }
      }
      return {
        primaryText: source,
        blocks: [stats, table, safety],
      }
    }
    const before = bytesOf(source)
    const optimized = minifySvg(source, values.stripMetadata)
    if (!/<svg[\s>]/iu.test(optimized)) {
      return {
        blocks: [
          B.notice(
            "error",
            "The SVG could not be optimized.",
            "Check that the document is complete and has a closing </svg> tag.",
          ),
        ],
      }
    }
    const after = bytesOf(optimized)
    const saved = before === 0 ? 0 : ((before - after) / before) * 100
    return {
      primaryText: optimized,
      blocks: [
        B.code("svg", optimized, { fileName: "optimized.svg" }),
        B.stats([
          ["Before", fmt.bytes(before)],
          ["After", fmt.bytes(after)],
          ["Saved", `${Math.max(0, saved).toFixed(1)}%`],
          ["Metadata", values.stripMetadata ? "removed" : "kept"],
        ]),
        B.notice(
          "info",
          "Animations preserved.",
          values.stripMetadata
            ? "Comments, metadata and editor-only attributes were removed. The drawing markup was not rewritten."
            : "Metadata stripping is off; only redundant whitespace was removed.",
        ),
      ],
    }
  },
})
