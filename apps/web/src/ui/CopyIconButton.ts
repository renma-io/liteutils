import { Html } from "effect/ui/html"
import type { ButtonElement } from "effect/ui/kit"
import { Icon } from "../Icon.ts"
import { IconButton, type IconButtonClassNameOptions } from "./IconButton.ts"

export interface CopyIconButtonOptions<Msg> extends IconButtonClassNameOptions {
  /** Whether the last copy landed, so the icon can confirm it. */
  readonly copied: boolean
  /** The accessible name when the button is ready to copy. */
  readonly label: string
  /** A short tooltip; defaults to "Copy" or "Copied". */
  readonly title?: string | undefined
  readonly onPress?: NoInfer<Msg> | undefined
}

/**
 * The single copy affordance: a clipboard icon that becomes a check after a
 * successful copy. The icon is decorative, so `label` names what it copies.
 */
export const CopyIconButton = <Msg>(
  h: Html.H<Msg>,
  options: CopyIconButtonOptions<Msg>,
): ButtonElement<Msg> =>
  IconButton(h, {
    label: options.copied ? "Copied" : options.label,
    title: options.copied ? "Copied" : (options.title ?? "Copy"),
    size: options.size ?? "sm",
    variant: options.variant ?? "quiet",
    className: options.className,
    onPress: options.onPress,
  }).children(Icon(h, options.copied ? "check" : "copy"))
