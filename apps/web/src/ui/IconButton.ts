import { Html } from "effect/ui/html"
import { Button as KitButton, type ButtonElement, type ButtonProps } from "effect/ui/kit"

export type IconButtonVariant = "outline" | "quiet" | "primary"
export type IconButtonSize = "sm" | "md" | "lg"

export interface IconButtonClassNameOptions {
  readonly variant?: IconButtonVariant | undefined
  readonly size?: IconButtonSize | undefined
  readonly className?: string | undefined
}

const base = Html.classNames(
  "grid shrink-0 place-items-center rounded-lg text-sm",
  "transition-colors disabled:cursor-not-allowed disabled:opacity-45",
)

const sizes: Readonly<Record<IconButtonSize, string>> = {
  sm: "size-8",
  md: "size-9",
  lg: "size-11",
}

const variants: Readonly<Record<IconButtonVariant, string>> = {
  outline: "border border-hairline bg-card text-ink-2 hover:bg-surface hover:text-ink",
  quiet: "text-ink-2 hover:bg-surface hover:text-ink",
  primary: "bg-accent text-white hover:bg-accent-2",
}

export const iconButtonClassName = ({
  variant = "outline",
  size = "lg",
  className,
}: IconButtonClassNameOptions = {}): string =>
  Html.classNames(base, sizes[size], variants[variant], className)

export interface IconButtonOptions<Msg> extends IconButtonClassNameOptions {
  /** The accessible name. An icon has no readable text of its own. */
  readonly label: string
  /** An optional tooltip; the label already names the action. */
  readonly title?: string | undefined
  readonly disabled?: boolean | undefined
  readonly focusableWhenDisabled?: boolean | undefined
  readonly type?: ButtonProps["type"] | undefined
  readonly onPress?: NoInfer<Msg> | undefined
}

/**
 * A square kit `Button` for a single icon. The required `label` becomes
 * `aria-label`, so every icon button has a name, and the default `lg` size is
 * the 44 px touch target. Give the icon itself `aria-hidden` (the app's
 * `Icon` already does). Chain the icon:
 *
 * ```ts
 * IconButton(h, { label: "Switch theme", onPress: Message.ToggledTheme() })
 *   .children(Icon(h, "sun"))
 * ```
 */
export const IconButton = <Msg>(
  h: { readonly button: ButtonElement<Msg> },
  options: IconButtonOptions<Msg>,
): ButtonElement<Msg> => {
  if (options.label.trim().length === 0) {
    throw new Error("IconButton: label must name the action")
  }
  return KitButton(h, {
    props: {
      disabled: options.disabled,
      focusableWhenDisabled: options.focusableWhenDisabled,
      type: options.type,
    },
    onPress: options.onPress,
  })
    .class(iconButtonClassName(options))
    .attr("aria-label", options.label)
    .attr("title", options.title)
}
