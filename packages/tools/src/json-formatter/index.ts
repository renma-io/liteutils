import { B, defineCompute } from "@liteutils/toolkit"
import { parseJson } from "../_shared/json.ts"
import { meta } from "./meta.ts"

const lineCount = (text: string): number => (text.length === 0 ? 0 : text.split("\n").length)

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return { blocks: [B.notice("error", "Paste JSON first.")] }
    }
    const parsed = parseJson(values.text)
    if (!parsed.ok) {
      return { blocks: [B.notice("error", "That JSON could not be read.", parsed.message)] }
    }
    const indent = values.indent === "tab" ? "\t" : values.indent === "4" ? 4 : 2
    const output = values.minify
      ? JSON.stringify(parsed.value)
      : JSON.stringify(parsed.value, null, indent)

    return {
      primaryText: output,
      blocks: [
        B.code("json", output, { fileName: "formatted.json" }),
        B.stats([
          ["Lines", String(lineCount(output))],
          ["Characters", String(output.length)],
        ]),
      ],
    }
  },
})
