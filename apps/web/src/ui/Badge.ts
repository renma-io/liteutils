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

const base = "badge"

const sizes: Readonly<Record<BadgeSize, string>> = {
  sm: "badge-sm",
  md: "badge-md",
}

const shapes: Readonly<Record<BadgeShape, string>> = {
  rounded: "badge-rounded",
  pill: "badge-pill",
}

const tones: Readonly<Record<BadgeTone, string>> = {
  neutral: "badge-neutral",
  accent: "badge-accent",
  success: "badge-success",
  warning: "badge-warning",
  danger: "badge-danger",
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
