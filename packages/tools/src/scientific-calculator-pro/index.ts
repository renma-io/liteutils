import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { evaluate, type AngleMode } from "../_shared/expression.ts"

const MAX_LINES = 20
const VARIABLE_NAMES = ["x", "y", "z"] as const

const format = (raw: number, precision: number): string => {
  const value = Object.is(raw, -0) ? 0 : raw
  if (!Number.isFinite(value)) throw new Error("The result is not a finite number.")
  if (value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-9)) {
    return value.toExponential(Math.min(precision, 12))
  }
  return fmt.number(value, precision)
}

const parseVariables = (raw: string, angle: AngleMode): Readonly<Record<string, number>> => {
  const text = raw.trim()
  if (text.length === 0) return {}
  const entries = text
    .split(/[,\n;]+/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
  if (entries.length > VARIABLE_NAMES.length) {
    throw new Error("Use at most three variables: x, y and z.")
  }
  const variables: Record<string, number> = {}
  for (const entry of entries) {
    const match = /^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+)$/u.exec(entry)
    if (match === null) throw new Error(`"${entry}" is not a variable assignment such as x = 3.`)
    const name = (match[1] ?? "").toLowerCase()
    if (!(VARIABLE_NAMES as ReadonlyArray<string>).includes(name)) {
      throw new Error(`"${name}" is not one of the allowed variables x, y or z.`)
    }
    if (variables[name] !== undefined) throw new Error(`"${name}" is assigned more than once.`)
    const value = evaluate(match[2] ?? "", { angle })
    if (!Number.isFinite(value)) throw new Error(`The value for "${name}" is not finite.`)
    variables[name] = value
  }
  return variables
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const variables = parseVariables(values.variables, values.angle)
      const lines = values.expressions
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
      if (lines.length === 0) throw new Error("Add at least one expression.")
      if (lines.length > MAX_LINES) throw new Error(`Use at most ${MAX_LINES} expressions.`)
      const results = lines.map((line, index) => {
        try {
          return evaluate(line, { angle: values.angle, variables })
        } catch (cause) {
          const message =
            cause instanceof Error ? cause.message : "The line could not be evaluated."
          throw new Error(`Line ${index + 1}: ${message}`)
        }
      })
      const formatted = results.map((result) => format(result, values.precision))
      const first = formatted[0] ?? "0"
      return {
        primaryText: first,
        blocks: [
          B.metric("First result", first, {
            caption: `${lines.length} ${lines.length === 1 ? "expression" : "expressions"} · ${values.angle === "deg" ? "degrees" : "radians"}`,
          }),
          B.stats([
            ["Expressions", fmt.number(lines.length, 0)],
            ["Variables", values.variables.trim().length === 0 ? "None" : values.variables.trim()],
            ["Angle mode", values.angle === "deg" ? "Degrees" : "Radians"],
            ["Decimal places", fmt.number(values.precision, 0)],
          ]),
          B.table(
            [
              { label: "Line", align: "end" },
              { label: "Expression" },
              { label: "Result", align: "end" },
            ],
            lines.map((line, index) => [fmt.number(index + 1, 0), line, formatted[index] ?? ""]),
            { title: "Every expression in this run", csvName: "scientific-pro.csv" },
          ),
          B.notice(
            "info",
            "One parser and no eval.",
            "Each line is tokenised and evaluated by the same local parser as the standard calculator. The page never uses eval or new Function, and it never sends the text anywhere.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the expressions.",
            cause instanceof Error ? cause.message : "The expressions could not be evaluated.",
          ),
        ],
      }
    }
  },
})
