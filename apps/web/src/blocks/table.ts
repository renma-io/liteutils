import type { Html } from "effect/ui/html"
import type { TableBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import {
  actionRowClass,
  DownloadLink,
  headerClass,
  surfaceClass,
  tableCsv,
  tableTsv,
  textDataUrl,
} from "./shared.ts"

/** A data table with a sticky header, zebra rows and copy/download actions. */
export const TableBlockView = <Msg>(h: Html.H<Msg>, block: TableBlock, key: string) => {
  const header = block.columns.map((column) => column.label)
  const tsv = tableTsv(header, block.rows)
  const csv = tableCsv(header, block.rows)
  const caption = block.title ?? "Result table"

  return h.div
    .key(key)
    .class(surfaceClass)
    .attr("data-block-kind", "table")
    .children(
      h.div.class(headerClass).children(
        h.p.class("m-0 font-medium text-ink-2").children(caption),
        h.div.class(actionRowClass).children(
          CopyButton(h, {
            key: `${key}-copy-tsv`,
            props: { text: tsv, label: "Copy TSV", ariaLabel: "Copy table as TSV" },
          }),
          block.csvName === undefined
            ? null
            : DownloadLink(h, {
                href: textDataUrl("text/csv", csv),
                name: block.csvName,
                label: "Download CSV",
              }),
        ),
      ),
      h.div.class("result-table-scroll").children(
        h.table.class("result-table").children(
          h.caption.class("sr-only").children(caption),
          h.thead.children(
            h.tr.children(
              ...block.columns.map((column, index) =>
                h.th
                  .key(String(index))
                  .class(column.align === "end" ? "is-end" : "")
                  .attr("scope", "col")
                  .children(column.label),
              ),
            ),
          ),
          h.tbody.children(
            ...block.rows.map((row, rowIndex) =>
              h.tr.key(String(rowIndex)).children(
                ...block.columns.map((column, columnIndex) =>
                  h.td
                    .key(String(columnIndex))
                    .class(column.align === "end" ? "is-end" : "")
                    .children(row[columnIndex] ?? ""),
                ),
              ),
            ),
          ),
        ),
      ),
    )
}
