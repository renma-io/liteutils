import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/** Copied from the frozen legacy studio helper so rem values keep their text. */
const trim = (value: number, digits = 2): string => {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  if (rounded === 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace(/0+$/u, "").replace(/\.$/u, "")
}

interface ScaleRow {
  readonly step: number
  readonly pixels: number
  readonly rem: number
  readonly css: string
}

export default defineCompute(meta, {
  compute: (values) => {
    const base = clamp(values.base, 1, 256)
    const ratio = clamp(values.ratio, 1.01, 4)
    const steps = Math.round(clamp(values.steps, 1, 24))
    const rows: ReadonlyArray<ScaleRow> = Array.from({ length: steps }, (_, index) => {
      const pixels = base * ratio ** index
      const rem = pixels / 16
      return {
        step: index + 1,
        pixels,
        rem,
        css: `${trim(rem, 4)}rem`,
      }
    })
    const css = [
      ":root {",
      ...rows.map((row) => `  --text-${row.step}: ${row.css}; /* ${trim(row.pixels, 2)}px */`),
      "}",
      "",
      ...rows.map((row) => `.text-${row.step} { font-size: ${row.css}; }`),
    ].join("\n")
    const primaryText = [
      `${trim(base, 2)}px base · ${trim(ratio, 2)} ratio · ${steps} steps`,
      "",
      "Scale",
      ...rows.map(
        (row) =>
          `  Step ${String(row.step).padStart(2, " ")}  ${trim(row.pixels, 2)}px  ${row.css}`,
      ),
      "",
      "CSS",
      ...css.split("\n"),
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.table(
          [
            { label: "Step", align: "end" },
            { label: "Pixels", align: "end" },
            { label: "Rem", align: "end" },
            { label: "CSS" },
          ],
          rows.map((row) => [
            String(row.step),
            `${trim(row.pixels, 2)}px`,
            row.css,
            `.text-${row.step} { font-size: ${row.css}; }`,
          ]),
          { title: "Modular scale" },
        ),
        B.code("css", css, { fileName: "type-scale.css" }),
        B.stats([
          ["Steps", String(steps)],
          ["Base", `${trim(base, 2)}px`],
          ["Ratio", trim(ratio, 2)],
        ]),
      ],
    }
  },
})
