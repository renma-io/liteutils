import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const LIMIT = 1_000_000

const clean = (value: number): number => (Object.is(value, -0) ? 0 : value)

const term = (coefficient: number, variable: string): string => {
  if (coefficient === 0) return ""
  const magnitude = Math.abs(coefficient)
  const body =
    variable.length === 0
      ? fmt.number(magnitude, 8)
      : `${magnitude === 1 ? "" : fmt.number(magnitude, 8)}${variable}`
  return `${coefficient < 0 ? " − " : " + "}${body}`
}

const equationText = (a: number, b: number, c: number): string => {
  const left = `${term(a, "x²")}${term(b, "x")}${term(c, "")}`
    .trim()
    .replace(/^\+ /u, "")
    .replace(/^− /u, "−")
  return `${left} = 0`
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      for (const [label, value] of [
        ["a", values.a],
        ["b", values.b],
        ["c", values.c],
      ] as const) {
        if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number.`)
        if (Math.abs(value) > LIMIT) throw new Error(`${label} is outside the supported range.`)
      }
      const { a, b, c } = values
      const equation = equationText(a, b, c)

      if (a === 0) {
        if (b === 0) {
          if (c === 0) {
            return {
              primaryText: "every x",
              blocks: [
                B.metric("Every x", "Every real number", {
                  caption: `${equation} is true for every x`,
                  tone: "good",
                }),
                B.notice(
                  "info",
                  "This is an identity.",
                  "Both sides are the same for every x, so there is no single solution to list.",
                ),
              ],
            }
          }
          return {
            blocks: [
              B.notice(
                "error",
                "No solution.",
                `${equation} has a non-zero constant and no x term, so no real x can satisfy it.`,
              ),
            ],
          }
        }
        const root = -c / b
        return {
          primaryText: fmt.number(root, 8),
          blocks: [
            B.metric("Root", fmt.number(root, 8), {
              caption: `${equation} · linear because a = 0`,
            }),
            B.stats([
              ["Equation", "Linear"],
              ["Root", fmt.number(root, 8)],
              ["Slope b", fmt.number(b, 8)],
              ["Intercept c", fmt.number(c, 8)],
            ]),
            B.notice(
              "info",
              "a is zero, so this is not quadratic.",
              "The page solved bx + c = 0 instead. Set a to a non-zero value for a parabola.",
            ),
          ],
        }
      }

      const discriminant = b * b - 4 * a * c
      const vertexX = clean(-b / (2 * a))
      const vertexY = a * vertexX * vertexX + b * vertexX + c
      const tableRows = [-3, -2, -1, 0, 1, 2, 3].map((offset) => {
        const x = vertexX + offset
        return [fmt.number(x, 6), fmt.number(a * x * x + b * x + c, 6)]
      })
      const stats: Array<readonly [string, string]> = [
        ["Discriminant", fmt.number(discriminant, 8)],
        ["Vertex", `(${fmt.number(vertexX, 6)}, ${fmt.number(vertexY, 6)})`],
        ["Axis of symmetry", `x = ${fmt.number(vertexX, 6)}`],
      ]

      if (discriminant < 0) {
        const real = vertexX
        const imaginary = Math.sqrt(-discriminant) / (2 * Math.abs(a))
        const value = `${fmt.number(real, 6)} ± ${fmt.number(imaginary, 6)}i`
        stats.unshift(["Nature", "Two complex roots"])
        return {
          primaryText: value,
          blocks: [
            B.metric("Complex roots", value, { caption: equation }),
            B.stats(stats),
            B.table(
              [
                { label: "x", align: "end" },
                { label: "y", align: "end" },
              ],
              tableRows,
              {
                title: "The parabola around its vertex",
                csvName: "quadratic-table.csv",
              },
            ),
            B.notice(
              "info",
              "The parabola never crosses zero.",
              "A negative discriminant means the vertex sits on one side of the x-axis and the two roots are complex conjugates.",
            ),
          ],
        }
      }

      const sqrt = Math.sqrt(discriminant)
      const q = b >= 0 ? -0.5 * (b + sqrt) : -0.5 * (b - sqrt)
      const first = q / a
      const second = q === 0 ? first : c / q
      const roots = [first, second].sort((left, right) => left - right)
      const single = discriminant === 0
      stats.unshift(["Nature", single ? "One repeated real root" : "Two real roots"])
      stats.push(["Sum of roots", fmt.number(-b / a, 8)])
      stats.push(["Product of roots", fmt.number(c / a, 8)])
      const rootValue = single
        ? fmt.number(clean(roots[0] ?? 0), 8)
        : `${fmt.number(clean(roots[0] ?? 0), 8)}, ${fmt.number(clean(roots[1] ?? 0), 8)}`
      return {
        primaryText: rootValue,
        blocks: [
          B.metric(single ? "Repeated root" : "Roots", rootValue, { caption: equation }),
          B.stats(stats),
          B.table(
            [
              { label: "x", align: "end" },
              { label: "y", align: "end" },
            ],
            tableRows,
            {
              title: "The parabola around its vertex",
              csvName: "quadratic-table.csv",
            },
          ),
          B.notice(
            "info",
            single
              ? "The parabola touches the x-axis once."
              : "The parabola crosses the x-axis twice.",
            "The table shows the same curve sampled around the vertex, so you can check where y changes sign.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the coefficients.",
            cause instanceof Error ? cause.message : "The equation could not be solved.",
          ),
        ],
      }
    }
  },
})
