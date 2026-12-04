import { Context, Layer } from "effect"
import type { EffectActor } from "@xstate/effect"
import { pwaLifecycleMachine } from "@liteutils/machines"
import { makeActorLayer } from "@liteutils/ui-bridge"
import { browserSignalsStaticLayer } from "@liteutils/services"

/**
 * One long-lived actor for the document. The same tag is provided by the
 * prerender layer, so the App component has the same requirements on both
 * sides of the wire.
 */
export class PwaLifecycle extends Context.Service<
  PwaLifecycle,
  EffectActor<typeof pwaLifecycleMachine>
>()("@liteutils/web/PwaLifecycle") {}

export const PwaLifecycleLive = makeActorLayer(PwaLifecycle, pwaLifecycleMachine)

export const PwaLifecycleStatic = makeActorLayer(PwaLifecycle, pwaLifecycleMachine).pipe(
  Layer.provide(browserSignalsStaticLayer),
)
