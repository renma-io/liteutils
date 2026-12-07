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
    .class(`result-metric ${toneSurface(block.tone)}`)
    .attr("data-block-kind", "metric")
    .children(
      h.p.class("result-metric-label").children(block.label),
      h.p
        .class(
          `result-metric-value ${toneValue(block.tone)} ${
            block.value.length > 28 ? "is-long" : ""
          }`,
        )
        .children(block.value),
      block.caption === undefined
        ? null
        : h.p.class("result-metric-caption").children(block.caption),
    )
