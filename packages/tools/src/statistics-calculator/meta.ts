import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_DATA = "12, 7, 9, 15, 22, 7, 18"

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

const isMode = (value: string | undefined): value is "summary" | "stddev" | "percentile" =>
  value === "summary" || value === "stddev" || value === "percentile"

const isDeviation = (value: string | undefined): value is "sample" | "population" =>
  value === "sample" || value === "population"

/**
 * One compute implementation serves the summary, standard deviation and
 * percentile rows. Every preset locks a mode, so only the controls that mode
 * reads stay on the page; the number parser and the statistics are shared.
 */
export const meta = defineMeta({
  id: "statistics-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  accepts: ["text", "csv"],
  fields: {
    mode: F.choice(
      "Mode",
      "summary",
      [
        ["summary", "Summary statistics"],
        ["stddev", "Standard deviation"],
        ["percentile", "Percentile"],
      ],
      { control: "select" },
    ),
    data: F.text("Numbers", SAMPLE_DATA, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".csv", ".tsv"],
      placeholder: "One number per line, or separate them with commas or spaces",
      hint: "Commas, semicolons, tabs, spaces and line breaks all separate values.",
    }),
    deviation: F.choice(
      "Deviation",
      "sample",
      [
        ["sample", "Sample (n − 1)"],
        ["population", "Population (n)"],
      ],
      {
        control: "segmented",
        visibleWhen: { field: "mode", is: ["summary", "stddev"] },
        hint: "Use sample when the numbers are a subset of a larger group; use population for the whole group.",
      },
    ),
    percentile: F.number("Percentile", 90, {
      min: 1,
      max: 99,
      step: 1,
      unit: "%",
      control: "slider",
      visibleWhen: { field: "mode", is: ["percentile"] },
      hint: "The value at or below which this share of the numbers falls.",
    }),
    sort: F.toggle("Sort the values", true, {
      hint: "Sorting makes the minimum, median and maximum easier to spot.",
    }),
  },
  presets: [
    {
      slug: "percentile-calculator",
      name: "Percentile Calculator",
      description:
        "Find the value at any percentile with linear interpolation, and see it beside the mean and median.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["percentile calculator", "p90", "percentile rank", "quartile", "statistics"],
      locked: { mode: "percentile" },
      defaults: { percentile: 90 },
      copy: {
        example: "12, 7, 9, 15, 22 → P90 is 19.0",
        howTo: [
          "Paste the numbers, separated by commas, spaces or line breaks",
          "Choose the percentile you need",
          "Read the interpolated value and its position in the sorted list",
        ],
        faq: [
          {
            q: "Which percentile method is used?",
            a: "Linear interpolation between the two closest ranks, the same method as common spreadsheet PERCENTILE.INC formulas. The table shows every sorted value and its cumulative share.",
          },
          {
            q: "How is P50 different from the median?",
            a: "They are the same value. This page also shows the median so the middle of the data is easy to compare with the requested percentile.",
          },
        ],
      },
    },
    {
      slug: "standard-deviation",
      name: "Standard Deviation Calculator",
      description:
        "Measure spread with a sample or population standard deviation, variance and squared deviations.",
      category: "data",
      keywords: [
        "standard deviation calculator",
        "sample standard deviation",
        "population standard deviation",
        "variance",
        "spread",
      ],
      locked: { mode: "stddev" },
      defaults: { deviation: "sample" },
      copy: {
        example: "12, 7, 9, 15, 22 → sample SD 5.85",
        howTo: [
          "Paste the numbers in any common separator format",
          "Choose sample (n − 1) or population (n) deviation",
          "Read the standard deviation, variance and squared-deviation total",
        ],
        faq: [
          {
            q: "Should I use sample or population?",
            a: "Use sample when the numbers are measurements from a larger group. Use population when they are the complete group you care about. The divisor differs by one, which matters most for small sets.",
          },
          {
            q: "Why is the sample deviation undefined for one value?",
            a: "A single number has no spread to estimate. With the sample divisor n − 1 the denominator would be zero, so the page asks for at least two values.",
          },
        ],
      },
    },
    {
      slug: "statistics-calculator",
      name: "Statistics Calculator",
      description:
        "Get the mean, median, mode, range, quartiles, variance and standard deviation from one list.",
      category: "data",
      alsoIn: ["utilities"],
      keywords: [
        "statistics calculator",
        "mean median mode",
        "descriptive statistics",
        "quartiles",
        "data summary",
      ],
      locked: { mode: "summary" },
      defaults: { deviation: "sample" },
      copy: {
        example: "12, 7, 9, 15, 22, 7, 18 → mean 12.86, median 12",
        howTo: [
          "Paste one list of numbers",
          "Choose sample or population deviation",
          "Read the summary statistics and the frequency table",
        ],
        faq: [
          {
            q: "How are the quartiles calculated?",
            a: "Q1 and Q3 use the same linear-interpolation percentile rule as the percentile page, at 25% and 75%. The interquartile range is Q3 minus Q1.",
          },
          {
            q: "What happens with repeated values?",
            a: "Every value counts once per occurrence. The mode lists every value that appears most often, so a tie reports more than one mode.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: isMode(options["mode"]) ? options["mode"] : "summary",
    data: options["data"] ?? SAMPLE_DATA,
    deviation: isDeviation(options["deviation"]) ? options["deviation"] : "sample",
    percentile: Math.min(
      99,
      Math.max(1, Math.round(Number.parseFloat(options["percentile"] ?? "90") || 90)),
    ),
    sort: booleanOption(options["sort"], true),
  }),
})
