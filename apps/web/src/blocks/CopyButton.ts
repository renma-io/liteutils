import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { CopyText } from "../commands/CopyText.ts"
import { Button } from "../ui/index.ts"

const Message = UiSchema.TaggedEnum({
  Pressed: {},
  Copied: {},
})
type Message = typeof Message.Type

/**
 * A small copy action that owns its "Copied" feedback. Every block uses this,
 * so a host never has to thread a copy message through the renderer tree.
 */
export const CopyButton = Html.component({
  name: "ResultCopyButton",
  props: Schema.Struct({
    text: Schema.String,
    label: Schema.String,
    ariaLabel: Schema.optional(Schema.String),
    swatch: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ copied: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ copied: false }),
  update: ($, message) => {
    switch (message._tag) {
      case "Pressed":
        return $.set({ copied: false }).run(
          CopyText.make({ text: $.props.text }).pipe(Command.map(() => Message.Copied())),
        )
      case "Copied":
        return $.evolve({ copied: true })
      default:
        return $.model
    }
  },
  view: (h, model) =>
    Button(h, { variant: "quiet", size: "sm", shape: "compact", onPress: Message.Pressed() })
      .class("h-7 px-2 text-[11px] text-ink-3 hover:text-ink")
      .attr("aria-label", h.props.ariaLabel ?? `Copy ${h.props.label}`)
      .children(
        h.props.swatch === undefined
          ? null
          : h.span
              .class("size-3 rounded-full border border-hairline-2")
              .attr("aria-hidden", "true")
              .style({ background: h.props.swatch }),
        model.copied ? "Copied" : h.props.label,
      ),
})
