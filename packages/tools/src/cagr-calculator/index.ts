import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { cagrSummary, doublingSummary } from "./growth.ts"

const percent = (fraction: number): string => `${fmt.number(fraction * 100, 4)}%`
const yearsText = (value: number, digits = 2): string => `${fmt.number(value, digits)} years`

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (values.mode === "doubling") {
        const summary = doublingSummary(values.rate)
        return {
          primaryText: yearsText(summary.ruleYears),
          blocks: [
            B.metric("Rule of 72 estimate", yearsText(summary.ruleYears), {
              caption: `At ${fmt.number(values.rate, 4)}% a year · 72 ÷ rate`,
            }),
            B.stats([
              ["Exact doubling time", yearsText(summary.exactYears, 4)],
              ["Rule of 72 difference", yearsText(summary.difference, 4)],
              [
                "Value after the estimate",
                fmt.number((1 + values.rate / 100) ** summary.ruleYears, 4),
              ],
              ["Rate", `${fmt.number(values.rate, 4)}%`],
            ]),
            B.table(
              [
                { label: "Rate", align: "end" },
                { label: "Rule of 72", align: "end" },
                { label: "Exact", align: "end" },
              ],
              summary.nearest.map((row) => [
                `${fmt.number(row.rate, 4)}%`,
                yearsText(row.ruleYears),
                yearsText(row.exactYears, 4),
              ]),
              { title: "Nearby rates", csvName: "doubling-times.csv" },
            ),
            B.notice(
              "info",
              "A useful estimate, not a promise.",
              "The rule of 72 is closest around 6% to 10% a year. The exact column uses the compound formula, so trust it when the difference matters.",
            ),
          ],
        }
      }

      const summary = cagrSummary(values.start, values.end, values.years)
      const doublingStats: Array<readonly [string, string]> = []
      if (summary.exactDoublingYears !== null) {
        doublingStats.push(["Exact doubling time", yearsText(summary.exactDoublingYears, 4)])
      }
      if (summary.ruleOf72Years !== null) {
        doublingStats.push(["Rule of 72 estimate", yearsText(summary.ruleOf72Years, 4)])
      }
      return {
        primaryText: percent(summary.cagr),
        blocks: [
          B.metric("CAGR", percent(summary.cagr), {
            caption: `${fmt.number(values.start, 4)} → ${fmt.number(values.end, 4)} over ${fmt.number(values.years, 4)} years`,
          }),
          B.stats([
            ["Total growth", percent(summary.totalGrowth)],
            ["Ending multiple", `${fmt.number(summary.multiple, 4)}×`],
            ...doublingStats,
          ]),
          B.table(
            [
              { label: "Year", align: "end" },
              { label: "Value", align: "end" },
              { label: "Growth", align: "end" },
            ],
            summary.yearly.map((row) => [
              fmt.number(row.year, 4),
              fmt.number(row.value, 4),
              `${row.value >= values.start ? "+" : ""}${fmt.number(row.value - values.start, 4)}`,
            ]),
            { title: "The path at a steady CAGR", csvName: "cagr-path.csv" },
          ),
          B.notice(
            "info",
            "CAGR smooths the path.",
            "The yearly table shows the steady rate, not the real year-to-year values. Market returns can be uneven and still produce the same CAGR.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the growth figures.",
            cause instanceof Error ? cause.message : "The growth rate could not be calculated.",
          ),
        ],
      }
    }
  },
})
