import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/** Copied from the frozen legacy studio implementation so lengths keep the same text. */
const trim = (value: number, digits = 2): string => {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  if (rounded === 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace(/0+$/, "").replace(/\.$/, "")
}

export default defineCompute(meta, {
  compute: (values) => {
    const value = Math.max(0, values.value)
    const root = clamp(values.root, 1, 256)
    const parent = clamp(values.parent, 1, 256)
    const pixels =
      values.unit === "px" ? value : values.unit === "rem" ? value * root : value * parent
    const rem = pixels / root
    const em = pixels / parent
    const points = pixels * 0.75
    const percent = em * 100
    const answer = `${trim(value, 4)}${values.unit} = ${trim(pixels, 4)}px = ${trim(rem, 4)}rem = ${trim(em, 4)}em`
    const css = [
      ":root {",
      `  --size: ${trim(rem, 4)}rem; /* ${trim(pixels, 4)}px */`,
      "}",
      "",
      `.size { width: ${trim(rem, 4)}rem; }`,
    ].join("\n")

    return {
      primaryText: answer,
      blocks: [
        B.metric("Rem", `${trim(rem, 4)}rem`, {
          caption: `${trim(pixels, 4)}px · ${trim(em, 4)}em at root ${trim(root, 2)}px`,
        }),
        B.table(
          [{ label: "Unit" }, { label: "Value", align: "end" }],
          [
            ["Pixels", `${trim(pixels, 4)}px`],
            ["Rem", `${trim(rem, 4)}rem`],
            ["Em", `${trim(em, 4)}em`],
            ["Points", `${trim(points, 4)}pt`],
            ["Percent of parent", `${trim(percent, 4)}%`],
          ],
          { title: "Every equivalent" },
        ),
        B.code("css", css, { fileName: "size.css" }),
      ],
    }
  },
})
