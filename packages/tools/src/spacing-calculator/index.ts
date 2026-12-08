import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { spacingCss, spacingScale } from "./scale.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const steps = spacingScale(values.base, values.ratio, values.steps, values.root)
    const css = spacingCss(steps)
    const smallest = steps[0]?.pixels ?? 0
    const largest = steps.at(-1)?.pixels ?? 0
    return {
      primaryText: css,
      blocks: [
        B.code("css", css, { fileName: "spacing.css" }),
        B.stats([
          ["Steps", String(steps.length)],
          ["Smallest", `${fmt.number(smallest, 2)} px`],
          ["Largest", `${fmt.number(largest, 2)} px`],
          ["Growth", `${values.ratio.toFixed(2)}× per step`],
          ["rem base", `${fmt.number(values.root, 0)} px`],
        ]),
        B.table(
          ["Token", "Pixels", "rem"],
          steps.map((step) => [step.token, `${fmt.number(step.pixels, 2)} px`, `${step.rem}rem`]),
          { title: "Spacing scale", csvName: "spacing-scale.csv" },
        ),
      ],
    }
  },
})
