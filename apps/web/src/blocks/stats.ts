import type { Html } from "effect/ui/html"
import type { StatsBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { monoClass, toneValue } from "./shared.ts"

/** A definition grid where each value is independently copyable. */
export const StatsBlockView = <Msg>(h: Html.H<Msg>, block: StatsBlock, key: string) =>
  h.div
    .key(key)
    .class("result-stats")
    .attr("data-block-kind", "stats")
    .children(
      h.dl.class("result-stats-grid").children(
        ...block.items.map((item, index) =>
          h.div
            .key(`${key}-${index}`)
            .class("result-stat")
            .children(
              h.dt.class("result-stat-label").children(item.label),
              h.dd.class("result-stat-value").children(
                h.span
                  .class(`result-stat-number ${monoClass} ${toneValue(item.tone)}`)
                  .children(item.value),
                CopyButton(h, {
                  key: `${key}-copy-${index}`,
                  props: {
                    text: item.value,
                    label: "Copy",
                    ariaLabel: `Copy ${item.label}`,
                  },
                }),
              ),
              item.caption === undefined
                ? null
                : h.p.class("result-stat-caption").children(item.caption),
            ),
        ),
      ),
    )
