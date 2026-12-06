import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { FieldIssue, FieldSpec } from "@liteutils/toolkit"

/** Everything a field control needs, expressed against its raw model value. */
export interface FieldRenderOptions<Msg> {
  /** The full issue path, such as `items[1].quantity`. */
  readonly path: string
  readonly spec: FieldSpec
  /** Raw input: a string, a boolean, or an array of row records. */
  readonly value: unknown
  readonly issues: ReadonlyArray<FieldIssue>
  readonly disabled?: boolean | undefined
  readonly onChange: (value: unknown) => Msg
}

/**
 * A renderer a list item can call for one of its own fields. Keeping it a
 * callback avoids a module cycle between the dispatcher and the list.
 */
export type FieldRenderer<Msg> = (
  h: Html.H<Msg>,
  options: FieldRenderOptions<Msg>,
) => View.Content<Msg>
