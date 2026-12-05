import type { View } from "effect/ui"
import { Html } from "effect/ui/html"

export type PageHeaderSize = "display" | "page" | "hero"

export interface PageHeaderOptions<Msg> {
  readonly eyebrow?: string | undefined
  readonly title: string
  readonly tagline?: string | undefined
  readonly taglineColor?: string | undefined
  readonly description?: string | undefined
  readonly meta?: string | undefined
  /** A secondary action area, for example a privacy stamp or a share menu. */
  readonly actions?: View.Input<Msg> | undefined
  /** Extra title-block content, such as badges or an example line. */
  readonly children?: View.Input<Msg> | undefined
  readonly size?: PageHeaderSize | undefined
  readonly style?: Html.Style | undefined
  readonly className?: string | undefined
}

const headerBase = "border-b border-hairline"
const headerStack = "flex flex-col gap-2"
const headerWithActions = Html.classNames(
  "flex flex-col justify-between gap-6 pb-6",
  "sm:flex-row sm:items-start",
)
const bottomPadding: Readonly<Record<PageHeaderSize, string>> = {
  display: "pb-8",
  page: "pb-6",
  hero: "pb-6",
}
const titleClass: Readonly<Record<PageHeaderSize, string>> = {
  display: "text-4xl font-semibold tracking-tight text-ink sm:text-5xl",
  page: "text-3xl font-semibold tracking-tight text-ink sm:text-4xl",
  hero: "text-3xl font-semibold tracking-tight text-ink sm:text-5xl",
}
const eyebrowClass = Html.classNames(
  "m-0 font-mono text-[11px] font-medium uppercase",
  "tracking-[0.18em] text-ink-3",
)
const taglineClass = "m-0 font-mono text-xs uppercase tracking-[0.04em]"
const descriptionClass = "max-w-[70ch] text-base leading-relaxed text-ink-2"
const metaClass = "m-0 mt-2 font-mono text-xs text-ink-3"

/**
 * The page-level heading block: eyebrow, one `h1`, optional tagline,
 * description, meta line and an action area. It always renders a real
 * `<header>` with exactly one `h1`, and keeps the title block before the
 * actions in reading order.
 */
export const PageHeader = <Msg>(h: Html.H<Msg>, options: PageHeaderOptions<Msg>) => {
  const size = options.size ?? "page"
  const hasActions = options.actions !== undefined
  const titleBlock = h.div
    .class(Html.classNames("flex min-w-0 flex-col gap-2", hasActions && "max-w-[800px]"))
    .children(
      options.eyebrow === undefined ? null : h.p.class(eyebrowClass).children(options.eyebrow),
      h.h1.class(titleClass[size]).children(options.title),
      options.tagline === undefined
        ? null
        : h.p
            .class(taglineClass)
            .style(options.taglineColor === undefined ? {} : { color: options.taglineColor })
            .children(options.tagline),
      options.description === undefined
        ? null
        : h.p.class(descriptionClass).children(options.description),
      options.meta === undefined ? null : h.p.class(metaClass).children(options.meta),
      options.children,
    )

  return h.header
    .class(
      Html.classNames(
        headerBase,
        headerStack,
        bottomPadding[size],
        hasActions && headerWithActions,
        options.className,
      ),
    )
    .style(options.style ?? {})
    .children(titleBlock, hasActions ? h.div.class("shrink-0").children(options.actions) : null)
}
