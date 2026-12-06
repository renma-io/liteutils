import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type TypographyUnit = "px" | "rem" | "em" | "pt" | "percent"

const trimZeros = (value: string): string =>
  value.includes(".") ? value.replace(/0+$/u, "").replace(/\.$/u, "") : value

/** Copied from the frozen legacy everyday implementation so values keep the same text. */
const display = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return String(value)
  const safe = Object.is(value, -0) ? 0 : value
  if (safe !== 0 && (Math.abs(safe) >= 1e12 || Math.abs(safe) < 1e-7)) {
    return trimZeros(safe.toExponential(6))
  }
  return trimZeros(safe.toFixed(digits))
}

const toPixels = (
  amount: number,
  unit: TypographyUnit,
  rootSize: number,
  parentSize: number,
): number => {
  switch (unit) {
    case "px":
      return amount
    case "rem":
      return amount * rootSize
    case "em":
      return amount * parentSize
    case "pt":
      return (amount * 96) / 72
    case "percent":
      return (amount / 100) * parentSize
  }
}

const fromPixels = (
  pixels: number,
  unit: TypographyUnit,
  rootSize: number,
  parentSize: number,
): number => {
  switch (unit) {
    case "px":
      return pixels
    case "rem":
      return pixels / rootSize
    case "em":
      return pixels / parentSize
    case "pt":
      return (pixels * 72) / 96
    case "percent":
      return (pixels / parentSize) * 100
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const rootSize = Math.max(0.01, values.rootSize)
    const parentSize = Math.max(0.01, values.parentSize)
    const pixels = toPixels(values.value, values.fromUnit, rootSize, parentSize)
    const converted = fromPixels(pixels, values.toUnit, rootSize, parentSize)
    const answer = `${display(values.value)} ${values.fromUnit} = ${display(converted)} ${values.toUnit}`

    return {
      primaryText: answer,
      blocks: [
        B.metric("Converted", `${display(converted)} ${values.toUnit}`, {
          caption: `${display(values.value)} ${values.fromUnit} · root ${display(rootSize)} px · parent ${display(parentSize)} px`,
        }),
        B.table(
          [{ label: "Unit" }, { label: "Value", align: "end" }],
          [
            ["Pixels", `${display(fromPixels(pixels, "px", rootSize, parentSize))} px`],
            ["Root em", `${display(fromPixels(pixels, "rem", rootSize, parentSize))} rem`],
            ["Em", `${display(fromPixels(pixels, "em", rootSize, parentSize))} em`],
            ["Points", `${display(fromPixels(pixels, "pt", rootSize, parentSize))} pt`],
            ["Percent", `${display(fromPixels(pixels, "percent", rootSize, parentSize))}%`],
          ],
          { title: "Every equivalent" },
        ),
        B.notice(
          "info",
          "Relative units need a reference size.",
          "Rem uses the root size. Em and percent use the parent size. Points assume 96 CSS pixels per inch.",
        ),
      ],
    }
  },
})
