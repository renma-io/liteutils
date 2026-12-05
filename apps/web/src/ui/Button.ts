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

const base = Html.classNames(
  "inline-flex items-center justify-center gap-2 font-medium no-underline",
  "transition-colors disabled:cursor-not-allowed disabled:opacity-45",
)

const sizes: Readonly<Record<ButtonSize, string>> = {
  sm: "h-8 px-2 text-xs",
  md: "h-9 px-3 text-sm",
  lg: "h-11 px-4 text-sm",
}

const shapes: Readonly<Record<ButtonShape, string>> = {
  field: "rounded-[var(--radius-field)]",
  compact: "rounded-md",
}

const variants: Readonly<Record<ButtonVariant, string>> = {
  primary: "bg-accent text-white hover:bg-accent-2 disabled:bg-accent",
  secondary: "border border-hairline bg-card text-ink-2 hover:bg-surface",
  quiet: "text-ink-2 hover:bg-surface",
  danger: "border border-bad/40 bg-card text-bad hover:bg-bad/5",
  link: "text-accent underline-offset-2 hover:underline",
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
