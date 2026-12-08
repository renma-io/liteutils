import { B, defineCompute, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const trim = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return "0"
  const rounded = Number(value.toFixed(digits))
  return Object.is(rounded, -0) ? "0" : String(rounded)
}

const gcd = (left: number, right: number): number => {
  let a = Math.abs(left)
  let b = Math.abs(right)
  while (b > 0) {
    const next = a % b
    a = b
    b = next
  }
  return a
}

const decimalPlaces = (value: number): number => {
  const text = String(Math.abs(value))
  const dot = text.indexOf(".")
  return dot === -1 ? 0 : Math.min(6, text.length - dot - 1)
}

interface SimplifiedRatio {
  readonly a: number
  readonly b: number
  readonly divisor: number
  readonly factor: number
}

const simplifyRatio = (a: number, b: number): SimplifiedRatio | undefined => {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === 0) return undefined
  const factor = 10 ** Math.max(decimalPlaces(a), decimalPlaces(b))
  const wholeA = Math.round(a * factor)
  const wholeB = Math.round(b * factor)
  if (Math.abs(wholeA) > Number.MAX_SAFE_INTEGER || Math.abs(wholeB) > Number.MAX_SAFE_INTEGER) {
    return undefined
  }
  const divisor = gcd(wholeA, wholeB) || 1
  let resultA = wholeA / divisor
  let resultB = wholeB / divisor
  if (resultB < 0) {
    resultA = -resultA
    resultB = -resultB
  }
  return { a: resultA, b: resultB, divisor, factor }
}

const invalid = (title: string, body: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, body)],
})

const ratioText = (a: number, b: number): string => `${trim(a)} : ${trim(b)}`

export default defineCompute(meta, {
  compute: (values) => {
    const simplified = simplifyRatio(values.a, values.b)
    if (simplified === undefined) {
      return invalid(
        "The first term cannot be zero.",
        "A ratio with a zero first term is undefined. Enter a non-zero A and try again.",
      )
    }
    if (!Number.isFinite(values.c)) {
      return invalid("Enter a number for C.", "C must be a finite number.")
    }

    if (values.mode === "ratio") {
      const scaledB = (values.b * values.c) / values.a
      if (!Number.isFinite(scaledB)) {
        return invalid(
          "The scaled term is too large.",
          "Use smaller numbers; the result would be outside the safe numeric range.",
        )
      }
      const decimal = values.b / values.a
      return {
        primaryText: ratioText(simplified.a, simplified.b),
        blocks: [
          B.metric("Simplified ratio", ratioText(simplified.a, simplified.b), {
            caption: `${ratioText(values.a, values.b)} scaled to ${trim(values.c)} → ${trim(scaledB)}`,
          }),
          B.stats([
            ["Original", ratioText(values.a, values.b)],
            ["Simplified", ratioText(simplified.a, simplified.b)],
            ["Divisor", trim(simplified.divisor / simplified.factor)],
            ["Decimal", trim(decimal, 4)],
            ["Scale", `${trim(values.c)} : ${trim(scaledB)}`],
            [
              "Cross product",
              `${trim(values.a)} × ${trim(scaledB)} = ${trim(values.b)} × ${trim(values.c)}`,
            ],
          ]),
          B.table(
            ["Multiplier", "Equivalent ratio"],
            [1, 2, 3, 4, 5].map((multiplier) => [
              `× ${multiplier}`,
              ratioText(simplified.a * multiplier, simplified.b * multiplier),
            ]),
            { title: "Nearby equivalent ratios", csvName: "equivalent-ratios.csv" },
          ),
        ],
      }
    }

    const missing = (values.b * values.c) / values.a
    if (!Number.isFinite(missing)) {
      return invalid(
        "The missing term is too large.",
        "Use smaller numbers; the cross-product is outside the safe numeric range.",
      )
    }
    const left = values.a * missing
    const right = values.b * values.c
    const matches = Math.abs(left - right) < 1e-9 * Math.max(1, Math.abs(left), Math.abs(right))
    return {
      primaryText: `D = ${trim(missing, 4)}`,
      blocks: [
        B.metric("Missing term", `D = ${trim(missing, 4)}`, {
          caption: `${trim(values.a)} : ${trim(values.b)} = ${trim(values.c)} : ${trim(missing, 4)}`,
        }),
        B.stats([
          ["Proportion", `${ratioText(values.a, values.b)} = ${ratioText(values.c, missing)}`],
          ["Cross product", `${trim(values.a)} × ${trim(missing, 4)} = ${trim(right)}`],
          ["Check", matches ? "Both sides match" : "Rounded display only"],
          ["Decimal division", trim(values.b / values.a, 8)],
          ["Simplified A : B", ratioText(simplified.a, simplified.b)],
          ["Equivalent C : D", ratioText(values.c, missing)],
        ]),
        B.table(
          ["Multiplier", "Left ratio", "Right ratio"],
          [1, 2, 3, 4, 5].map((multiplier) => [
            `× ${multiplier}`,
            ratioText(values.a * multiplier, values.b * multiplier),
            ratioText(values.c * multiplier, missing * multiplier),
          ]),
          { title: "Scaled equivalents", csvName: "proportion-equivalents.csv" },
        ),
      ],
    }
  },
})
