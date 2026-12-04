import { Command, Component } from "effect/ui"
import { Effect, Schema } from "effect"
import { ClipboardService } from "@liteutils/services"

/** Copy a text result without leaving the component update function. */
export class CopyText extends Command.Service<CopyText>()("@liteutils/web/CopyText", {
  args: { text: Schema.String },
  success: Component.Noop,
}) {
  static readonly layer = CopyText.toLayer(
    Effect.gen(function* () {
      const clipboard = yield* ClipboardService
      return ({ text }) =>
        clipboard.copyText(text).pipe(Effect.ignore, Effect.as(Component.noop))
    }),
  )
}
