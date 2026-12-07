import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { CopyText } from "../commands/CopyText.ts"
import { Icon } from "../Icon.ts"
import { Button, CopyIconButton } from "../ui/index.ts"

const Message = UiSchema.TaggedEnum({
  Pressed: {},
  Copied: {},
})
type Message = typeof Message.Type

/**
 * A copy action that owns its "Copied" feedback. Every block uses this, so a
 * host never has to thread a copy message through the renderer tree.
 *
 * The default is the shared icon-only copy button. A swatch keeps its visible
 * label because that label is the colour's name, not the action.
 */
export const CopyButton = Html.component({
  name: "ResultCopyButton",
  props: Schema.Struct({
    text: Schema.String,
    ariaLabel: Schema.String,
    label: Schema.optional(Schema.String),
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
  view: (h, model) => {
    const { ariaLabel, label, swatch } = h.props
    return label === undefined && swatch === undefined
      ? CopyIconButton(h, {
          copied: model.copied,
          label: ariaLabel,
          onPress: Message.Pressed(),
        })
      : Button(h, {
          variant: "quiet",
          size: "sm",
          shape: "compact",
          onPress: Message.Pressed(),
        })
          .class("copy-btn")
          .attr("aria-label", model.copied ? "Copied" : ariaLabel)
          .attr("title", model.copied ? "Copied" : "Copy")
          .children(
            swatch === undefined
              ? null
              : h.span
                  .class("size-3 rounded-full border border-hairline-2")
                  .attr("aria-hidden", "true")
                  .style({ background: swatch }),
            label,
            Icon(h, model.copied ? "check" : "copy", "size-3.5"),
          )
  },
})
