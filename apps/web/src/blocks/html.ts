import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { HtmlBlock } from "@liteutils/toolkit"
import { headerClass, surfaceClass } from "./shared.ts"

/** A sandboxed preview. The tool has already sanitised the markup. */
export const HtmlBlockView = <Msg>(
  h: Html.H<Msg>,
  block: HtmlBlock,
  key: string,
): View.Content<Msg> =>
  h.div
    .key(key)
    .class(surfaceClass)
    .attr("data-block-kind", "html")
    .children(
      h.div
        .class(headerClass)
        .children(
          h.p.class("m-0 font-medium text-ink-2").children("HTML preview"),
          h.span.class("font-mono text-[10px]").children("sandboxed"),
        ),
      h.iframe
        .class("h-[24rem] w-full border-0 bg-white")
        .attr("title", "Sandboxed HTML result preview")
        .attr("sandbox", block.allowScripts === true ? "allow-scripts" : "")
        .attr("srcdoc", block.html),
    )
