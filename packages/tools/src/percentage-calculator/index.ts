import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const trimZeros = (value: string): string =>
  value.includes(".") ? value.replace(/0+$/u, "").replace(/\.$/u, "") : value

/** Compact display without exponent noise, matching the frozen calculator. */
const display = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return String(value)
  const safe = Object.is(value, -0) ? 0 : value
  if (safe !== 0 && (Math.abs(safe) >= 1e12 || Math.abs(safe) < 1e-7)) {
    return trimZeros(safe.toExponential(6))
  }
  return trimZeros(safe.toFixed(digits))
}

const percentText = (value: number): string => `${display(value, 4)}%`

export default defineCompute(meta, {
  compute: (values) => {
    if (values.mode === "change") {
      if (values.from === 0) {
        return {
          blocks: [
            B.notice("error", "Check the starting value.", "The starting value cannot be zero."),
          ],
        }
      }
      const change = ((values.to - values.from) / Math.abs(values.from)) * 100
      const direction = change > 0 ? "increase" : change < 0 ? "decrease" : "no change"
      return {
        primaryText: percentText(change),
        blocks: [
          B.metric("Change", percentText(change), {
            caption: `From ${display(values.from)} to ${display(values.to)} · ${direction}`,
          }),
          B.stats([
            ["Direction", direction],
            [
              "Formula",
              `(${display(values.to)} − ${display(values.from)}) ÷ |${display(values.from)}| × 100`,
            ],
          ]),
        ],
      }
    }

    if (values.mode === "what") {
      if (values.value === 0) {
        return {
          blocks: [B.notice("error", "Check the whole.", "The whole cannot be zero.")],
        }
      }
      const result = (values.percent / values.value) * 100
      return {
        primaryText: percentText(result),
        blocks: [
          B.metric("Percentage", percentText(result), {
            caption: `${display(values.percent)} is what percent of ${display(values.value)}`,
          }),
          B.stats([
            ["Formula", `${display(values.percent)} ÷ ${display(values.value)} × 100`],
            ["Values", `${display(values.percent)} of ${display(values.value)}`],
          ]),
        ],
      }
    }

    if (values.mode === "reverse") {
      if (values.percent === 0) {
        return {
          blocks: [B.notice("error", "Check the percent.", "The percent cannot be zero.")],
        }
      }
      const whole = (values.value / values.percent) * 100
      return {
        primaryText: display(whole),
        blocks: [
          B.metric("Whole", display(whole), {
            caption: `${display(values.value)} is ${percentText(values.percent)} of ${display(whole)}`,
          }),
          B.stats([
            ["Formula", `${display(values.value)} ÷ ${percentText(values.percent)} × 100`],
            ["Part", `${display(values.value)} · ${percentText(values.percent)}`],
          ]),
        ],
      }
    }

    const result = (values.percent / 100) * values.value
    return {
      primaryText: display(result),
      blocks: [
        B.metric("Result", display(result), {
          caption: `${percentText(values.percent)} of ${display(values.value)}`,
        }),
        B.stats([
          ["Formula", `${display(values.value)} × ${display(values.percent, 4)} ÷ 100`],
          ["Percentage", percentText(values.percent)],
          ["Value", display(values.value)],
        ]),
      ],
    }
  },
})
