import { B, defineCompute } from "@liteutils/toolkit"
import { UNIT_GROUPS, conversionRows, convertUnit, display } from "./units.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const group = UNIT_GROUPS[values.category]
    const from = group[values.fromUnit]
    const to = group[values.toUnit]
    if (from === undefined || to === undefined) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the units.",
            "The from and to units must belong to the selected category.",
          ),
        ],
      }
    }
    const converted = convertUnit(values.category, values.value, values.fromUnit, values.toUnit)
    const answer = `${display(values.value)} ${from.symbol} = ${display(converted)} ${to.symbol}`
    const rows = conversionRows(values.category, values.value, values.fromUnit)

    return {
      primaryText: answer,
      blocks: [
        B.metric("Converted", answer, {
          caption: `${from.label} to ${to.label} · ${values.category}`,
        }),
        B.table(
          [{ label: "Unit" }, { label: "Amount", align: "end" }],
          rows.map((row) => [row.label, `${display(row.amount)} ${row.symbol}`]),
          { csvName: `${values.category}-conversions.csv`, title: "Every unit in this category" },
        ),
      ],
    }
  },
})
