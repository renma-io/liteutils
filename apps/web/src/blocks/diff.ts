import type { Html } from "effect/ui/html"
import type { DiffBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { headerClass, surfaceClass } from "./shared.ts"

const marker = (op: DiffBlock["lines"][number]["op"]): string =>
  op === "add" ? "+" : op === "del" ? "−" : " "

const lineClass = (op: DiffBlock["lines"][number]["op"]): string => {
  switch (op) {
    case "add":
      return "is-add"
    case "del":
      return "is-del"
    case "same":
      return ""
    default:
      return ""
  }
}

/** A line diff with both colour and an explicit +/− marker. */
export const DiffBlockView = <Msg>(h: Html.H<Msg>, block: DiffBlock, key: string) => {
  const added = block.lines.filter((line) => line.op === "add").length
  const removed = block.lines.filter((line) => line.op === "del").length
  const exact = block.lines.map((line) => `${marker(line.op)} ${line.text}`).join("\n")
  return h.div
    .key(key)
    .class(surfaceClass)
    .attr("data-block-kind", "diff")
    .children(
      h.div.class(headerClass).children(
        h.p
          .class("result-block-title")
          .children(
            "Diff",
            h.span.class("result-diff-count").children(`${added} added · ${removed} removed`),
          ),
        CopyButton(h, {
          key: `${key}-copy`,
          props: { text: exact, label: "Copy", ariaLabel: "Copy diff" },
        }),
      ),
      h.div
        .class("result-diff-lines")
        .attr("role", "group")
        .attr("aria-label", `Diff, ${added} added and ${removed} removed lines`)
        .children(
          ...block.lines.map((line, index) =>
            h.div
              .key(String(index))
              .class(`result-diff-line ${lineClass(line.op)}`)
              .children(
                h.span
                  .class("result-diff-marker")
                  .attr("aria-hidden", "true")
                  .children(marker(line.op)),
                h.span
                  .class("result-diff-text")
                  .children(line.text.length === 0 ? "\u00a0" : line.text),
              ),
          ),
        ),
    )
}
