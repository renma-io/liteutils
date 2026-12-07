import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { NoticeBlock } from "@liteutils/toolkit"
import { Icon, type IconName } from "../Icon.ts"

const tones: Readonly<
  Record<NoticeBlock["tone"], { readonly shell: string; readonly icon: IconName }>
> = {
  info: {
    shell: "notice-info",
    icon: "pulse",
  },
  warn: {
    shell: "notice-warn",
    icon: "shield",
  },
  error: {
    shell: "notice-error",
    icon: "x",
  },
}

/** A slim callout for expected problems and short explanations. */
export const NoticeBlockView = <Msg>(
  h: Html.H<Msg>,
  block: NoticeBlock,
  key: string,
): View.Content<Msg> => {
  const tone = tones[block.tone]
  return h.div
    .key(key)
    .class(`result-notice ${tone.shell}`)
    .attr("data-block-kind", "notice")
    .attr("role", block.tone === "error" ? "alert" : "status")
    .children(
      h.span.class("result-notice-icon").children(Icon(h, tone.icon, "size-4")),
      h.div
        .class("result-notice-body")
        .children(
          h.p.class("result-notice-title").children(block.title),
          block.body === undefined ? null : h.p.class("result-notice-text").children(block.body),
        ),
    )
}
