import type { Html } from "effect/ui/html"
import type { View } from "effect/ui"
import { ChoiceControl } from "./choice.ts"
import { ColorControl } from "./color.ts"
import { DateControl } from "./date.ts"
import { ListControl } from "./list.ts"
import { NumberControl } from "./number.ts"
import { TextControl } from "./text.ts"
import { ToggleControl } from "./toggle.ts"
import type { FieldRenderOptions } from "./types.ts"

const renderField = <Msg>(h: Html.H<Msg>, options: FieldRenderOptions<Msg>): View.Content<Msg> => {
  switch (options.spec.type) {
    case "number":
      return NumberControl(h, { ...options, spec: options.spec })
    case "text":
      return TextControl(h, { ...options, spec: options.spec })
    case "choice":
      return ChoiceControl(h, { ...options, spec: options.spec })
    case "toggle":
      return ToggleControl(h, { ...options, spec: options.spec })
    case "color":
      return ColorControl(h, { ...options, spec: options.spec })
    case "date":
      return DateControl(h, { ...options, spec: options.spec })
    case "list":
      return ListControl(h, { ...options, spec: options.spec, renderer: renderField })
    default: {
      const exhaustive: never = options.spec
      return exhaustive
    }
  }
}

export interface FieldControlOptions<Msg> {
  /** The field key, also the issue path root. */
  readonly name: string
  readonly spec: FieldRenderOptions<Msg>["spec"]
  readonly value: unknown
  readonly issues?: ReadonlyArray<FieldRenderOptions<Msg>["issues"][number]> | undefined
  readonly disabled?: boolean | undefined
  readonly onChange: (value: unknown) => Msg
}

/** One `FieldSpec`, rendered with the control its type and hints select. */
export const FieldControl = <Msg>(h: Html.H<Msg>, options: FieldControlOptions<Msg>) =>
  renderField(h, {
    path: options.name,
    spec: options.spec,
    value: options.value,
    issues: options.issues ?? [],
    disabled: options.disabled,
    onChange: options.onChange,
  })
