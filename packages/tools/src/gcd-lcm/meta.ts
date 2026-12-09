import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "gcd-lcm",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    numbers: F.text("Numbers", "12, 18", {
      multiline: true,
      mono: true,
      placeholder: "12, 18, 24",
      hint: "Up to 12 whole numbers, separated by commas, spaces or new lines. Each may be up to 1,000,000,000,000 in size.",
    }),
  },
  presets: [
    {
      slug: "gcd-lcm",
      name: "GCD & LCM Calculator",
      description:
        "Find the greatest common divisor and least common multiple of up to twelve whole numbers, with each running step.",
      category: "utilities",
      keywords: [
        "gcd calculator",
        "lcm calculator",
        "greatest common divisor",
        "least common multiple",
        "common factors",
      ],
      copy: {
        example: "12 and 18 → GCD 6, LCM 36 · 8, 12 and 16 → GCD 4, LCM 48",
        howTo: [
          "Enter two or more whole numbers separated by commas or spaces",
          "Read the GCD first, then the LCM",
          "Check the running table to see how each number changes the pair",
        ],
        faq: [
          {
            q: "What is the difference between GCD and LCM?",
            a: "The GCD is the largest number that divides every input. The LCM is the smallest number that every input divides. For 12 and 18 they are 6 and 36.",
          },
          {
            q: "Can I enter negative numbers or zero?",
            a: "Negative numbers are read by their absolute value, because divisibility ignores the sign. Zero is allowed with another number: the GCD is the other number and the LCM is zero. All zeros return a notice.",
          },
          {
            q: "Why is there an input cap?",
            a: "The page accepts at most twelve numbers, each up to one trillion. The cap keeps the exact integer calculation instant and prevents a pasted list from locking the page.",
          },
        ],
      },
    },
  ],
})
