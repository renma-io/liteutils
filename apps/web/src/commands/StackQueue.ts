import { Command } from "effect/ui"
import { Effect, Schema } from "effect"
import { send, type EffectActor, type SendableEventFrom } from "@xstate/effect"
import type { stackQueueMachine } from "@liteutils/machines"
import { StackRuntime } from "../stacks/stackRuntime.ts"

export const StackAction = Schema.Literals([
  "pause",
  "resume",
  "cancel",
  "retry-item",
  "retry-failed",
  "continue-without-failed",
  "remove",
])
export type StackAction = typeof StackAction.Type

const eventFor = (
  action: StackAction,
  stackId: string,
  itemId: string | undefined,
): SendableEventFrom<EffectActor<typeof stackQueueMachine>> => {
  switch (action) {
    case "pause":
      return { type: "PAUSE", stackId }
    case "resume":
      return { type: "RESUME", stackId }
    case "cancel":
      return { type: "CANCEL", stackId }
    case "retry-item":
      if (itemId === undefined) throw new Error("A retry needs an item.")
      return { type: "RETRY_ITEM", stackId, itemId }
    case "retry-failed":
      return { type: "RETRY_FAILED", stackId }
    case "continue-without-failed":
      return { type: "CONTINUE_WITHOUT_FAILED", stackId }
    case "remove":
      return { type: "REMOVE", stackId }
  }
}

/**
 * Every queue command the tray, inbox and detail page share. The actor owns
 * its own persistence, so this command only puts one event in its mailbox.
 */
export class StackAdmin extends Command.Service<StackAdmin>()("@liteutils/web/StackAdmin", {
  args: {
    action: StackAction,
    stackId: Schema.String,
    itemId: Schema.optional(Schema.String),
  },
}) {
  static readonly layer = StackAdmin.toLayer(
    Effect.gen(function* () {
      const runtime = yield* StackRuntime
      return ({ action, stackId, itemId }) =>
        send(runtime.actor, eventFor(action, stackId, itemId))
    }),
  )
}
