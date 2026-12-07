import type { Html } from "effect/ui/html"
import type { ListBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { monoClass, surfaceClass } from "./shared.ts"

/** A compact list with a copy action on every row. */
export const ListBlockView = <Msg>(h: Html.H<Msg>, block: ListBlock, key: string) =>
  h.ul
    .key(key)
    .class(`${surfaceClass} result-list`)
    .attr("data-block-kind", "list")
    .children(
      ...block.items.map((item, index) =>
        h.li
          .key(`${key}-${index}`)
          .class("result-list-item")
          .children(
            h.div
              .class("result-list-main")
              .children(
                h.span.class(`result-list-primary ${monoClass}`).children(item.primary),
                item.secondary === undefined
                  ? null
                  : h.span.class("result-list-secondary").children(item.secondary),
              ),
            CopyButton(h, {
              key: `${key}-copy-${index}`,
              props: {
                text: item.copy ?? item.primary,
                label: "Copy",
                ariaLabel: `Copy ${item.primary}`,
              },
            }),
          ),
      ),
    )
