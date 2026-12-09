import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "exponent-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    operation: F.choice("Operation", "power", [
      ["power", "Power"],
      ["root", "Root"],
    ]),
    base: F.number("Base", 2, {
      step: 0.1,
      hint: "A negative base is allowed when the exponent is a whole number.",
      visibleWhen: { field: "operation", is: ["power"] },
    }),
    exponent: F.number("Exponent", 10, {
      min: -1000,
      max: 1000,
      step: 0.1,
      visibleWhen: { field: "operation", is: ["power"] },
    }),
    radicand: F.number("Radicand", 16, {
      step: 0.1,
      hint: "The number under the root. An odd root may be negative.",
      visibleWhen: { field: "operation", is: ["root"] },
    }),
    degree: F.number("Root degree", 2, {
      min: 2,
      max: 100,
      step: 1,
      unit: "th",
      hint: "2 is a square root, 3 a cube root, and so on.",
      visibleWhen: { field: "operation", is: ["root"] },
    }),
  },
  presets: [
    {
      slug: "exponent-calculator",
      name: "Exponent & Root Calculator",
      description:
        "Raise a number to a power or take any root, with negative bases, fractional exponents and clear domain checks.",
      category: "utilities",
      keywords: [
        "exponent calculator",
        "power calculator",
        "root calculator",
        "nth root",
        "fractional exponent",
      ],
      copy: {
        example: "2¹⁰ = 1,024 · 2⁻³ = 0.125 · ∛−8 = −2",
        howTo: [
          "Choose Power or Root",
          "Enter the base and exponent, or the radicand and root degree",
          "Read the result and check the notice when the domain is restricted",
        ],
        faq: [
          {
            q: "Why can a negative base not have a fractional exponent?",
            a: "A fractional exponent such as 1/2 means a root. The square root of a negative number is not a real number, so the calculator returns a notice instead of NaN.",
          },
          {
            q: "Can a root be negative?",
            a: "Yes for an odd degree. The cube root of −8 is −2 because −2 × −2 × −2 = −8. An even root of a negative number is not real.",
          },
          {
            q: "What happens at 0 to the power 0?",
            a: "Mathematicians leave 0⁰ undefined because the limit depends on the path. The page reports it as undefined rather than choosing 1.",
          },
        ],
      },
    },
  ],
})
