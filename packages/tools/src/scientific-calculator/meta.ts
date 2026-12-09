import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "scientific-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    expression: F.text("Expression", "2 + 3 * 4", {
      mono: true,
      placeholder: "2 + 3 * 4",
      hint: "Numbers, pi, e, + − × ÷ ^ ! %, parentheses and functions such as sin, sqrt and log. Use * between multiplied values.",
    }),
    angle: F.choice("Angle mode", "deg", [
      ["deg", "Degrees"],
      ["rad", "Radians"],
    ]),
    precision: F.number("Decimal places", 6, {
      min: 0,
      max: 12,
      step: 1,
      hint: "Used for ordinary decimal results. Very large or small results switch to scientific notation.",
    }),
  },
  presets: [
    {
      slug: "scientific-calculator",
      name: "Scientific Calculator",
      description:
        "Evaluate a scientific expression with powers, roots, trigonometry, logarithms, factorials and constants.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "scientific calculator",
        "expression calculator",
        "sin cos tan calculator",
        "logarithm calculator",
        "online calculator",
      ],
      copy: {
        example: "2 + 3 * 4 = 14 · sin(90) = 1 · 2^3^2 = 512",
        howTo: [
          "Type one expression using the operators and functions listed below",
          "Choose degrees or radians for trigonometry",
          "Read the result and adjust the decimal places if needed",
        ],
        faq: [
          {
            q: "What syntax does the expression parser support?",
            a: "Numbers (including 1e3), the constants pi, e, tau and phi, the operators +, −, × or *, ÷ or /, %, ^ and postfix !, and parentheses. Functions are sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, asinh, acosh, atanh, sqrt, cbrt, abs, ln, log, log2, log10, logb, exp, floor, ceil, round, sign, min, max, hypot, gcd, lcm, ncr, npr, root, pow and fact. Functions need parentheses, and implicit multiplication such as 2(3) is not supported.",
          },
          {
            q: "Why can I not use eval?",
            a: "The site's security policy forbids eval and new Function. The calculator instead tokenises the text and evaluates it with a small recursive-descent parser, which also lets it cap length, nesting and function arguments.",
          },
          {
            q: "How are angles handled?",
            a: "Trigonometric functions read their argument in the chosen mode. Inverse functions return a result in that same mode, so asin(1) is 90 in degrees and π/2 in radians.",
          },
        ],
      },
    },
  ],
})
