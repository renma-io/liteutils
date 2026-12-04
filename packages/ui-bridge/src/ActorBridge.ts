import { Context, Effect, Layer, Stream } from "effect"
import { Subscription } from "effect/ui"
import {
  createEffectActor,
  emitted,
  send,
  snapshots,
  type EffectActor,
  type EffectActorOptions,
  type EmittedEventFrom,
  type RequirementsFrom,
  type SendableEventFrom,
} from "@xstate/effect"
import type { AnyActorLogic, SnapshotFrom } from "xstate"
import type { Scope } from "effect"

const createActor = <Logic extends AnyActorLogic>(
  logic: Logic,
  options?: EffectActorOptions<Logic>,
): Effect.Effect<EffectActor<Logic>, never, RequirementsFrom<Logic> | Scope.Scope> => {
  // `createEffectActor`'s overload requires options only when the logic has
  // required input. A generic wrapper cannot prove that at this call site.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const create = createEffectActor as unknown as (
    logic: Logic,
    options?: EffectActorOptions<Logic>,
  ) => Effect.Effect<EffectActor<Logic>, never, RequirementsFrom<Logic> | Scope.Scope>
  return create(logic, options)
}

/**
 * Hosts an actor as a scoped Context.Service. Closing the enclosing Scope
 * stops the actor and interrupts every Effect fiber it owns.
 *
 * Effect v4's `Layer.effect` already supplies a Scope to the construction
 * effect, which is why this does not need the removed `Layer.scoped` API.
 */
export const makeActorLayer = <Self, Logic extends AnyActorLogic>(
  tag: Context.Service<Self, EffectActor<Logic>>,
  logic: Logic,
): Layer.Layer<Self, never, RequirementsFrom<Logic>> => Layer.effect(tag, createActor(logic))

export const makeActorLayerWithOptions = <Self, Logic extends AnyActorLogic>(
  tag: Context.Service<Self, EffectActor<Logic>>,
  logic: Logic,
  options: EffectActorOptions<Logic>,
): Layer.Layer<Self, never, RequirementsFrom<Logic>> =>
  Layer.effect(tag, createActor(logic, options))

/**
 * Actor snapshots become a normal `@effect/ui` Subscription. The component
 * only sees the projected Msg, never the XState snapshot type.
 */
export const subscribeSnapshots = <Self, Logic extends AnyActorLogic, Msg>(
  name: string,
  tag: Context.Service<Self, EffectActor<Logic>>,
  project: (snapshot: SnapshotFrom<Logic>) => Msg,
): Subscription.Subscription<Msg, Self> =>
  Subscription.make(
    name,
    Stream.fromEffect(tag).pipe(
      Stream.flatMap((actor) => snapshots(actor)),
      Stream.map(project),
    ),
  )

/**
 * Emitted events are for ephemeral notifications such as toasts. They do not
 * replace snapshot projection for durable view state.
 */
export const subscribeEmitted = <Self, Logic extends AnyActorLogic, Msg>(
  name: string,
  tag: Context.Service<Self, EffectActor<Logic>>,
  project: (event: EmittedEventFrom<EffectActor<Logic>>) => Msg,
): Subscription.Subscription<Msg, Self> =>
  Subscription.make(
    name,
    Stream.fromEffect(tag).pipe(
      Stream.flatMap((actor) => emitted(actor)),
      Stream.map(project),
    ),
  )

/**
 * The write path: fire-and-forget into the actor's FIFO mailbox. Put this
 * effect in a `Command.Service` body when a component needs `h.isRunning`.
 */
export const dispatchToActor = <Self, Logic extends AnyActorLogic>(
  tag: Context.Service<Self, EffectActor<Logic>>,
  event: SendableEventFrom<EffectActor<Logic>>,
): Effect.Effect<void, never, Self> =>
  Effect.gen(function* () {
    const actor = yield* tag
    yield* send(actor, event)
  })

export const snapshotOf = <Self, Logic extends AnyActorLogic>(
  tag: Context.Service<Self, EffectActor<Logic>>,
): Effect.Effect<SnapshotFrom<Logic>, never, Self> =>
  Effect.gen(function* () {
    const actor = yield* tag
    return actor.getSnapshot()
  })
