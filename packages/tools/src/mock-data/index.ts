import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { renderMockData } from "./generate.ts"

const bytes = (value: string): number => new TextEncoder().encode(value).byteLength

export default defineCompute(meta, {
  compute: (values) => {
    const rendered = renderMockData({
      format: values.format,
      dataset: values.dataset,
      rows: values.rows,
      seed: values.seed,
      columns: values.columns,
    })
    const extension = rendered.format === "csv" ? "csv" : "json"
    const fileName = `mock-${values.dataset}.${extension}`
    const table = rendered.table
    return {
      primaryText: rendered.text,
      blocks: [
        B.code(rendered.format, rendered.text, { fileName }),
        B.stats([
          ["Rows", String(table.rows.length)],
          ["Columns", String(table.columns.length)],
          ["Size", `${bytes(rendered.text)} B`],
          ["Format", rendered.format.toUpperCase()],
        ]),
        ...(table.ignored.length === 0
          ? []
          : [
              B.notice(
                "warn",
                "Some columns were ignored",
                `${table.ignored.join(", ")} ${table.ignored.length === 1 ? "is not a column" : "are not columns"} in this dataset. The known columns were generated.`,
              ),
            ]),
      ],
    }
  },
})
