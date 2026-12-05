import { Html } from "effect/ui/html"

export type CardVariant = "default" | "raised" | "muted" | "interactive"
export type CardPadding = "none" | "sm" | "md" | "lg"
export type CardElement = "div" | "section" | "article" | "aside"

export interface CardOptions {
  readonly variant?: CardVariant | undefined
  readonly padding?: CardPadding | undefined
  /** Clip flush children, such as a header row and a scrolling body. */
  readonly clip?: boolean | undefined
  readonly className?: string | undefined
}

const base = "rounded-[var(--radius-card)] border border-hairline"

const variants: Readonly<Record<CardVariant, string>> = {
  default: "bg-card",
  raised: "bg-card shadow-card",
  muted: "bg-card-2",
  interactive: Html.classNames(
    "bg-card text-ink no-underline shadow-card transition duration-150",
    "hover:-translate-y-0.5 hover:border-hairline-2 hover:shadow-pop",
    "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
  ),
}

const padding: Readonly<Record<CardPadding, string>> = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-6",
}

export const cardClassName = ({
  variant = "default",
  padding: inset = "none",
  clip = false,
  className,
}: CardOptions = {}): string =>
  Html.classNames(base, variants[variant], padding[inset], clip && "overflow-hidden", className)

export interface CardViewOptions extends CardOptions {
  readonly as?: CardElement | undefined
}

/**
 * A bordered surface from the shared card tokens. Keep the semantic element
 * when the card is more than a box: pass `as: "section"` (or use
 * `cardClassName` on an `<a>` or `<details>`).
 */
export const Card = <Msg>(h: Html.H<Msg>, options: CardViewOptions = {}) => {
  const element =
    options.as === "section"
      ? h.section
      : options.as === "article"
        ? h.article
        : options.as === "aside"
          ? h.aside
          : h.div
  return element.class(cardClassName(options))
}
