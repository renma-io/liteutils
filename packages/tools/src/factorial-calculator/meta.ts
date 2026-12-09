import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "factorial-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    n: F.number("n", 10, {
      min: 0,
      max: 1000,
      step: 1,
      hint: "A whole number from 0 to 1,000. The cap keeps the exact result manageable.",
    }),
  },
  presets: [
    {
      slug: "factorial-calculator",
      name: "Factorial Calculator",
      description:
        "Compute n! exactly for any whole number up to 1,000, with its digit count, trailing zeros and growth table.",
      category: "utilities",
      keywords: [
        "factorial calculator",
        "n factorial",
        "10 factorial",
        "factorial of a number",
        "big factorial",
      ],
      copy: {
        example: "10! = 3,628,800 · 100! has 158 digits and ends in 24 zeros",
        howTo: [
          "Enter a whole number from 0 to 1,000",
          "Read the exact factorial first",
          "Check the digit count, trailing zeros and the code block for the full number",
        ],
        faq: [
          {
            q: "Why does 0! equal 1?",
            a: "Factorial counts the ways to arrange a set. An empty set has exactly one arrangement, so 0! is defined as 1, which also keeps the recurrence n! = n × (n−1)! working at n = 1.",
          },
          {
            q: "Why is the input capped at 1,000?",
            a: "1,000! already has 2,568 digits. The cap keeps the exact value, the page and the copy action fast, and avoids a number no one can read in full.",
          },
          {
            q: "Does this round large results?",
            a: "No. The factorial is built with exact integer arithmetic, so every digit is correct. Only the short scientific preview is rounded for display.",
          },
        ],
      },
    },
  ],
})
