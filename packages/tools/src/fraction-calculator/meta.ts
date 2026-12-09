import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "fraction-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    operation: F.choice("Operation", "add", [
      ["add", "Add"],
      ["subtract", "Subtract"],
      ["multiply", "Multiply"],
      ["divide", "Divide"],
    ]),
    a: F.text("First value", "1/2", {
      placeholder: "1/2, 1 1/2 or 0.75",
      hint: "An integer, a fraction, a mixed number or a finite decimal.",
    }),
    b: F.text("Second value", "3/4", {
      placeholder: "3/4, 2 1/3 or 0.5",
      hint: "The same formats are accepted. Division by zero returns a notice.",
    }),
  },
  presets: [
    {
      slug: "fraction-calculator",
      name: "Fraction Calculator",
      description:
        "Add, subtract, multiply or divide fractions, mixed numbers and decimals with exact rational results.",
      category: "utilities",
      keywords: [
        "fraction calculator",
        "add fractions",
        "divide fractions",
        "mixed numbers",
        "simplify fraction",
      ],
      copy: {
        example: "1/2 + 3/4 = 5/4 = 1 1/4 = 1.25",
        howTo: [
          "Choose the operation",
          "Enter each value as an integer, fraction, mixed number or decimal",
          "Read the simplified fraction first, then the mixed and decimal forms",
        ],
        faq: [
          {
            q: "Are the results exact?",
            a: "Yes for integers, fractions, mixed numbers and finite decimals. The calculator converts each input to an exact numerator and denominator, then reduces with the greatest common divisor. The decimal line is only a rounded preview.",
          },
          {
            q: "How do I enter a negative fraction?",
            a: "Put the minus sign in front of the whole value: −3/4 or −1 1/2. A negative denominator such as 1/−2 is not accepted because the sign belongs with the fraction as a whole.",
          },
          {
            q: "Why does 0.1 + 0.2 show 3/10?",
            a: "The decimals are read from their spelling, so 0.1 is exactly 1/10 and 0.2 is exactly 2/10. Their sum is 3/10, not the binary floating-point approximation.",
          },
        ],
      },
    },
  ],
})
