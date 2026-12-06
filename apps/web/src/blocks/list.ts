import type { Html } from "effect/ui/html"
import type { ListBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { monoClass, surfaceClass } from "./shared.ts"

/** A compact list with a copy action on every row. */
export const ListBlockView = <Msg>(h: Html.H<Msg>, block: ListBlock, key: string) =>
  h.ul
    .key(key)
    .class(`${surfaceClass} m-0 list-none divide-y divide-hairline p-0`)
    .attr("data-block-kind", "list")
    .children(
      ...block.items.map((item, index) =>
        h.li
          .key(`${key}-${index}`)
          .class("flex min-w-0 flex-wrap items-center justify-between gap-2 px-3 py-2")
          .children(
            h.div
              .class("flex min-w-0 flex-col gap-0.5")
              .children(
                h.span.class(`min-w-0 break-words text-ink ${monoClass}`).children(item.primary),
                item.secondary === undefined
                  ? null
                  : h.span.class("min-w-0 break-words text-xs text-ink-3").children(item.secondary),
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
