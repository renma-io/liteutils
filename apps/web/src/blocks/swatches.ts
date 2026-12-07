import type { Html } from "effect/ui/html"
import type { SwatchesBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"

/** Colour tiles; pressing a tile copies its exact value. */
export const SwatchesBlockView = <Msg>(h: Html.H<Msg>, block: SwatchesBlock, key: string) =>
  h.div
    .key(key)
    .class("result-swatches")
    .attr("data-block-kind", "swatches")
    .children(
      ...block.colors.map((color, index) => {
        const label = color.label ?? color.value
        return h.div
          .key(`${key}-${index}`)
          .class("result-swatch")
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
