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
      h.div.class("max-h-96 overflow-auto").children(
        h.table.class("w-full border-collapse text-sm").children(
          h.caption.class("sr-only").children(caption),
          h.thead
            .class("sticky top-0 z-10 bg-surface shadow-[0_1px_0_var(--color-hairline)]")
            .children(
              h.tr.children(
                ...block.columns.map((column, index) =>
                  h.th
                    .key(String(index))
                    .class(
                      `whitespace-nowrap px-3 py-2 text-xs font-semibold text-ink-2 ${
                        column.align === "end" ? "text-right" : "text-left"
                      }`,
                    )
                    .attr("scope", "col")
                    .children(column.label),
                ),
              ),
            ),
          h.tbody.class("divide-y divide-hairline").children(
            ...block.rows.map((row, rowIndex) =>
              h.tr
                .key(String(rowIndex))
                .class("odd:bg-card even:bg-card-2")
                .children(
                  ...block.columns.map((column, columnIndex) =>
                    h.td
                      .key(String(columnIndex))
                      .class(
                        `px-3 py-1.5 align-top text-ink-2 ${
                          column.align === "end" ? "text-right font-mono tabular-nums" : ""
                        }`,
                      )
                      .children(row[columnIndex] ?? ""),
                  ),
                ),
            ),
          ),
        ),
      ),
    )
}
