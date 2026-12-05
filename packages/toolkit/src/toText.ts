import type { Block, Result } from "./blocks.ts"

const tableText = (
  header: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): string => [header, ...rows].map((row) => row.join("\t")).join("\n")

const blockText = (block: Block): string => {
  switch (block.kind) {
    case "metric": {
      const lines = [`${block.label}: ${block.value}`]
      if (block.caption !== undefined && block.caption.length > 0) lines.push(block.caption)
      return lines.join("\n")
    }
    case "stats":
      return block.items
        .map((item) => {
          const caption =
            item.caption === undefined || item.caption.length === 0 ? "" : ` (${item.caption})`
          return `${item.label}: ${item.value}${caption}`
        })
        .join("\n")
    case "table":
      return tableText(
        block.columns.map((column) => column.label),
        block.rows,
      )
    case "chart": {
      const header = ["", ...block.series.map((series) => series.label)]
      const rows = block.categories.map((category, index) => [
        category,
        ...block.series.map((series) => String(series.values[index] ?? "")),
      ])
      return [block.title, tableText(header, rows)].join("\n\n")
    }
    case "code":
      return block.code
    case "text":
      return block.text
    case "diff":
      return block.lines
        .map((line) => {
          const marker = line.op === "add" ? "+" : line.op === "del" ? "-" : " "
          return `${marker} ${line.text}`
        })
        .join("\n")
    case "json": {
      const text = JSON.stringify(block.value, null, 2)
      return text ?? String(block.value)
    }
    case "swatches":
      return block.colors
        .map((color) =>
          color.label === undefined || color.label.length === 0
            ? color.value
            : `${color.label}: ${color.value}`,
        )
        .join("\n")
    case "list":
      return block.items
        .map((item) =>
          item.secondary === undefined || item.secondary.length === 0
            ? item.primary
            : `${item.primary} — ${item.secondary}`,
        )
        .join("\n")
    case "svg":
      return block.svg
    case "html":
      return block.html
    case "file":
      return block.name
    case "notice":
      return block.body === undefined || block.body.length === 0
        ? block.title
        : `${block.title}\n${block.body}`
    default: {
      const exhaustive: never = block
      return exhaustive
    }
  }
}

/**
 * Plain-text rendering for Copy, recipes and "Save to Desk" when a result has
 * no explicit `primaryText`.
 */
export const toText = (result: Result): string => {
  if (result.primaryText !== undefined) return result.primaryText
  return result.blocks
    .map(blockText)
    .filter((text) => text.length > 0)
    .join("\n\n")
}
