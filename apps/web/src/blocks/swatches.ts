import type { Html } from "effect/ui/html"
import type { SwatchesBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"

/** Colour tiles; pressing a tile copies its exact value. */
export const SwatchesBlockView = <Msg>(h: Html.H<Msg>, block: SwatchesBlock, key: string) =>
  h.div
    .key(key)
    .class("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4")
    .attr("data-block-kind", "swatches")
    .children(
      ...block.colors.map((color, index) => {
        const label = color.label ?? color.value
        return h.div
          .key(`${key}-${index}`)
          .class(
            "flex min-w-0 items-center rounded-[var(--radius-field)] border border-hairline bg-card p-1.5",
          )
          .children(
            CopyButton(h, {
              key: `${key}-copy-${index}`,
              props: {
                text: color.value,
                label,
                ariaLabel: `Copy ${label}: ${color.value}`,
                swatch: color.value,
              },
            }),
          )
      }),
    )
