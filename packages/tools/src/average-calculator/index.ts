import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { summarize, summarizeWeighted } from "./average.ts"

const modeText = (modes: ReadonlyArray<number>): string =>
  modes.length === 0 ? "No repeated value" : modes.map((value) => fmt.number(value, 4)).join(", ")

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (values.mode === "weighted") {
        const summary = summarizeWeighted(values.weighted)
        return {
          primaryText: fmt.number(summary.mean, 6),
          blocks: [
            B.metric("Weighted average", fmt.number(summary.mean, 6), {
              caption: `${values.weighted.length} ${values.weighted.length === 1 ? "row" : "rows"} · total weight ${fmt.number(summary.totalWeight, 4)}`,
            }),
            B.stats([
              ["Rows", String(values.weighted.length)],
              ["Total weight", fmt.number(summary.totalWeight, 4)],
              ["Weighted sum", fmt.number(summary.weightedSum, 4)],
              [
                "Smallest weight",
                fmt.number(Math.min(...summary.rows.map((row) => row.weight)), 4),
              ],
              ["Largest weight", fmt.number(Math.max(...summary.rows.map((row) => row.weight)), 4)],
            ]),
            B.table(
              [
                { label: "Value", align: "end" },
                { label: "Weight", align: "end" },
                { label: "Share", align: "end" },
              ],
              summary.rows.map((row) => [
                fmt.number(row.value, 4),
                fmt.number(row.weight, 4),
                fmt.percent(row.share, 2),
              ]),
              { title: "How each row weighs in", csvName: "weighted-average.csv" },
            ),
            B.notice(
              "info",
              "Weights are relative.",
              "Only the ratio between weights matters: 1, 3 and 1 gives the same answer as 10, 30 and 10.",
            ),
          ],
        }
      }

      const numbers = values.values.map((row) => row.value)
      const summary = summarize(numbers)
      const sorted = [...numbers].sort((left, right) => left - right)
      return {
        primaryText: fmt.number(summary.mean, 6),
        blocks: [
          B.metric("Average", fmt.number(summary.mean, 6), {
            caption: `${summary.count} ${summary.count === 1 ? "value" : "values"} · sum ${fmt.number(summary.sum, 4)}`,
          }),
          B.stats([
            ["Count", String(summary.count)],
            ["Sum", fmt.number(summary.sum, 4)],
            ["Median", fmt.number(summary.median, 4)],
            ["Mode", modeText(summary.modes)],
            ["Range", fmt.number(summary.max - summary.min, 4)],
            ["Minimum", fmt.number(summary.min, 4)],
            ["Maximum", fmt.number(summary.max, 4)],
          ]),
          B.table(
            [
              { label: "Value", align: "end" },
              { label: "From the mean", align: "end" },
            ],
            sorted.map((value) => [
              fmt.number(value, 4),
              `${value - summary.mean > 0 ? "+" : ""}${fmt.number(value - summary.mean, 4)}`,
            ]),
            { title: "Each value against the mean", csvName: "average-values.csv" },
          ),
          B.notice(
            "info",
            "Mean, median and mode answer different questions.",
            "The mean splits the total evenly, the median is the middle of the sorted list, and the mode is the value that repeats most often.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the values.",
            cause instanceof Error ? cause.message : "The average could not be calculated.",
          ),
        ],
      }
    }
  },
})
