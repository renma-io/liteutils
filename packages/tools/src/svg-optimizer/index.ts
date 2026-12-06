import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { minifySvg } from "../_shared/svg.ts"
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
