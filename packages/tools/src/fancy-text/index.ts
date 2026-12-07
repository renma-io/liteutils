import { B, defineCompute, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { countGraphemes, STYLE_LABELS, styleText, toPlainText } from "./styles.ts"

type FancyValues = ValuesOf<typeof meta.fields>

const outputFor = (values: FancyValues): string =>
  values.dir === "plain" ? toPlainText(values.text) : styleText(values.text, values.style)

/**
 * Text in, styled or cleaned text out. The maps are local and synchronous, so
 * the answer is ready on the first keystroke and the page never needs a job.
 */
export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) {
      const plain = values.dir === "plain"
      return {
        blocks: [
          B.notice(
            "error",
            plain ? "Paste text to clean." : "Paste text to style.",
            plain
              ? "The converter needs at least one character to remove styling from."
              : "The generator needs at least one character to apply a style to.",
          ),
        ],
      }
    }

    const output = outputFor(values)
    const plain = values.dir === "plain"
    const inputLength = countGraphemes(values.text).toLocaleString("en-US")
    const outputLength = countGraphemes(output).toLocaleString("en-US")
    return {
      primaryText: output,
      blocks: [
        B.code("text", output, {
          fileName: plain ? "plain-text.txt" : `${values.style}.txt`,
        }),
        B.stats([
          ["Direction", plain ? "Plain" : "Fancy"],
          ["Style", plain ? "Plain text" : STYLE_LABELS[values.style]],
          ["Characters", `${inputLength} → ${outputLength}`],
        ]),
      ],
    }
  },
})
