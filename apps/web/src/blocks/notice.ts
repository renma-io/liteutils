import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { NoticeBlock } from "@liteutils/toolkit"
import { Icon, type IconName } from "../Icon.ts"

const tones: Readonly<
  Record<NoticeBlock["tone"], { readonly shell: string; readonly icon: IconName }>
> = {
  info: {
    shell: "border-accent/30 bg-accent-soft text-ink",
    icon: "pulse",
  },
  warn: {
    shell: "border-warn/30 bg-warn/10 text-ink",
    icon: "shield",
  },
  error: {
    shell: "border-bad/30 bg-bad/10 text-ink",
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
    .class(
      `flex items-start gap-2.5 rounded-[var(--radius-field)] border px-3 py-2.5 ${tone.shell}`,
    )
    .attr("data-block-kind", "notice")
    .attr("role", block.tone === "error" ? "alert" : "status")
    .children(
      h.span.class("mt-0.5 text-current").children(Icon(h, tone.icon, "size-4")),
      h.div
        .class("flex min-w-0 flex-col gap-0.5")
        .children(
          h.p.class("m-0 text-sm font-medium text-ink").children(block.title),
          block.body === undefined
            ? null
            : h.p.class("m-0 text-xs leading-relaxed text-ink-2").children(block.body),
        ),
    )
}
