import { Context } from "effect"
import type { EffectActor } from "@xstate/effect"
import type { stackQueueMachine } from "@liteutils/machines"
import type { StackStoreHandle } from "./stackStore.ts"

/**
 * The one stack queue and its store for this document (CONTRACTS §11.7).
 *
 * The actor is created by `stackQueueHost.ts` beside the browser worker pool.
 * The UI only sees this record, so the tray, inbox and detail pages never
 * import the machine or the IndexedDB adapter themselves. The same tag is
 * provided by a memory-only runtime during prerender.
 */
export interface StackRuntimeApi {
  readonly actor: EffectActor<typeof stackQueueMachine>
  readonly store: StackStoreHandle
}

export class StackRuntime extends Context.Service<StackRuntime, StackRuntimeApi>()(
  "@liteutils/web/StackRuntime",
) {}
