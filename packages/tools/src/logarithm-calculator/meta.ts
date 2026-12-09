import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "logarithm-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    kind: F.choice("Logarithm", "common", [
      ["common", "Base 10"],
      ["natural", "Natural (ln)"],
      ["binary", "Base 2"],
      ["custom", "Custom base"],
    ]),
    value: F.number("Value", 1000, {
      min: 0.000000000001,
      max: 1_000_000_000_000_000,
      step: 1,
      hint: "Must be greater than zero. The page accepts values from 1e-12 to 1e15.",
    }),
    base: F.number("Base", 2, {
      min: 0.0001,
      max: 1_000_000,
      step: 0.1,
      hint: "Any positive base except 1.",
      visibleWhen: { field: "kind", is: ["custom"] },
    }),
  },
  presets: [
    {
      slug: "logarithm-calculator",
      name: "Logarithm Calculator",
      description:
        "Find log base 10, the natural log, log base 2 or a custom base, with the matching exponential check.",
      category: "utilities",
      keywords: [
        "logarithm calculator",
        "log base 10",
        "natural log",
        "ln calculator",
        "log base 2",
      ],
      copy: {
        example: "log₁₀(1000) = 3 · ln(e) = 1 · log₂(1024) = 10",
        howTo: [
          "Choose base 10, natural, base 2 or a custom base",
          "Enter a value greater than zero",
          "Read the logarithm and check the exponential row below",
        ],
        faq: [
          {
            q: "Why can a logarithm not take zero or a negative number?",
            a: "A logarithm asks what power of the base gives the value. No power of a positive base reaches zero or a negative number, so the real logarithm is undefined there. The page returns a notice instead of NaN.",
          },
          {
            q: "Which logarithm is ln?",
            a: "ln is the natural logarithm, the inverse of e^x. Its base is e, about 2.71828. log without a written base usually means base 10 in school notation, while programming often uses base 2.",
          },
          {
            q: "What is the input cap for?",
            a: "The value is capped between 1e-12 and 1e15, and a custom base between 0.0001 and 1,000,000. The caps keep a pasted exponent from producing an unusable result or a very slow page.",
          },
        ],
      },
    },
  ],
})
