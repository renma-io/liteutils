import type { Html } from "effect/ui/html"
import type { DiffBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { headerClass, surfaceClass } from "./shared.ts"

const marker = (op: DiffBlock["lines"][number]["op"]): string =>
  op === "add" ? "+" : op === "del" ? "−" : " "

const lineClass = (op: DiffBlock["lines"][number]["op"]): string => {
  switch (op) {
    case "add":
      return "bg-ok/10 text-ink"
    case "del":
      return "bg-bad/10 text-ink"
    case "same":
      return "text-ink-2"
    default:
      return "text-ink-2"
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
          .class("m-0 font-medium text-ink-2")
          .children(
            "Diff",
            h.span
              .class("ml-2 font-mono text-[10px] font-normal text-ink-3")
              .children(`${added} added · ${removed} removed`),
          ),
        CopyButton(h, {
          key: `${key}-copy`,
          props: { text: exact, label: "Copy", ariaLabel: "Copy diff" },
        }),
      ),
      h.div
        .class("overflow-auto p-2")
        .attr("role", "group")
        .attr("aria-label", `Diff, ${added} added and ${removed} removed lines`)
        .children(
          ...block.lines.map((line, index) =>
            h.div
              .key(String(index))
              .class(
                `grid grid-cols-[2rem_minmax(0,1fr)] gap-2 rounded px-2 font-mono text-[13px] leading-relaxed ${lineClass(
                  line.op,
                )}`,
              )
              .children(
                h.span
                  .class("select-none text-center font-semibold")
                  .attr("aria-hidden", "true")
                  .children(marker(line.op)),
                h.span
                  .class("whitespace-pre-wrap break-words")
                  .children(line.text.length === 0 ? "\u00a0" : line.text),
              ),
          ),
        ),
    )
}
