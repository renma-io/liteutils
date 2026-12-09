import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "scientific-calculator-pro",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    expressions: F.text("Expressions", "2 + 3 * 4\nsqrt(144)\nx^2 + y", {
      multiline: true,
      mono: true,
      hint: "One expression per line, up to 20 lines. Each line may use the variables below.",
    }),
    variables: F.text("Variables", "x = 3, y = 4", {
      placeholder: "x = 3, y = 4, z = 5",
      hint: "Assign x, y and z with =, separated by commas or new lines. Values may be expressions without variables.",
    }),
    angle: F.choice("Angle mode", "deg", [
      ["deg", "Degrees"],
      ["rad", "Radians"],
    ]),
    precision: F.number("Decimal places", 8, {
      min: 0,
      max: 12,
      step: 1,
      hint: "Used for ordinary decimal results. Very large or small results switch to scientific notation.",
    }),
  },
  presets: [
    {
      slug: "scientific-calculator-pro",
      name: "Scientific Calculator Pro",
      description:
        "Evaluate up to twenty scientific expressions with named variables, trigonometry, combinatorics and roots.",
      category: "utilities",
      keywords: [
        "scientific calculator pro",
        "multi expression calculator",
        "calculator with variables",
        "advanced calculator",
        "scientific expression evaluator",
      ],
      copy: {
        example: "x = 3 and y = 4, then x^2 + y = 13 and ncr(5, 2) = 10",
        howTo: [
          "Assign x, y or z values in the Variables box",
          "Write one expression per line, up to twenty lines",
          "Read the first result, then compare every line in the table",
        ],
        faq: [
          {
            q: "What is different from the standard Scientific Calculator?",
            a: "Pro evaluates several lines at once and lets each line use named variables. That makes repeated formulas, such as a set of geometry checks with one x, quicker to compare.",
          },
          {
            q: "Which variables can I use?",
            a: "Only x, y and z are accepted. Write x = 3, y = 4, z = 5, separated by commas or new lines. A variable value can be an expression such as x = 2 + 3, but it cannot refer to another variable.",
          },
          {
            q: "What syntax and limits apply?",
            a: "Each line uses the same parser as the standard calculator: numbers, pi, e, tau, phi, + − × ÷ %, ^, !, parentheses, and functions including sin, cos, tan, sqrt, ln, log2, gcd, lcm, ncr, npr, hypot and root. Functions need parentheses, implicit multiplication is not supported, and each line is capped at 500 characters.",
          },
        ],
      },
    },
  ],
})
