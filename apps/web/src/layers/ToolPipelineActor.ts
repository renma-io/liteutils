import { Command, Component } from "effect/ui"
import { Context, Effect, Layer } from "effect"
import { send, type EffectActor } from "@xstate/effect"
import type { ToolPipelineInput } from "@liteutils/domain"
import { toolPipelineMachine, ToolPipelineEvent } from "@liteutils/machines"
import { makeActorLayerWithOptions } from "@liteutils/ui-bridge"
import { recordPipelineActivation } from "./pipelineAudit.ts"

/**
 * One actor per mounted tool page. The actor owns the async lifecycle
 * (engine loading, execution, cancellation, timeout) while the component's
 * Model keeps only the draft input and the projected snapshot.
 */
export class ToolPipeline extends Context.Service<
  ToolPipeline,
  EffectActor<typeof toolPipelineMachine>
>()("@liteutils/web/ToolPipeline") {}

export const toolPipelineLayer = (input: ToolPipelineInput) => {
  // Phase 4.3's compute host computes synchronously and never builds this
  // actor. The counter lets e2e assert that.
  recordPipelineActivation()
  return makeActorLayerWithOptions(ToolPipeline, toolPipelineMachine, { input })
}

/**
 * The write path into the actor. Commands are the only way a component can
 * reach a service, so a click turns into a typed message, and the Component
 * runtime runs the send on the actor's mailbox.
 */
export class ToolPipelineDispatch extends Command.Service<ToolPipelineDispatch>()(
  "@liteutils/web/ToolPipelineDispatch",
  {
    args: { event: ToolPipelineEvent },
    success: Component.Noop,
  },
) {
  static layer(input: ToolPipelineInput) {
    return ToolPipelineDispatch.toLayer(
      Effect.gen(function* () {
        const actor = yield* ToolPipeline
        return ({ event }) => send(actor, event).pipe(Effect.as(Component.noop))
      }),
    ).pipe(Layer.provideMerge(toolPipelineLayer(input)))
  }
}
