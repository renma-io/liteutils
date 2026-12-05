import type { View } from "effect/ui"
import { Html } from "effect/ui/html"

export type EmptyStateVariant = "dashed" | "plain" | "page"
export type EmptyStateTitleAs = "h1" | "h2" | "p"

export interface EmptyStateClassNameOptions {
  readonly variant?: EmptyStateVariant | undefined
  readonly className?: string | undefined
}

export interface EmptyStateOptions<Msg> extends EmptyStateClassNameOptions {
  readonly eyebrow?: string | undefined
  readonly title: string
  /** Use `h1` when the empty state is the whole page (`page` defaults to it). */
  readonly titleAs?: EmptyStateTitleAs | undefined
  readonly description?: string | undefined
  /** A decorative glyph; it is hidden from assistive technology. */
  readonly icon?: View.Input<Msg> | undefined
  readonly actions?: View.Input<Msg> | undefined
}

const variants: Readonly<Record<EmptyStateVariant, string>> = {
  dashed: Html.classNames(
    "flex flex-col items-center gap-2 text-center",
    "rounded-[var(--radius-field)] border border-dashed border-hairline-2",
    "bg-card-2 px-4 py-8",
  ),
  plain: "flex flex-col items-center gap-2 py-8 text-center",
  page: "grid min-h-[55vh] place-content-center gap-4 text-center",
}

const smallTitle = "m-0 text-sm font-medium text-ink"
const pageTitle = "text-3xl font-semibold tracking-tight text-ink sm:text-5xl"

export const emptyStateClassName = ({
  variant = "dashed",
  className,
}: EmptyStateClassNameOptions = {}): string => Html.classNames(variants[variant], className)

/**
 * An empty or not-found state. The title is a paragraph by default and an
 * `h1` on a whole page; the optional icon is decorative and hidden, while the
 * actions keep their own accessible names.
 */
export const EmptyState = <Msg>(h: Html.H<Msg>, options: EmptyStateOptions<Msg>) => {
  const variant = options.variant ?? "dashed"
  const titleAs = options.titleAs ?? (variant === "page" ? "h1" : "p")
  const title =
    titleAs === "h1"
      ? h.h1.class(pageTitle).children(options.title)
      : titleAs === "h2"
        ? h.h2.class(smallTitle).children(options.title)
        : h.p.class(smallTitle).children(options.title)

  return h.div
    .class(emptyStateClassName({ variant, className: options.className }))
    .children(
      options.eyebrow === undefined
        ? null
        : h.p
            .class(
              Html.classNames(
                "m-0 font-mono text-[11px] font-medium uppercase",
                "tracking-[0.18em] text-ink-3",
              ),
            )
            .children(options.eyebrow),
      options.icon === undefined
        ? null
        : h.span
            .class("text-2xl leading-none text-ink-3")
            .attr("aria-hidden", "true")
            .children(options.icon),
      title,
      options.description === undefined
        ? null
        : h.p
            .class(variant === "page" ? "m-0 text-base text-ink-2" : "m-0 text-xs text-ink-3")
            .children(options.description),
      options.actions === undefined
        ? null
        : h.div
            .class("mt-2 flex flex-wrap items-center justify-center gap-2")
            .children(options.actions),
    )
}
