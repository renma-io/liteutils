import { Html } from "effect/ui/html"

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger"
export type BadgeSize = "sm" | "md"
export type BadgeShape = "rounded" | "pill"

export interface BadgeClassNameOptions {
  readonly tone?: BadgeTone | undefined
  readonly size?: BadgeSize | undefined
  readonly shape?: BadgeShape | undefined
  readonly className?: string | undefined
}

const base = "badge inline-flex shrink-0 items-center gap-1.5 border font-medium"

const sizes: Readonly<Record<BadgeSize, string>> = {
  sm: "px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em]",
  md: "px-2.5 py-1 text-xs",
}

const shapes: Readonly<Record<BadgeShape, string>> = {
  rounded: "rounded-md",
  pill: "rounded-full",
}

const tones: Readonly<Record<BadgeTone, string>> = {
  neutral: "border-hairline bg-card-2 text-ink-3",
  accent: "border-accent/30 bg-accent-soft text-accent",
  success: "border-ok/30 bg-ok/10 text-ok",
  warning: "border-warn/30 bg-warn/10 text-warn",
  danger: "border-bad/30 bg-bad/10 text-bad",
}

/**
 * A small status or metadata label. `sm` is the uppercase mono tool badge;
 * `md` is the readable status pill. A badge carries text, so it needs no
 * role; a tone dot inside it should be `aria-hidden`.
 */
export const badgeClassName = ({
  tone = "neutral",
  size = "sm",
  shape = "rounded",
  className,
}: BadgeClassNameOptions = {}): string =>
  Html.classNames(base, sizes[size], shapes[shape], tones[tone], className)

export type BadgeOptions = BadgeClassNameOptions

/** A `<span>` badge; chain its text with `.children(...)`. */
export const Badge = <Msg>(h: Html.H<Msg>, options: BadgeOptions = {}) =>
  h.span.class(badgeClassName(options))
