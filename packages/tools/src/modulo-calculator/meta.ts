import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "modulo-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    dividend: F.number("Dividend", 10, {
      min: -1_000_000_000_000_000,
      max: 1_000_000_000_000_000,
      step: 0.01,
      hint: "The number being divided.",
    }),
    divisor: F.number("Divisor", 3, {
      min: -1_000_000_000_000_000,
      max: 1_000_000_000_000_000,
      step: 0.01,
      hint: "The number you divide by. It cannot be zero.",
    }),
    convention: F.choice("Remainder convention", "truncated", [
      ["truncated", "Truncated (like JavaScript %)"],
      ["floored", "Floored (mathematical mod)"],
    ]),
  },
  presets: [
    {
      slug: "modulo-calculator",
      name: "Modulo Calculator",
      description:
        "Find the remainder of a division and see both the truncated and floored conventions for negative numbers.",
      category: "utilities",
      keywords: [
        "modulo calculator",
        "remainder calculator",
        "mod calculator",
        "modulus",
        "negative modulo",
      ],
      copy: {
        example: "10 mod 3 = 1 · −10 mod 3 is −1 truncated, or 2 floored",
        howTo: [
          "Enter the dividend and a non-zero divisor",
          "Choose the remainder convention you need",
          "Compare both rows in the table to see how the sign changes",
        ],
        faq: [
          {
            q: "Why are there two answers for a negative number?",
            a: "Languages disagree about the sign of a remainder. Truncated division follows the dividend, so −10 % 3 is −1. Floored division follows the divisor, so the same expression is 2.",
          },
          {
            q: "Can I use decimal numbers?",
            a: "Yes. The result is the floating-point remainder, so values such as 7.5 mod 2 give 1.5. Decimal inputs can carry the usual tiny binary rounding differences.",
          },
          {
            q: "Why can the divisor not be zero?",
            a: "Division by zero has no remainder. The calculator returns a notice and keeps the last valid result instead of showing NaN or infinity.",
          },
        ],
      },
    },
  ],
})
