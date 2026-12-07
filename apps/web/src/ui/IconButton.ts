import { Html } from "effect/ui/html"
import { Button as KitButton, type ButtonElement, type ButtonProps } from "effect/ui/kit"

export type IconButtonVariant = "outline" | "quiet" | "primary"
export type IconButtonSize = "sm" | "md" | "lg"

export interface IconButtonClassNameOptions {
  readonly variant?: IconButtonVariant | undefined
  readonly size?: IconButtonSize | undefined
  readonly className?: string | undefined
}

const base = "icon-btn"

const sizes: Readonly<Record<IconButtonSize, string>> = {
  sm: "icon-btn-sm",
  md: "icon-btn-md",
  lg: "icon-btn-lg",
}

const variants: Readonly<Record<IconButtonVariant, string>> = {
  outline: "icon-btn-outline",
  quiet: "icon-btn-quiet",
  primary: "icon-btn-primary",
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
