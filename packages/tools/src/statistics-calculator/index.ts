import { B, defineCompute, fmt, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const invalid = (title: string, detail: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, detail)],
})

type ParsedNumbers =
  | { readonly ok: true; readonly numbers: ReadonlyArray<number> }
  | { readonly ok: false; readonly bad: ReadonlyArray<string> }

/** Commas, semicolons, tabs, spaces and line breaks are all separators. */
export const parseNumbers = (text: string): ParsedNumbers => {
  const tokens = text
    .split(/[\s,;|]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
  const numbers: Array<number> = []
  const bad: Array<string> = []
  for (const token of tokens) {
    const value = Number(token)
    if (!Number.isFinite(value)) bad.push(token)
    else numbers.push(value)
  }
  return bad.length > 0 ? { ok: false, bad } : { ok: true, numbers }
}

export const meanOf = (numbers: ReadonlyArray<number>): number =>
  numbers.reduce((sum, value) => sum + value, 0) / numbers.length

export const medianOf = (numbers: ReadonlyArray<number>): number => {
  const sorted = [...numbers].toSorted((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

/** Linear interpolation between ranks, matching PERCENTILE.INC. */
export const percentileOf = (numbers: ReadonlyArray<number>, percentile: number): number => {
  const sorted = [...numbers].toSorted((left, right) => left - right)
  if (sorted.length === 1) return sorted[0] ?? 0
  const rank = ((sorted.length - 1) * percentile) / 100
  const lower = Math.floor(rank)
  const upper = Math.ceil(rank)
  const low = sorted[lower] ?? 0
  const high = sorted[upper] ?? low
  return low + (high - low) * (rank - lower)
}

export type DeviationKind = "sample" | "population"

export const varianceOf = (
  numbers: ReadonlyArray<number>,
  deviation: DeviationKind,
): number | undefined => {
  const divisor = deviation === "sample" ? numbers.length - 1 : numbers.length
  if (divisor <= 0) return undefined
  const mean = meanOf(numbers)
  return numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0) / divisor
}

export const standardDeviationOf = (
  numbers: ReadonlyArray<number>,
  deviation: DeviationKind,
): number | undefined => {
  const variance = varianceOf(numbers, deviation)
  return variance === undefined ? undefined : Math.sqrt(variance)
}

const number = (value: number, digits = 4): string => fmt.number(value, digits)

const modeOf = (numbers: ReadonlyArray<number>): ReadonlyArray<number> => {
  const counts = new Map<number, number>()
  for (const value of numbers) counts.set(value, (counts.get(value) ?? 0) + 1)
  const highest = Math.max(...counts.values())
  return [...counts.entries()]
    .filter(([, count]) => count === highest)
    .map(([value]) => value)
    .toSorted((left, right) => left - right)
}

const frequencies = (
  numbers: ReadonlyArray<number>,
  sorted: boolean,
): ReadonlyArray<readonly [number, number]> => {
  const counts = new Map<number, number>()
  for (const value of numbers) counts.set(value, (counts.get(value) ?? 0) + 1)
  const rows = [...counts.entries()]
  return sorted ? rows.toSorted(([left], [right]) => left - right) : rows
}

const sortedRows = (
  numbers: ReadonlyArray<number>,
  deviation: DeviationKind,
): ReadonlyArray<ReadonlyArray<string>> => {
  const sorted = [...numbers].toSorted((left, right) => left - right)
  const mean = meanOf(numbers)
  const divisor = deviation === "sample" ? numbers.length - 1 : numbers.length
  let cumulative = 0
  return sorted.map((value, index) => {
    const rank = sorted.length === 1 ? 100 : (index / (sorted.length - 1)) * 100
    const deviationValue = divisor > 0 ? (value - mean) ** 2 : 0
    cumulative += deviationValue
    return [
      String(index + 1),
      number(value, 6),
      `${number(rank, 1)}%`,
      number(deviationValue, 6),
      number(cumulative, 6),
    ]
  })
}

const summaryResult = (
  numbers: ReadonlyArray<number>,
  deviation: DeviationKind,
  sorted: boolean,
) => {
  const mean = meanOf(numbers)
  const median = medianOf(numbers)
  const modes = modeOf(numbers)
  const minimum = Math.min(...numbers)
  const maximum = Math.max(...numbers)
  const variance = varianceOf(numbers, deviation)
  const sd = standardDeviationOf(numbers, deviation)
  const q1 = percentileOf(numbers, 25)
  const q3 = percentileOf(numbers, 75)
  const stats: Array<readonly [string, string]> = [
    ["Count", String(numbers.length)],
    [
      "Sum",
      number(
        numbers.reduce((sum, value) => sum + value, 0),
        6,
      ),
    ],
    ["Minimum", number(minimum, 6)],
    ["Maximum", number(maximum, 6)],
    ["Range", number(maximum - minimum, 6)],
    ["Median", number(median, 6)],
    ["Mode", modes.map((value) => number(value, 6)).join(", ")],
    ["Q1", number(q1, 6)],
    ["Q3", number(q3, 6)],
    ["Interquartile range", number(q3 - q1, 6)],
    [
      deviation === "sample" ? "Sample variance" : "Population variance",
      variance === undefined ? "not defined" : number(variance, 6),
    ],
    [
      deviation === "sample" ? "Sample standard deviation" : "Population standard deviation",
      sd === undefined ? "not defined" : number(sd, 6),
    ],
  ]
  return {
    primaryText: [
      `Count: ${numbers.length}`,
      `Mean: ${number(mean, 6)}`,
      `Median: ${number(median, 6)}`,
      `Mode: ${modes.map((value) => number(value, 6)).join(", ")}`,
      `Range: ${number(minimum, 6)} to ${number(maximum, 6)}`,
      `Q1: ${number(q1, 6)} · Q3: ${number(q3, 6)}`,
      `Standard deviation (${deviation}): ${sd === undefined ? "not defined" : number(sd, 6)}`,
    ].join("\n"),
    blocks: [
      B.metric("Mean", number(mean, 6), {
        caption: `${numbers.length} values · median ${number(median, 6)}`,
      }),
      B.stats(stats),
      B.table(
        ["Value", { label: "Count", align: "end" }, { label: "Share", align: "end" }],
        frequencies(numbers, sorted).map(([value, count]) => [
          number(value, 6),
          String(count),
          `${number((count / numbers.length) * 100, 1)}%`,
        ]),
        { title: "Frequency", csvName: "frequencies.csv" },
      ),
      B.table(
        [
          { label: "Rank", align: "end" },
          { label: "Value", align: "end" },
          { label: "Position", align: "end" },
          { label: "Squared deviation", align: "end" },
          { label: "Cumulative", align: "end" },
        ],
        sortedRows(numbers, deviation),
        { title: "Sorted values", csvName: "sorted-values.csv" },
      ),
    ],
  }
}

const deviationResult = (numbers: ReadonlyArray<number>, deviation: DeviationKind) => {
  const sd = standardDeviationOf(numbers, deviation)
  if (sd === undefined) {
    return invalid(
      "Add at least two numbers.",
      "The sample standard deviation divides by n − 1. Use one value with the population option, or add another number.",
    )
  }
  const variance = varianceOf(numbers, deviation)
  const mean = meanOf(numbers)
  const squared = numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0)
  const label =
    deviation === "sample" ? "Sample standard deviation" : "Population standard deviation"
  return {
    primaryText: `${label}: ${number(sd, 6)}`,
    blocks: [
      B.metric(label, number(sd, 6), {
        caption: `${numbers.length} values · variance ${variance === undefined ? "not defined" : number(variance, 6)}`,
      }),
      B.stats([
        ["Count", String(numbers.length)],
        ["Mean", number(mean, 6)],
        ["Variance", variance === undefined ? "not defined" : number(variance, 6)],
        ["Squared deviations", number(squared, 6)],
        [
          deviation === "sample" ? "Divisor (n − 1)" : "Divisor (n)",
          String(numbers.length - (deviation === "sample" ? 1 : 0)),
        ],
        ["Minimum", number(Math.min(...numbers), 6)],
        ["Maximum", number(Math.max(...numbers), 6)],
        ["Range", number(Math.max(...numbers) - Math.min(...numbers), 6)],
      ]),
      B.table(
        [
          { label: "Rank", align: "end" },
          { label: "Value", align: "end" },
          { label: "Squared deviation", align: "end" },
        ],
        sortedRows(numbers, deviation).map((row) => [row[0] ?? "", row[1] ?? "", row[3] ?? ""]),
        { title: "Squared deviations", csvName: "standard-deviation.csv" },
      ),
    ],
  }
}

const percentileResult = (numbers: ReadonlyArray<number>, percentile: number) => {
  const value = percentileOf(numbers, percentile)
  const sorted = [...numbers].toSorted((left, right) => left - right)
  const rank = ((sorted.length - 1) * percentile) / 100
  const below = sorted.filter((entry) => entry <= value).length
  return {
    primaryText: `P${percentile}: ${number(value, 6)}`,
    blocks: [
      B.metric(`P${percentile} percentile`, number(value, 6), {
        caption: `${below} of ${numbers.length} values are at or below it`,
      }),
      B.stats([
        ["Count", String(numbers.length)],
        ["Percentile", `P${percentile}`],
        ["Interpolated rank", number(rank + 1, 2)],
        ["Mean", number(meanOf(numbers), 6)],
        ["Median", number(medianOf(numbers), 6)],
        ["Minimum", number(Math.min(...numbers), 6)],
        ["Maximum", number(Math.max(...numbers), 6)],
      ]),
      B.table(
        [
          { label: "Rank", align: "end" },
          { label: "Value", align: "end" },
          { label: "At or below", align: "end" },
        ],
        sorted.map((entry, index) => [
          String(index + 1),
          number(entry, 6),
          `${number(((index + 1) / sorted.length) * 100, 1)}%`,
        ]),
        { title: "Sorted values", csvName: "percentiles.csv" },
      ),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const parsed = parseNumbers(values.data)
    if (!parsed.ok) {
      const shown = parsed.bad.slice(0, 5).join(", ")
      return invalid(
        "Those are not all numbers.",
        `Remove or fix: ${shown}${parsed.bad.length > 5 ? "…" : ""}. Use digits, a decimal point and an optional minus sign.`,
      )
    }
    if (parsed.numbers.length === 0) {
      return invalid(
        "Enter some numbers.",
        "Paste a list, one value per line or separated by commas.",
      )
    }
    switch (values.mode) {
      case "summary":
        return summaryResult(parsed.numbers, values.deviation, values.sort)
      case "stddev":
        return deviationResult(parsed.numbers, values.deviation)
      case "percentile": {
        const percentile = Math.min(99, Math.max(1, values.percentile))
        return percentileResult(parsed.numbers, percentile)
      }
      default:
        return invalid(
          "Choose a statistic.",
          "Pick the summary, standard deviation or percentile mode.",
        )
    }
  },
})
