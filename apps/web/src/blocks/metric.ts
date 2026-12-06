import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { MetricBlock } from "@liteutils/toolkit"
import { toneSurface, toneValue } from "./shared.ts"

/** The answer: a label, a 32 px mono value, and an optional caption. */
export const MetricBlockView = <Msg>(
  h: Html.H<Msg>,
  block: MetricBlock,
  key: string,
): View.Content<Msg> =>
  h.div
    .key(key)
    .class(
      `flex flex-col gap-1 rounded-[var(--radius-card)] border border-hairline px-5 py-4 ${toneSurface(block.tone)}`,
    )
    .attr("data-block-kind", "metric")
    .children(
      h.p
        .class("m-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3")
        .children(block.label),
      h.p
        .class(
          `m-0 font-mono font-medium leading-tight tracking-tight ${toneValue(block.tone)} ${
            block.value.length > 28 ? "break-all text-lg" : "text-[32px]"
          }`,
        )
        .children(block.value),
      block.caption === undefined
        ? null
        : h.p.class("m-0 text-xs text-ink-3").children(block.caption),
    )
