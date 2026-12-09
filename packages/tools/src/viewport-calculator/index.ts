import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { pixelsForUnit, pixelsPerUnit, unitsForPixels, type UnitValues } from "./viewport.ts"

const unitTable = (per: UnitValues): ReadonlyArray<ReadonlyArray<string>> => [
  ["1vw", `${fmt.number(per.vw, 3)} px`],
  ["1vh", `${fmt.number(per.vh, 3)} px`],
  ["1vmin", `${fmt.number(per.vmin, 3)} px`],
  ["1vmax", `${fmt.number(per.vmax, 3)} px`],
  ["1rem", `${fmt.number(per.rem, 3)} px`],
]

export default defineCompute(meta, {
  compute: (values) => {
    const input = {
      width: values.width,
      height: values.height,
      rootFontSize: values.rootFontSize,
    }
    try {
      const per = pixelsPerUnit(input)
      const viewport = `${fmt.number(values.width, 0)} × ${fmt.number(values.height, 0)} px`
      if (values.mode === "units") {
        const pixels = pixelsForUnit(values.amount, values.unit, input)
        return {
          primaryText: [
            `${fmt.number(values.amount, 2)}${values.unit} = ${fmt.number(pixels, 2)} px`,
            `Viewport: ${viewport}`,
            `Root font: ${fmt.number(values.rootFontSize, 0)} px`,
          ].join("\n"),
          blocks: [
            B.metric("Pixels", `${fmt.number(pixels, 2)} px`, {
              caption: `${fmt.number(values.amount, 2)}${values.unit} at ${viewport}`,
            }),
            B.stats([
              ["Viewport", viewport],
              ["Unit", values.unit],
              ["Per 1vw", `${fmt.number(per.vw, 3)} px`],
              ["Per 1vh", `${fmt.number(per.vh, 3)} px`],
              ["Per 1rem", `${fmt.number(per.rem, 3)} px`],
            ]),
            B.table(["Unit", "Pixels"], unitTable(per), {
              title: "One unit at this viewport",
              csvName: "viewport-units.csv",
            }),
          ],
        }
      }
      const units = unitsForPixels(values.pixels, input)
      return {
        primaryText: [
          `${fmt.number(values.pixels, 2)} px = ${fmt.number(units.vw, 2)}vw`,
          `${fmt.number(units.vh, 2)}vh · ${fmt.number(units.vmin, 2)}vmin · ${fmt.number(units.vmax, 2)}vmax`,
          `${fmt.number(units.rem, 2)}rem at a ${fmt.number(values.rootFontSize, 0)} px root`,
        ].join("\n"),
        blocks: [
          B.metric("Viewport width", `${fmt.number(units.vw, 2)}vw`, {
            caption: `${fmt.number(values.pixels, 2)} px at ${viewport}`,
          }),
          B.stats([
            ["Height", `${fmt.number(units.vh, 2)}vh`],
            ["Smaller side", `${fmt.number(units.vmin, 2)}vmin`],
            ["Larger side", `${fmt.number(units.vmax, 2)}vmax`],
            ["Root-relative", `${fmt.number(units.rem, 2)}rem`],
          ]),
          B.table(["Unit", "Pixels"], unitTable(per), {
            title: "One unit at this viewport",
            csvName: "viewport-units.csv",
          }),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Those viewport values cannot be used.",
            cause instanceof Error ? cause.message : "Enter positive viewport and root font sizes.",
          ),
        ],
      }
    }
  },
})
