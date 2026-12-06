import type { Html } from "effect/ui/html"
import type { TextBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import {
  actionRowClass,
  DownloadLink,
  headerClass,
  monoClass,
  surfaceClass,
  textDataUrl,
} from "./shared.ts"

/** Read-only text: Copy always, Download when the block names a file. */
export const TextBlockView = <Msg>(h: Html.H<Msg>, block: TextBlock, key: string) =>
  h.div
    .key(key)
    .class(surfaceClass)
    .attr("data-block-kind", "text")
    .children(
      h.div.class(headerClass).children(
        h.p.class("m-0 font-medium text-ink-2").children("Text"),
        h.div.class(actionRowClass).children(
          CopyButton(h, {
            key: `${key}-copy`,
            props: { text: block.text, label: "Copy", ariaLabel: "Copy text" },
          }),
          block.fileName === undefined
            ? null
            : DownloadLink(h, {
                href: textDataUrl("text/plain", block.text),
                name: block.fileName,
                label: "Download",
              }),
        ),
      ),
      h.pre
        .class(
          `m-0 max-h-96 overflow-auto whitespace-pre-wrap break-words p-4 text-ink ${
            block.mono === true ? monoClass : "text-sm leading-relaxed"
          }`,
        )
        .children(block.text),
    )
