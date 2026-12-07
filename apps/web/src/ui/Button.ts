import { Html } from "effect/ui/html"
import { Button as KitButton, type ButtonElement, type ButtonProps } from "effect/ui/kit"

/**
 * The app's button variants. `primary` is the one action that moves the
 * visitor forward; `secondary` is an alternative action; `quiet` is a
 * low-emphasis action inside a card; `danger` is destructive; `link` is a
 * text action.
 */
export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "link"

/** Heights are 32, 36 and 44 px; `lg` meets the 44 px touch-target baseline. */
export type ButtonSize = "sm" | "md" | "lg"

/** The field radius matches inputs; `compact` matches dense chrome. */
export type ButtonShape = "field" | "compact"

export interface ButtonClassNameOptions {
  readonly variant?: ButtonVariant | undefined
  readonly size?: ButtonSize | undefined
  readonly shape?: ButtonShape | undefined
  /** Stretch to the available width, for a mobile or panel action. */
  readonly block?: boolean | undefined
  readonly className?: string | undefined
}

// Semantic classes keep the repetitive design system out of every static
// page. The declarations live in styles.css; these names stay stable for
// tests and for links dressed as buttons.
const base = "btn"

const sizes: Readonly<Record<ButtonSize, string>> = {
  sm: "btn-sm",
  md: "btn-md",
  lg: "btn-lg",
}

const shapes: Readonly<Record<ButtonShape, string>> = {
  field: "btn-field",
  compact: "btn-compact",
}

const variants: Readonly<Record<ButtonVariant, string>> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  quiet: "btn-quiet",
  danger: "btn-danger",
  link: "btn-link",
}

/**
 * The class list for a button or a link dressed as one. Exporting it keeps
 * anchors (navigation) and `<button>`s (actions) visually identical without
 * turning a link into a button or the other way round.
 */
export const buttonClassName = ({
  variant = "secondary",
  size = "lg",
  shape = "field",
  block = false,
  className,
}: ButtonClassNameOptions = {}): string =>
  Html.classNames(base, sizes[size], shapes[shape], variants[variant], block && "w-full", className)

export interface ButtonOptions<Msg, R = never> extends ButtonClassNameOptions {
  readonly props?: ButtonProps | undefined
  readonly onPress?: NoInfer<Msg> | undefined
  /** An existing kit button to stack on, such as a tooltip trigger. */
  readonly element?: ButtonElement<Msg, R> | undefined
}

/**
 * A kit `Button` with the app's variant, size and disabled styling. It keeps
 * the kit's `type="button"` default, disabled semantics, focus handling and
 * global focus-visible ring. Chain the label:
 *
 * ```ts
 * Button(h, { variant: "primary", onPress: Message.Run() }).children("Run")
 * ```
 */
export const Button = <Msg, R = never>(
  h: { readonly button: ButtonElement<Msg> },
  options: ButtonOptions<Msg, R> = {},
): ButtonElement<Msg, R> => KitButton(h, options).class(buttonClassName(options))
