import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "quadratic-solver",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    a: F.number("a", 1, {
      min: -1_000_000,
      max: 1_000_000,
      step: 1,
      hint: "The coefficient of x². Set it to zero for a linear equation.",
    }),
    b: F.number("b", -5, { min: -1_000_000, max: 1_000_000, step: 1 }),
    c: F.number("c", 6, { min: -1_000_000, max: 1_000_000, step: 1 }),
  },
  presets: [
    {
      slug: "quadratic-solver",
      name: "Quadratic Equation Solver",
      description:
        "Solve ax² + bx + c = 0 with real or complex roots, the discriminant, the vertex and a sign table.",
      category: "utilities",
      keywords: [
        "quadratic solver",
        "quadratic equation",
        "roots calculator",
        "discriminant",
        "ax2 bx c",
      ],
      copy: {
        example: "x² − 5x + 6 = 0 → x = 2 and x = 3, with discriminant 1",
        howTo: [
          "Enter a, b and c from ax² + bx + c = 0",
          "Read the roots first and the discriminant below them",
          "Use the table to see where the parabola crosses zero",
        ],
        faq: [
          {
            q: "What does a negative discriminant mean?",
            a: "The parabola does not cross the x-axis, so the two roots are complex conjugates. The result shows the real part plus and minus an imaginary part.",
          },
          {
            q: "What happens when a is zero?",
            a: "The equation is linear, not quadratic. The page solves bx + c = 0 instead, and reports a separate notice. If b is also zero, it explains whether the equation is an identity or has no solution.",
          },
          {
            q: "Are the roots exact?",
            a: "They are shown to eight decimal places. Rational roots such as 2 and 3 are exact at that precision; irrational roots are rounded for display.",
          },
        ],
      },
    },
  ],
})
