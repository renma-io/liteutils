import type { Html } from "effect/ui/html"
import type { StatsBlock } from "@liteutils/toolkit"
import { CopyButton } from "./CopyButton.ts"
import { monoClass, toneValue } from "./shared.ts"

/** A definition grid where each value is independently copyable. */
export const StatsBlockView = <Msg>(h: Html.H<Msg>, block: StatsBlock, key: string) =>
  h.div
    .key(key)
    .class("rounded-[var(--radius-field)] border border-hairline bg-card-2 p-4")
    .attr("data-block-kind", "stats")
    .children(
      h.dl.class("grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3").children(
        ...block.items.map((item, index) =>
          h.div
            .key(`${key}-${index}`)
            .class("flex min-w-0 flex-col gap-1 border-b border-hairline pb-2")
            .children(
              h.dt.class("m-0 text-xs text-ink-3").children(item.label),
              h.dd.class("m-0 flex min-w-0 flex-wrap items-center gap-2").children(
                h.span
                  .class(`min-w-0 break-words ${monoClass} ${toneValue(item.tone)}`)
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
                : h.p.class("m-0 text-[11px] text-ink-3").children(item.caption),
            ),
        ),
      ),
    )
