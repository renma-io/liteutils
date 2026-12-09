import { F, defineMeta } from "@liteutils/toolkit"

const SIMPLE_VALUES = [{ value: 10 }, { value: 20 }, { value: 30 }, { value: 40 }]

const WEIGHTED_VALUES = [
  { value: 80, weight: 1 },
  { value: 90, weight: 3 },
  { value: 100, weight: 1 },
]

export const meta = defineMeta({
  id: "average-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    mode: F.choice("Average", "simple", [
      ["simple", "Simple average"],
      ["weighted", "Weighted average"],
    ]),
    values: F.list(
      "Values",
      {
        value: F.number("Value", 10, { step: 0.01 }),
      },
      SIMPLE_VALUES,
      {
        itemLabel: "Value",
        min: 1,
        max: 100,
        hint: "One row per number. Negative values are allowed.",
        visibleWhen: { field: "mode", is: ["simple"] },
      },
    ),
    weighted: F.list(
      "Values and weights",
      {
        value: F.number("Value", 80, { step: 0.01 }),
        weight: F.number("Weight", 1, { min: 0, step: 0.01 }),
      },
      WEIGHTED_VALUES,
      {
        itemLabel: "Row",
        min: 1,
        max: 100,
        hint: "Weight each value by how much it should count. Weights cannot be negative.",
        visibleWhen: { field: "mode", is: ["weighted"] },
      },
    ),
  },
  presets: [
    {
      slug: "average-calculator",
      name: "Average Calculator",
      description:
        "Find the mean, median, mode and range of a list of numbers, with every value kept in view.",
      category: "utilities",
      keywords: [
        "average calculator",
        "mean median mode",
        "arithmetic mean",
        "range calculator",
        "average of numbers",
      ],
      copy: {
        example: "10, 20, 30, 40 → mean 25, median 25, range 30",
        howTo: [
          "Add one row per number, including negative values",
          "Read the mean first, then the median and mode",
          "Use the table to compare each value with the mean",
        ],
        faq: [
          {
            q: "Which average should I use?",
            a: "The mean uses every value and is pulled by outliers. The median is the middle value and is steadier when a list has extreme numbers. The mode is the value that repeats most often.",
          },
          {
            q: "Can a list have more than one mode?",
            a: "Yes. Every value tied for the highest count is listed. If no value repeats, the result says there is no mode rather than picking one.",
          },
          {
            q: "Are negative numbers allowed?",
            a: "Yes. Negative values are ordinary data for temperatures, balances and changes, so they are averaged normally. Negative weights are rejected instead.",
          },
        ],
      },
    },
    {
      slug: "weighted-average",
      name: "Weighted Average",
      description:
        "Average values that carry different weights, such as grades, prices or survey scores, with each share shown.",
      category: "utilities",
      keywords: [
        "weighted average",
        "weighted mean",
        "weighted grade calculator",
        "weighted score",
        "weights",
      ],
      locked: { mode: "weighted" },
      defaults: { weighted: WEIGHTED_VALUES },
      copy: {
        example: "80 × 1, 90 × 3 and 100 × 1 → weighted average 90",
        howTo: [
          "Add a value and a weight for each item",
          "Set a weight of zero to leave an item out of the result",
          "Read the weighted average and each weight's share",
        ],
        faq: [
          {
            q: "What does a weight mean?",
            a: "A weight says how many times a value counts. A value weighted 3 has three times the influence of a value weighted 1.",
          },
          {
            q: "What happens when all weights are zero?",
            a: "There is nothing to average, so the calculator returns a notice instead of dividing by zero. Give at least one row a weight above zero.",
          },
          {
            q: "Is a weighted average the same as a normal average?",
            a: "Yes when every weight is equal. With different weights, the weighted average moves toward the values with larger weights.",
          },
        ],
      },
    },
  ],
})
